import { createDatabase, requireDatabaseUrl } from '../client';
import { runMigrations } from '../migrate';
import { dropEverything, seedAll } from '../seed';
import { loadRootEnv } from './env';

loadRootEnv();
const url = requireDatabaseUrl();
const host = new URL(url).hostname;
if (
  process.env.NODE_ENV === 'production' ||
  !['localhost', '127.0.0.1', 'postgres'].includes(host)
) {
  console.error(`Refusing to reset a database on "${host}". Reset is for local development only.`);
  process.exit(1);
}

const handle = createDatabase(url, { max: 1, applicationName: 'reset' });
try {
  await dropEverything(handle.db);
} finally {
  await handle.close();
}
await runMigrations(url);
const seedHandle = createDatabase(url, { max: 1, applicationName: 'seed' });
try {
  await seedAll(seedHandle.db);
} finally {
  await seedHandle.close();
}
console.log('Local database reset, migrated and seeded.');
