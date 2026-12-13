import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import process from 'node:process';
import { clearTimeout, setTimeout } from 'node:timers';

const target = process.argv[2] ?? 'all';
const wants = name => target === 'all' || target === name;
const children = new Set();
const exits = [];
const compose = ['compose', '-f', 'compose.dev.yaml', '-p', `entrypact-dev-${process.pid}`];

// A failed child inside Node's watch mode would otherwise wait for a file change.
async function checkPort(port) {
  await new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(port, '127.0.0.1', () => probe.close(resolve));
  });
}

if (wants('frontend')) await checkPort(4321);
if (wants('backend')) await checkPort(4322);

function localPassword(file = '.db-password') {
  mkdirSync('storage', { recursive: true, mode: 0o700 });
  const path = `storage/${file}`;
  try {
    writeFileSync(path, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  return readFileSync(path, 'utf8').trim();
}

const password = wants('db') || wants('backend') || ['invite', 'db-clear'].includes(target) ? localPassword() : undefined;
const databaseUrl = `postgres://entrypact:${encodeURIComponent(password ?? '')}@127.0.0.1:54329/entrypact`;

if (target === 'db-clear') {
  try {
    await import('tsx/esm');
    const { clearDevelopmentDatabase } = await import('@backend/dev-database');
    // Only the fixed loopback database above. Never accept a URL from the shell.
    await clearDevelopmentDatabase(databaseUrl, { ...process.env, DOCS_OIDC_SECRET: localPassword('.docs-secret') });
    process.stdout.write('Development database cleared. Migrations applied and configured clients restored.\n');
    process.exit(0);
  }
  catch {
    process.stderr.write('Could not reset the local database. Check pnpm dev or pnpm dev:db, configuration and migrations.\n');
    process.exit(1);
  }
}

if (target === 'invite') {
  try {
    await import('tsx/esm');
    const { developmentInvitation } = await import('./dev-invite.mjs');
    const message = await developmentInvitation('http://127.0.0.1:4322', databaseUrl);
    process.stdout.write(message + '\n');
    process.exit(0);
  }
  catch {
    process.stderr.write('Could not issue a development invitation. Start pnpm dev and retry when the API and database are ready.\n');
    process.exit(1);
  }
}

const dbEnv = { ...process.env, ENTRYPACT_DEV_PASSWORD: password };

function start(command, args, options = {}) {
  const child = spawn(command, args, {
    stdio: ['ignore', 'inherit', 'inherit'],
    detached: process.platform !== 'win32',
    ...options,
  });
  children.add(child);
  child.once('error', error => process.stderr.write(`${error.message}\n`));
  exits.push(new Promise((resolve) => {
    child.once('close', (code) => {
      children.delete(child);
      resolve(code ?? 1);
    });
  }));
}

// Keep each watcher and its subprocesses in one signal group on POSIX.
function signalChildren(signal) {
  for (const child of children) {
    if (!child.pid) continue;
    try {
      if (process.platform === 'win32') {
        spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
      }
      else process.kill(-child.pid, signal);
    }
    catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  }
}

const interrupt = new Promise((resolve) => {
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => resolve(0));
  }
});

if (wants('db')) {
  start('docker', [...compose, 'up', '--abort-on-container-exit'], { env: dbEnv });
}
if (wants('backend')) {
  start(process.execPath, ['--watch', '--import', 'tsx', 'packages/backend/src/server.ts'], {
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: '4322',
      ENTRYPACT_DEV_ORIGIN: 'http://localhost:4321',
      ENTRYPACT_PROXY_SECRET: localPassword('.proxy-secret'),
      BETTER_AUTH_SECRET: localPassword('.auth-secret'),
      DOCS_OIDC_SECRET: localPassword('.docs-secret'),
      DATABASE_URL: databaseUrl,
    },
  });
}
if (wants('frontend')) {
  // Astro can otherwise detach automatically when launched by a coding agent.
  start(process.execPath, ['node_modules/astro/bin/astro.mjs', 'dev', '--ignore-lock'], { cwd: 'packages/frontend' });
}

process.exitCode = await Promise.race([interrupt, ...exits]);
signalChildren('SIGTERM');
const force = setTimeout(() => signalChildren('SIGKILL'), 12000);
await Promise.all(exits);
clearTimeout(force);

if (wants('db')) {
  const result = spawnSync('docker', [...compose, 'down', '--timeout', '10'], {
    env: dbEnv,
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    process.stderr.write(`Cleanup failed. Check Docker project entrypact-dev-${process.pid}.\n`);
    process.exitCode = 1;
  }
}
