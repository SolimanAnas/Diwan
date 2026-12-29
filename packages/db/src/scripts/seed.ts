import { createDatabase, requireDatabaseUrl } from '../client';
import { seedAll } from '../seed';
import { loadRootEnv } from './env';
import { refreshPublishedLibrary } from './refresh-library';

loadRootEnv();
const handle = createDatabase(requireDatabaseUrl(), { max: 1, applicationName: 'seed' });
try {
  const summary = await seedAll(handle.db);
  console.log(
    `Seeded reference data and corpus: ${summary.sources} sources, ${summary.poets} poets, ` +
      `${summary.poems} poems, ${summary.verses} verses.`,
  );
  await refreshPublishedLibrary();
} finally {
  await handle.close();
}
