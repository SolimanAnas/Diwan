import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { ERAS, METERS, THEMES } from '../seed/reference';
import type { Database } from './client';
import {
  importCorpus,
  parseCorpusFile,
  validateCorpus,
  type CorpusFile,
  type ImportSummary,
} from './corpus-import';
import type { LibraryIds } from './library-records';
import { importPoetBios, parsePoetBios, validatePoetBios, type PoetBiosFile } from './poet-bios';
import { eras, meters, themes } from './schema';

const CORPUS_DIR = fileURLToPath(new URL('../seed/corpus', import.meta.url));
const LIBRARY_IDS_FILE = fileURLToPath(new URL('../seed/library-ids.json', import.meta.url));
const POET_BIOS_FILE = fileURLToPath(new URL('../seed/poet-bios.json', import.meta.url));

export const REFERENCE_KEYS = {
  eras: new Set<string>(ERAS.map((e) => e.slug)),
  meters: new Set<string>(METERS.map((m) => m.slug)),
};

/** Insert or update reference data (eras, meters, themes). Idempotent. */
export async function seedReference(db: Database): Promise<void> {
  await db.transaction(async (tx) => {
    for (const era of ERAS) {
      await tx
        .insert(eras)
        .values(era)
        .onConflictDoUpdate({
          target: eras.slug,
          set: { nameAr: era.nameAr, sortOrder: era.sortOrder },
        });
    }
    for (const meter of METERS) {
      await tx
        .insert(meters)
        .values(meter)
        .onConflictDoUpdate({
          target: meters.slug,
          set: { nameAr: meter.nameAr, sortOrder: meter.sortOrder },
        });
    }
    for (const theme of THEMES) {
      await tx
        .insert(themes)
        .values(theme)
        .onConflictDoUpdate({
          target: themes.slug,
          set: { nameAr: theme.nameAr, sortOrder: theme.sortOrder },
        });
    }
  });
}

/** Read, parse and validate every corpus file in seed/corpus. Throws on any policy problem. */
export function loadSeedCorpora(dir: string = CORPUS_DIR): { file: string; corpus: CorpusFile }[] {
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort();
  return files.map((file) => {
    const corpus = parseCorpusFile(JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')), file);
    const problems = validateCorpus(corpus, REFERENCE_KEYS);
    if (problems.length > 0) {
      throw new Error(`Corpus policy check failed for ${file}:\n  - ${problems.join('\n  - ')}`);
    }
    return { file, corpus };
  });
}

/** Read and validate seed/poet-bios.json against the poets the corpus defines. */
export function loadPoetBios(corpora: { corpus: CorpusFile }[] = loadSeedCorpora()): PoetBiosFile {
  const file = parsePoetBios(JSON.parse(readFileSync(POET_BIOS_FILE, 'utf8')));
  const slugs = new Set(corpora.flatMap(({ corpus }) => corpus.poets.map((p) => p.slug)));
  const problems = validatePoetBios(file, slugs);
  if (problems.length > 0) {
    throw new Error(`Poet biographies policy check failed:\n  - ${problems.join('\n  - ')}`);
  }
  return file;
}

/** The ids the site links to, which newly created rows take. */
export function loadLibraryIds(): LibraryIds {
  return JSON.parse(readFileSync(LIBRARY_IDS_FILE, 'utf8')) as LibraryIds;
}

/** Seed reference data and the curated corpus. */
export async function seedAll(db: Database): Promise<ImportSummary> {
  await seedReference(db);
  const total: ImportSummary = { sources: 0, poets: 0, poems: 0, verses: 0 };
  const corpora = loadSeedCorpora();
  const ids = loadLibraryIds();
  for (const { corpus } of corpora) {
    const summary = await importCorpus(db, corpus, ids);
    total.sources += summary.sources;
    total.poets += summary.poets;
    total.poems += summary.poems;
    total.verses += summary.verses;
  }
  await importPoetBios(db, loadPoetBios(corpora));
  return total;
}

/** Drop and recreate every table. Development and test databases only. */
export async function dropEverything(db: Database): Promise<void> {
  await db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
  await db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
  await db.execute(sql`CREATE SCHEMA public`);
}
