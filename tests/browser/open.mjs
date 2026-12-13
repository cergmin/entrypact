import { cpSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { URL } from 'node:url';

// Use a separate database in the disposable test cluster for public registration.
const db = new URL(process.env.DATABASE_URL);
const port = process.env.PORT;
db.pathname = port === '4324' ? '/security_tests' : '/postgres';
process.env.DATABASE_URL = db.href;
const config = mkdtempSync(join(tmpdir(), 'open-'));
cpSync('example/config', config, { recursive: true });
writeFileSync(join(config, 'settings.json'), JSON.stringify({
  name: 'Public registration',
  publicUrl: 'http://localhost:' + port,
  registrationMode: 'open',
}));
process.env.ENTRYPACT_CONFIG_DIR = config;
delete process.env.ENTRYPACT_DEV_ORIGIN;
await import('../../dist/backend/server.mjs');
