/**
 * Delete recordings past their retention date. Run it daily, e.g. from cron:
 *
 *   pnpm audio:purge
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createDatabase, requireDatabaseUrl } from '@workspace/db';
import { purgeExpiredAudio } from '../retention';
import { audioStorageFromEnv } from '../storage';

const rootEnv = fileURLToPath(new URL('../../../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const { db, close } = createDatabase(requireDatabaseUrl());
try {
  const removed = await purgeExpiredAudio(db, audioStorageFromEnv(process.env));
  console.log(`Deleted ${removed} expired recording(s).`);
} finally {
  await close();
}
