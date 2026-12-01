import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export type Schema = typeof schema;
export type Database = PostgresJsDatabase<Schema>;

/** Column names are snake_case in Postgres and camelCase in TypeScript. */
export const CASING = 'snake_case' as const;

export interface DatabaseHandle {
  readonly db: Database;
  readonly sql: postgres.Sql;
  close(): Promise<void>;
}

export function createDatabase(
  url: string,
  options: { max?: number; applicationName?: string } = {},
): DatabaseHandle {
  const client = postgres(url, {
    max: options.max ?? 10,
    connection: { application_name: options.applicationName ?? 'poetry-platform' },
    // Keep server notices (e.g. "extension already exists") out of the logs.
    onnotice: () => {},
  });
  const db = drizzle(client, { schema, casing: CASING });
  return { db, sql: client, close: () => client.end({ timeout: 5 }) };
}

/** Read DATABASE_URL or fail with a message that says how to fix it. */
export function requireDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const url = env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set. Copy .env.example to .env and run `pnpm db:up` to start Postgres.',
    );
  }
  return url;
}
