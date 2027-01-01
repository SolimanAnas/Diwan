import { normalizeForSearch } from '@workspace/arabic';
import { createDatabase, type DatabaseHandle } from '@workspace/db';
import { getLibrary } from '@workspace/db/library';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything, seedAll } from '@workspace/db/seed';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTrigramIndex, SIMILAR_ENOUGH } from './trigrams';
import { verseTextNorm } from './verse-search';

const baseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!baseUrl)('trigrams (integration)', () => {
  let handle: DatabaseHandle;
  const verses = getLibrary().poems.flatMap((poem) => poem.verses);
  const index = createTrigramIndex(verses.map((verse) => [verse, verseTextNorm(verse)]));

  beforeAll(async () => {
    handle = createDatabase(baseUrl!, { max: 1 });
    await dropEverything(handle.db);
    await runMigrations(baseUrl!);
    await seedAll(handle.db);
  }, 60_000);

  afterAll(async () => {
    await handle?.close();
  });

  it.each([
    'العزايم',
    'قفا نبك',
    'ليل',
    'إذا الشعب يومًا',
    'الخيل و الليل',
    'على قدر أهل العزم',
    'عيون المها بين الرصافة',
    'ابن',
    'بحر من أي النواحي أتيته',
    'زرافة',
  ])('finds and ranks «%s» exactly as pg_trgm does', async (text) => {
    const query = normalizeForSearch(text);
    const rows = await handle.db.execute<{ id: string; similarity: number }>(sql`
      SELECT id, word_similarity(${query}, text_norm) AS similarity
      FROM verses WHERE ${query} <% text_norm
    `);
    const matcher = index.matcher(query, SIMILAR_ENOUGH);
    const found = verses.flatMap((verse) => {
      const similarity = matcher(verse);
      return similarity > 0 ? [[verse.id, similarity.toFixed(5)] as const] : [];
    });
    expect(new Map(found)).toEqual(
      new Map([...rows].map((row) => [row.id, Number(row.similarity).toFixed(5)])),
    );
  });
});
