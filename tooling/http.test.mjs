import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createHandler } from '@backend/http';

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return (path, options) => globalThis.fetch(`http://127.0.0.1:${server.address().port}${path}`, options);
}

test('one listener serves static files and reserves the API namespace for the backend', async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), 'entrypact-http-'));
  const english = join(dir.path, 'translations', 'en-US');
  mkdirSync(english, { recursive: true });
  writeFileSync(join(english, 'index.html'), '<h1>EntryPact</h1>');
  writeFileSync(join(dir.path, 'apiary.css'), 'body {}');
  mkdirSync(join(dir.path, 'sky'));
  writeFileSync(join(dir.path, 'sky', 'summer.webp'), 'fixture');
  mkdirSync(join(dir.path, 'api'));
  writeFileSync(join(dir.path, 'api', 'missing.html'), 'unreachable');

  await using server = createServer(createHandler(async () => {}, dir.path));
  const request = await listen(server);
  assert.equal(await (await request('/')).text(), '<h1>EntryPact</h1>');
  assert.equal((await request('/')).headers.get('cache-control'), 'private, no-store');
  assert.equal((await request('/sky/summer.webp')).headers.get('cache-control'), 'public, max-age=86400');
  const asset = await request('/apiary.css?v=1', { method: 'HEAD' });
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-type'), /text\/css/);
  assert.equal((await request('/', { method: 'POST' })).status, 405);
  assert.equal((await request('/backend/server.mjs')).status, 404);
  assert.deepEqual(await (await request('/api?q=1')).json(), { service: 'EntryPact' });
  assert.equal((await request('/api/ready?probe')).status, 204);
  const missing = await request('/api/missing');
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: 'Not found' });
});

test('the API can run separately and hides database errors', async () => {
  await using server = createServer(createHandler(async () => {
    throw new Error('Database connection details');
  }));
  const request = await listen(server);
  assert.equal((await request('/')).status, 404);
  const response = await request('/api/ready');
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(await response.text(), '');
});
