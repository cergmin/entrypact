import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { randomBytes, verify } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import process from 'node:process';
import { test } from 'node:test';
import { URL, URLSearchParams } from 'node:url';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { previousTotp, totp } from '../../../tests/totp.mjs';
import { developmentInvitation } from '../../../tooling/dev-invite.mjs';
import { browserSecurity } from '@backend/browser-security';
import { createApi } from '@backend/api';
import { syncClients } from '@backend/auth';
import { digest } from '@backend/secrets';
import { loadConfig } from '@backend/config';
import { clearDevelopmentDatabase } from '@backend/dev-database';
import { connectDatabase } from '@backend/database';
import { createHandler } from '@backend/http';

const random = () => randomBytes(32).toString('base64url');

function client(origin) {
  const cookies = new Map();
  return async (path, fields, headers = {}) => {
    const response = await globalThis.fetch(origin + '/api/' + path, {
      method: fields ? 'POST' : 'GET',
      redirect: 'manual',
      headers: { origin, cookie: [...cookies.values()].join('; '), ...headers },
      body: fields ? new URLSearchParams(fields) : null,
    });
    const dependency = /better[-_. ]?auth/i;
    assert.ok(!dependency.test(response.url));
    assert.ok(!dependency.test(JSON.stringify([...response.headers])), 'Library name in an API header');
    assert.ok(!dependency.test(await response.clone().text()), 'Library name in an API body');
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(';')[0];
      cookies.set(pair.split('=')[0], pair);
    }
    return response;
  };
}

async function fixture(t, mode, algorithm = 'ES256') {
  const url = new URL(process.env.TEST_DATABASE_URL);
  const control = connectDatabase(url.href).$client;
  const name = 'entrypact_test_' + randomBytes(8).toString('hex');
  await control`create database ${control(name)}`;
  url.pathname = '/' + name;
  const db = connectDatabase(url.href);
  t.after(async () => {
    await db.$client.end();
    await control`drop database ${control(name)}`;
    await control.end();
  });
  const env = {
    BETTER_AUTH_SECRET: random(),
    ENTRYPACT_BOOTSTRAP_CODE: random(),
    ENTRYPACT_PROXY_SECRET: random(),
    DOCS_OIDC_SECRET: random(),
  };
  const config = loadConfig('example/config', env);
  config.registrationMode = mode;
  config.apps.find(a => a.slug === 'docs').oidc.signingAlgorithm = algorithm;
  await migrate(db, { migrationsFolder: 'packages/backend/drizzle' });
  await syncClients(db, config, env);
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  config.publicUrl = origin;
  const protection = browserSecurity(env.BETTER_AUTH_SECRET, origin);
  server.on('request', createHandler(async () => {}, undefined, createApi(db, config, env), mode === 'open', protection));
  return { origin, env, config, db, databaseUrl: url.href };
}

const account = () => ({ email: randomBytes(8).toString('hex') + '@example.org', password: random() + 'Aa1!', name: 'Test' });
const location = response => response.headers.get('location');
const bootstrap = (browser, env) => browser('join?token=' + env.ENTRYPACT_BOOTSTRAP_CODE);

async function follow(browser, link, origin) {
  const url = new URL(link);
  assert.equal(url.origin, origin);
  assert.equal(url.pathname, '/api/join');
  assert.match(url.searchParams.get('token'), /^[\w-]{32}$/);
  return browser('join' + url.search);
}

test('the development reset replays migrations and reopens the first admin grant', async (t) => {
  const { origin, env, db, databaseUrl } = await fixture(t, 'invite-only');
  const browser = client(origin);
  const migrations = () => db.$client`select hash from drizzle.__drizzle_migrations order by id`;
  const expected = await migrations();
  await bootstrap(browser, env);
  const first = account();
  await browser('register', first);
  const invite = await (await browser('invite', account())).text();
  await db.$client`create table obsolete (id integer)`;
  for (let i = 0; i < 2; i++) {
    await clearDevelopmentDatabase(databaseUrl, env);
    assert.deepEqual(await migrations(), expected);
    const [state] = await db.$client`select to_regclass('public.obsolete') as stale,
      (select count(*) from "user") as users, (select count(*) from "oauthClient") as clients`;
    assert.equal(state.stale, null);
    assert.equal(Number(state.users), 0);
    assert.equal(Number(state.clients), 1);
    assert.equal((await browser('me')).status, 401);
    assert.equal(location(await follow(browser, invite, origin)), '/#invitation');
    assert.equal(location(await bootstrap(browser, env)), '/register/');
    assert.equal(location(await browser('register', first)), '/add-passkey/');
    assert.equal((await (await browser('me')).json()).role, 'admin');
  }
});

test('concurrent open registrations grant admin once, even after deletion', async (t) => {
  const { origin, db, config } = await fixture(t, 'open');
  const first = client(origin);
  const second = client(origin);
  const results = await Promise.all([first('register', account()), second('register', account())]);
  assert.deepEqual(results.map(location), ['/add-passkey/', '/add-passkey/']);
  const roles = await Promise.all([first, second].map(async call => (await (await call('me')).json()).role));
  assert.deepEqual(roles.sort(), ['admin', 'user']);
  await db.$client`delete from "user"`;
  const late = client(origin);
  await late('register', account());
  assert.equal((await (await late('me')).json()).role, 'user');
  config.registrationMode = 'disabled';
  assert.equal(location(await client(origin)('register', account())), '/#disabled');
});

for (const algorithm of ['ES256', 'ML-DSA-65']) {
  test(`registration, access decisions, OIDC (${algorithm}) and TOTP`, async (t) => {
    const { origin, env, config, db } = await fixture(t, 'invite-only', algorithm);
    const admin = client(origin);
    const first = account();
    assert.equal((await admin('register', first, { origin: 'https://other.example' })).status, 403);
    assert.equal(location(await admin('register', { ...first, code: env.ENTRYPACT_BOOTSTRAP_CODE })), '/#invitation');
    assert.equal(location(await bootstrap(admin, env)), '/register/');
    assert.equal(location(await admin('register', first)), '/add-passkey/');
    assert.equal((await (await admin('me')).json()).role, 'admin');
    const member = client(origin);
    const person = account();
    assert.equal(location(await bootstrap(member, env)), '/#invitation');
    assert.equal((await member('auth/sign-up/email', person)).status, 404);
    const link = await (await admin('invite', { email: person.email })).text();
    assert.equal(location(await follow(member, link, origin)), '/register/');
    assert.equal(location(await member('register', account())), '/register/#signup-mismatch-error');
    assert.equal(location(await member('register', person)), '/add-passkey/');
    assert.equal((await member('members')).status, 403);
    assert.equal((await member('invite', person)).status, 403);
    assert.deepEqual((await (await member('me')).json()).apps.map(a => a.slug), ['docs']);
    const headers = { 'x-entrypact-proxy': env.ENTRYPACT_PROXY_SECRET, 'x-forwarded-host': 'metrics.example.org' };
    assert.equal((await admin('forward-auth')).status, 403);
    assert.equal((await admin('forward-auth', null, headers)).status, 204);
    assert.equal((await member('forward-auth', null, headers)).status, 403);
    headers['x-forwarded-host'] = 'monitoring.example.org';
    assert.equal((await admin('forward-auth', null, headers)).status, 204);
    headers['x-forwarded-host'] = 'other.example.org';
    assert.equal((await admin('forward-auth', null, headers)).status, 403);

    const discovery = await (await member('auth/.well-known/openid-configuration')).json();
    assert.equal(discovery.issuer, origin + '/api/auth');
    assert.deepEqual(discovery.id_token_signing_alg_values_supported, algorithm === 'ES256' ? ['ES256'] : ['ES256', algorithm]);
    const verifier = random();
    const redirect = 'https://docs.example.org/auth/callback';
    const query = new URLSearchParams({
      response_type: 'code',
      client_id: 'docs',
      scope: 'openid email profile',
      state: random(),
      nonce: random(),
      redirect_uri: redirect,
      code_challenge_method: 'S256',
      code_challenge: digest(verifier),
    });
    const authorize = 'auth/oauth2/authorize?' + query;
    assert.equal((await member(authorize + '&redirect_uri=https://example.com')).status, 400);
    for (const field of ['nonce', 'state', 'code_challenge', 'code_challenge_method']) {
      const incomplete = new URLSearchParams(query);
      incomplete.delete(field);
      assert.equal((await member('auth/oauth2/authorize?' + incomplete)).status, 400);
    }
    const newcomer = client(origin);
    assert.equal(location(await newcomer('finish', {})), '/#expired');
    assert.equal(location(await newcomer(authorize)), '/');
    const applicant = account();
    const invitation = await (await admin('invite', applicant)).text();
    await follow(newcomer, invitation, origin);
    assert.equal(location(await newcomer('register', applicant)), '/add-passkey/');
    assert.equal(location(await newcomer('finish', {})), '/api/' + authorize);
    assert.equal(location(await newcomer('finish', {})), '/account/');
    const pending = client(origin);
    assert.equal(location(await pending(authorize)), '/');
    assert.equal(location(await pending('login', person)), '/api/' + authorize);
    const authorized = await member(authorize, null, { accept: 'text/html' });
    assert.equal(authorized.status, 302);
    const callback = new URL(location(authorized));
    assert.equal(callback.origin + callback.pathname, redirect);
    assert.equal(callback.searchParams.get('state'), query.get('state'));
    assert.ok(callback.searchParams.has('code'), callback.searchParams.get('error'));
    const exchange = () => client(origin)('auth/oauth2/token', {
      grant_type: 'authorization_code',
      code: callback.searchParams.get('code'),
      redirect_uri: redirect,
      code_verifier: verifier,
    }, { authorization: 'Basic ' + Buffer.from('docs:' + env.DOCS_OIDC_SECRET).toString('base64') });
    const tokens = await (await exchange()).json();
    assert.ok(tokens.id_token, tokens.error_description);
    const [header, payload, signature] = tokens.id_token.split('.');
    const jwks = await (await admin('auth/jwks')).json();
    const { kid, alg } = JSON.parse(Buffer.from(header, 'base64url'));
    assert.equal(alg, algorithm);
    const key = jwks.keys.find(k => k.kid === kid);
    assert.equal(key.alg, algorithm);
    assert.ok(jwks.keys.every(k => discovery.id_token_signing_alg_values_supported.includes(k.alg)));
    const [row] = await db.$client`select "expiresAt", "privateKey" from jwks where id = ${kid}`;
    assert.ok(new Date(row.expiresAt) > new Date(), String(row.expiresAt));
    assert.equal(typeof JSON.parse(row.privateKey), 'string');
    const options = { format: 'jwk', key };
    if (algorithm === 'ES256') {
      assert.equal(key.crv, 'P-256');
      options.dsaEncoding = 'ieee-p1363';
    }
    assert.ok(verify(algorithm === 'ES256' ? 'sha256' : null, Buffer.from(header + '.' + payload), options, Buffer.from(signature, 'base64url')));
    const claims = JSON.parse(Buffer.from(payload, 'base64url'));
    assert.equal(claims.nonce, query.get('nonce'));
    const info = await client(origin)('auth/oauth2/userinfo', null, { authorization: 'Bearer ' + tokens.access_token });
    assert.equal(info.status, 200);
    assert.equal((await info.json()).email, person.email);
    config.roles.set('user', []);
    assert.equal((await client(origin)('auth/oauth2/userinfo', null, { authorization: 'Bearer ' + tokens.access_token })).status, 401);
    assert.equal((await exchange()).ok, false);
    assert.equal(location(await member(authorize)), '/denied/');
    assert.equal(location(await admin('role', { email: person.email, role: 'admin' })), '/admin/#saved');
    assert.equal((await member('me')).status, 401);

    assert.equal(location(await admin('setup', first)), '/add-2fa/');
    const keyText = await (await admin('setup-key')).text();
    assert.match(keyText, /^[A-Z2-7]+$/);
    assert.equal(location(await admin('confirm', { code: totp(keyText) })), '/recovery/');
    const codes = await (await admin('recovery-codes')).text();
    assert.equal(location(await admin('finish', {})), '/security/#saved');
    await admin('logout', {});
    assert.equal(location(await admin('login', first)), '/verify/');
    assert.equal((await admin('me')).status, 401);
    assert.equal(location(await admin('verify', { code: 'invalid' })), '/verify/#invalid');
    assert.equal((await admin('me')).status, 401);
    assert.equal((await (await admin('settings')).json()).verifyPasskey, false);
    assert.equal(location(await admin('verify', { code: await previousTotp(keyText) })), '/account/');
    await admin('logout', {});
    assert.equal(location(await admin('login', first)), '/verify/');
    assert.equal(location(await admin('verify', { code: codes.split('\n')[0], recovery: '1' })), '/account/');
    assert.equal((await admin('me')).status, 200);
  });
}

test('passwords use Argon2id and passkeys advertise only approved algorithms', async (t) => {
  const { origin, db } = await fixture(t, 'open');
  const browser = client(origin);
  const first = account();
  await browser('register', first);
  const readHash = async () => (await db.$client`select password from account`)[0].password;
  assert.match(await readHash(), /^\$argon2id\$/);
  await browser('logout', {});
  assert.equal(location(await browser('login', { ...first, password: random() })), '/#invalid');
  assert.equal(location(await browser('login', first)), '/account/');
  const options = await browser('passkey/generate-register-options', {}, { 'content-type': 'application/json', 'x-requested-with': 'fetch' });
  assert.equal(options.status, 200);
  assert.deepEqual((await options.json()).pubKeyCredParams.map(p => p.alg), [-49, -7]);
});

test('disabled registration refuses even the bootstrap code without consuming the initial grant', async (t) => {
  const { config, env, origin } = await fixture(t, 'disabled');
  const browser = client(origin);
  const first = account();
  assert.equal(location(await bootstrap(browser, env)), '/#invitation');
  assert.equal((await browser('registration')).status, 403);
  assert.equal(location(await browser('register', first)), '/#disabled');
  assert.equal((await browser('me')).status, 401);
  config.registrationMode = 'invite-only';
  assert.equal(location(await bootstrap(browser, env)), '/register/');
  assert.equal(location(await browser('register', first)), '/add-passkey/');
  assert.equal((await (await browser('me')).json()).role, 'admin');
  config.registrationMode = 'disabled';
  await browser('logout', {});
  assert.equal(location(await browser('login', first)), '/account/');
  assert.equal((await browser('invite', account())).status, 409);
});

test('development links are independent and the first registration wins even in reverse link order', async (t) => {
  const { origin, env, config, databaseUrl, db } = await fixture(t, 'invite-only');
  delete env.ENTRYPACT_BOOTSTRAP_CODE;
  const issue = () => developmentInvitation(origin, databaseUrl);
  const older = await issue();
  const newer = await issue();
  assert.notEqual(older, newer);
  const pending = await db.$client`select digest, email from invitation`;
  assert.equal(pending.length, 2);
  for (const link of [older, newer]) {
    const hash = digest(new URL(link).searchParams.get('token'));
    assert.ok(pending.some(row => row.email === null && row.digest === hash));
  }
  const site = 'http://localhost:4321';
  const admin = client(origin);
  const member = client(origin);
  const first = account();
  assert.equal(location(await follow(member, older, site)), '/register/');
  assert.equal(location(await follow(admin, newer, site)), '/register/');
  assert.equal(location(await admin('register', first)), '/add-passkey/');
  assert.equal((await (await admin('me')).json()).role, 'admin');
  assert.equal(location(await follow(client(origin), newer, site)), '/#invitation');
  assert.equal(location(await member('register', first)), '/register/#signup-duplicate-error');
  assert.equal(location(await member('register', account())), '/add-passkey/');
  assert.equal((await (await member('me')).json()).role, 'user');
  const after = await issue();
  const third = client(origin);
  assert.equal(location(await follow(third, after, site)), '/register/');
  assert.equal(location(await third('register', account())), '/add-passkey/');
  assert.equal((await (await third('me')).json()).role, 'user');
  assert.equal((await db.$client`select * from invitation`).length, 0);
  config.registrationMode = 'open';
  assert.match(await issue(), /\/register\//);
  config.registrationMode = 'disabled';
  assert.match(await issue(), /disabled/);
});

test('concurrent development registrations grant admin once and cannot spend a link twice', async (t) => {
  const { origin, databaseUrl } = await fixture(t, 'invite-only');
  const issue = () => developmentInvitation(origin, databaseUrl);
  const [a, b] = await Promise.all([issue(), issue()]);
  const browsers = [client(origin), client(origin), client(origin)];
  await Promise.all([a, a, b].map((link, index) => follow(browsers[index], link, 'http://localhost:4321')));
  const results = await Promise.all(browsers.map(browser => browser('register', account())));
  assert.deepEqual(results.slice(0, 2).map(location).sort(), ['/#invitation', '/add-passkey/']);
  assert.equal(location(results[2]), '/add-passkey/');
  const winners = browsers.filter((_, index) => location(results[index]) === '/add-passkey/');
  const roles = await Promise.all(winners.map(async browser => (await (await browser('me')).json()).role));
  assert.deepEqual(roles.sort(), ['admin', 'user']);
});

test('invitations expire, replacement revokes the original and a member cannot escalate privileges', async (t) => {
  const { origin, env, db } = await fixture(t, 'invite-only');
  const admin = client(origin);
  const member = client(origin);
  const person = account();
  const first = account();
  await bootstrap(admin, env);
  await admin('register', first);
  const invite = async () => (await admin('invite', { email: person.email })).text();
  const old = await invite();
  assert.equal(location(await follow(member, old, origin)), '/register/');
  const expired = await invite();
  assert.equal((await member('registration')).status, 403);
  assert.equal(location(await member('register', person)), '/#invitation');
  assert.equal(location(await follow(member, old, origin)), '/#invitation');
  await follow(member, expired, origin);
  await db.$client`update invitation set "expiresAt" = now() - interval '1 minute'`;
  assert.equal((await member('registration')).status, 403);
  assert.equal(location(await member('register', person)), '/#invitation');
  assert.equal(location(await follow(member, expired, origin)), '/#invitation');
  const link = await invite();
  const preview = client(origin);
  const response = await follow(preview, link, origin);
  assert.equal(location(response), '/register/');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.match(response.headers.get('set-cookie'), /HttpOnly; SameSite=Lax; Path=\/; Max-Age=900/);
  assert.equal((await preview('registration')).status, 204);
  await follow(member, link, origin);
  const success = await member('register', person);
  assert.equal(location(success), '/add-passkey/');
  assert.match(success.headers.get('set-cookie'), /entrypact.invite=;.*Max-Age=0/);
  assert.equal((await preview('registration')).status, 403);
  assert.equal(location(await follow(preview, link, origin)), '/#invitation');
  assert.equal((await db.$client`select * from invitation`).length, 0);
  assert.equal((await member('role', { email: person.email, role: 'admin' })).status, 403);
  assert.equal(location(await admin('role', { email: first.email, role: 'user' })), '/admin/#invalid');
  assert.equal(location(await member('open?app=metrics')), '/denied/');
  assert.equal(location(await member('open?app=https://example.org')), '/denied/');
  assert.equal(location(await member('open?app=docs')), 'https://docs.example.org');
  assert.equal((await admin('forward-auth', null, { 'x-forwarded-host': 'metrics.example.org' })).status, 403);
  await member('logout', {});
  for (const path of ['me', 'keys', 'directory', 'members']) assert.equal((await member(path)).status, 401);
});

test('email discovery reports the next step only and never creates a session', async (t) => {
  const { origin } = await fixture(t, 'open');
  const person = account();
  const browser = client(origin);
  const enhanced = { 'x-requested-with': 'fetch' };
  const fields = { email: person.email.toUpperCase() };
  assert.equal((await browser('identify', fields, { origin: 'https://other.example' })).status, 403);
  assert.deepEqual(await (await browser('identify', fields, enhanced)).json(), { step: 'unknown' });
  assert.equal(location(await browser('identify', fields)), '/#unknown');
  assert.equal(location(await client(origin)('register', person)), '/add-passkey/');
  assert.deepEqual(await (await browser('identify', fields, enhanced)).json(), { step: 'password' });
  assert.equal(location(await browser('login', { password: person.password })), '/#expired');
  const result = await browser('identify', fields);
  assert.equal(location(result), '/password/');
  assert.match(result.headers.get('set-cookie'), /HttpOnly; SameSite=Lax; Path=\/; Max-Age=300/);
  assert.equal(location(await browser('login', { password: random() })), '/password/#invalid');
  assert.equal((await browser('me')).status, 401);
  const login = await browser('login', { password: person.password });
  assert.equal(location(login), '/account/');
  assert.match(login.headers.get('set-cookie'), /entrypact.email=;.*Max-Age=0/);
});

test('passkey discovery does not disclose account or enrollment state', async (t) => {
  const { origin } = await fixture(t, 'open');
  const browser = client(origin);
  const options = async () => {
    const response = await browser('passkey/generate-authenticate-options', {}, {
      'content-type': 'application/json',
      'x-requested-with': 'fetch',
    });
    assert.equal(response.status, 200);
    assert.ok(response.headers.getSetCookie().some(value => value.startsWith('entrypact.passkey=')));
    const data = await response.json();
    assert.equal(data.userVerification, 'required');
    assert.ok(data.challenge);
    assert.deepEqual(data.allowCredentials ?? [], []);
    return data.challenge;
  };
  assert.equal((await browser('passkey/generate-verify-options', {}, {
    'content-type': 'application/json',
    'x-requested-with': 'fetch',
  })).status, 403);
  const before = await options();
  await browser('register', account());
  assert.notEqual(await options(), before);
});

test('locale preferences are independent, same-origin and restricted to known pages', async (t) => {
  const { origin } = await fixture(t, 'invite-only');
  const browser = client(origin);
  const fields = { language: 'auto', region: 'IE', returnTo: '/verify/' };
  const settings = async () => (await (await browser('settings', undefined, { 'accept-language': 'ru-RU' })).json()).locale;
  assert.equal((await settings()).tag, 'ru-RU');
  assert.equal((await browser('locale', fields, { origin: 'https://other.example' })).status, 403);
  for (const invalid of [{ language: 'constructor' }, { region: 'XX' }, { returnTo: '//example.org' }]) {
    assert.equal((await browser('locale', { ...fields, ...invalid })).status, 400);
  }
  const response = await browser('locale', fields);
  assert.equal(location(response), '/verify/');
  assert.match(response.headers.get('set-cookie'), /entrypact\.locale=auto\.IE; Path=\/; Max-Age=31536000; HttpOnly; SameSite=Lax/);
  assert.equal((await settings()).tag, 'ru-IE');
  await browser('locale', { ...fields, reset: '1' });
  assert.equal((await settings()).tag, 'ru-RU');
});

test('browser actions enforce CSRF, content type, request limits and a private API surface', async (t) => {
  const { origin } = await fixture(t, 'open');
  const browser = client(origin);
  assert.equal((await browser('register', account(), { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await browser('register', account(), { origin: 'null' })).status, 403);
  assert.equal((await browser('login', account(), { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await browser('auth/sign-in/email', account())).status, 404);
  assert.equal((await browser('auth/token')).status, 404);
  assert.equal((await browser('passkey/generate-register-options', {}, { 'content-type': 'application/json', 'x-requested-with': 'fetch' })).ok, false);
  const settings = await browser('settings');
  assert.equal(settings.headers.get('cache-control'), 'no-store');
  assert.equal(settings.headers.get('x-content-type-options'), 'nosniff');
  assert.match(settings.headers.get('content-security-policy'), /form-action 'self'/);
  assert.deepEqual(await settings.json(), {
    registrationMode: 'open',
    signedIn: false,
    verifyPasskey: false,
    locale: { language: 'en', region: 'US', tag: 'en-US', catalog: 'en-US', selected: 'auto', country: 'auto' },
  });
});

test('the browser signal rotates before login, survives logout and grants no access', async (t) => {
  const { origin, env } = await fixture(t, 'open');
  const browser = client(origin);
  const security = browserSecurity(env.BETTER_AUTH_SECRET, origin);
  const cookie = response => response.headers.getSetCookie().find(value => value.startsWith('entrypact.security='));
  const first = cookie(await browser('settings'));
  assert.match(first, /HttpOnly; SameSite=Lax; Max-Age=7776000/);
  const initial = security.read(first);
  const frozen = client(origin);
  assert.equal((await frozen('me', undefined, { cookie: first.split(';')[0] })).status, 401);
  const values = new Set([first.split(';')[0]]);
  for (const [path, body] of [['settings'], ['register', account()], ['me'], ['logout', {}], ['settings']]) {
    const response = await browser(path, body);
    assert.ok(response.status < 400);
    const next = cookie(response);
    assert.equal(security.read(next).id, initial.id);
    assert.equal(security.read(next).issuedAt, initial.issuedAt);
    assert.ok(!(await response.text()).includes(initial.id));
    values.add(next.split(';')[0]);
  }
  assert.equal(values.size, 6);
  assert.equal((await browser('me')).status, 401);
  assert.equal(cookie(await browser('ready')), undefined);
  assert.equal(cookie(await browser('settings', undefined, { 'sec-fetch-site': 'cross-site' })), undefined);
  const replaced = cookie(await browser('settings', undefined, { cookie: 'entrypact.security=invalid' }));
  assert.notEqual(security.read(replaced).id, initial.id);
  const cleared = cookie(await browser('settings', undefined, { cookie: '' }));
  assert.notEqual(security.read(cleared).id, initial.id);
});

test('an anonymous browser keeps its request limit across IP changes', async (t) => {
  const { origin, env } = await fixture(t, 'open');
  const browser = client(origin);
  await browser('settings');
  for (let i = 1; i <= 31; i++) {
    const response = await browser('locale', { language: 'en', region: 'IE' }, {
      'x-entrypact-proxy': env.ENTRYPACT_PROXY_SECRET,
      'x-real-ip': '192.0.2.' + i,
    });
    assert.equal(response.status, i === 31 ? 429 : 303);
  }
});

test('the browser request limit is enforced after thirty attempts', async (t) => {
  const { origin } = await fixture(t, 'open');
  const browser = client(origin);
  for (let i = 0; i < 30; i++) assert.equal((await browser('invite', {})).status, 403);
  assert.equal((await browser('invite', {})).status, 429);
});

test('skipping clears signup setup and later enrollment requires the current password', async (t) => {
  const { origin, db } = await fixture(t, 'open');
  const browser = client(origin);
  const person = account();
  await browser('register', person);
  assert.equal((await browser('setup-key')).status, 200);
  assert.equal(location(await browser('finish', {})), '/account/');
  assert.equal((await browser('setup-key')).status, 403);
  assert.equal(location(await browser('setup', { onboarding: '1' })), '/security/#bad-setup');
  assert.equal(location(await browser('setup', person)), '/add-2fa/');
  await db.$client`update verification set "expiresAt" = now() where identifier like 'enroll:%'`;
  assert.equal((await browser('setup-qr')).status, 403);
  assert.equal((await browser('recovery-codes')).status, 403);
});

test('recovery codes are single use and disabling the factor requires the correct password', async (t) => {
  const { origin } = await fixture(t, 'open');
  const browser = client(origin);
  const person = account();
  await browser('register', person);
  const key = await (await browser('setup-key')).text();
  assert.match(key, /^[A-Z2-7]+$/);
  const qr = await browser('setup-qr');
  assert.equal(qr.headers.get('content-type'), 'image/svg+xml');
  assert.equal(qr.headers.get('cache-control'), 'no-store');
  assert.match(await qr.text(), /<svg/);
  const other = client(origin);
  await other('login', person);
  assert.equal((await other('setup-key')).status, 403);
  assert.equal((await other('verify', { code: totp(key) })).status, 403);
  assert.equal(location(await other('confirm', { code: totp(key) })), '/add-2fa/#invalid');
  assert.equal((await browser('recovery-codes')).status, 403);
  assert.equal(location(await browser('confirm', { code: await previousTotp(key) })), '/recovery/');
  assert.equal((await browser('setup-key')).status, 403);
  assert.equal((await other('recovery-codes')).status, 403);
  const codes = (await (await browser('recovery-codes')).text()).split('\n');
  assert.equal(codes.length, 10);
  assert.equal(location(await browser('finish', {})), '/account/');
  assert.equal((await browser('recovery-codes')).status, 403);
  const recovery = { code: codes[0], recovery: '1' };
  await browser('logout', {});
  await browser('login', person);
  assert.equal(location(await browser('verify', recovery)), '/account/');
  await browser('logout', {});
  await browser('login', person);
  assert.equal(location(await browser('verify', recovery)), '/verify-recovery/#invalid');
  assert.equal((await browser('me')).status, 401);
  assert.equal(location(await browser('verify', { code: codes[1], recovery: '1' })), '/account/');
  assert.equal(location(await browser('disable', { password: random() })), '/security/#invalid');
  assert.equal((await (await browser('me')).json()).twoFactor, true);
  assert.equal(location(await browser('disable', person)), '/security/#saved');
  assert.equal((await (await browser('me')).json()).twoFactor, false);
});

test('registration enforces every password rule before consuming an invitation or the first admin grant', async (t) => {
  const { origin, env } = await fixture(t, 'invite-only');
  const admin = client(origin);
  const first = account();
  await bootstrap(admin, env);
  for (const password of ['Short1!', 'NoNumberHere!', 'NoSymbols123', 'lowercaseonly1!', 'UPPERCASEONLY1!', 'Aa1!' + 'x'.repeat(125)]) {
    assert.equal(location(await admin('register', { ...first, password })), '/register/#signup-password-error');
    assert.equal((await admin('me')).status, 401);
  }
  assert.equal(location(await admin('register', first)), '/add-passkey/');
  assert.equal((await (await admin('me')).json()).role, 'admin');
  const member = client(origin);
  const person = account();
  const link = await (await admin('invite', person)).text();
  await follow(member, link, origin);
  assert.equal(location(await member('register', { ...person, password: 'OnlyLettersHere' })), '/register/#signup-password-error');
  assert.equal(location(await member('register', { ...person, password: 'Пример пароля 1!' })), '/add-passkey/');
});
