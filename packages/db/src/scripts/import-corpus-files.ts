import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { inArray } from 'drizzle-orm';
import { createDatabase, requireDatabaseUrl } from '../client';
import { importCorpus, parseCorpusFile, validateCorpus } from '../corpus-import';
import { poems } from '../schema';
import { ERAS, METERS } from '../../seed/reference';
import { loadRootEnv } from './env';

/**
 * Import named files from seed/corpus into whichever database DATABASE_URL points at, without
 * re-running the whole seed. Validates each file against the corpus policy first.
 *
 *   tsx src/scripts/import-corpus-files.ts [--dry-run] canonical-masterpieces.json hero-verse-poems.json
 *
 * Set DATABASE_URL in the environment to target a database other than the root .env one.
 */
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const files = args.filter((a) => !a.startsWith('--'));
if (files.length === 0) throw new Error('Name at least one file from packages/db/seed/corpus.');

loadRootEnv();
const reference = {
  eras: new Set(ERAS.map((e) => e.slug)),
  meters: new Set(METERS.map((m) => m.slug)),
};
const handle = createDatabase(requireDatabaseUrl(), { max: 1, applicationName: 'import-corpus' });
try {
  for (const file of files) {
    const path = fileURLToPath(new URL(`../../seed/corpus/${file}`, import.meta.url));
    const corpus = parseCorpusFile(JSON.parse(readFileSync(path, 'utf8')), file);
    const problems = validateCorpus(corpus, reference);
    if (problems.length > 0) throw new Error(`${file}:\n  - ${problems.join('\n  - ')}`);
    const keys = corpus.poems.map((p) => p.key);
    const existing = await handle.db
      .select({ key: poems.importKey })
      .from(poems)
      .where(inArray(poems.importKey, keys));
    const verses = corpus.poems.reduce((n, p) => n + p.verses.length, 0);
    console.log(
      `${file}: ${corpus.poems.length} poems / ${verses} verses; ${existing.length} already present`,
    );
    if (dryRun) continue;
    const summary = await importCorpus(handle.db, corpus);
    console.log(`  imported ${summary.poems} poems, ${summary.verses} verses`);
  }
} finally {
  await handle.close();
}
