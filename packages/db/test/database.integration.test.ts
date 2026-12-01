import { normalizeForSearch } from '@workspace/arabic';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase, type DatabaseHandle } from '../src/client';
import { runMigrations } from '../src/migrate';
import { dropEverything, seedAll } from '../src/seed';
import { poems, posts, profiles, savedItems, users, verses } from '../src/schema';

/*
 * Runs against a real Postgres (TEST_DATABASE_URL). The test database is wiped,
 * migrated from scratch, and seeded, which also proves the migrations apply
 * cleanly to an empty database.
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('database (integration)', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    const reset = createDatabase(url!, { max: 1 });
    await dropEverything(reset.db);
    await reset.close();
    await runMigrations(url!);
    handle = createDatabase(url!, { max: 2 });
    await seedAll(handle.db);
  }, 60_000);

  afterAll(async () => {
    await handle?.close();
  });

  it('treats Arabic letters as word characters in pg_trgm (locale check)', async () => {
    const rows = await handle.db.execute<{ trgm: string[] }>(
      sql`SELECT show_trgm(${'قفا نبك'}) AS trgm`,
    );
    expect(rows[0]!.trgm.length).toBeGreaterThan(0);
  });

  it('seeds the curated corpus with derived columns and untouched canonical text', async () => {
    const rows = await handle.db.select().from(verses);
    expect(rows.length).toBe(8);
    for (const verse of rows) {
      expect(verse.textNorm).toBe(normalizeForSearch(`${verse.sadr} ${verse.ajuz ?? ''}`));
      expect(verse.rhymeLetter).toMatch(/^.$/u);
    }
    const mutanabbi = rows.find((v) => v.textNorm.startsWith('الخيل والليل'));
    expect(mutanabbi?.sadr).toBe('الخَيْلُ وَاللَّيْلُ وَالبَيْداءُ تَعْرِفُني');
  });

  it('is idempotent: seeding twice changes nothing', async () => {
    const before = await handle.db.select({ id: verses.id }).from(verses);
    await seedAll(handle.db);
    const after = await handle.db.select({ id: verses.id }).from(verses);
    expect(after.length).toBe(before.length);
    const [{ count }] = (await handle.db.execute<{ count: number }>(
      sql`SELECT count(*)::int AS count FROM poems`,
    )) as unknown as [{ count: number }];
    expect(count).toBe(8);
  });

  it('finds a verse from plain, undiacritised, partial input', async () => {
    const query = normalizeForSearch('الخيل والليل والبيداء');
    const rows = await handle.db
      .select({
        sadr: verses.sadr,
        score: sql<number>`word_similarity(${query}, ${verses.textNorm})`,
      })
      .from(verses)
      .orderBy(sql`word_similarity(${query}, ${verses.textNorm}) DESC`)
      .limit(1);
    expect(rows[0]!.sadr).toContain('الخَيْلُ');
    expect(rows[0]!.score).toBeGreaterThan(0.9);
  });

  it('tolerates spelling variants in search input (hamza, alef, teh marbuta)', async () => {
    const query = normalizeForSearch('اذا الشعب يوما اراد الحياة');
    const rows = await handle.db
      .select({ ajuz: verses.ajuz })
      .from(verses)
      .where(sql`${verses.textNorm} % ${query}`)
      .orderBy(sql`similarity(${verses.textNorm}, ${query}) DESC`)
      .limit(1);
    expect(rows[0]?.ajuz).toContain('يَسْتَجيبَ');
  });

  describe('trust constraints', () => {
    async function rejects(statement: Promise<unknown>, constraint: string) {
      await expect(statement).rejects.toMatchObject({
        cause: expect.objectContaining({ constraint_name: constraint }),
      });
    }

    it('cannot publish a poem with unknown rights', async () => {
      const [poem] = await handle.db.select().from(poems).limit(1);
      await rejects(
        handle.db.update(poems).set({ rightsStatus: 'unknown' }).where(eq(poems.id, poem!.id)),
        'poems_published_rights',
      );
    });

    it('enforces the handle format', async () => {
      await handle.db
        .insert(users)
        .values({ id: 'test-user', name: 'Test', email: 'test@example.com' })
        .onConflictDoNothing();
      await rejects(
        handle.db
          .insert(profiles)
          .values({ userId: 'test-user', handle: 'Has Space', displayName: 'اسم' }),
        'profiles_handle_format',
      );
    });

    it('labels own writing as original and never lets it claim verification', async () => {
      await rejects(
        handle.db
          .insert(posts)
          .values({ authorId: 'test-user', kind: 'original', body: 'نص', attribution: 'verified' }),
        'posts_own_writing_is_original',
      );
      await rejects(
        handle.db
          .insert(posts)
          .values({ authorId: 'test-user', kind: 'verse', body: 'بيت', attribution: 'verified' }),
        'posts_verified_needs_corpus_link',
      );
    });

    it('saves exactly one target per saved item', async () => {
      const [verse] = await handle.db.select().from(verses).limit(1);
      const [post] = await handle.db
        .insert(posts)
        .values({ authorId: 'test-user', kind: 'thought', body: 'خاطرة', attribution: 'original' })
        .returning();
      await rejects(
        handle.db
          .insert(savedItems)
          .values({ userId: 'test-user', postId: post!.id, verseId: verse!.id }),
        'saved_items_exactly_one_target',
      );
    });
  });
});
