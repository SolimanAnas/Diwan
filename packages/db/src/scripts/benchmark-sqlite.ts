import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { normalizeForSearch } from '@workspace/arabic';
import { and, eq, ne, or, sql } from 'drizzle-orm';
import { createDatabase, requireDatabaseUrl } from '../client';
import { poems, poets, verses } from '../schema';
import { loadRootEnv } from './env';

loadRootEnv();

const DB_PATH = join(process.cwd(), 'dist-sqlite', 'diwan.db');

export function buildFtsQuery(raw: string): { ftsQuery: string; norm: string } {
  const norm = normalizeForSearch(raw);
  if (!norm) return { ftsQuery: '', norm: '' };
  const tokens = norm.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return { ftsQuery: '', norm: '' };
  // Prefix-match single token or phrase-match multi-token, plus token AND matching
  if (tokens.length === 1) {
    return { ftsQuery: `"${tokens[0]}"*`, norm };
  }
  const phrase = `"${tokens.join(' ')}"`;
  return { ftsQuery: phrase, norm };
}

async function main() {
  if (!existsSync(DB_PATH)) {
    throw new Error(`Missing ${DB_PATH}. Run pnpm --filter @workspace/db export:sqlite first.`);
  }

  const pg = createDatabase(requireDatabaseUrl(), { max: 2 });
  const sqlite = new DatabaseSync(DB_PATH, { readOnly: true });

  const testCases = [
    { label: 'Single word', query: 'نبك' },
    { label: 'With diacritics', query: 'قِفَا نَبْكِ' },
    { label: 'Hamza variant (أحمد vs احمد)', query: 'احمد' },
    { label: 'Hamza variant (إيمان vs ايمان)', query: 'ايمان' },
    { label: 'Partial prefix', query: 'العز' },
    { label: 'Phrase search', query: 'على قدر اهل العزم' },
  ];

  const sqliteStmt = sqlite.prepare(`
    SELECT v.uuid, v.sadr, v.ajuz, p.slug AS poem_slug
    FROM verses_fts f
    JOIN verses v ON v.id = f.rowid
    JOIN poems p ON p.id = v.poem_id
    WHERE verses_fts MATCH ?
    LIMIT 20
  `);

  const results: {
    label: string;
    query: string;
    norm: string;
    pgMs: number;
    pgHits: number;
    sqliteMs: number;
    sqliteHits: number;
  }[] = [];

  try {
    for (const tc of testCases) {
      const { ftsQuery, norm } = buildFtsQuery(tc.query);

      const t0 = performance.now();
      const pgRows = await pg.db
        .select({ id: verses.id })
        .from(verses)
        .innerJoin(poems, eq(poems.id, verses.poemId))
        .leftJoin(poets, eq(poets.id, poems.poetId))
        .where(
          and(
            eq(poems.isPublished, true),
            ne(poems.verificationStatus, 'rejected'),
            or(
              sql`${verses.textNorm} LIKE ${`%${norm}%`}`,
              sql`${poets.nameNorm} LIKE ${`%${norm}%`}`,
              sql`${poems.titleNorm} LIKE ${`%${norm}%`}`,
            ),
          ),
        )
        .limit(20);
      const pgMs = Math.round((performance.now() - t0) * 100) / 100;

      const t1 = performance.now();
      const sqRows = ftsQuery ? sqliteStmt.all(ftsQuery) : [];
      const sqliteMs = Math.round((performance.now() - t1) * 100) / 100;

      results.push({
        label: tc.label,
        query: tc.query,
        norm,
        pgMs,
        pgHits: pgRows.length,
        sqliteMs,
        sqliteHits: sqRows.length,
      });
    }

    console.table(results);
  } finally {
    sqlite.close();
    await pg.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
