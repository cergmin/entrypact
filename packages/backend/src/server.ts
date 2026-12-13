import { createServer } from 'node:http';
import process from 'node:process';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { browserSecurity } from '@backend/browser-security';
import { createApi } from '@backend/api';
import { syncClients } from '@backend/auth';
import { loadConfig } from '@backend/config';
import { connectDatabase } from '@backend/database';
import { createHandler } from '@backend/http';

const { DATABASE_URL, HOST = '127.0.0.1', PORT = '3000', STATIC_DIR } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL is required');

const db = connectDatabase(DATABASE_URL);
const config = loadConfig(process.env.ENTRYPACT_CONFIG_DIR ?? 'example/config', process.env);
if (process.env.NODE_ENV !== 'production' && process.env.ENTRYPACT_DEV_ORIGIN) config.publicUrl = process.env.ENTRYPACT_DEV_ORIGIN;
const api = createApi(db, config, process.env);
const protection = browserSecurity(process.env.BETTER_AUTH_SECRET!, config.publicUrl);
let startup: Promise<void> | undefined;

async function initialize() {
  const migrationsFolder = process.env.ENTRYPACT_MIGRATIONS ?? 'packages/backend/drizzle';
  await migrate(db, { migrationsFolder });
  await syncClients(db, config, process.env);
}

function ready() {
  startup ??= initialize().catch((error) => {
    startup = undefined;
    process.stderr.write(`Database initialization failed (${error.cause?.code ?? error.code ?? 'migration'}).\n`);
    throw error;
  });
  return startup;
}

const server = createServer(createHandler(async () => {
  await ready();
  await db.execute(sql`select 1`);
}, STATIC_DIR, async (request, path, browserId) => {
  await ready();
  return api(request, path, browserId);
}, config.registrationMode === 'open', protection));

server.listen(Number(PORT), HOST, () => {
  process.stdout.write(`EntryPact listening on http://${HOST}:${PORT}\n`);
});

function shutdown() {
  server.close(() => db.$client.end({ timeout: 3 }));
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
