import 'server-only';
import { publicSourceTitle } from './public-source';
import { schema } from '@workspace/db';
import { and, asc, count, eq, isNotNull, ne, sql } from 'drizzle-orm';
import { poetOfTheDaySlug, type PoetProfile } from '@workspace/db/poet-profile';
import { buildDayKey, deterministicIndex, shuffleDeterministic } from './daily-rules';
import { getDb } from './db';
import {
  curatedHeroVerseWhere,
  getPoetPage,
  visiblePoem,
  type FeaturedVerse,
  type PoemListItem,
  type PoetPage,
} from './library-before';

const { verses, poems, poets, sources, meters, eras } = schema;

export interface CompleteVerseOption {
  id: string;
  ajuz: string;
}

export interface CompleteVersePuzzle {
  id: string;
  dayKey: string | null;
  sadr: string;
  rhymeLetter: string | null;
  poet: FeaturedVerse['poet'];
  poem: FeaturedVerse['poem'];
  provenance: FeaturedVerse['provenance'];
  options: CompleteVerseOption[];
  correctId: string;
}

function mapVerseRow(row: {
  id: string;
  sadr: string;
  ajuz: string | null;
  rhymeLetter: string | null;
  poemSlug: string;
  poemTitle: string | null;
  meterName: string | null;
  poetSlug: string | null;
  poetName: string | null;
  poetFullName: string | null;
  deathYearAh: number | null;
  deathYearCe: number | null;
  eraName: string | null;
  sourceTitle: string;
  sourceUrl: string | null;
  sourceLicense: string | null;
  attributionConfidence: FeaturedVerse['provenance']['attributionConfidence'];
  verificationStatus: FeaturedVerse['provenance']['verificationStatus'];
  verifiedAt: Date | null;
  rightsStatus: FeaturedVerse['provenance']['rightsStatus'];
  textOrigin: FeaturedVerse['provenance']['textOrigin'];
}): FeaturedVerse {
  return {
    id: row.id,
    sadr: row.sadr,
    ajuz: row.ajuz,
    rhymeLetter: row.rhymeLetter,
    poem: { slug: row.poemSlug, titleAr: row.poemTitle, meterName: row.meterName },
    poet: row.poetSlug
      ? {
          slug: row.poetSlug,
          nameAr: row.poetName!,
          fullNameAr: row.poetFullName,
          eraName: row.eraName,
          deathYearAh: row.deathYearAh,
          deathYearCe: row.deathYearCe,
        }
      : null,
    provenance: {
      attributionConfidence: row.attributionConfidence,
      verificationStatus: row.verificationStatus,
      verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
      rightsStatus: row.rightsStatus,
      textOrigin: row.textOrigin,
      source: {
        title: publicSourceTitle(row.sourceTitle),
        url: row.sourceUrl,
        license: row.sourceLicense,
      },
    },
  };
}

function selectFeaturedColumns() {
  return {
    id: verses.id,
    sadr: verses.sadr,
    ajuz: verses.ajuz,
    rhymeLetter: verses.rhymeLetter,
    poemSlug: poems.slug,
    poemTitle: poems.titleAr,
    meterName: meters.nameAr,
    poetSlug: poets.slug,
    poetName: poets.nameAr,
    poetFullName: poets.fullNameAr,
    deathYearAh: poets.deathYearAh,
    deathYearCe: poets.deathYearCe,
    eraName: eras.nameAr,
    sourceTitle: sources.title,
    sourceUrl: sources.url,
    sourceLicense: sources.license,
    attributionConfidence: poems.attributionConfidence,
    verificationStatus: poems.verificationStatus,
    verifiedAt: poems.verifiedAt,
    rightsStatus: poems.rightsStatus,
    textOrigin: poems.textOrigin,
  };
}

/** Deterministic Verse of the Day from the curated Hero Verse collection. */
export async function getDailyVerse(
  date: Date = new Date(),
  /** Steps past today's verse (the refresh button); 0 is the verse everyone sees. */
  shift = 0,
): Promise<{ dayKey: string; verse: FeaturedVerse } | null> {
  const db = getDb();
  const dayKey = buildDayKey(date);
  const [totalRow] = await db
    .select({ total: count(verses.id) })
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .where(curatedHeroVerseWhere);
  const dbTotal = totalRow?.total ?? 0;
  if (dbTotal === 0) return null;

  const offset = (deterministicIndex(`daily-verse:${dayKey}`, dbTotal) + shift) % dbTotal;

  const [row] = await db
    .select(selectFeaturedColumns())
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .innerJoin(sources, eq(sources.id, poems.sourceId))
    .leftJoin(poets, eq(poets.id, poems.poetId))
    .leftJoin(eras, eq(eras.slug, poets.eraSlug))
    .leftJoin(meters, eq(meters.slug, poems.meterSlug))
    .where(curatedHeroVerseWhere)
    .orderBy(asc(verses.id))
    .limit(1)
    .offset(offset);

  if (!row) return null;
  return { dayKey, verse: mapVerseRow(row) };
}

/**
 * Builds a 4-option complete-the-verse puzzle from the curated Hero Verse collection.
 * When `dayKey` is provided, both the target verse and distractors are deterministic.
 */
export async function getCompleteVersePuzzle(options?: {
  dayKey?: string | null;
  excludeId?: string;
}): Promise<CompleteVersePuzzle | null> {
  const db = getDb();
  const dayKey = options?.dayKey ?? null;
  let featured: FeaturedVerse | null = null;
  if (dayKey) {
    const [totalRow] = await db
      .select({ total: count(verses.id) })
      .from(verses)
      .innerJoin(poems, eq(poems.id, verses.poemId))
      .where(curatedHeroVerseWhere);
    const dbTotal = totalRow?.total ?? 0;
    if (dbTotal === 0) return null;
    const offset = deterministicIndex(`complete-verse:${dayKey}`, dbTotal);
    {
      const [targetRow] = await db
        .select(selectFeaturedColumns())
        .from(verses)
        .innerJoin(poems, eq(poems.id, verses.poemId))
        .innerJoin(sources, eq(sources.id, poems.sourceId))
        .leftJoin(poets, eq(poets.id, poems.poetId))
        .leftJoin(eras, eq(eras.slug, poets.eraSlug))
        .leftJoin(meters, eq(meters.slug, poems.meterSlug))
        .where(curatedHeroVerseWhere)
        .orderBy(asc(verses.id))
        .limit(1)
        .offset(offset);
      if (targetRow && targetRow.ajuz) {
        featured = mapVerseRow(targetRow);
      }
    }
  } else {
    const cond = options?.excludeId
      ? and(curatedHeroVerseWhere, ne(verses.id, options.excludeId))
      : curatedHeroVerseWhere;
    const [targetRow] = await db
      .select(selectFeaturedColumns())
      .from(verses)
      .innerJoin(poems, eq(poems.id, verses.poemId))
      .innerJoin(sources, eq(sources.id, poems.sourceId))
      .leftJoin(poets, eq(poets.id, poems.poetId))
      .leftJoin(eras, eq(eras.slug, poets.eraSlug))
      .leftJoin(meters, eq(meters.slug, poems.meterSlug))
      .where(cond)
      .orderBy(sql`random()`)
      .limit(1);
    const dbVerse = targetRow && targetRow.ajuz ? mapVerseRow(targetRow) : null;
    featured = dbVerse;
  }

  if (!featured || !featured.ajuz) return null;

  // Prefer distractors with the same rhyme letter, then fill from any verified verses.
  const distractorConditions = [
    curatedHeroVerseWhere,
    ne(verses.ajuz, featured.ajuz),
    ne(verses.id, featured.id),
  ];
  const dbDistractorPool = await db
    .select({
      id: verses.id,
      ajuz: verses.ajuz,
      sameRhyme: featured.rhymeLetter
        ? sql<number>`CASE WHEN ${verses.rhymeLetter} = ${featured.rhymeLetter} THEN 0 ELSE 1 END`
        : sql<number>`1`,
    })
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .where(and(...distractorConditions))
    .orderBy(
      sql`CASE WHEN ${verses.rhymeLetter} = ${featured.rhymeLetter ?? ''} THEN 0 ELSE 1 END`,
      dayKey ? asc(verses.id) : sql`random()`,
    )
    .limit(12);

  const distractorPool = dbDistractorPool;

  const distractors: CompleteVerseOption[] = [];
  const seenAjuz = new Set<string>([featured.ajuz!]);
  const pickedFrom = dayKey
    ? shuffleDeterministic(distractorPool, `distractors:${dayKey}`)
    : distractorPool;

  for (const row of pickedFrom) {
    if (!row.ajuz || seenAjuz.has(row.ajuz)) continue;
    seenAjuz.add(row.ajuz);
    distractors.push({ id: row.id, ajuz: row.ajuz });
    if (distractors.length === 3) break;
  }

  if (distractors.length === 0) return null;

  const allOptions = shuffleDeterministic(
    [{ id: featured.id, ajuz: featured.ajuz! }, ...distractors],
    dayKey ? `options:${dayKey}` : `options:${featured.id}-${Date.now()}`,
  );

  return {
    id: featured.id,
    dayKey,
    sadr: featured.sadr,
    rhymeLetter: featured.rhymeLetter,
    poet: featured.poet,
    poem: featured.poem,
    provenance: featured.provenance,
    options: allOptions,
    correctId: featured.id,
  };
}

export interface PoetOfTheDay {
  dayKey: string;
  page: PoetPage;
  profile: PoetProfile;
  /** The poet's best-known poem in the library, for a verse to open with. */
  featured: PoemListItem | null;
}

/**
 * Poet of the Day: a deterministic pick among the library's poets that have a
 * biography and at least one readable poem, best-known first. `shift` steps
 * further along that list (the refresh button).
 */
export async function getPoetOfTheDay(
  date: Date = new Date(),
  shift = 0,
): Promise<PoetOfTheDay | null> {
  const dayKey = buildDayKey(date);
  try {
    return await pickPoetOfTheDay(dayKey, shift);
  } catch (error) {
    // The daily page must still work on a database without the biography migration.
    console.error('poet of the day unavailable (is migration 0014 applied?)', error);
    return null;
  }
}

async function pickPoetOfTheDay(dayKey: string, shift: number): Promise<PoetOfTheDay | null> {
  const db = getDb();
  const rows = await db
    .select({ slug: poets.slug })
    .from(poets)
    .where(
      and(
        isNotNull(poets.bioAr),
        sql`EXISTS (SELECT 1 FROM ${poems} WHERE ${poems.poetId} = ${poets.id} AND ${visiblePoem})`,
      ),
    )
    .orderBy(asc(poets.fameRank), asc(poets.slug));
  const slug = poetOfTheDaySlug(
    dayKey,
    rows.map((row) => row.slug),
    shift,
  );
  if (!slug) return null;
  const page = await getPoetPage(slug);
  if (!page?.profile) return null;
  const featured =
    [...page.poems].sort(
      (a, b) => b.popularityScore - a.popularityScore || a.slug.localeCompare(b.slug),
    )[0] ?? null;
  return { dayKey, page, profile: page.profile, featured };
}
