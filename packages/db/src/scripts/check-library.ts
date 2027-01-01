import { createDatabase, requireDatabaseUrl } from '../client';
import { getLibrary } from '../library';
import { compareLibrary } from '../library-check';
import { loadRootEnv } from './env';

/**
 * Compare the library files with the database DATABASE_URL points at. Reads only, and exits with
 * an error when they differ. Run it before releasing a change to seed/corpus.
 *
 *   pnpm --filter @workspace/db check:library
 */
loadRootEnv();
const library = getLibrary();
const handle = createDatabase(requireDatabaseUrl(), { max: 1, applicationName: 'check-library' });
try {
  const { differences, withdrawn } = await compareLibrary(handle.db, library);
  if (withdrawn.length > 0) {
    console.log(
      `Hidden in the database, so hidden on the site (take them out of seed/corpus to make it ` +
        `permanent): ${withdrawn.join(', ')}`,
    );
  }
  if (differences.length > 0) {
    console.error(
      `The files and the database differ in ${differences.length} place(s):\n  - ` +
        `${differences.join('\n  - ')}\nSee «Changing the library» in docs/architecture.md.`,
    );
    process.exitCode = 1;
  } else {
    console.log(
      `The files match the database: ${library.poets.length} poets, ${library.poems.length} poems.`,
    );
  }
} finally {
  await handle.close();
}
