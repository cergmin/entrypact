import type { IncomingMessage } from 'node:http';
import { isIP } from 'node:net';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { localeCookie, resolveLocale, validPreferences } from '@common/locale';
import { messages } from '@common/messages/index';
import { pagePath, pages } from '@common/entry-page';
import { createAuth, register, RegistrationError, validInvitation, type Database } from '@backend/auth';
import { enrollment, issuedSession } from '@backend/enrollment';
import { issueInvitation } from '@backend/invitations';
import { matches } from '@backend/secrets';
import type { Config } from '@backend/config';
import { membership, oauthAccessToken, passkey, session, user } from '@backend/schema';

const text = (value: string, status = 200) => new Response(value, { status });
const failure = (status: number) => Response.json({ error: status === 401 ? 'Sign in required' : 'Request denied' }, { status });
const emailAddress = z.email().max(254);
const providerPaths = new Set([
  '/api/auth/.well-known/openid-configuration',
  '/api/auth/.well-known/oauth-authorization-server',
  '/api/auth/jwks',
  '/api/auth/oauth2/authorize',
  '/api/auth/oauth2/token',
  '/api/auth/oauth2/userinfo',
  '/api/auth/oauth2/introspect',
  '/api/auth/oauth2/revoke',
]);

async function readBody(request: IncomingMessage) {
  const buffers: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 65536) throw new Error('Request too large');
    buffers.push(chunk);
  }
  return Buffer.concat(buffers).toString('utf8');
}

function limiter() {
  const attempts = new Map<string, number>();
  let until = 0;
  return (key: string) => {
    if (Date.now() >= until) {
      attempts.clear();
      until = Date.now() + 60000;
    }
    const count = (attempts.get(key) ?? 0) + 1;
    attempts.set(key, count);
    return count > 30;
  };
}

export function createApi(db: Database, config: Config, env: NodeJS.ProcessEnv) {
  if (config.hosts.size && env.ENTRYPACT_PROXY_SECRET && env.ENTRYPACT_PROXY_SECRET.length < 32) throw new Error('ENTRYPACT_PROXY_SECRET must contain at least 32 characters');
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) throw new Error('Set BETTER_AUTH_SECRET to a random secret of at least 32 characters');
  const auth = createAuth(db, config, env.BETTER_AUTH_SECRET);
  const factor = enrollment(db, config, env.BETTER_AUTH_SECRET, auth);
  const limited = limiter();
  const origin = config.publicUrl;
  const callback = '/api/auth/oauth2/authorize';
  const cookie = (value: string, age: number) => `entrypact.flow=${value}; Max-Age=${age}; HttpOnly; SameSite=Lax; Path=/${origin.startsWith('https:') ? '; Secure' : ''}`;

  const secure = origin.startsWith('https:');
  const prefix = secure ? '__Host-entrypact.' : 'entrypact.';
  const temporaryCookie = (name: string, value: string, age = 0) => `${prefix}${name}=${Buffer.from(value).toString('base64url')}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${value ? age : 0}${secure ? '; Secure' : ''}`;

  return async (request: IncomingMessage, path: string, browserId?: string): Promise<Response | null> => {
    const { method, headers: source } = request;
    const url = new URL(origin + request.url);
    const locale = resolveLocale(source);
    const copy = messages[locale.catalog];
    const headers = new Headers();
    const trusted = matches(String(source['x-entrypact-proxy'] ?? ''), env.ENTRYPACT_PROXY_SECRET);
    const real = source['x-real-ip'];
    const client = trusted && typeof real === 'string' && isIP(real) ? real : request.socket.remoteAddress;
    if (client) headers.set('x-entrypact-client', client);
    for (const key of ['cookie', 'origin', 'user-agent', 'authorization', 'content-type', 'accept']) {
      const value = source[key];
      if (typeof value === 'string') headers.set(key, value);
    }
    const enhanced = source['x-requested-with'] === 'fetch';
    function redirect(location: string, cookies?: Headers) {
      const result = enhanced ? Response.json({ location }) : new Response(null, { status: 303, headers: { location } });
      for (const value of cookies?.getSetCookie() ?? []) result.headers.append('set-cookie', value);
      return result;
    }

    function complete(cookies: Headers) {
      const flow = source.cookie?.match(/(?:^|; *)entrypact\.flow=([a-zA-Z0-9_-]{1,3500})(?:;|$)/)?.[1];
      if (!flow) return redirect('/account/', cookies);
      const query = new URLSearchParams(Buffer.from(flow, 'base64url').toString());
      const result = redirect(`${callback}?${query}`, cookies);
      result.headers.append('set-cookie', cookie('', 0));
      return result;
    }

    function readTemporaryCookie(name: string) {
      const key = prefix + name + '=';
      const pair = source.cookie?.split(/; */).find(item => item.startsWith(key));
      return pair ? Buffer.from(pair.slice(key.length), 'base64url').toString() : '';
    }

    if (method === 'GET' && path === '/api/join') {
      const tokens = url.searchParams.getAll('token');
      const token = tokens.length === 1 ? tokens[0] : undefined;
      const valid = config.registrationMode === 'invite-only' && token && token.length <= 512
        && await validInvitation(db, env, token);
      return new Response(null, {
        status: 303,
        headers: {
          'Location': valid ? '/register/' : '/#invitation',
          'Referrer-Policy': 'no-referrer',
          'Set-Cookie': temporaryCookie('invite', valid ? token : '', 900),
        },
      });
    }
    if ((method === 'GET' || method === 'HEAD') && path === '/api/registration') {
      const allowed = config.registrationMode === 'open' || (config.registrationMode === 'invite-only'
        && await validInvitation(db, env, readTemporaryCookie('invite')));
      return new Response(null, { status: allowed ? 204 : 403 });
    }
    if (method === 'GET' && path === '/api/settings') {
      const signedIn = !!source.cookie && !!await auth.api.getSession({ headers });
      const verifyPasskey = !signedIn && !!source.cookie && (await auth.api.pendingPasskeys({ headers })).length > 0;
      return Response.json({ registrationMode: config.registrationMode, signedIn, locale, verifyPasskey });
    }
    if (method === 'GET' && path === '/api/forward-auth' && !trusted) return failure(403);

    const identity = async () => {
      const current = await auth.api.getSession({ headers });
      if (!current) return null;
      const [row] = await db.select().from(membership).where(eq(membership.userId, current.user.id));
      if (!row) return null;
      const grants = config.roles.get(row.role) ?? [];
      const apps = config.apps.filter(app => grants.includes(app.slug)).map(({ slug, name, url }) => ({ slug, name, url }));
      return { user: current.user, role: row.role, apps };
    };

    if (providerPaths.has(path)) {
      if (path === callback) {
        const q = url.searchParams;
        const app = config.apps.find(a => a.oidc.enabled && a.oidc.clientId === q.get('client_id'));
        if (method !== 'GET' || !app?.oidc.enabled || !app.oidc.redirectUris.includes(q.get('redirect_uri') ?? '')
          || q.get('response_type') !== 'code' || !q.get('scope')?.split(' ').includes('openid')
          || !q.get('nonce') || !q.get('state')
          || q.get('code_challenge_method') !== 'S256' || !/^[\w-]{43}$/.test(q.get('code_challenge') ?? '')
          || [...q.keys()].some(key => q.getAll(key).length !== 1)
          || ['request', 'request_uri', 'prompt', 'max_age'].some(key => q.has(key))) return failure(400);
        const account = await identity();
        if (!account) {
          const flow = Buffer.from(q.toString()).toString('base64url');
          if (flow.length > 3500) return failure(400);
          const result = redirect('/');
          result.headers.append('set-cookie', cookie(flow, 300));
          return result;
        }
        if (!account.apps.some(a => a.slug === app.slug)) return redirect('/denied/');
      }
      const body = method === 'POST' ? await readBody(request) : undefined;
      return auth.handler(new Request(url, { method: method ?? 'GET', headers, body: body ?? null }));
    }

    if (method === 'GET' && ['/api/setup-key', '/api/setup-qr', '/api/recovery-codes'].includes(path)) {
      return await factor.read(headers, path) ?? failure(403);
    }
    if (method === 'GET') {
      if (!['/api/me', '/api/keys', '/api/directory', '/api/open', '/api/forward-auth', '/api/members'].includes(path)) return null;
      const account = await identity();
      if (!account) return path === '/api/open' ? redirect('/#expired') : failure(401);
      const { user: profile, role, apps } = account;
      if (path === '/api/me') {
        return Response.json({
          name: profile.name,
          email: profile.email,
          twoFactor: !!profile.twoFactorEnabled,
          role,
          apps,
          roles: role === 'admin' ? [...config.roles.keys()] : [],
        });
      }
      if (path === '/api/keys') {
        return Response.json(await db.select({ id: passkey.id, createdAt: passkey.createdAt, name: passkey.name })
          .from(passkey).where(eq(passkey.userId, profile.id)).orderBy(passkey.createdAt));
      }
      if (path === '/api/members') {
        if (role !== 'admin') return failure(403);
        const list = await db.select({ email: user.email, role: membership.role }).from(user)
          .innerJoin(membership, eq(membership.userId, user.id)).orderBy(user.email);
        return enhanced ? Response.json(list) : text(list.map(row => `${row.email} — ${row.role}`).join('\n'));
      }
      if (path === '/api/directory') {
        return text([`${profile.email} (${role})`, ...apps.map(app => `${app.slug} — ${app.name}`)].join('\n'));
      }
      if (path === '/api/open') {
        const match = apps.find(a => a.slug === url.searchParams.get('app'));
        return match ? redirect(match.url) : redirect('/denied/');
      }
      const host = String(source['x-forwarded-host'] ?? '').toLowerCase();
      const slug = config.hosts.get(host);
      if (!slug || !apps.some(a => a.slug === slug)) return failure(403);
      return new Response(null, {
        status: 204,
        headers: { 'X-EntryPact-User': profile.id, 'X-EntryPact-Email': profile.email, 'X-EntryPact-Role': role },
      });
    }

    if (method !== 'POST') return null;
    if (source.origin !== origin || (source['sec-fetch-site'] && source['sec-fetch-site'] !== 'same-origin')) return failure(403);
    if (limited(client ?? 'unknown') || (browserId && limited('browser:' + browserId))) return failure(429);
    const body = await readBody(request);
    if (path.startsWith('/api/passkey/')) {
      const verifying = path === '/api/passkey/generate-verify-options';
      const action = verifying ? 'generate-authenticate-options' : path.slice('/api/passkey/'.length);
      const options = ['generate-register-options', 'generate-authenticate-options'].includes(action);
      if (!options && !['verify-registration', 'verify-authentication'].includes(action)) return null;
      if (!enhanced || source['content-type'] !== 'application/json') return failure(400);
      // Restrict the chooser only after a valid password challenge.
      const keys = verifying ? await auth.api.pendingPasskeys({ headers }) : null;
      if (keys && !keys.length) return failure(403);
      if (action === 'generate-authenticate-options') headers.delete('cookie');
      headers.set('content-type', 'application/json');
      const response = await auth.handler(new Request(`${origin}/api/auth/passkey/${action}`, {
        headers,
        method: options ? 'GET' : 'POST',
        body: options ? null : body,
      }));
      if (!response.ok) return failure(400);
      if (keys) {
        const challenge = await response.json() as object;
        return Response.json({ ...challenge, allowCredentials: keys.map(({ id }) => ({ id, type: 'public-key' })) }, { headers: response.headers });
      }
      if (options) return response;
      if (action === 'verify-registration') return redirect('/security/#added', response.headers);
      return complete(response.headers);
    }
    if (source['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') return failure(415);
    const form = new URLSearchParams(body);
    const email = (form.get('email') ?? '').trim().toLowerCase();
    const password = form.get('password') ?? '';
    const code = (form.get('code') ?? '').trim();
    const name = (form.get('name') ?? '').trim();
    headers.set('content-type', 'application/json');

    if (path === '/api/locale') {
      const language = form.get('language') === 'keep' ? locale.selected : form.get('language') ?? '';
      const region = form.get('region') === 'keep' ? locale.country : form.get('region') ?? '';
      const destination = form.get('returnTo') ?? '/';
      if (!validPreferences(language, region) || !pages.some(page => page !== 'open' && pagePath(page) === destination)) return failure(400);
      const reset = form.has('reset') || (language === 'auto' && region === 'auto');
      const result = redirect(destination);
      result.headers.append('set-cookie', `${localeCookie}=${reset ? '' : language + '.' + region}; Path=/; Max-Age=${reset ? 0 : 31536000}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`);
      return result;
    }

    // The native login form can receive a saved password before scripts run.
    if (path === '/api/identify' || (path === '/api/login' && !enhanced && form.has('email') && !password)) {
      const [existing] = emailAddress.safeParse(email).success
        ? await db.select({ id: user.id }).from(user).where(eq(user.email, email))
        : [];
      if (enhanced) return Response.json({ step: existing ? 'password' : 'unknown' });
      const result = redirect(existing ? '/password/' : '/#unknown');
      result.headers.append('set-cookie', temporaryCookie('email', existing ? email : '', 300));
      return result;
    }

    if (path === '/api/register') {
      if (!emailAddress.safeParse(email).success) return redirect('/register/#invalid-email');
      if (!name || name.length > 100) return redirect('/register/#invalid-name');
      try {
        const cookies = await register(db, config, env, headers, { email, password, code: readTemporaryCookie('invite'), name });
        // Reuse the password only within this request, with the freshly issued session.
        // A failed optional setup must never report a committed signup as failed.
        await factor.start(issuedSession(cookies), password, true).catch(() => false);
        const result = redirect('/add-passkey/', cookies);
        result.headers.append('set-cookie', temporaryCookie('invite', ''));
        return result;
      }
      catch (error) {
        if (!(error instanceof RegistrationError)) return redirect('/register/#invalid');
        if (error.reason === 'invitation' || error.reason === 'disabled') return redirect('/#' + error.reason);
        return redirect('/register/#signup-' + error.reason + '-error');
      }
    }

    if (path === '/api/finish') {
      const stage = await factor.finish(headers);
      if (!stage) return redirect('/#expired');
      if (stage.startsWith('security')) return redirect(stage === 'security' ? '/security/#saved' : '/security/');
      return complete(new Headers());
    }

    if (path === '/api/invite' || path === '/api/role') {
      const admin = await identity();
      if (admin?.role !== 'admin') return failure(403);
      if (!emailAddress.safeParse(email).success) return failure(400);
      if (path === '/api/invite') {
        if (config.registrationMode !== 'invite-only') return text(copy.inviteOnly, 409);
        return text(await issueInvitation(db, origin, email));
      }
      const role = form.get('role') ?? '';
      const [member] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
      if (!config.roles.has(role) || !member || member.id === admin.user.id) return redirect('/admin/#invalid');
      const updated = await db.transaction(async (tx) => {
        // Serialize role changes and recheck the caller to prevent two admins removing each other.
        const admins = await tx.select().from(membership).where(eq(membership.role, 'admin')).orderBy(membership.userId).for('update');
        if (!admins.some(row => row.userId === admin.user.id)) return false;
        await tx.update(membership).set({ role }).where(eq(membership.userId, member.id));
        await tx.delete(session).where(eq(session.userId, member.id));
        await tx.delete(oauthAccessToken).where(eq(oauthAccessToken.userId, member.id));
        return true;
      });
      return updated ? redirect('/admin/#saved') : failure(403);
    }

    // The no-script form carries its email in a short-lived cookie. Treat it as untrusted input.
    const passwordStep = path === '/api/login' && !form.has('email');
    const loginEmail = passwordStep ? readTemporaryCookie('email') : email;
    if (passwordStep && !emailAddress.safeParse(loginEmail).success) return redirect('/#expired');
    if (path === '/api/setup') {
      return redirect(await factor.start(headers, password, false) ? '/add-2fa/' : '/security/#bad-setup');
    }
    if (path === '/api/confirm') {
      const cookies = await factor.confirm(headers, code);
      return cookies ? redirect('/recovery/', cookies) : redirect('/add-2fa/#invalid');
    }
    // Sign-in verification must never be an alternative enrollment endpoint.
    if (path === '/api/verify' && await auth.api.getSession({ headers })) return failure(403);
    const actions = new Map<string, [string, object, string]>([
      ['/api/remove-key', ['passkey/delete-passkey', { id: form.get('id') }, '/security/#invalid']],
      ['/api/login', ['sign-in/email', { email: loginEmail, password }, passwordStep ? '/password/#invalid' : '/#invalid']],
      ['/api/logout', ['sign-out', {}, '/#expired']],
      ['/api/verify', [form.has('recovery') ? 'two-factor/verify-backup-code' : 'two-factor/verify-totp', { code }, form.has('recovery') ? '/verify-recovery/#invalid' : '/verify/#invalid']],
      ['/api/disable', ['two-factor/disable', { password }, '/security/#invalid']],
    ]);
    const action = actions.get(path);
    if (!action) return null;
    const [endpoint, fields, retry] = action;
    const response = await auth.handler(new Request(`${origin}/api/auth/${endpoint}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(fields),
    }));
    if (!response.ok) return redirect(retry, response.headers);
    const info = await response.json() as { twoFactorRedirect?: boolean };
    if (path === '/api/login' && readTemporaryCookie('email')) response.headers.append('set-cookie', temporaryCookie('email', ''));
    if (path === '/api/remove-key') return redirect('/security/#removed', response.headers);
    if (path === '/api/logout') return redirect('/', response.headers);
    if (path === '/api/disable') return redirect('/security/#saved', response.headers);
    return info.twoFactorRedirect ? redirect('/verify/', response.headers) : complete(response.headers);
  };
}
