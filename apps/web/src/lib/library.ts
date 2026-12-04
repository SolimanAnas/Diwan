import 'server-only';
import { schema } from '@workspace/db';
import { and, asc, count, desc, eq, ne, or, sql, type SQL } from 'drizzle-orm';
import { getDb } from './db';
import { LIBRARY_PAGE_SIZE, type LibraryQuery } from './library-params';

const { verses, poems, poets, sources, meters, eras, posts, savedItems } = schema;

/** Only published poems that were not rejected on review are ever shown. */
const visiblePoem = and(eq(poems.isPublished, true), ne(poems.verificationStatus, 'rejected'));

export interface VerseHit {
  id: string;
  sadr: string;
  ajuz: string | null;
  sourceLine: number | null;
  poemSlug: string;
  poemTitle: string | null;
  poetSlug: string | null;
  poetName: string | null;
  meterName: string | null;
  verified: boolean;
}

export interface VerseSearchResult {
  hits: VerseHit[];
  total: number;
  hasMore: boolean;
}

/**
 * Verse search: diacritics-insensitive and spelling-variant tolerant (both sides
 * are normalised by packages/arabic), partial (substring), and fuzzy (pg_trgm
 * word similarity). A query also matches poet names and poem titles. Ranking:
 * verse text containing the query, then poet/title matches, then fuzzy matches.
 */
export async function searchVerses(query: LibraryQuery): Promise<VerseSearchResult> {
  const conditions: SQL[] = [visiblePoem!];
  if (query.era) conditions.push(eq(poets.eraSlug, query.era));
  if (query.meter) conditions.push(eq(poems.meterSlug, query.meter));
  if (query.rhyme) conditions.push(eq(verses.rhymeLetter, query.rhyme));
  if (query.start) conditions.push(eq(verses.firstLetter, query.start));
  if (query.poet) conditions.push(eq(poets.slug, query.poet));
  if (query.verified) conditions.push(eq(poems.verificationStatus, 'verified'));

  const q = query.qNorm;
  const contains = q ? sql`${verses.textNorm} LIKE ${`%${q}%`}` : sql`false`;
  if (q) {
    conditions.push(
      or(
        contains,
        sql`${q} <% ${verses.textNorm}`,
        sql`${poets.nameNorm} LIKE ${`%${q}%`}`,
        sql`${poems.titleNorm} LIKE ${`%${q}%`}`,
      )!,
    );
  }

  const offset = (query.page - 1) * LIBRARY_PAGE_SIZE;
  const rows = await getDb()
    .select({
      id: verses.id,
      sadr: verses.sadr,
      ajuz: verses.ajuz,
      sourceLine: verses.sourceLine,
      poemSlug: poems.slug,
      poemTitle: poems.titleAr,
      poetSlug: poets.slug,
      poetName: poets.nameAr,
      meterName: meters.nameAr,
      verificationStatus: poems.verificationStatus,
      total: sql<number>`count(*) over ()`.mapWith(Number),
    })
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .leftJoin(poets, eq(poets.id, poems.poetId))
    .leftJoin(meters, eq(meters.slug, poems.meterSlug))
    .where(and(...conditions))
    .orderBy(
      ...(q ? [desc(contains), desc(sql`word_similarity(${q}, ${verses.textNorm})`)] : []),
      asc(poets.nameNorm),
      asc(poems.slug),
      asc(verses.position),
    )
    .limit(LIBRARY_PAGE_SIZE + 1)
    .offset(offset);

  const hasMore = rows.length > LIBRARY_PAGE_SIZE;
  const page = rows.slice(0, LIBRARY_PAGE_SIZE);
  return {
    hits: page.map(({ verificationStatus, total: _total, ...hit }) => ({
      ...hit,
      verified: verificationStatus === 'verified',
    })),
    total: rows[0]?.total ?? 0,
    hasMore,
  };
}

export interface PoetSummary {
  id: string;
  slug: string;
  nameAr: string;
  fullNameAr: string | null;
  eraSlug: string | null;
  eraName: string | null;
  deathYearAh: number | null;
  deathYearCe: number | null;
  poemCount: number;
}

function poetSummaryQuery() {
  return getDb()
    .select({
      id: poets.id,
      slug: poets.slug,
      nameAr: poets.nameAr,
      fullNameAr: poets.fullNameAr,
      eraSlug: poets.eraSlug,
      eraName: eras.nameAr,
      eraOrder: eras.sortOrder,
      deathYearAh: poets.deathYearAh,
      deathYearCe: poets.deathYearCe,
      poemCount: count(poems.id),
    })
    .from(poets)
    .innerJoin(poems, and(eq(poems.poetId, poets.id), visiblePoem))
    .leftJoin(eras, eq(eras.slug, poets.eraSlug))
    .groupBy(poets.id, eras.slug);
}

/** Poets whose name matches the query (for the top of search results). */
export async function searchPoets(qNorm: string): Promise<PoetSummary[]> {
  if (!qNorm) return [];
  return poetSummaryQuery()
    .having(sql`${poets.nameNorm} LIKE ${`%${qNorm}%`} OR ${qNorm} <% ${poets.nameNorm}`)
    .orderBy(desc(sql`word_similarity(${qNorm}, ${poets.nameNorm})`))
    .limit(5);
}

/** All poets with published work, in era order. */
export async function listPoets(): Promise<PoetSummary[]> {
  return poetSummaryQuery().orderBy(asc(eras.sortOrder), asc(poets.nameNorm));
}

export interface LibraryStats {
  verses: number;
  poems: number;
  poets: number;
}

/** Totals for the published, non-rejected library corpus. */
export async function getLibraryStats(): Promise<LibraryStats> {
  const db = getDb();
  const [[verseRow], [poemRow]] = await Promise.all([
    db
      .select({ verses: count(verses.id) })
      .from(verses)
      .innerJoin(poems, and(eq(poems.id, verses.poemId), visiblePoem)),
    db
      .select({
        poems: count(poems.id),
        poets: sql<number>`count(DISTINCT ${poems.poetId})`.mapWith(Number),
      })
      .from(poems)
      .where(visiblePoem),
  ]);
  return {
    verses: verseRow?.verses ?? 0,
    poems: poemRow?.poems ?? 0,
    poets: poemRow?.poets ?? 0,
  };
}

export interface LibraryFacets {
  eras: { slug: string; nameAr: string }[];
  meters: { slug: string; nameAr: string; verseCount: number }[];
  rhymes: { letter: string; verseCount: number }[];
  popularRhymes: { letter: string; verseCount: number }[];
  starts: { letter: string; verseCount: number }[];
  popularStarts: { letter: string; verseCount: number }[];
  poets: { slug: string; nameAr: string }[];
}

/** Options for the filters, limited to what the published corpus actually contains. */
export async function getLibraryFacets(): Promise<LibraryFacets> {
  const db = getDb();
  const [eraRows, meterRows, rhymeRows, popularRhymeRows, startRows, popularStartRows, poetRows] =
    await Promise.all([
      db
        .selectDistinct({ slug: eras.slug, nameAr: eras.nameAr, sortOrder: eras.sortOrder })
        .from(eras)
        .innerJoin(poets, eq(poets.eraSlug, eras.slug))
        .innerJoin(poems, and(eq(poems.poetId, poets.id), visiblePoem))
        .orderBy(asc(eras.sortOrder)),
      db
        .select({
          slug: meters.slug,
          nameAr: meters.nameAr,
          verseCount: count(verses.id),
        })
        .from(meters)
        .innerJoin(poems, and(eq(poems.meterSlug, meters.slug), visiblePoem))
        .innerJoin(verses, eq(verses.poemId, poems.id))
        .groupBy(meters.slug)
        .orderBy(asc(meters.sortOrder)),
      db
        .select({ letter: verses.rhymeLetter, verseCount: count(verses.id) })
        .from(verses)
        .innerJoin(poems, and(eq(poems.id, verses.poemId), visiblePoem))
        .where(sql`${verses.rhymeLetter} IS NOT NULL`)
        .groupBy(verses.rhymeLetter)
        .orderBy(asc(verses.rhymeLetter)),
      db
        .select({ letter: verses.rhymeLetter, verseCount: count(verses.id) })
        .from(verses)
        .innerJoin(
          poems,
          and(eq(poems.id, verses.poemId), visiblePoem, eq(poems.verificationStatus, 'verified')),
        )
        .where(sql`${verses.rhymeLetter} IS NOT NULL`)
        .groupBy(verses.rhymeLetter)
        .orderBy(asc(verses.rhymeLetter)),
      db
        .select({ letter: verses.firstLetter, verseCount: count(verses.id) })
        .from(verses)
        .innerJoin(poems, and(eq(poems.id, verses.poemId), visiblePoem))
        .groupBy(verses.firstLetter)
        .orderBy(asc(verses.firstLetter)),
      db
        .select({ letter: verses.firstLetter, verseCount: count(verses.id) })
        .from(verses)
        .innerJoin(
          poems,
          and(eq(poems.id, verses.poemId), visiblePoem, eq(poems.verificationStatus, 'verified')),
        )
        .groupBy(verses.firstLetter)
        .orderBy(asc(verses.firstLetter)),
      db
        .selectDistinct({ slug: poets.slug, nameAr: poets.nameAr, nameNorm: poets.nameNorm })
        .from(poets)
        .innerJoin(poems, and(eq(poems.poetId, poets.id), visiblePoem))
        .orderBy(asc(poets.nameNorm)),
    ]);
  return {
    eras: eraRows.map(({ slug, nameAr }) => ({ slug, nameAr })),
    meters: meterRows,
    rhymes: rhymeRows.map((row) => ({ letter: row.letter!, verseCount: row.verseCount })),
    popularRhymes: popularRhymeRows.map((row) => ({
      letter: row.letter!,
      verseCount: row.verseCount,
    })),
    starts: startRows.map((row) => ({ letter: row.letter, verseCount: row.verseCount })),
    popularStarts: popularStartRows.map((row) => ({
      letter: row.letter,
      verseCount: row.verseCount,
    })),
    poets: poetRows.map(({ slug, nameAr }) => ({ slug, nameAr })),
  };
}

/* ------------------------------------------------------------------------- */
/* Poet, poem and verse pages                                                 */
/* ------------------------------------------------------------------------- */

export type PoetPoemSort = 'popular' | 'title' | 'length';

export interface PoemListItem {
  id: string;
  slug: string;
  titleAr: string | null;
  meterName: string | null;
  rhymeLetter: string | null;
  completeness: 'complete' | 'excerpt';
  verseCount: number;
  verified: boolean;
  popularityScore: number;
  firstSadr: string;
  firstAjuz: string | null;
}

export interface PoetPage {
  poet: PoetSummary & { birthYearAh: number | null; birthYearCe: number | null };
  poems: PoemListItem[];
}

export async function getPoetPage(slug: string): Promise<PoetPage | null> {
  const db = getDb();
  const [poet] = await db
    .select({
      id: poets.id,
      slug: poets.slug,
      nameAr: poets.nameAr,
      fullNameAr: poets.fullNameAr,
      eraSlug: poets.eraSlug,
      eraName: eras.nameAr,
      birthYearAh: poets.birthYearAh,
      birthYearCe: poets.birthYearCe,
      deathYearAh: poets.deathYearAh,
      deathYearCe: poets.deathYearCe,
    })
    .from(poets)
    .leftJoin(eras, eq(eras.slug, poets.eraSlug))
    .where(eq(poets.slug, slug))
    .limit(1);
  if (!poet) return null;

  const poemRows = await db
    .select({
      id: poems.id,
      slug: poems.slug,
      titleAr: poems.titleAr,
      meterName: meters.nameAr,
      rhymeLetter: poems.rhymeLetter,
      completeness: poems.completeness,
      verificationStatus: poems.verificationStatus,
      verseCount:
        sql<number>`(SELECT count(*) FROM ${verses} WHERE ${verses.poemId} = ${poems.id})`.mapWith(
          Number,
        ),
      engagementCount: sql<number>`(
        (SELECT count(*) FROM ${posts} WHERE ${posts.poemId} = ${poems.id} AND ${posts.deletedAt} IS NULL AND ${posts.moderationState} = 'visible')
        + (SELECT count(*) FROM ${savedItems} WHERE ${savedItems.verseId} IN (SELECT ${verses.id} FROM ${verses} WHERE ${verses.poemId} = ${poems.id}))
      )`.mapWith(Number),
      firstSadr: sql<string>`(SELECT ${verses.sadr} FROM ${verses} WHERE ${verses.poemId} = ${poems.id} ORDER BY ${verses.position} LIMIT 1)`,
      firstAjuz: sql<
        string | null
      >`(SELECT ${verses.ajuz} FROM ${verses} WHERE ${verses.poemId} = ${poems.id} ORDER BY ${verses.position} LIMIT 1)`,
    })
    .from(poems)
    .leftJoin(meters, eq(meters.slug, poems.meterSlug))
    .where(and(eq(poems.poetId, poet.id), visiblePoem))
    .orderBy(asc(poems.titleNorm), asc(poems.slug));

  if (poemRows.length === 0) return null;
  return {
    poet: { ...poet, poemCount: poemRows.length },
    poems: poemRows.map(({ verificationStatus, engagementCount, ...rest }) => ({
      ...rest,
      verified: verificationStatus === 'verified',
      popularityScore:
        (verificationStatus === 'verified' ? 100_000 : 0) +
        engagementCount * 1_000 +
        rest.verseCount,
    })),
  };
}

export interface Provenance {
  attributionConfidence: 'established' | 'attributed' | 'disputed' | 'unknown';
  verificationStatus: 'unreviewed' | 'verified' | 'needs_correction' | 'rejected';
  verifiedAt: string | null;
  rightsStatus: 'public_domain' | 'licensed' | 'user_original' | 'unknown' | 'takedown';
  textOrigin: 'source_transcription' | 'editorial_transcription';
  source: { title: string; url: string | null; license: string | null };
}

/** A poet as shown alongside a poem or verse. */
export interface PoetRef {
  slug: string;
  nameAr: string;
  fullNameAr: string | null;
  eraName: string | null;
  deathYearAh: number | null;
  deathYearCe: number | null;
}

function poetRefColumns() {
  return {
    poetSlug: poets.slug,
    poetName: poets.nameAr,
    poetFullName: poets.fullNameAr,
    eraName: eras.nameAr,
    poetDeathAh: poets.deathYearAh,
    poetDeathCe: poets.deathYearCe,
  };
}

function toPoetRef(row: {
  poetSlug: string | null;
  poetName: string | null;
  poetFullName: string | null;
  eraName: string | null;
  poetDeathAh: number | null;
  poetDeathCe: number | null;
}): PoetRef | null {
  if (!row.poetSlug || !row.poetName) return null;
  return {
    slug: row.poetSlug,
    nameAr: row.poetName,
    fullNameAr: row.poetFullName,
    eraName: row.eraName,
    deathYearAh: row.poetDeathAh,
    deathYearCe: row.poetDeathCe,
  };
}

export interface PoemLink {
  slug: string;
  titleAr: string | null;
}

export interface PoemPage {
  id: string;
  slug: string;
  titleAr: string | null;
  meterName: string | null;
  rhymeLetter: string | null;
  completeness: 'complete' | 'excerpt';
  poet: PoetRef | null;
  provenance: Provenance;
  /** The poet's neighbouring poems, in the order the poet page lists them. */
  previousPoem: PoemLink | null;
  nextPoem: PoemLink | null;
  verses: {
    id: string;
    position: number;
    sourceLine: number | null;
    sadr: string;
    ajuz: string | null;
  }[];
}

function provenanceColumns() {
  return {
    attributionConfidence: poems.attributionConfidence,
    verificationStatus: poems.verificationStatus,
    verifiedAt: poems.verifiedAt,
    rightsStatus: poems.rightsStatus,
    textOrigin: poems.textOrigin,
    sourceTitle: sources.title,
    sourceUrl: sources.url,
    sourceLicense: sources.license,
  };
}

function toProvenance(row: {
  attributionConfidence: Provenance['attributionConfidence'];
  verificationStatus: Provenance['verificationStatus'];
  verifiedAt: Date | null;
  rightsStatus: Provenance['rightsStatus'];
  textOrigin: Provenance['textOrigin'];
  sourceTitle: string;
  sourceUrl: string | null;
  sourceLicense: string | null;
}): Provenance {
  return {
    attributionConfidence: row.attributionConfidence,
    verificationStatus: row.verificationStatus,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    rightsStatus: row.rightsStatus,
    textOrigin: row.textOrigin,
    source: { title: row.sourceTitle, url: row.sourceUrl, license: row.sourceLicense },
  };
}

export async function getPoemPage(slug: string): Promise<PoemPage | null> {
  const db = getDb();
  const [poem] = await db
    .select({
      id: poems.id,
      slug: poems.slug,
      titleAr: poems.titleAr,
      meterName: meters.nameAr,
      rhymeLetter: poems.rhymeLetter,
      completeness: poems.completeness,
      poetId: poems.poetId,
      ...poetRefColumns(),
      ...provenanceColumns(),
    })
    .from(poems)
    .innerJoin(sources, eq(sources.id, poems.sourceId))
    .leftJoin(poets, eq(poets.id, poems.poetId))
    .leftJoin(eras, eq(eras.slug, poets.eraSlug))
    .leftJoin(meters, eq(meters.slug, poems.meterSlug))
    .where(and(eq(poems.slug, slug), visiblePoem))
    .limit(1);
  if (!poem) return null;

  const neighbours = poem.poetId ? await getPoemNeighbours(poem.poetId, poem.slug) : null;

  const verseRows = await db
    .select({
      id: verses.id,
      position: verses.position,
      sourceLine: verses.sourceLine,
      sadr: verses.sadr,
      ajuz: verses.ajuz,
    })
    .from(verses)
    .where(eq(verses.poemId, poem.id))
    .orderBy(asc(verses.position));

  return {
    id: poem.id,
    slug: poem.slug,
    titleAr: poem.titleAr,
    meterName: poem.meterName,
    rhymeLetter: poem.rhymeLetter,
    completeness: poem.completeness,
    poet: toPoetRef(poem),
    provenance: toProvenance(poem),
    previousPoem: neighbours?.previous ?? null,
    nextPoem: neighbours?.next ?? null,
    verses: verseRows,
  };
}

/**
 * The poems before and after this one in the poet's list, ordered as on the poet
 * page (title, then slug; untitled poems last).
 */
async function getPoemNeighbours(
  poetId: string,
  slug: string,
): Promise<{ previous: PoemLink | null; next: PoemLink | null }> {
  const rows = await getDb().execute<{
    prev_slug: string | null;
    prev_title: string | null;
    next_slug: string | null;
    next_title: string | null;
  }>(sql`
    SELECT prev_slug, prev_title, next_slug, next_title FROM (
      SELECT
        ${poems.slug} AS slug,
        lag(${poems.slug}) OVER w AS prev_slug,
        lag(${poems.titleAr}) OVER w AS prev_title,
        lead(${poems.slug}) OVER w AS next_slug,
        lead(${poems.titleAr}) OVER w AS next_title
      FROM ${poems}
      WHERE ${poems.poetId} = ${poetId} AND ${visiblePoem}
      WINDOW w AS (ORDER BY ${poems.titleNorm} ASC NULLS LAST, ${poems.slug} ASC)
    ) AS ordered
    WHERE slug = ${slug}
  `);
  const row = rows[0];
  return {
    previous: row?.prev_slug ? { slug: row.prev_slug, titleAr: row.prev_title } : null,
    next: row?.next_slug ? { slug: row.next_slug, titleAr: row.next_title } : null,
  };
}

export interface VersePage {
  id: string;
  sadr: string;
  ajuz: string | null;
  position: number;
  sourceLine: number | null;
  rhymeLetter: string | null;
  poem: { slug: string; titleAr: string | null; meterName: string | null; verseCount: number };
  poet: PoetRef | null;
  provenance: Provenance;
  previous: { id: string } | null;
  next: { id: string } | null;
}

export async function getVersePage(id: string): Promise<VersePage | null> {
  const db = getDb();
  const [row] = await db
    .select({
      id: verses.id,
      sadr: verses.sadr,
      ajuz: verses.ajuz,
      position: verses.position,
      sourceLine: verses.sourceLine,
      rhymeLetter: verses.rhymeLetter,
      poemId: poems.id,
      poemSlug: poems.slug,
      poemTitle: poems.titleAr,
      meterName: meters.nameAr,
      ...poetRefColumns(),
      ...provenanceColumns(),
    })
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .innerJoin(sources, eq(sources.id, poems.sourceId))
    .leftJoin(poets, eq(poets.id, poems.poetId))
    .leftJoin(eras, eq(eras.slug, poets.eraSlug))
    .leftJoin(meters, eq(meters.slug, poems.meterSlug))
    .where(and(eq(verses.id, id), visiblePoem))
    .limit(1);
  if (!row) return null;

  const siblings = await db
    .select({ id: verses.id, position: verses.position })
    .from(verses)
    .where(eq(verses.poemId, row.poemId))
    .orderBy(asc(verses.position));
  const index = siblings.findIndex((sibling) => sibling.id === row.id);

  return {
    id: row.id,
    sadr: row.sadr,
    ajuz: row.ajuz,
    position: row.position,
    sourceLine: row.sourceLine,
    rhymeLetter: row.rhymeLetter,
    poem: {
      slug: row.poemSlug,
      titleAr: row.poemTitle,
      meterName: row.meterName,
      verseCount: siblings.length,
    },
    poet: toPoetRef(row),
    provenance: toProvenance(row),
    previous: index > 0 ? { id: siblings[index - 1]!.id } : null,
    next: index >= 0 && index < siblings.length - 1 ? { id: siblings[index + 1]!.id } : null,
  };
}

export interface FeaturedVerse {
  id: string;
  sadr: string;
  ajuz: string | null;
  rhymeLetter: string | null;
  poem: { slug: string; titleAr: string | null; meterName: string | null };
  poet: PoetRef | null;
  provenance: Provenance;
}

/**
 * A random verified verse, optionally different from `excludeId`. `ORDER BY
 * random()` suits the curated seed; switch to sampling once the corpus is large.
 */
export async function getRandomVerifiedVerse(excludeId?: string): Promise<FeaturedVerse | null> {
  const conditions: SQL[] = [visiblePoem!, eq(poems.verificationStatus, 'verified')];
  if (excludeId) conditions.push(ne(verses.id, excludeId));
  const [row] = await getDb()
    .select({
      id: verses.id,
      sadr: verses.sadr,
      ajuz: verses.ajuz,
      rhymeLetter: verses.rhymeLetter,
      poemSlug: poems.slug,
      poemTitle: poems.titleAr,
      meterName: meters.nameAr,
      ...poetRefColumns(),
      ...provenanceColumns(),
    })
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .innerJoin(sources, eq(sources.id, poems.sourceId))
    .leftJoin(poets, eq(poets.id, poems.poetId))
    .leftJoin(eras, eq(eras.slug, poets.eraSlug))
    .leftJoin(meters, eq(meters.slug, poems.meterSlug))
    .where(and(...conditions))
    .orderBy(sql`random()`)
    .limit(1);
  if (!row) return null;
  return {
    id: row.id,
    sadr: row.sadr,
    ajuz: row.ajuz,
    rhymeLetter: row.rhymeLetter,
    poem: { slug: row.poemSlug, titleAr: row.poemTitle, meterName: row.meterName },
    poet: toPoetRef(row),
    provenance: toProvenance(row),
  };
}
