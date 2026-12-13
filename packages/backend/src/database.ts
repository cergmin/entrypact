import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

export function connectDatabase(url: string) {
  const client = postgres(url, { connect_timeout: 3, idle_timeout: 20 });
  return drizzle(client);
}
