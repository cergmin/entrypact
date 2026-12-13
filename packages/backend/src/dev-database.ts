import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { syncClients } from '@backend/auth';
import { loadConfig } from '@backend/config';
import { connectDatabase } from '@backend/database';

export async function clearDevelopmentDatabase(databaseUrl: string, env: NodeJS.ProcessEnv) {
  const config = loadConfig(env.ENTRYPACT_CONFIG_DIR ?? 'example/config', env);
  const db = connectDatabase(databaseUrl);
  try {
    await db.transaction(async (tx) => {
      // Rebuild both schemas atomically. A failed migration leaves the old data intact.
      await tx.execute(sql`set local client_min_messages = warning`);
      await tx.execute(sql`set local lock_timeout = '5s'`);
      await tx.execute(sql`drop schema if exists drizzle cascade`);
      await tx.execute(sql`drop schema if exists public cascade`);
      await tx.execute(sql`create schema public authorization pg_database_owner`);
      await migrate(tx, { migrationsFolder: 'packages/backend/drizzle' });
      await syncClients(tx, config, env);
    });
  }
  finally {
    await db.$client.end();
  }
}
