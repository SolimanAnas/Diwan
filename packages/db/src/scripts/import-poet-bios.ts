import { createDatabase, requireDatabaseUrl } from '../client';
import { importPoetBios } from '../poet-bios';
import { loadPoetBios } from '../seed';
import { loadRootEnv } from './env';

/**
 * Write seed/poet-bios.json onto the poets of whichever database DATABASE_URL points at,
 * without re-running the whole seed.
 *
 *   tsx src/scripts/import-poet-bios.ts [--dry-run]
 */
const dryRun = process.argv.includes('--dry-run');
loadRootEnv();
const file = loadPoetBios();
console.log(`poet-bios.json: ${file.poets.length} biographies, ${file.sources.length} sources`);
if (!dryRun) {
  const handle = createDatabase(requireDatabaseUrl(), {
    max: 1,
    applicationName: 'import-poet-bios',
  });
  try {
    const summary = await importPoetBios(handle.db, file);
    console.log(`  wrote ${summary.poets} biographies`);
    if (summary.missing.length > 0)
      console.log(`  not in the database: ${summary.missing.join(', ')}`);
    console.log('  The site reads biographies from the file, so they show with the next release.');
  } finally {
    await handle.close();
  }
}
