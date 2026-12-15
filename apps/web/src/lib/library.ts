import 'server-only';
import { publicSourceTitle } from './public-source';
import {
  correctPoetEra,
  correctedPoetEraSlug,
  POET_ERA_CORRECTIONS,
  POET_ERAS,
  poetEraOrder,
} from '@workspace/archive-client/poet-eras';
import { normalizeForSearch } from '@workspace/arabic';
import { schema } from '@workspace/db';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  ne,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { type CuratedVerseLookup, pairKey, type VersePair } from './curated-pairs';
import { getDb } from './db';
import { CURATED_HERO_VERSE_REFS } from './hero-verses';
import { citeSource, profileFromRecord, type PoetProfile } from '@workspace/db/poet-profile';
import {
  LIBRARY_PAGE_SIZE,
  verseWordPatterns,
  wawVariants,
  type LibraryQuery,
} from './library-params';
import { POEM_NAMES, poemSlugsNamed } from './poem-names';

const { verses, poems, poets, sources, meters, eras, posts, savedItems } = schema;

/** Only published poems that were not rejected on review are ever shown. */
export const visiblePoem = and(
  eq(poems.isPublished, true),
  ne(poems.verificationStatus, 'rejected'),
);

const curatedHeroVerseMatch =
  CURATED_HERO_VERSE_REFS.length > 0
    ? or(
        ...CURATED_HERO_VERSE_REFS.map((r) =>
          and(eq(poems.slug, r.poemSlug), eq(verses.position, r.position)),
        ),
      )
    : sql`false`;

export const curatedHeroVerseWhere = and(
  visiblePoem,
  eq(poems.verificationStatus, 'verified'),
  isNotNull(verses.ajuz),
  curatedHeroVerseMatch,
);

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
  totalCapped: boolean;
  hasMore: boolean;
  /** The phrase matched nothing, so the hits contain its words in any order. */
  relaxedWords?: boolean;
}

const ERA_CORRECTED_SLUGS = Object.keys(POET_ERA_CORRECTIONS);
const ERA_CORRECTIONS_BY_SLUG = Object.entries(POET_ERA_CORRECTIONS);

function poetEraFilter(era: string): SQL {
  const incoming = ERA_CORRECTIONS_BY_SLUG.filter(([, replacement]) => replacement === era).map(
    ([slug]) => slug,
  );
  const unchanged = and(eq(poets.eraSlug, era), notInArray(poets.slug, ERA_CORRECTED_SLUGS))!;
  return incoming.length ? or(unchanged, inArray(poets.slug, incoming))! : unchanged;
}

const TOTAL_COUNT_CAP = 1000;
const FUZZY_MIN_QUERY_LENGTH = 3;

interface RankedVerseRow {
  id: string;
  sadr: string;
  ajuz: string | null;
  sourceLine: number | null;
  position: number;
  poemSlug: string;
  poemTitle: string | null;
  poetSlug: string | null;
  poetName: string | null;
  poetNameNorm: string | null;
  meterName: string | null;
  verificationStatus: 'unreviewed' | 'verified' | 'needs_correction' | 'rejected';
  rankGroup: 1 | 2 | 3;
  similarity: number;
}

function compareRankedRows(a: RankedVerseRow, b: RankedVerseRow): number {
  if (a.rankGroup !== b.rankGroup) return a.rankGroup - b.rankGroup;
  if (a.rankGroup === 3 && a.similarity !== b.similarity) {
    return b.similarity - a.similarity;
  }
  const poetCmp = (a.poetNameNorm ?? '\uffff').localeCompare(b.poetNameNorm ?? '\uffff');
  if (poetCmp !== 0) return poetCmp;
  const slugCmp = a.poemSlug.localeCompare(b.poemSlug);
  if (slugCmp !== 0) return slugCmp;
  return a.position - b.position;
}

/**
 * Verse search: diacritics-insensitive and spelling-variant tolerant (both sides
 * are normalised by packages/arabic), partial (substring), and fuzzy (pg_trgm
 * word similarity). A query also matches poet names and poem titles.
 *
 * Uses three index-backed candidate branches instead of a cross-table OR:
 *   1. Exact normalized substring in `verses.text_norm` (GIN trigram index).
 *   2. Poet name / poem title discovery (GIN trigram indexes → `poem_id` index).
 *   3. Fuzzy `pg_trgm` fallback on `verses.text_norm` (only when needed).
 *
 * Ranking: exact verse text (1) > poet/title match (2) > fuzzy match (3).
 */
export async function searchVerses(query: LibraryQuery): Promise<VerseSearchResult> {
  const db = getDb();
  const baseConditions: SQL[] = [visiblePoem!];
  if (query.era) baseConditions.push(poetEraFilter(query.era));
  if (query.meter) baseConditions.push(eq(poems.meterSlug, query.meter));
  if (query.rhyme) baseConditions.push(eq(verses.rhymeLetter, query.rhyme));
  if (query.start) baseConditions.push(eq(verses.firstLetter, query.start));
  if (query.poet) baseConditions.push(eq(poets.slug, query.poet));
  if (query.verified) baseConditions.push(eq(poems.verificationStatus, 'verified'));

  const q = query.qNorm;
  const offset = (query.page - 1) * LIBRARY_PAGE_SIZE;
  const need = offset + LIBRARY_PAGE_SIZE + 1;

  // Whole-word and positional modes apply only to verse text, not its metadata.
  const wordGroups = verseWordPatterns(query);
  for (const patterns of wordGroups) {
    baseConditions.push(
      or(
        ...patterns.map((pattern) =>
          and(
            // Keep a trigram-indexable candidate predicate before exact word checking.
            sql`${verses.textNorm} LIKE ${'%' + pattern.replace(/%/gu, '').trim() + '%'}`,
            sql`(' ' || ${verses.textNorm} || ' ') LIKE ${pattern}`,
          ),
        ),
      )!,
    );
  }

  // Filter-only or exact word matching: one filtered query + capped count.
  if (!q || wordGroups.length) {
    const [rows, countRows] = await Promise.all([
      db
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
        })
        .from(verses)
        .innerJoin(poems, eq(poems.id, verses.poemId))
        .leftJoin(poets, eq(poets.id, poems.poetId))
        .leftJoin(meters, eq(meters.slug, poems.meterSlug))
        .where(and(...baseConditions))
        .orderBy(asc(poets.nameNorm), asc(poems.slug), asc(verses.position))
        .limit(LIBRARY_PAGE_SIZE + 1)
        .offset(offset),
      db
        .select({ id: verses.id })
        .from(verses)
        .innerJoin(poems, eq(poems.id, verses.poemId))
        .leftJoin(poets, eq(poets.id, poems.poetId))
        .where(and(...baseConditions))
        .limit(TOTAL_COUNT_CAP + 1),
    ]);

    const hasMore = rows.length > LIBRARY_PAGE_SIZE;
    const page = rows.slice(0, LIBRARY_PAGE_SIZE);
    const totalCapped = countRows.length > TOTAL_COUNT_CAP;
    return {
      hits: page.map(({ verificationStatus, ...hit }) => ({
        ...hit,
        verified: verificationStatus === 'verified',
      })),
      total: totalCapped ? TOTAL_COUNT_CAP : countRows.length,
      totalCapped,
      hasMore,
    };
  }

  const pattern = `%${q}%`;
  const selectFields = {
    id: verses.id,
    sadr: verses.sadr,
    ajuz: verses.ajuz,
    sourceLine: verses.sourceLine,
    position: verses.position,
    poemSlug: poems.slug,
    poemTitle: poems.titleAr,
    poetSlug: poets.slug,
    poetName: poets.nameAr,
    poetNameNorm: poets.nameNorm,
    meterName: meters.nameAr,
    verificationStatus: poems.verificationStatus,
  };

  // Branch 1 (exact normalized verse text) and Branch 2 (poet/title poem IDs)
  // always run in parallel so poet/title discovery is never skipped.
  // Branch 1 uses a MATERIALIZED CTE on `verses` so PostgreSQL always hits the
  // GIN trigram index (`verses_text_norm_trgm_idx`) instead of scanning `poems`
  // when sorting by `poets.name_norm`.
  const phraseMatch = or(
    ...wawVariants(q, query.q).map((variant) => sql`${verses.textNorm} LIKE ${`%${variant}%`}`),
  )!;
  const verseOnlyFilters: SQL[] = [phraseMatch];
  if (query.rhyme) verseOnlyFilters.push(eq(verses.rhymeLetter, query.rhyme));
  if (query.start) verseOnlyFilters.push(eq(verses.firstLetter, query.start));
  const exactCandLimit = Math.max(need * 4, 2000);

  const namedSlugs = poemSlugsNamed(q);
  const poemConditions: SQL[] = [
    visiblePoem!,
    or(
      sql`${poets.nameNorm} LIKE ${pattern}`,
      sql`${poems.titleNorm} LIKE ${pattern}`,
      ...(namedSlugs.length > 0 ? [inArray(poems.slug, namedSlugs)] : []),
    )!,
  ];
  if (query.era) poemConditions.push(poetEraFilter(query.era));
  if (query.meter) poemConditions.push(eq(poems.meterSlug, query.meter));
  if (query.poet) poemConditions.push(eq(poets.slug, query.poet));
  if (query.verified) poemConditions.push(eq(poems.verificationStatus, 'verified'));

  const poemJoinFilters: SQL[] = [visiblePoem!];
  if (query.era) poemJoinFilters.push(poetEraFilter(query.era));
  if (query.meter) poemJoinFilters.push(eq(poems.meterSlug, query.meter));
  if (query.poet) poemJoinFilters.push(eq(poets.slug, query.poet));
  if (query.verified) poemJoinFilters.push(eq(poems.verificationStatus, 'verified'));

  const [exactRaw, matchingPoems] = await Promise.all([
    db.execute<{
      id: string;
      sadr: string;
      ajuz: string | null;
      source_line: number | null;
      position: number;
      poem_slug: string;
      poem_title: string | null;
      poet_slug: string | null;
      poet_name: string | null;
      poet_name_norm: string | null;
      meter_name: string | null;
      verification_status: 'unreviewed' | 'verified' | 'needs_correction' | 'rejected';
    }>(sql`
      WITH cand AS MATERIALIZED (
        SELECT id, poem_id, sadr, ajuz, source_line, "position"
        FROM verses
        WHERE ${and(...verseOnlyFilters)}
        LIMIT ${exactCandLimit}
      )
      SELECT cand.id, cand.sadr, cand.ajuz, cand.source_line, cand."position",
             poems.slug AS poem_slug, poems.title_ar AS poem_title,
             poets.slug AS poet_slug, poets.name_ar AS poet_name, poets.name_norm AS poet_name_norm,
             meters.name_ar AS meter_name, poems.verification_status
      FROM cand
      INNER JOIN poems ON poems.id = cand.poem_id
      LEFT JOIN poets ON poets.id = poems.poet_id
      LEFT JOIN meters ON meters.slug = poems.meter_slug
      WHERE ${and(...poemJoinFilters)}
      ORDER BY poets.name_norm ASC, poems.slug ASC, cand."position" ASC
      LIMIT ${need}
    `),
    db
      .select({ id: poems.id })
      .from(poems)
      .leftJoin(poets, eq(poets.id, poems.poetId))
      .where(and(...poemConditions))
      .orderBy(asc(poets.nameNorm), asc(poems.slug))
      .limit(need),
  ]);

  const exactRows: Omit<RankedVerseRow, 'rankGroup' | 'similarity'>[] = [...exactRaw].map((r) => ({
    id: r.id,
    sadr: r.sadr,
    ajuz: r.ajuz,
    sourceLine: r.source_line,
    position: r.position,
    poemSlug: r.poem_slug,
    poemTitle: r.poem_title,
    poetSlug: r.poet_slug,
    poetName: r.poet_name,
    poetNameNorm: r.poet_name_norm,
    meterName: r.meter_name,
    verificationStatus: r.verification_status,
  }));

  let titleRows: Omit<RankedVerseRow, 'rankGroup' | 'similarity'>[] = [];
  if (matchingPoems.length > 0) {
    const poemIds = matchingPoems.map((p) => p.id);
    const verseFilters: SQL[] = [inArray(verses.poemId, poemIds)];
    if (query.rhyme) verseFilters.push(eq(verses.rhymeLetter, query.rhyme));
    if (query.start) verseFilters.push(eq(verses.firstLetter, query.start));
    titleRows = await db
      .select(selectFields)
      .from(verses)
      .innerJoin(poems, eq(poems.id, verses.poemId))
      .leftJoin(poets, eq(poets.id, poems.poetId))
      .leftJoin(meters, eq(meters.slug, poems.meterSlug))
      .where(and(...verseFilters))
      .orderBy(asc(poets.nameNorm), asc(poems.slug), asc(verses.position))
      .limit(need);
  }

  // Merge Branches 1 & 2, keeping highest priority rankGroup per verse ID.
  const byId = new Map<string, RankedVerseRow>();
  for (const r of exactRows) {
    byId.set(r.id, { ...r, rankGroup: 1, similarity: 1 });
  }
  for (const r of titleRows) {
    if (!byId.has(r.id)) {
      byId.set(r.id, { ...r, rankGroup: 2, similarity: 0 });
    }
  }

  // Branch 3 (fuzzy fallback) only runs when Branches 1 + 2 do not fill need.
  let fuzzyChecked = false;
  let fuzzyRowsCount = 0;
  if (byId.size < need && q.length >= FUZZY_MIN_QUERY_LENGTH) {
    fuzzyChecked = true;
    const fuzzyOnlyFilters: SQL[] = [sql`${q} <% ${verses.textNorm}`];
    if (query.rhyme) fuzzyOnlyFilters.push(eq(verses.rhymeLetter, query.rhyme));
    if (query.start) fuzzyOnlyFilters.push(eq(verses.firstLetter, query.start));
    const fuzzyCandLimit = Math.max(need * 4, 500);

    const fuzzyRaw = await db.execute<{
      id: string;
      sadr: string;
      ajuz: string | null;
      source_line: number | null;
      position: number;
      poem_slug: string;
      poem_title: string | null;
      poet_slug: string | null;
      poet_name: string | null;
      poet_name_norm: string | null;
      meter_name: string | null;
      verification_status: 'unreviewed' | 'verified' | 'needs_correction' | 'rejected';
      sim: number;
    }>(sql`
      WITH cand AS MATERIALIZED (
        SELECT id, poem_id, sadr, ajuz, source_line, "position",
               word_similarity(${q}, text_norm) AS sim
        FROM verses
        WHERE ${and(...fuzzyOnlyFilters)}
        LIMIT ${fuzzyCandLimit}
      )
      SELECT cand.id, cand.sadr, cand.ajuz, cand.source_line, cand."position",
             poems.slug AS poem_slug, poems.title_ar AS poem_title,
             poets.slug AS poet_slug, poets.name_ar AS poet_name, poets.name_norm AS poet_name_norm,
             meters.name_ar AS meter_name, poems.verification_status,
             cand.sim
      FROM cand
      INNER JOIN poems ON poems.id = cand.poem_id
      LEFT JOIN poets ON poets.id = poems.poet_id
      LEFT JOIN meters ON meters.slug = poems.meter_slug
      WHERE ${and(...poemJoinFilters)}
      ORDER BY cand.sim DESC, poets.name_norm ASC, poems.slug ASC, cand."position" ASC
      LIMIT ${need}
    `);

    const fuzzyRows = [...fuzzyRaw];

    fuzzyRowsCount = fuzzyRows.length;
    for (const r of fuzzyRows) {
      if (!byId.has(r.id)) {
        byId.set(r.id, {
          id: r.id,
          sadr: r.sadr,
          ajuz: r.ajuz,
          sourceLine: r.source_line,
          position: r.position,
          poemSlug: r.poem_slug,
          poemTitle: r.poem_title,
          poetSlug: r.poet_slug,
          poetName: r.poet_name,
          poetNameNorm: r.poet_name_norm,
          meterName: r.meter_name,
          verificationStatus: r.verification_status,
          rankGroup: 3,
          similarity: Number(r.sim),
        });
      }
    }
  }

  if (byId.size === 0 && q.includes(' ')) {
    const relaxed = await searchVerses({ ...query, matchWords: true });
    return { ...relaxed, relaxedWords: relaxed.total > 0 };
  }

  const merged = [...byId.values()].sort(compareRankedRows);
  const page = merged.slice(offset, offset + LIBRARY_PAGE_SIZE);
  const hasMore = merged.length > offset + LIBRARY_PAGE_SIZE;

  // Determine accurate total (capped at TOTAL_COUNT_CAP = 1000 when large).
  let total = merged.length;
  let totalCapped = false;
  if (
    exactRows.length >= need ||
    titleRows.length >= need ||
    fuzzyRowsCount >= need ||
    merged.length > TOTAL_COUNT_CAP ||
    (!fuzzyChecked && q.length >= FUZZY_MIN_QUERY_LENGTH && hasMore)
  ) {
    const idCap = TOTAL_COUNT_CAP + 1;
    const countIds = new Set<string>(byId.keys());
    if (countIds.size <= TOTAL_COUNT_CAP) {
      const extraQueries: Promise<{ id: string }[]>[] = [];
      if (exactRows.length >= need) {
        extraQueries.push(
          db
            .select({ id: verses.id })
            .from(verses)
            .innerJoin(poems, eq(poems.id, verses.poemId))
            .leftJoin(poets, eq(poets.id, poems.poetId))
            .where(and(...baseConditions, phraseMatch))
            .limit(idCap),
        );
      }
      if (titleRows.length >= need && matchingPoems.length > 0) {
        const poemIds = matchingPoems.map((p) => p.id);
        const verseFilters: SQL[] = [inArray(verses.poemId, poemIds)];
        if (query.rhyme) verseFilters.push(eq(verses.rhymeLetter, query.rhyme));
        if (query.start) verseFilters.push(eq(verses.firstLetter, query.start));
        extraQueries.push(
          db
            .select({ id: verses.id })
            .from(verses)
            .where(and(...verseFilters))
            .limit(idCap),
        );
      }
      const extraBatches = await Promise.all(extraQueries);
      for (const batch of extraBatches) {
        for (const row of batch) countIds.add(row.id);
      }
      if (countIds.size <= TOTAL_COUNT_CAP && q.length >= FUZZY_MIN_QUERY_LENGTH && !fuzzyChecked) {
        const fuzzyIds = await db
          .select({ id: verses.id })
          .from(verses)
          .innerJoin(poems, eq(poems.id, verses.poemId))
          .leftJoin(poets, eq(poets.id, poems.poetId))
          .where(and(...baseConditions, sql`${q} <% ${verses.textNorm}`))
          .limit(idCap);
        for (const row of fuzzyIds) countIds.add(row.id);
      }
    }
    if (countIds.size > TOTAL_COUNT_CAP) {
      total = TOTAL_COUNT_CAP;
      totalCapped = true;
    } else {
      total = countIds.size;
    }
  }

  return {
    hits: page.map(
      ({
        verificationStatus,
        position: _position,
        poetNameNorm: _poetNameNorm,
        rankGroup: _rankGroup,
        similarity: _similarity,
        ...hit
      }) => ({
        ...hit,
        verified: verificationStatus === 'verified',
      }),
    ),
    total,
    totalCapped,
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
  /** The title the poet is known by, from their biography; absent when none is written. */
  epithet?: string | null;
  knownFor?: string[];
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
      fameRank: poets.fameRank,
      nameNorm: poets.nameNorm,
      deathYearAh: poets.deathYearAh,
      deathYearCe: poets.deathYearCe,
      poemCount: count(poems.id),
    })
    .from(poets)
    .innerJoin(poems, and(eq(poems.poetId, poets.id), visiblePoem))
    .leftJoin(eras, eq(eras.slug, poets.eraSlug))
    .groupBy(poets.id, eras.slug);
}

/**
 * Adds each poet's epithet and what they are known for. Read apart from the main query so that a
 * database without the biography migration still lists poets, just without these.
 */
async function withBlurbs(list: PoetSummary[]): Promise<PoetSummary[]> {
  if (list.length === 0) return list;
  try {
    const rows = await getDb()
      .select({ id: poets.id, epithet: poets.epithet, knownFor: poets.knownFor })
      .from(poets)
      .where(
        inArray(
          poets.id,
          list.map((poet) => poet.id),
        ),
      );
    const byId = new Map(rows.map((row) => [row.id, row]));
    return list.map((poet) => ({
      ...poet,
      epithet: byId.get(poet.id)?.epithet ?? null,
      knownFor: byId.get(poet.id)?.knownFor ?? [],
    }));
  } catch (error) {
    console.error('poet epithets unavailable (is migration 0014 applied?)', error);
    return list;
  }
}

/** Searchable text of every written biography, kept briefly in memory (about 90 short rows). */
let bioIndex: { loadedAt: number; rows: { id: string; haystack: string }[] } | null = null;
const BIO_INDEX_TTL_MS = 10 * 60_000;

async function poetIdsMatchingBiography(qNorm: string): Promise<string[]> {
  try {
    if (!bioIndex || Date.now() - bioIndex.loadedAt > BIO_INDEX_TTL_MS) {
      const rows = await getDb()
        .select({
          id: poets.id,
          epithet: poets.epithet,
          birthplace: poets.birthplace,
          knownFor: poets.knownFor,
          bioAr: poets.bioAr,
        })
        .from(poets)
        .where(isNotNull(poets.bioAr));
      bioIndex = {
        loadedAt: Date.now(),
        rows: rows.map((row) => ({
          id: row.id,
          haystack: normalizeForSearch(
            [row.epithet, row.birthplace, ...(row.knownFor ?? []), row.bioAr]
              .filter(Boolean)
              .join(' '),
          ),
        })),
      };
    }
    return bioIndex.rows.filter((row) => row.haystack.includes(qNorm)).map((row) => row.id);
  } catch (error) {
    console.error('poet biography search unavailable (is migration 0014 applied?)', error);
    return [];
  }
}

const POET_SEARCH_LIMIT = 5;
/** Shorter queries match too much biography text to be useful. */
const BIO_SEARCH_MIN_LENGTH = 3;

/**
 * Poets whose name matches the query, then (while there is room) poets whose epithet,
 * birthplace, «known for» or biography mentions it. For the top of search results.
 */
export async function searchPoets(qNorm: string, era?: string | null): Promise<PoetSummary[]> {
  if (!qNorm) return [];
  const byName = await poetSummaryQuery()
    .where(era ? poetEraFilter(era) : undefined)
    .having(sql`${poets.nameNorm} LIKE ${`%${qNorm}%`} OR ${qNorm} <% ${poets.nameNorm}`)
    .orderBy(desc(sql`word_similarity(${qNorm}, ${poets.nameNorm})`))
    .limit(POET_SEARCH_LIMIT);
  let found = byName;
  if (byName.length < POET_SEARCH_LIMIT && qNorm.length >= BIO_SEARCH_MIN_LENGTH) {
    const taken = new Set(byName.map((poet) => poet.id));
    const ids = (await poetIdsMatchingBiography(qNorm)).filter((id) => !taken.has(id));
    if (ids.length > 0) {
      const byBio = await poetSummaryQuery()
        .where(era ? poetEraFilter(era) : undefined)
        .having(inArray(poets.id, ids))
        .orderBy(desc(count(poems.id)))
        .limit(POET_SEARCH_LIMIT - byName.length);
      found = [...byName, ...byBio];
    }
  }
  return withBlurbs(found.map(correctPoetEra));
}

export interface NamedPoem {
  slug: string;
  /** The name the poem is known by, as the reader would say it. */
  name: string;
  titleAr: string | null;
  poetName: string | null;
  verseCount: number;
}

/**
 * Poems known by a name the query matches («لامية العرب», «البردة», «نونية القحطاني»), in the
 * order of the names list. For the top of search results.
 */
export async function searchPoemsByName(qNorm: string, era?: string | null): Promise<NamedPoem[]> {
  const slugs = poemSlugsNamed(qNorm);
  if (slugs.length === 0) return [];
  const rows = await getDb()
    .select({
      slug: poems.slug,
      titleAr: poems.titleAr,
      poetName: poets.nameAr,
      verseCount: count(verses.id),
    })
    .from(poems)
    .leftJoin(poets, eq(poets.id, poems.poetId))
    .leftJoin(verses, eq(verses.poemId, poems.id))
    .where(and(visiblePoem, inArray(poems.slug, slugs), era ? poetEraFilter(era) : undefined))
    .groupBy(poems.id, poets.id);
  const bySlug = new Map(rows.map((row) => [row.slug, row]));
  return slugs.flatMap((slug) => {
    const row = bySlug.get(slug);
    if (!row) return [];
    const names = POEM_NAMES[slug] ?? [];
    const name = names.find((n) => normalizeForSearch(n).includes(qNorm)) ?? names[0] ?? slug;
    return [{ ...row, name }];
  });
}

/** All poets with published work, in era order. */
export async function listPoets(): Promise<PoetSummary[]> {
  const rows = await poetSummaryQuery().orderBy(asc(poets.nameNorm));
  return withBlurbs(
    rows.map(correctPoetEra).sort((a, b) => poetEraOrder(a.eraSlug) - poetEraOrder(b.eraSlug)),
  );
}

export interface PoetBioListItem extends PoetSummary {
  epithet: string | null;
  birthplace: string | null;
  /** The short form of the biography (one or two sentences). */
  bio: string;
  knownFor: string[];
  fameRank: number;
}

/**
 * Every poet with published work and a written biography, in era order and, within an era,
 * best-known first. Empty when the biography migration has not been applied.
 */
export async function listPoetsWithBios(): Promise<PoetBioListItem[]> {
  try {
    const originalList = await poetSummaryQuery()
      .having(isNotNull(poets.bioAr))
      .orderBy(asc(eras.sortOrder), asc(poets.fameRank), asc(poets.nameNorm));
    const list = originalList
      .map(correctPoetEra)
      .sort(
        (a, b) =>
          poetEraOrder(a.eraSlug) - poetEraOrder(b.eraSlug) ||
          (a.fameRank ?? 9999) - (b.fameRank ?? 9999) ||
          a.nameNorm.localeCompare(b.nameNorm, 'ar'),
      );
    if (list.length === 0) return [];
    const rows = await getDb()
      .select({
        id: poets.id,
        epithet: poets.epithet,
        birthplace: poets.birthplace,
        bioAr: poets.bioAr,
        knownFor: poets.knownFor,
        fameRank: poets.fameRank,
      })
      .from(poets)
      .where(
        inArray(
          poets.id,
          list.map((poet) => poet.id),
        ),
      );
    const byId = new Map(rows.map((row) => [row.id, row]));
    return list.flatMap((poet) => {
      const row = byId.get(poet.id);
      if (!row?.bioAr) return [];
      return [
        {
          ...poet,
          epithet: row.epithet,
          birthplace: row.birthplace,
          bio: row.bioAr,
          knownFor: row.knownFor ?? [],
          fameRank: row.fameRank ?? 9999,
        },
      ];
    });
  } catch (error) {
    console.error('poet biographies unavailable (is migration 0014 applied?)', error);
    return [];
  }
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
  poets: { slug: string; nameAr: string; eraSlug: string | null; meterSlugs: string[] }[];
}

/** Options for the filters, limited to what the published corpus actually contains. */
export async function getLibraryFacets(): Promise<LibraryFacets> {
  const db = getDb();
  const [eraRows, meterRows, rhymeRows, popularRhymeRows, startRows, popularStartRows, poetRows] =
    await Promise.all([
      db.selectDistinct({ slug: eras.slug, nameAr: eras.nameAr }).from(eras),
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
        .selectDistinct({
          slug: poets.slug,
          nameAr: poets.nameAr,
          nameNorm: poets.nameNorm,
          eraSlug: poets.eraSlug,
          meterSlug: poems.meterSlug,
        })
        .from(poets)
        .innerJoin(poems, and(eq(poems.poetId, poets.id), visiblePoem))
        .orderBy(asc(poets.nameNorm)),
    ]);
  const poetOptions = new Map<string, LibraryFacets['poets'][number]>();
  for (const row of poetRows) {
    const option = poetOptions.get(row.slug) ?? {
      slug: row.slug,
      nameAr: row.nameAr,
      eraSlug: correctedPoetEraSlug(row.slug) ?? row.eraSlug,
      meterSlugs: [],
    };
    if (row.meterSlug && !option.meterSlugs.includes(row.meterSlug))
      option.meterSlugs.push(row.meterSlug);
    poetOptions.set(row.slug, option);
  }
  const activeEras = new Set(
    poetRows.map(({ slug, eraSlug }) => correctedPoetEraSlug(slug) ?? eraSlug),
  );
  const eraNames = new Map(eraRows.map((row) => [row.slug, row.nameAr]));
  const activeEraRows = [...activeEras]
    .flatMap((slug) => {
      if (!slug) return [];
      const nameAr =
        eraNames.get(slug) ??
        (Object.hasOwn(POET_ERAS, slug) ? POET_ERAS[slug as keyof typeof POET_ERAS].nameAr : null);
      return nameAr ? [{ slug, nameAr }] : [];
    })
    .sort((a, b) => poetEraOrder(a.slug) - poetEraOrder(b.slug));
  return {
    eras: activeEraRows,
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
    poets: [...poetOptions.values()],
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
  /** The biography stored on the poet's record, with its source; null when none is written. */
  profile: PoetProfile | null;
  poems: PoemListItem[];
}

/**
 * The biography stored on a poet's record. Read on its own so that a database that has not
 * had the biography migration yet still serves the poet's page, just without the biography.
 */
export async function getPoetProfileRecord(slug: string): Promise<PoetProfile | null> {
  try {
    const [row] = await getDb()
      .select({
        bioAr: poets.bioAr,
        bioLifeAr: poets.bioLifeAr,
        bioPoetryAr: poets.bioPoetryAr,
        epithet: poets.epithet,
        birthplace: poets.birthplace,
        knownFor: poets.knownFor,
        fameRank: poets.fameRank,
        sourceTitle: sources.title,
        sourceAuthor: sources.authorOrEditor,
      })
      .from(poets)
      .leftJoin(sources, eq(sources.id, poets.bioSourceId))
      .where(eq(poets.slug, slug))
      .limit(1);
    if (!row) return null;
    return profileFromRecord({
      slug,
      bioAr: row.bioAr,
      bioLifeAr: row.bioLifeAr,
      bioPoetryAr: row.bioPoetryAr,
      epithet: row.epithet,
      birthplace: row.birthplace,
      knownFor: row.knownFor,
      fameRank: row.fameRank,
      reference: row.sourceTitle
        ? citeSource({
            title: publicSourceTitle(row.sourceTitle),
            authorOrEditor: row.sourceAuthor,
          })
        : null,
    });
  } catch (error) {
    console.error('poet biography unavailable (is migration 0014 applied?)', error);
    return null;
  }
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
    poet: { ...correctPoetEra(poet), poemCount: poemRows.length },
    profile: await getPoetProfileRecord(poet.slug),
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
  const corrected = correctedPoetEraSlug(row.poetSlug);
  return {
    slug: row.poetSlug,
    nameAr: row.poetName,
    fullNameAr: row.poetFullName,
    eraName: corrected ? POET_ERAS[corrected].nameAr : row.eraName,
    deathYearAh: row.poetDeathAh,
    deathYearCe: row.poetDeathCe,
  };
}

export interface PoemLink {
  slug: string;
  titleAr: string | null;
  /** Opening hemistich, the display title of an untitled poem. */
  firstSadr: string | null;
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
    source: {
      title: publicSourceTitle(row.sourceTitle),
      url: row.sourceUrl,
      license: row.sourceLicense,
    },
  };
}

/** The few facts needed to attach something (a recording) to a poem by its id. */
export async function getPoemPageById(id: string) {
  const [row] = await getDb()
    .select({
      id: poems.id,
      slug: poems.slug,
      titleAr: poems.titleAr,
      poetName: poets.nameAr,
      firstSadr: sql<
        string | null
      >`(SELECT v.sadr FROM ${verses} v WHERE v.poem_id = ${poems.id} ORDER BY v.position LIMIT 1)`,
    })
    .from(poems)
    .leftJoin(poets, eq(poets.id, poems.poetId))
    .where(and(eq(poems.id, id), visiblePoem))
    .limit(1);
  return row ?? null;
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
    prev_sadr: string | null;
    next_sadr: string | null;
  }>(sql`
    SELECT prev_slug, prev_title, next_slug, next_title, prev_sadr, next_sadr FROM (
      SELECT
        ${poems.slug} AS slug,
        lag(${poems.slug}) OVER w AS prev_slug,
        lag(${poems.titleAr}) OVER w AS prev_title,
        lead(${poems.slug}) OVER w AS next_slug,
        lead(${poems.titleAr}) OVER w AS next_title,
        lag(first_sadr) OVER w AS prev_sadr,
        lead(first_sadr) OVER w AS next_sadr
      FROM (
        SELECT ${poems}.*, (SELECT v.sadr FROM ${verses} v WHERE v.poem_id = ${poems.id} ORDER BY v.position LIMIT 1) AS first_sadr
        FROM ${poems}
      ) AS ${poems}
      WHERE ${poems.poetId} = ${poetId} AND ${visiblePoem}
      WINDOW w AS (ORDER BY ${poems.titleNorm} ASC NULLS LAST, ${poems.slug} ASC)
    ) AS ordered
    WHERE slug = ${slug}
  `);
  const row = rows[0];
  return {
    previous: row?.prev_slug
      ? { slug: row.prev_slug, titleAr: row.prev_title, firstSadr: row.prev_sadr }
      : null,
    next: row?.next_slug
      ? { slug: row.next_slug, titleAr: row.next_title, firstSadr: row.next_sadr }
      : null,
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

export async function getCuratedHeroVerse(excludeId?: string): Promise<FeaturedVerse | null> {
  if (CURATED_HERO_VERSE_REFS.length === 0) return null;

  const db = getDb();
  const conditions: SQL[] = [curatedHeroVerseWhere!];
  if (excludeId) conditions.push(ne(verses.id, excludeId));

  const run = (where: SQL | undefined) =>
    db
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
      .where(where)
      .orderBy(sql`random()`)
      .limit(1);

  let [row] = await run(and(...conditions));
  if (!row && excludeId) {
    [row] = await run(curatedHeroVerseWhere);
  }

  const dbVerse: FeaturedVerse | null = row
    ? {
        id: row.id,
        sadr: row.sadr,
        ajuz: row.ajuz,
        rhymeLetter: row.rhymeLetter,
        poem: { slug: row.poemSlug, titleAr: row.poemTitle, meterName: row.meterName },
        poet: toPoetRef(row),
        provenance: toProvenance(row),
      }
    : null;

  return dbVerse;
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

/**
 * Which pairs are published in the curated library, and the exact text of those actually verified.
 */
export async function findCuratedVerses(pairs: VersePair[]): Promise<CuratedVerseLookup> {
  if (pairs.length === 0) return { curated: [], verified: {} };
  const rows = await getDb()
    .select({
      slug: poems.slug,
      position: verses.position,
      sadr: verses.sadr,
      ajuz: verses.ajuz,
      verificationStatus: poems.verificationStatus,
    })
    .from(verses)
    .innerJoin(poems, and(eq(poems.id, verses.poemId), visiblePoem))
    .where(
      or(
        ...pairs.map((pair) => and(eq(poems.slug, pair.slug), eq(verses.position, pair.position))),
      ),
    );
  return {
    curated: rows.map((row) => pairKey(row.slug, row.position)),
    verified: Object.fromEntries(
      rows
        .filter((row) => row.verificationStatus === 'verified')
        .map((row) => [pairKey(row.slug, row.position), { sadr: row.sadr, ajuz: row.ajuz }]),
    ),
  };
}
