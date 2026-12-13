import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { URL } from 'node:url';
import { isOneOf } from '@common';

const config = new URL('../example/config/', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, config), 'utf8'));

test('example settings define the instance and a supported registration policy', () => {
  const { name, publicUrl, registrationMode = 'invite-only' } = read('settings.json');
  assert.ok(name && URL.canParse(publicUrl));
  assert.ok(isOneOf(['open', 'invite-only', 'disabled'], registrationMode));
});

const files = readdirSync(new URL('apps/', config)).filter(file => file.endsWith('.json'));

test('example apps use filename slugs and forward auth host arrays', () => {
  assert.ok(files.length > 0);
  for (const file of files) {
    const app = read(`apps/${file}`);
    assert.ok(app.name && file !== '.json', file);
    assert.ok(!Object.hasOwn(app, 'slug'), file);
    assert.equal(typeof app.oidc.enabled, 'boolean', file);
    assert.equal(typeof app.forwardAuth.enabled, 'boolean', file);
    assert.ok(!Object.hasOwn(app.forwardAuth, 'host'), file);
    const { enabled, hosts } = app.forwardAuth;
    if (enabled || hosts !== undefined) {
      assert.ok(Array.isArray(hosts), file);
      if (enabled) assert.ok(hosts.length > 0, file);
      for (const host of hosts) assert.ok(typeof host === 'string' && host.trim(), file);
    }
  }
});

test('the roles example grants application access without account assignments', () => {
  const slugs = new Set(files.map(file => file.slice(0, -'.json'.length)));
  const data = read('roles.json');
  assert.deepEqual(Object.keys(data), ['roles']);
  for (const role of ['admin', 'user']) assert.ok(Object.hasOwn(data.roles, role), role);
  for (const [role, grants] of Object.entries(data.roles)) {
    assert.deepEqual(Object.keys(grants), ['apps'], role);
    assert.ok(Array.isArray(grants.apps), role);
    for (const slug of grants.apps) assert.ok(slugs.has(slug), `Unknown app: ${slug}`);
  }
});
