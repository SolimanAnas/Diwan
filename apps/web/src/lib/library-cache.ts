import 'server-only';
import { schema } from '@workspace/db';
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import { getDb } from './db';
import { CURATED_HERO_VERSE_REFS } from './hero-verses';
import {
  getLibraryFacets,
  getLibraryStats,
  getPoemPage,
  getPoetPage,
  getPoetProfileRecord,
  listPoets,
  listPoetsWithBios,
  popularityScore,
  searchVerses,
  visiblePoem,
  type FeaturedVerse,
  type PoemPage,
  type PoetPage,
  type VersePage,
  type VerseSearchResult,
} from './library';
import type { LibraryQuery } from './library-params';
import { LIBRARY_TAG } from './library-tag';
import { libraryFilterPolicy } from './library-filter-policy';

/*
 * The published library, read from Vercel's data cache instead of the database.
 *
 * The database sleeps only after minutes without a query, so a visit that needs none is what
 * saves compute. Giving every page its own time limit would not help: hundreds of entries
 * expiring at different moments keep it awake all day. Instead:
 *
 * - One small entry, the snapshot, says what is published and carries a fingerprint of the
 *   library's rows. It is the only entry with a time limit (a day) and the only one a refresh
 *   expires (LIBRARY_TAG).
 * - Everything else is kept under that fingerprint. An unchanged library keeps every entry; a
 *   changed one gets new keys, so no page can go on showing the old text.
 *
 * Only public library content belongs here, never anything that depends on who is reading. A
 * loader that throws stores nothing, so loaders must let a failed query surface: a caught error
 * returned as «none» would be kept as if it were true. An entry over 2 MB is not stored at all;
 * the largest here (the biographies, the longest poem) are far below that.
 */

const { eras, meters, poems, poets, posts, savedItems, sources, verses } = schema;

const DAY_SECONDS = 86_400;

/**
 * Entries outlive deployments. Raise this when the shape of a cached value changes, so new code
 * never reads a value the previous version stored.
 */
const SHAPE_VERSION = '1';

/** Development and tests always read the database, so an edit shows at once. */
const cacheEnabled = process.env.NODE_ENV === 'production';

interface LibrarySnapshot {
  /** Changes whenever a poem, verse, poet or source does. */
  fingerprint: string;
  /** Slugs of the published poems, and of the poets who have one. */
  poems: string[];
  poets: string[];
  /** Per poem slug: how often readers shared or saved it. Poems without any are left out. */
  engagement: Record<string, number>;
  /**
   * Per poem slug: its public recordings. A poem no reader ever recorded has no entry, so its
   * page need not ask; one whose recordings were all hidden or deleted has 0.
   */
  recordings: Record<string, number>;
}

async function loadSnapshot(): Promise<LibrarySnapshot> {
  const db = getDb();
  const [[print], published, posted, saved] = await Promise.all([
    db.execute<{ fingerprint: string }>(sql`
      SELECT md5(concat_ws('-',
        (SELECT md5(string_agg(md5(t::text), '' ORDER BY t.id)) FROM ${poems} AS t),
        (SELECT md5(string_agg(md5(t::text), '' ORDER BY t.id)) FROM ${verses} AS t),
        (SELECT md5(string_agg(md5(t::text), '' ORDER BY t.id)) FROM ${poets} AS t),
        (SELECT md5(string_agg(md5(t::text), '' ORDER BY t.id)) FROM ${sources} AS t),
        (SELECT md5(string_agg(md5(t::text), '' ORDER BY t.slug)) FROM ${eras} AS t),
        (SELECT md5(string_agg(md5(t::text), '' ORDER BY t.slug)) FROM ${meters} AS t)
      )) AS fingerprint
    `),
    db
      .select({ poem: poems.slug, poet: poets.slug })
      .from(poems)
      .leftJoin(poets, eq(poets.id, poems.poetId))
      .where(visiblePoem)
      .orderBy(asc(poems.slug)),
    db
      .select({
        poem: poems.slug,
        shared:
          sql<number>`count(*) FILTER (WHERE ${posts.deletedAt} IS NULL AND ${posts.moderationState} = 'visible')`.mapWith(
            Number,
          ),
        // Posts in groups are left out: a private group's activity is not counted in public.
        recordings:
          sql<number>`count(*) FILTER (WHERE ${posts.deletedAt} IS NULL AND ${posts.moderationState} = 'visible' AND ${posts.kind} = 'recitation' AND ${posts.replyToId} IS NULL AND ${posts.groupId} IS NULL)`.mapWith(
            Number,
          ),
      })
      .from(posts)
      .innerJoin(poems, eq(poems.id, posts.poemId))
      .groupBy(poems.slug),
    db
      .select({
        poem: poems.slug,
        saves: sql<number>`count(*)`.mapWith(Number),
      })
      .from(savedItems)
      .innerJoin(verses, eq(verses.id, savedItems.verseId))
      .innerJoin(poems, eq(poems.id, verses.poemId))
      .groupBy(poems.slug),
  ]);
  if (!print) throw new Error('The library fingerprint query returned no row.');

  const engagement: Record<string, number> = {};
  for (const { poem, shared } of posted) if (shared > 0) engagement[poem] = shared;
  for (const { poem, saves } of saved) engagement[poem] = (engagement[poem] ?? 0) + saves;
  return {
    fingerprint: print.fingerprint,
    poems: published.map(({ poem }) => poem),
    poets: [...new Set(published.flatMap(({ poet }) => (poet ? [poet] : [])))],
    engagement,
    recordings: Object.fromEntries(posted.map(({ poem, recordings }) => [poem, recordings])),
  };
}

/** What is published now. Read once per request. */
const getSnapshot = cache(
  cacheEnabled
    ? unstable_cache(loadSnapshot, ['library-snapshot', SHAPE_VERSION], {
        tags: [LIBRARY_TAG],
        revalidate: DAY_SECONDS,
      })
    : loadSnapshot,
);

/**
 * Keep a loader's results until the library changes. Everything the result depends on must be
 * an argument, since the arguments are the key. The loader's source is part of the key too, so
 * editing its query starts afresh; SHAPE_VERSION covers changes in the helpers it calls.
 */
export function cachedWithLibrary<Args extends unknown[], Result>(
  name: string,
  load: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  if (!cacheEnabled) return load;
  const stored = unstable_cache(
    (_fingerprint: string, ...args: Args) => load(...args),
    ['library', name, SHAPE_VERSION, load.toString()],
    { revalidate: false },
  );
  return async (...args) => stored((await getSnapshot()).fingerprint, ...args);
}

const readPoem = cachedWithLibrary('poem', getPoemPage);
const readPoet = cachedWithLibrary('poet', getPoetPage);
const readVerses = cachedWithLibrary('verses', searchVerses);

export const cachedPoetProfile = cachedWithLibrary('poet-profile', getPoetProfileRecord);
export const cachedPoets = cachedWithLibrary('poets', listPoets);
export const cachedPoetBios = cachedWithLibrary('poet-bios', listPoetsWithBios);
export const cachedLibraryStats = cachedWithLibrary('stats', getLibraryStats);
export const cachedLibraryFacets = cachedWithLibrary('facets', getLibraryFacets);

/** Every published poem and poet, by slug. */
export async function getPublishedSlugs(): Promise<Pick<LibrarySnapshot, 'poems' | 'poets'>> {
  const { poems: poemSlugs, poets: poetSlugs } = await getSnapshot();
  return { poems: poemSlugs, poets: poetSlugs };
}

/** A published poem, or null. An unknown slug is answered from the snapshot, without a query. */
export async function getCachedPoem(slug: string): Promise<PoemPage | null> {
  return (await getSnapshot()).poems.includes(slug) ? readPoem(slug) : null;
}

/** How many public recordings a poem has, or null when nobody has recorded it. */
export async function getRecordingCount(poemSlug: string): Promise<number | null> {
  return (await getSnapshot()).recordings[poemSlug] ?? null;
}

/** A published poet's page, or null. What readers share and save orders the poems, a day behind. */
export async function getCachedPoet(slug: string): Promise<PoetPage | null> {
  const snapshot = await getSnapshot();
  const page = snapshot.poets.includes(slug) ? await readPoet(slug) : null;
  if (!page) return null;
  return {
    ...page,
    poems: page.poems.map((poem) => ({
      ...poem,
      popularityScore: popularityScore(poem, snapshot.engagement[poem.slug] ?? 0),
    })),
  };
}

/**
 * Which poem each verse belongs to, for the verse ids that start with these two characters. 256
 * small entries, so a verse page reads one of them and its poem: caching every verse on its own
 * would take thousands of entries, each filled by a query of its own.
 */
const readVerseShard = cachedWithLibrary(
  'verse-shard',
  async (prefix: string): Promise<Record<string, string>> => {
    const rows = await getDb()
      .select({ id: verses.id, poem: poems.slug })
      .from(verses)
      .innerJoin(poems, eq(poems.id, verses.poemId))
      .where(
        and(
          visiblePoem,
          gte(verses.id, `${prefix}000000-0000-0000-0000-000000000000`),
          lte(verses.id, `${prefix}ffffff-ffff-ffff-ffff-ffffffffffff`),
        ),
      );
    return Object.fromEntries(rows.map(({ id, poem }) => [id, poem]));
  },
);

/** A verse's page, taken from its poem. Null when the poem does not hold the verse. */
export function versePageOf(poem: PoemPage, id: string): VersePage | null {
  const index = poem.verses.findIndex((verse) => verse.id === id);
  const verse = poem.verses[index];
  if (!verse) return null;
  const previous = poem.verses[index - 1];
  const next = poem.verses[index + 1];
  return {
    ...verse,
    poem: {
      slug: poem.slug,
      titleAr: poem.titleAr,
      meterName: poem.meterName,
      verseCount: poem.verses.length,
    },
    poet: poem.poet,
    provenance: poem.provenance,
    previous: previous ? { id: previous.id } : null,
    next: next ? { id: next.id } : null,
  };
}

/** A published verse, or null. `id` must be a UUID. */
export async function getCachedVerse(id: string): Promise<VersePage | null> {
  const verseId = id.toLowerCase();
  const slug = (await readVerseShard(verseId.slice(0, 2)))[verseId];
  const poem = slug ? await readPoem(slug) : null;
  return poem ? versePageOf(poem, verseId) : null;
}

/** A verse of the curated hero collection, a different one on each call. */
export async function getHeroVerse(excludeId?: string): Promise<FeaturedVerse | null> {
  const published = new Set((await getSnapshot()).poems);
  const start = Math.floor(Math.random() * CURATED_HERO_VERSE_REFS.length);
  const refs = [
    ...CURATED_HERO_VERSE_REFS.slice(start),
    ...CURATED_HERO_VERSE_REFS.slice(0, start),
  ];
  for (const { poemSlug, position } of refs) {
    const poem = published.has(poemSlug) ? await readPoem(poemSlug) : null;
    const verse = poem?.verses.find((candidate) => candidate.position === position);
    if (!poem || !verse?.ajuz || verse.id === excludeId) continue;
    if (poem.provenance.verificationStatus !== 'verified') continue;
    return {
      id: verse.id,
      sadr: verse.sadr,
      ajuz: verse.ajuz,
      rhymeLetter: verse.rhymeLetter,
      poem: {
        slug: poem.slug,
        titleAr: poem.titleAr,
        meterName: poem.meterName,
      },
      poet: poem.poet,
      provenance: poem.provenance,
    };
  }
  return null;
}

/**
 * Verses for the library page. Browsing by filter is cached; words a reader typed are not, since
 * searches rarely repeat and each would leave an entry behind.
 */
export async function findVerses(query: LibraryQuery): Promise<VerseSearchResult> {
  if (query.qNorm || !cacheEnabled) return searchVerses(query);
  const policy = libraryFilterPolicy(query, await cachedLibraryFacets());
  if (policy === 'empty') return { hits: [], total: 0, totalCapped: false, hasMore: false };
  if (policy === 'live') return searchVerses(query);
  // Without words these change nothing in the result, so they must not split the entries.
  return readVerses({
    ...query,
    q: '',
    matchWords: false,
    position: null,
    poetSort: 'era',
  });
}
