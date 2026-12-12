import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { count, eq, inArray } from 'drizzle-orm';
import { createDatabase, requireDatabaseUrl } from '../client';
import { importCorpus, parseCorpusFile, selectPoems, validateCorpus } from '../corpus-import';
import { poems, verses } from '../schema';
import { ERAS, METERS } from '../../seed/reference';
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
 * `--dry-run` writes nothing: it reports, per poem, the verses stored now against the verses the
 * import would leave, which also makes it the check to run after an import.
 *
 * Set DATABASE_URL in the environment to target a database other than the root .env one.
 */
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const only = args
  .filter((a) => a.startsWith('--only='))
  .flatMap((a) => a.slice('--only='.length).split(','))
  .map((key) => key.trim())
  .filter(Boolean);
const files = args.filter((a) => !a.startsWith('--'));
if (files.length === 0) throw new Error('Name at least one file from packages/db/seed/corpus.');

loadRootEnv();
const reference = {
  eras: new Set(ERAS.map((e) => e.slug)),
  meters: new Set(METERS.map((m) => m.slug)),
};
const handle = createDatabase(requireDatabaseUrl(), { max: 1, applicationName: 'import-corpus' });
try {
  const target = new URL(requireDatabaseUrl());
  console.log(`Database: ${target.hostname}${target.pathname}`);
  const found = new Set<string>();
  let behind = 0;
  for (const file of files) {
    const path = fileURLToPath(new URL(`../../seed/corpus/${file}`, import.meta.url));
    let corpus = parseCorpusFile(JSON.parse(readFileSync(path, 'utf8')), file);
    const problems = validateCorpus(corpus, reference);
    if (problems.length > 0) throw new Error(`${file}:\n  - ${problems.join('\n  - ')}`);
    if (only.length > 0) {
      const here = only.filter((key) => corpus.poems.some((poem) => poem.key === key));
      if (here.length === 0) continue;
      here.forEach((key) => found.add(key));
      corpus = selectPoems(corpus, here);
    }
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
        if (now !== poem.verses.length) behind += 1;
        console.log(
          `  ${poem.key}: ${row ? `${now} stored` : 'not stored'} -> ${poem.verses.length}` +
            (now === poem.verses.length ? '  ok' : ''),
        );
      }
      continue;
    }
    const summary = await importCorpus(handle.db, corpus);
    console.log(`  imported ${summary.poems} poems, ${summary.verses} verses`);
  }
  const missing = only.filter((key) => !found.has(key));
  if (only.length > 0 && missing.length > 0) {
    throw new Error(`Poems not found in the named files: ${missing.join(', ')}`);
  }
  if (dryRun) {
    console.log(
      behind === 0
        ? 'Dry run: nothing left to import.'
        : `Dry run: ${behind} poem(s) would change.`,
    );
  }
} finally {
  await handle.close();
}
