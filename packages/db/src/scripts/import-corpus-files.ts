import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { count, eq, inArray } from 'drizzle-orm';
import { createDatabase, requireDatabaseUrl } from '../client';
import { importCorpus, parseCorpusFile, validateCorpus } from '../corpus-import';
import { LIBRARY_IDS } from '../library';
import { poems, verses } from '../schema';
import { ERAS, METERS } from '../../seed/reference';
import { parseImportArgs, planCorpusImport } from './corpus-import-plan';
import { loadRootEnv } from './env';

/**
 * Import named files from seed/corpus into whichever database DATABASE_URL points at, without
 * re-running the whole seed. Validates each file against the corpus policy first.
 *
 *   tsx src/scripts/import-corpus-files.ts [--dry-run] canonical-masterpieces.json hero-verse-poems.json
 *   tsx src/scripts/import-corpus-files.ts --only=poem-key-1,poem-key-2 --dry-run classical-seed.json famous-poems.json
 *
 * `--only` imports just those poems (and the poets and sources they cite) from the named files,
 * so unrelated entries in a file are not re-upserted. Every key must be found in some file.
 * `--dry-run` writes nothing: it compares stored verse counts with the incoming files.
 * Matching counts do not verify verse text, poet records, or source metadata.
 *
 * Set DATABASE_URL in the environment to target a database other than the root .env one.
 */
const { files, only, dryRun } = parseImportArgs(process.argv.slice(2));
const reference = {
  eras: new Set(ERAS.map((e) => e.slug)),
  meters: new Set(METERS.map((m) => m.slug)),
};
// Validate and resolve every input before a database client can be opened.
const inputs = files.map((file) => {
  const path = fileURLToPath(new URL(`../../seed/corpus/${file}`, import.meta.url));
  const corpus = parseCorpusFile(JSON.parse(readFileSync(path, 'utf8')), file);
  const problems = validateCorpus(corpus, reference);
  if (problems.length > 0) throw new Error(`${file}:\n  - ${problems.join('\n  - ')}`);
  return { file, corpus };
});
const plan = planCorpusImport(inputs, only);
loadRootEnv();
const databaseUrl = requireDatabaseUrl();
const target = new URL(databaseUrl);
const handle = createDatabase(databaseUrl, { max: 1, applicationName: 'import-corpus' });
try {
  console.log(`Database: ${target.hostname}${target.pathname}`);
  let countMismatches = 0;
  for (const { file, corpus } of plan) {
    const keys = corpus.poems.map((p) => p.key);
    const existing = await handle.db
      .select({ key: poems.importKey, id: poems.id })
      .from(poems)
      .where(inArray(poems.importKey, keys));
    const total = corpus.poems.reduce((n, p) => n + p.verses.length, 0);
    console.log(
      `${file}: ${corpus.poems.length} poems / ${total} verses; ${existing.length} already present`,
    );
    if (dryRun) {
      for (const poem of corpus.poems) {
        const row = existing.find((e) => e.key === poem.key);
        const [stored] = row
          ? await handle.db.select({ n: count() }).from(verses).where(eq(verses.poemId, row.id))
          : [{ n: 0 }];
        const now = stored?.n ?? 0;
        const countsMatch = row !== undefined && now === poem.verses.length;
        if (!countsMatch) countMismatches += 1;
        console.log(
          `  ${poem.key}: ${row ? `${now} stored` : 'not stored'} -> ${poem.verses.length}` +
            (countsMatch ? '  count matches' : ''),
        );
      }
      continue;
    }
    const summary = await importCorpus(handle.db, corpus, LIBRARY_IDS);
    console.log(`  imported ${summary.poems} poems, ${summary.verses} verses`);
  }
  if (dryRun) {
    console.log(
      countMismatches === 0
        ? 'Dry run: verse counts match. Contents and metadata were not compared.'
        : `Dry run: ${countMismatches} poem(s) missing or with different verse counts.`,
    );
  } else {
    console.log(
      'The site reads the poems from the files, so this shows with the next release. Before it, ' +
        'run export:library-ids if poems or verses were added, commit, then run check:library.',
    );
  }
} finally {
  await handle.close();
}
