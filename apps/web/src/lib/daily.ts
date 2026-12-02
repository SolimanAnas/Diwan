import 'server-only';
import { schema } from '@workspace/db';
import { and, asc, count, eq, isNotNull, ne, sql } from 'drizzle-orm';
import { buildDayKey, deterministicIndex, shuffleDeterministic } from './daily-rules';
import { getDb } from './db';
import type { FeaturedVerse } from './library';

const { verses, poems, poets, sources, meters, eras } = schema;

const verifiedWithAjuz = and(
  eq(poems.isPublished, true),
  eq(poems.verificationStatus, 'verified'),
  isNotNull(verses.ajuz),
);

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
        title: row.sourceTitle,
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

/** Deterministic Verse of the Day (بيت اليوم) from verified corpus verses. */
export async function getDailyVerse(
  date: Date = new Date(),
): Promise<{ dayKey: string; verse: FeaturedVerse } | null> {
  const db = getDb();
  const dayKey = buildDayKey(date);
  const [totalRow] = await db
    .select({ total: count(verses.id) })
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .where(verifiedWithAjuz);
  const total = totalRow?.total ?? 0;
  if (total === 0) return null;

  const offset = deterministicIndex(`daily-verse:${dayKey}`, total);
  const [row] = await db
    .select(selectFeaturedColumns())
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .innerJoin(sources, eq(sources.id, poems.sourceId))
    .leftJoin(poets, eq(poets.id, poems.poetId))
    .leftJoin(eras, eq(eras.slug, poets.eraSlug))
    .leftJoin(meters, eq(meters.slug, poems.meterSlug))
    .where(verifiedWithAjuz)
    .orderBy(asc(verses.id))
    .limit(1)
    .offset(offset);

  if (!row) return null;
  return { dayKey, verse: mapVerseRow(row) };
}

/**
 * Builds a 4-option «أكمل البيت» puzzle. When `dayKey` is provided, both the
 * target verse and distractors are chosen deterministically for that day.
 */
export async function getCompleteVersePuzzle(options?: {
  dayKey?: string | null;
  excludeId?: string;
}): Promise<CompleteVersePuzzle | null> {
  const db = getDb();
  const dayKey = options?.dayKey ?? null;

  let targetRow;
  if (dayKey) {
    const [totalRow] = await db
      .select({ total: count(verses.id) })
      .from(verses)
      .innerJoin(poems, eq(poems.id, verses.poemId))
      .where(verifiedWithAjuz);
    const total = totalRow?.total ?? 0;
    if (total === 0) return null;
    const offset = deterministicIndex(`complete-verse:${dayKey}`, total);
    [targetRow] = await db
      .select(selectFeaturedColumns())
      .from(verses)
      .innerJoin(poems, eq(poems.id, verses.poemId))
      .innerJoin(sources, eq(sources.id, poems.sourceId))
      .leftJoin(poets, eq(poets.id, poems.poetId))
      .leftJoin(eras, eq(eras.slug, poets.eraSlug))
      .leftJoin(meters, eq(meters.slug, poems.meterSlug))
      .where(verifiedWithAjuz)
      .orderBy(asc(verses.id))
      .limit(1)
      .offset(offset);
  } else {
    const cond = options?.excludeId
      ? and(verifiedWithAjuz, ne(verses.id, options.excludeId))
      : verifiedWithAjuz;
    [targetRow] = await db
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
  }

  if (!targetRow || !targetRow.ajuz) return null;
  const featured = mapVerseRow(targetRow);

  // Prefer distractors with the same rhyme letter, then fill from any verified verses.
  const distractorPool = await db
    .select({
      id: verses.id,
      ajuz: verses.ajuz,
      sameRhyme: featured.rhymeLetter
        ? sql<number>`CASE WHEN ${verses.rhymeLetter} = ${featured.rhymeLetter} THEN 0 ELSE 1 END`
        : sql<number>`1`,
    })
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .where(and(verifiedWithAjuz, ne(verses.id, featured.id), ne(verses.ajuz, featured.ajuz!)))
    .orderBy(
      sql`CASE WHEN ${verses.rhymeLetter} = ${featured.rhymeLetter ?? ''} THEN 0 ELSE 1 END`,
      dayKey ? asc(verses.id) : sql`random()`,
    )
    .limit(12);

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
