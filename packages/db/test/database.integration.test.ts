import { normalizeForSearch } from '@workspace/arabic';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase, type DatabaseHandle } from '../src/client';
import { runMigrations } from '../src/migrate';
import { importCorpus, type CorpusFile } from '../src/corpus-import';
import { dropEverything, loadSeedCorpora, seedAll } from '../src/seed';
import { poems, posts, profiles, savedItems, users, verses } from '../src/schema';

/*
 * Runs against a real Postgres (TEST_DATABASE_URL). The test database is wiped,
 * migrated from scratch, and seeded, which also proves the migrations apply
 * cleanly to an empty database.
 */
const url = process.env.TEST_DATABASE_URL;
const seedCorpora = loadSeedCorpora().map((entry) => entry.corpus);
const SEED_POEMS = seedCorpora.reduce((sum, corpus) => sum + corpus.poems.length, 0);
const SEED_VERSES = seedCorpora.reduce(
  (sum, corpus) => sum + corpus.poems.reduce((n, poem) => n + poem.verses.length, 0),
  0,
);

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
    expect(rows.length).toBe(SEED_VERSES);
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
    expect(count).toBe(SEED_POEMS);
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

  it('keeps verse ids (and what points at them) stable when a poem is re-imported', async () => {
    const corpus: CorpusFile = {
      sources: [
        {
          key: 'it-source',
          kind: 'digital_reference',
          title: 'مرجع اختبار',
          url: 'https://example.org/it',
          rightsStatus: 'public_domain',
        },
      ],
      poets: [{ key: 'it-poet', slug: 'it-poet', nameAr: 'شاعر الاختبار' }],
      poems: [
        {
          key: 'it-poem',
          poet: 'it-poet',
          form: 'classical',
          completeness: 'excerpt',
          source: 'it-source',
          textOrigin: 'source_transcription',
          rightsStatus: 'public_domain',
          attributionConfidence: 'established',
          verification: { status: 'unreviewed' },
          publish: false,
          verses: [
            { sadr: 'البيت الأول صدره', ajuz: 'وهذا عجزه' },
            { sadr: 'البيت الثاني صدره', ajuz: 'وهذا عجزه أيضا' },
          ],
        },
      ],
    };
    await importCorpus(handle.db, corpus);
    const poemRows = await handle.db.select().from(poems).where(eq(poems.importKey, 'it-poem'));
    const before = await handle.db.select().from(verses).where(eq(verses.poemId, poemRows[0]!.id));
    const second = before.find((v) => v.position === 2)!;
    await handle.db
      .insert(users)
      .values({ id: 'saver', name: 'Saver', email: 'saver@example.com' })
      .onConflictDoNothing();
    await handle.db.insert(savedItems).values({ userId: 'saver', verseId: second.id });

    // Insert a verse at the top: the old verses move down but keep their ids.
    corpus.poems[0]!.verses.unshift({ sadr: 'بيت جديد في الأول', ajuz: 'وعجزه' });
    await importCorpus(handle.db, corpus);

    const after = await handle.db.select().from(verses).where(eq(verses.poemId, poemRows[0]!.id));
    expect(after).toHaveLength(3);
    const moved = after.find((v) => v.id === second.id);
    expect(moved?.position).toBe(3);
    const saved = await handle.db.select().from(savedItems).where(eq(savedItems.userId, 'saver'));
    expect(saved).toHaveLength(1);
  });

  describe('trust constraints', () => {
    async function rejects(statement: Promise<unknown>, constraint: string) {
      await expect(statement).rejects.toMatchObject({
        cause: expect.objectContaining({ constraint_name: constraint }),
      });
    }

    it('cannot publish a poem with unknown rights', async () => {
      // A published poem: an earlier test imports an unpublished one, which the rule allows.
      const [poem] = await handle.db
        .select()
        .from(poems)
        .where(eq(poems.isPublished, true))
        .limit(1);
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
      const [anyVerse] = await handle.db.select({ id: verses.id }).from(verses).limit(1);
      // Even with a corpus link, a reader's own writing cannot carry «موثّق».
      await rejects(
        handle.db.insert(posts).values({
          authorId: 'test-user',
          kind: 'original',
          body: 'نص',
          verseId: anyVerse!.id,
          attribution: 'verified',
        }),
        'posts_own_writing_is_original',
      );
      await rejects(
        handle.db
          .insert(posts)
          .values({ authorId: 'test-user', kind: 'verse', body: 'بيت', attribution: 'verified' }),
        'posts_corpus_link_matches_label',
      );
    });

    it('ties labels to corpus links and requires content for each kind', async () => {
      // «مرجّح» without a corpus link is not allowed…
      await rejects(
        handle.db.insert(posts).values({
          authorId: 'test-user',
          kind: 'verse',
          poetryLines: [{ sadr: 'صدر', ajuz: 'عجز' }],
          attribution: 'likely',
        }),
        'posts_corpus_link_matches_label',
      );
      // …and a thought needs prose.
      await rejects(
        handle.db.insert(posts).values({
          authorId: 'test-user',
          kind: 'thought',
          poetryLines: [{ sadr: 'صدر', ajuz: null }],
          attribution: 'original',
        }),
        'posts_thought_has_body',
      );
    });

    it('refuses to delete a verse that posts quote', async () => {
      const [verse] = await handle.db.select().from(verses).limit(1);
      await handle.db.insert(posts).values({
        authorId: 'test-user',
        kind: 'verse',
        verseId: verse!.id,
        attribution: 'verified',
      });
      await expect(handle.db.delete(verses).where(eq(verses.id, verse!.id))).rejects.toMatchObject({
        cause: expect.objectContaining({ constraint_name: 'posts_verse_id_verses_id_fk' }),
      });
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
