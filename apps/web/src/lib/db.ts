import 'server-only';
import { createDatabase, type DatabaseHandle } from '@workspace/db';
import { serverEnv } from './env';

// Reuse one pool across hot reloads in development.
const globalForDb = globalThis as unknown as { __db?: DatabaseHandle };

export function getDb() {
  if (!globalForDb.__db) {
    globalForDb.__db = createDatabase(serverEnv().DATABASE_URL, { applicationName: 'web' });
  }
  return globalForDb.__db.db;
}
