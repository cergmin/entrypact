import { createServer } from 'node:http';
import process from 'node:process';
import { sql } from 'drizzle-orm';
import { connectDatabase } from '@backend/database';
import { createHandler } from '@backend/http';

const { DATABASE_URL, HOST = '127.0.0.1', PORT = '3000', STATIC_DIR } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL is required');

const db = connectDatabase(DATABASE_URL);
const server = createServer(createHandler(() => db.execute(sql`select 1`), STATIC_DIR));

server.listen(Number(PORT), HOST, () => {
  process.stdout.write(`EntryPact listening on http://${HOST}:${PORT}\n`);
});

function shutdown() {
  server.close(() => db.$client.end({ timeout: 3 }));
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
