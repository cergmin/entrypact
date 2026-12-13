import assert from 'node:assert/strict';
import { cpSync, mkdtempDisposableSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from '@jest/globals';
import { loadConfig } from '@backend/config';

const env = { DOCS_OIDC_SECRET: 'x'.repeat(32) };

test('the loader derives slugs, defaults to invitations and preserves built-in roles', () => {
  using fixture = mkdtempDisposableSync(join(tmpdir(), 'entrypact-config-'));
  cpSync('example/config', fixture.path, { recursive: true });
  writeFileSync(join(fixture.path, 'settings.json'), JSON.stringify({ name: 'Test', publicUrl: 'https://auth.example.org' }));
  writeFileSync(join(fixture.path, 'roles.json'), JSON.stringify({ roles: { dev: { apps: ['metrics'] } } }));
  const config = loadConfig(fixture.path, env);
  assert.equal(config.registrationMode, 'invite-only');
  assert.deepEqual(config.roles.get('admin'), []);
  assert.deepEqual(config.roles.get('user'), []);
  assert.deepEqual(config.roles.get('dev'), ['metrics']);
  assert.equal(config.clients.get('docs'), 'docs');
  assert.equal(config.hosts.get('monitoring.example.org'), 'metrics');
  assert.equal(config.hosts.get('metrics.example.org'), 'metrics');
  assert.throws(() => loadConfig(fixture.path, {}), /clientSecretEnv/);
});

test('OIDC signing defaults to ES256 and rejects unsupported algorithms', () => {
  using fixture = mkdtempDisposableSync(join(tmpdir(), 'entrypact-config-'));
  cpSync('example/config', fixture.path, { recursive: true });
  const app = {
    name: 'Portal',
    url: 'https://portal.example.org',
    forwardAuth: { enabled: false },
    oidc: { enabled: true, clientId: 'portal', clientSecretEnv: 'DOCS_OIDC_SECRET', redirectUris: ['https://portal.example.org/callback'] },
  };
  const path = join(fixture.path, 'apps/portal.json');
  writeFileSync(path, JSON.stringify(app));
  assert.equal(loadConfig(fixture.path, env).apps.find(item => item.slug === 'portal').oidc.signingAlgorithm, 'ES256');
  for (const signingAlgorithm of ['none', 'RS256', 'HS256']) {
    writeFileSync(path, JSON.stringify({ ...app, oidc: { ...app.oidc, signingAlgorithm } }));
    assert.throws(() => loadConfig(fixture.path, env), /portal.json/);
  }
});

test('the loader rejects invalid configuration before serving requests', () => {
  const app = { name: 'App', url: 'https://app.example.org', oidc: { enabled: false } };
  for (const [file, invalid] of [
    ['settings.json', { name: 'Test', publicUrl: 'https://auth.example.org', registrationMode: null }],
    ['settings.json', { name: 'Test', publicUrl: 'http://auth.example.org' }],
    ['settings.json', { name: 'Test', publicUrl: 'https://auth.example.org', cookieDomain: 'other.example.org' }],
    ['settings.json', { name: 'Test', publicUrl: 'https://auth.example.org/path' }],
    ['settings.json', { name: 'Test', publicUrl: 'https://user@example.org' }],
    ['roles.json', { roles: {}, users: {} }],
    ['roles.json', { roles: { admin: { apps: [], users: ['someone'] } } }],
    ['roles.json', { roles: { admin: { apps: ['missing'] } } }],
    ['apps/app.json', { ...app, forwardAuth: { enabled: false }, slug: 'app' }],
    ['apps/app.json', { ...app, forwardAuth: { enabled: true, hosts: [] } }],
    ['apps/app.json', { ...app, forwardAuth: { enabled: true, hosts: ['metrics.example.org'] } }],
    ['apps/app.json', { ...app, forwardAuth: { enabled: true, hosts: ['https://app.example.org'] } }],
  ]) {
    using fixture = mkdtempDisposableSync(join(tmpdir(), 'entrypact-config-'));
    cpSync('example/config', fixture.path, { recursive: true });
    writeFileSync(join(fixture.path, file), JSON.stringify(invalid));
    assert.throws(() => loadConfig(fixture.path, env), file);
  }
});
