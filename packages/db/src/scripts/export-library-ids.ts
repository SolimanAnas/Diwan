import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { asc } from 'drizzle-orm';
import { createDatabase, requireDatabaseUrl } from '../client';
import { CORPUS_FILES } from '../library';
import { libraryIdProblems, type LibraryIds } from '../library-records';
import { poems, poets, verses } from '../schema';
import { loadRootEnv } from './env';

/**
 * Write seed/library-ids.json from the database DATABASE_URL points at. Run it after importing new
 * or re-ordered poems and commit the file. Reads only.
 *
 *   pnpm --filter @workspace/db export:library-ids
 */
loadRootEnv();
const corpora = Object.values(CORPUS_FILES);
const poetKeys = [...new Set(corpora.flatMap((corpus) => corpus.poets.map((p) => p.key)))].sort();
const poemKeys = corpora.flatMap((corpus) => corpus.poems.map((p) => p.key)).sort();

const handle = createDatabase(requireDatabaseUrl(), { max: 1, applicationName: 'library-ids' });
try {
  const poetRows = await handle.db.select({ key: poets.importKey, id: poets.id }).from(poets);
  const poemRows = await handle.db.select({ key: poems.importKey, id: poems.id }).from(poems);
  const verseRows = await handle.db
    .select({ id: verses.id, poemId: verses.poemId })
    .from(verses)
    .orderBy(asc(verses.poemId), asc(verses.position));
  const poetIds = new Map(poetRows.map(({ key, id }) => [key, id]));
  const poemIds = new Map(poemRows.map(({ key, id }) => [key, id]));
  const verseIds = new Map<string, string[]>();
  for (const { id, poemId } of verseRows) {
    verseIds.set(poemId, [...(verseIds.get(poemId) ?? []), id]);
  }

  const ids: LibraryIds = { poets: {}, poems: {} };
  for (const key of poetKeys) {
    const id = poetIds.get(key);
    if (id) ids.poets[key] = id;
  }
  for (const key of poemKeys) {
    const id = poemIds.get(key);
    if (id) {
      ids.poems[key] = { id, verses: (verseIds.get(id) ?? []).join(' ') };
    }
  }
  const problems = libraryIdProblems(corpora, ids);
  if (problems.length > 0) {
    throw new Error(
      `This database does not hold the poems in seed/corpus. Import them first.\n  - ` +
        problems.join('\n  - '),
    );
  }
  const file = fileURLToPath(new URL('../../seed/library-ids.json', import.meta.url));
  writeFileSync(file, `${JSON.stringify(ids, null, 2)}\n`);
  console.log(`Wrote the ids of ${poetKeys.length} poets and ${poemKeys.length} poems.`);
} finally {
  await handle.close();
}
