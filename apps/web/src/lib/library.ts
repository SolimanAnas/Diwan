import 'server-only';
import { normalizeForSearch } from '@workspace/arabic';
import {
  correctPoetEra,
  correctedPoetEraSlug,
  POET_ERAS,
  poetEraOrder,
} from '@workspace/archive-client/poet-eras';
import type { LibraryPoem, LibraryPoet, LibraryVerse } from '@workspace/db/library';
import { citeSource, profileFromRecord, type PoetProfile } from '@workspace/db/poet-profile';
import { type CuratedVerseLookup, pairKey, type VersePair } from './curated-pairs';
import { CURATED_HERO_VERSE_REFS } from './hero-verses';
import type { LibraryQuery } from './library-params';
import { POEM_NAMES, poemSlugsNamed } from './poem-names';
import { publicSourceTitle } from './public-source';
import {
  compareKeys,
  getLibraryActivity,
  getPublishedLibrary,
  type PublishedLibrary,
  type PublishedVerse,
} from './published-library';
import { SIMILAR_ENOUGH } from './trigrams';
import {
  createPoetMatcher,
  poetEraSlug,
  searchVersesIn,
  verseFirstLetter,
  type VerseSearchResult,
} from './verse-search';

export type { VerseHit, VerseSearchResult } from './verse-search';

/*
 * What the library's pages show, read from the shipped library (see published-library.ts). None of
 * it depends on who is reading, and none of it needs the database to answer.
 */

/** Keep a list derived from the whole library for as long as that library is current. */
function oncePerLibrary<T>(derive: (library: PublishedLibrary) => T): () => Promise<T> {
  const derived = new WeakMap<PublishedLibrary, T>();
  return async () => {
    const library = await getPublishedLibrary();
    let value = derived.get(library);
    if (value === undefined) {
      value = derive(library);
      derived.set(library, value);
    }
    return value;
  };
}

/** Verses matching a reader's words and filters. */
export async function searchVerses(query: LibraryQuery): Promise<VerseSearchResult> {
  return searchVersesIn(await getPublishedLibrary(), query);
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

function toPoetSummary(library: PublishedLibrary, poet: LibraryPoet): PoetSummary {
  return correctPoetEra({
    id: poet.id,
    slug: poet.slug,
    nameAr: poet.nameAr,
    fullNameAr: poet.fullNameAr,
    eraSlug: poet.era?.slug ?? null,
    eraName: poet.era?.nameAr ?? null,
    deathYearAh: poet.deathYearAh,
    deathYearCe: poet.deathYearCe,
    poemCount: library.poemsByPoet.get(poet.slug)?.length ?? 0,
    epithet: poet.epithet,
    knownFor: poet.knownFor ?? [],
  });
}

/** Searchable text of every written biography. */
const bioTexts = oncePerLibrary(
  (library) =>
    new Map(
      library.poets
        .filter((poet) => poet.bioAr)
        .map((poet) => [
          poet,
          normalizeForSearch(
            [poet.epithet, poet.birthplace, ...(poet.knownFor ?? []), poet.bioAr]
              .filter(Boolean)
              .join(' '),
          ),
        ]),
    ),
);

const POET_SEARCH_LIMIT = 5;
/** Shorter queries match too much biography text to be useful. */
const BIO_SEARCH_MIN_LENGTH = 3;

/**
 * Poets whose name matches the query, then (while there is room) poets whose epithet,
 * birthplace, «known for» or biography mentions it. Equal matches come best-known first. For the
 * top of search results.
 */
export async function searchPoets(qNorm: string, era?: string | null): Promise<PoetSummary[]> {
  if (!qNorm) return [];
  const library = await getPublishedLibrary();
  const poets = library.poets.filter((poet) => !era || poetEraSlug(poet) === era);
  const similarity = createPoetMatcher(library, qNorm);
  const poemCount = (poet: LibraryPoet) => library.poemsByPoet.get(poet.slug)!.length;
  const byFame = (a: LibraryPoet, b: LibraryPoet) => (a.fameRank ?? 9999) - (b.fameRank ?? 9999);
  const found = poets
    .map((poet) => ({ poet, score: similarity(poet) }))
    .filter(({ poet, score }) => score >= SIMILAR_ENOUGH || poet.nameNorm.includes(qNorm))
    .sort((a, b) => b.score - a.score || byFame(a.poet, b.poet))
    .slice(0, POET_SEARCH_LIMIT)
    .map(({ poet }) => poet);
  if (found.length < POET_SEARCH_LIMIT && qNorm.length >= BIO_SEARCH_MIN_LENGTH) {
    const texts = await bioTexts();
    found.push(
      ...poets
        .filter((poet) => !found.includes(poet) && texts.get(poet)?.includes(qNorm))
        .sort((a, b) => poemCount(b) - poemCount(a) || byFame(a, b))
        .slice(0, POET_SEARCH_LIMIT - found.length),
    );
  }
  return found.map((poet) => toPoetSummary(library, poet));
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
  const library = await getPublishedLibrary();
  return slugs.flatMap((slug) => {
    const poem = library.poemBySlug.get(slug);
    if (!poem || (era && (!poem.poet || poetEraSlug(poem.poet) !== era))) return [];
    const names = POEM_NAMES[slug] ?? [];
    const name = names.find((n) => normalizeForSearch(n).includes(qNorm)) ?? names[0] ?? slug;
    return [
      {
        slug,
        name,
        titleAr: poem.titleAr,
        poetName: poem.poet?.nameAr ?? null,
        verseCount: poem.verses.length,
      },
    ];
  });
}

/** All poets with published work, in era order. */
export const listPoets = oncePerLibrary((library): PoetSummary[] =>
  library.poets
    .map((poet) => toPoetSummary(library, poet))
    .sort((a, b) => poetEraOrder(a.eraSlug) - poetEraOrder(b.eraSlug)),
);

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
 * best-known first.
 */
export const listPoetsWithBios = oncePerLibrary((library): PoetBioListItem[] =>
  library.poets
    .flatMap((poet) =>
      poet.bioAr
        ? [
            {
              ...toPoetSummary(library, poet),
              epithet: poet.epithet,
              birthplace: poet.birthplace,
              bio: poet.bioAr,
              knownFor: poet.knownFor ?? [],
              fameRank: poet.fameRank ?? 9999,
            },
          ]
        : [],
    )
    .sort(
      (a, b) =>
        poetEraOrder(a.eraSlug) - poetEraOrder(b.eraSlug) ||
        a.fameRank - b.fameRank ||
        a.nameAr.localeCompare(b.nameAr, 'ar'),
    ),
);

export interface LibraryStats {
  verses: number;
  poems: number;
  poets: number;
}

/** Totals for the published library. */
export async function getLibraryStats(): Promise<LibraryStats> {
  const { verses, poems, poets } = await getPublishedLibrary();
  return { verses: verses.length, poems: poems.length, poets: poets.length };
}

/** Every published poem and poet, by slug. */
export const getPublishedSlugs = oncePerLibrary((library) => ({
  poems: library.poems.map((poem) => poem.slug).sort(compareKeys),
  poets: library.poets.map((poet) => poet.slug).sort(compareKeys),
}));

export interface LibraryFacets {
  eras: { slug: string; nameAr: string }[];
  meters: { slug: string; nameAr: string; verseCount: number }[];
  rhymes: { letter: string; verseCount: number }[];
  popularRhymes: { letter: string; verseCount: number }[];
  starts: { letter: string; verseCount: number }[];
  popularStarts: { letter: string; verseCount: number }[];
  poets: { slug: string; nameAr: string; eraSlug: string | null; meterSlugs: string[] }[];
}

function countLetters(
  verses: readonly PublishedVerse[],
  letterOf: (entry: PublishedVerse) => string | null,
): { letter: string; verseCount: number }[] {
  const counts = new Map<string, number>();
  for (const entry of verses) {
    const letter = letterOf(entry);
    if (letter) counts.set(letter, (counts.get(letter) ?? 0) + 1);
  }
  return [...counts]
    .map(([letter, verseCount]) => ({ letter, verseCount }))
    .sort((a, b) => compareKeys(a.letter, b.letter));
}

/** Options for the filters, limited to what the published library actually contains. */
export const getLibraryFacets = oncePerLibrary((library): LibraryFacets => {
  const verified = library.verses.filter(({ poem }) => poem.verificationStatus === 'verified');
  const rhymeOf = ({ verse }: PublishedVerse) => verse.rhymeLetter;
  const startOf = ({ verse }: PublishedVerse) => verseFirstLetter(verse);

  const meters = new Map<string, { nameAr: string; sortOrder: number; verseCount: number }>();
  for (const { meter, verses } of library.poems) {
    if (!meter) continue;
    const entry = meters.get(meter.slug) ?? { ...meter, verseCount: 0 };
    entry.verseCount += verses.length;
    meters.set(meter.slug, entry);
  }

  const eras = new Map<string, string>();
  for (const poet of library.poets) {
    const corrected = correctedPoetEraSlug(poet.slug);
    if (corrected) eras.set(corrected, POET_ERAS[corrected].nameAr);
    else if (poet.era) eras.set(poet.era.slug, poet.era.nameAr);
  }

  return {
    eras: [...eras]
      .map(([slug, nameAr]) => ({ slug, nameAr }))
      .sort((a, b) => poetEraOrder(a.slug) - poetEraOrder(b.slug)),
    meters: [...meters]
      .sort(([, a], [, b]) => a.sortOrder - b.sortOrder)
      .map(([slug, { nameAr, verseCount }]) => ({ slug, nameAr, verseCount })),
    rhymes: countLetters(library.verses, rhymeOf),
    popularRhymes: countLetters(verified, rhymeOf),
    starts: countLetters(library.verses, startOf),
    popularStarts: countLetters(verified, startOf),
    poets: library.poets.map((poet) => ({
      slug: poet.slug,
      nameAr: poet.nameAr,
      eraSlug: poetEraSlug(poet),
      meterSlugs: [
        ...new Set(
          library.poemsByPoet
            .get(poet.slug)!
            .flatMap((poem) => (poem.meter ? [poem.meter.slug] : [])),
        ),
      ],
    })),
  };
});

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

function toPoetProfile(poet: LibraryPoet): PoetProfile | null {
  return profileFromRecord({
    ...poet,
    reference: poet.bioSource
      ? citeSource({ ...poet.bioSource, title: publicSourceTitle(poet.bioSource.title) })
      : null,
  });
}

/** A published poet's biography, or null when none is written. */
export async function getPoetProfileRecord(slug: string): Promise<PoetProfile | null> {
  const poet = (await getPublishedLibrary()).poetBySlug.get(slug);
  return poet ? toPoetProfile(poet) : null;
}

/** How prominently a poem is listed: verified first, then what readers share and save, then length. */
export function popularityScore(
  poem: Pick<PoemListItem, 'verified' | 'verseCount'>,
  engagement: number,
): number {
  return (poem.verified ? 100_000 : 0) + engagement * 1_000 + poem.verseCount;
}

/** A published poet's page, or null. What readers share and save orders the poems, a day behind. */
export async function getPoetPage(slug: string): Promise<PoetPage | null> {
  const library = await getPublishedLibrary();
  const poet = library.poetBySlug.get(slug);
  if (!poet) return null;
  const { engagement } = await getLibraryActivity();
  return {
    poet: {
      ...toPoetSummary(library, poet),
      birthYearAh: poet.birthYearAh,
      birthYearCe: poet.birthYearCe,
    },
    profile: toPoetProfile(poet),
    poems: library.poemsByPoet.get(slug)!.map((poem) => {
      const verified = poem.verificationStatus === 'verified';
      const verseCount = poem.verses.length;
      return {
        id: poem.id,
        slug: poem.slug,
        titleAr: poem.titleAr,
        meterName: poem.meter?.nameAr ?? null,
        rhymeLetter: poem.rhymeLetter,
        completeness: poem.completeness,
        verseCount,
        verified,
        popularityScore: popularityScore({ verified, verseCount }, engagement[poem.slug] ?? 0),
        firstSadr: poem.verses[0]!.sadr,
        firstAjuz: poem.verses[0]!.ajuz,
      };
    }),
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

function toPoetRef(poet: LibraryPoet | null): PoetRef | null {
  if (!poet) return null;
  const corrected = correctedPoetEraSlug(poet.slug);
  return {
    slug: poet.slug,
    nameAr: poet.nameAr,
    fullNameAr: poet.fullNameAr,
    eraName: corrected ? POET_ERAS[corrected].nameAr : (poet.era?.nameAr ?? null),
    deathYearAh: poet.deathYearAh,
    deathYearCe: poet.deathYearCe,
  };
}

function toProvenance(poem: LibraryPoem): Provenance {
  return {
    attributionConfidence: poem.attributionConfidence,
    verificationStatus: poem.verificationStatus,
    verifiedAt: poem.verifiedAt,
    rightsStatus: poem.rightsStatus,
    textOrigin: poem.textOrigin,
    source: { ...poem.source, title: publicSourceTitle(poem.source.title) },
  };
}

export interface PoemLink {
  slug: string;
  titleAr: string | null;
  /** Opening hemistich, the display title of an untitled poem. */
  firstSadr: string | null;
}

function toPoemLink(poem: LibraryPoem | undefined): PoemLink | null {
  return poem
    ? { slug: poem.slug, titleAr: poem.titleAr, firstSadr: poem.verses[0]?.sadr ?? null }
    : null;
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
  verses: LibraryVerse[];
}

/** The few facts needed to attach something (a recording) to a poem by its id. */
export async function getPoemPageById(id: string) {
  const poem = (await getPublishedLibrary()).poemById.get(id.toLowerCase());
  if (!poem) return null;
  return {
    id: poem.id,
    slug: poem.slug,
    titleAr: poem.titleAr,
    poetName: poem.poet?.nameAr ?? null,
    firstSadr: poem.verses[0]?.sadr ?? null,
  };
}

/** A published poem, or null. */
export async function getPoemPage(slug: string): Promise<PoemPage | null> {
  const library = await getPublishedLibrary();
  const poem = library.poemBySlug.get(slug);
  if (!poem) return null;
  const siblings = poem.poet ? library.poemsByPoet.get(poem.poet.slug)! : [];
  const index = siblings.indexOf(poem);
  return {
    id: poem.id,
    slug: poem.slug,
    titleAr: poem.titleAr,
    meterName: poem.meter?.nameAr ?? null,
    rhymeLetter: poem.rhymeLetter,
    completeness: poem.completeness,
    poet: toPoetRef(poem.poet),
    provenance: toProvenance(poem),
    previousPoem: toPoemLink(siblings[index - 1]),
    nextPoem: index === -1 ? null : toPoemLink(siblings[index + 1]),
    verses: poem.verses,
  };
}

/** How many public recordings a poem has, or null when nobody has recorded it. */
export async function getRecordingCount(poemSlug: string): Promise<number | null> {
  return (await getLibraryActivity()).recordings[poemSlug] ?? null;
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

/** A published verse with its place in its poem, or null. */
export async function getVersePage(id: string): Promise<VersePage | null> {
  const entry = (await getPublishedLibrary()).verseById.get(id.toLowerCase());
  if (!entry) return null;
  const { verse, poem } = entry;
  const previous = poem.verses[verse.position - 2];
  const next = poem.verses[verse.position];
  return {
    ...verse,
    poem: {
      slug: poem.slug,
      titleAr: poem.titleAr,
      meterName: poem.meter?.nameAr ?? null,
      verseCount: poem.verses.length,
    },
    poet: toPoetRef(poem.poet),
    provenance: toProvenance(poem),
    previous: previous ? { id: previous.id } : null,
    next: next ? { id: next.id } : null,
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

export function toFeaturedVerse({ verse, poem }: PublishedVerse): FeaturedVerse {
  return {
    id: verse.id,
    sadr: verse.sadr,
    ajuz: verse.ajuz,
    rhymeLetter: verse.rhymeLetter,
    poem: { slug: poem.slug, titleAr: poem.titleAr, meterName: poem.meter?.nameAr ?? null },
    poet: toPoetRef(poem.poet),
    provenance: toProvenance(poem),
  };
}

/** A verse by its poem's slug and its position; null when it is not published. */
export function verseAt(
  library: PublishedLibrary,
  poemSlug: string,
  position: number,
): PublishedVerse | null {
  const poem = library.poemBySlug.get(poemSlug);
  const verse = poem?.verses[position - 1];
  return poem && verse ? { poem, verse } : null;
}

/** The curated hero collection: verified, complete verses, in id order (the daily picks rely on it). */
export const getCuratedHeroVerses = oncePerLibrary((library): PublishedVerse[] => {
  const chosen = new Map<string, PublishedVerse>();
  for (const { poemSlug, position } of CURATED_HERO_VERSE_REFS) {
    const entry = verseAt(library, poemSlug, position);
    if (entry?.verse.ajuz && entry.poem.verificationStatus === 'verified') {
      chosen.set(entry.verse.id, entry);
    }
  }
  return [...chosen.values()].sort((a, b) => compareKeys(a.verse.id, b.verse.id));
});

/** A random verse of the curated hero collection, other than the one on screen. */
export async function getHeroVerse(excludeId?: string): Promise<FeaturedVerse | null> {
  const verses = (await getCuratedHeroVerses()).filter(({ verse }) => verse.id !== excludeId);
  const pick = verses[Math.floor(Math.random() * verses.length)];
  return pick ? toFeaturedVerse(pick) : null;
}

/**
 * Which pairs are published in the curated library, and the exact text of those actually verified.
 */
export async function findCuratedVerses(pairs: VersePair[]): Promise<CuratedVerseLookup> {
  const library = await getPublishedLibrary();
  const found = pairs.flatMap(({ slug, position }) => {
    const entry = verseAt(library, slug, position);
    return entry ? [{ key: pairKey(slug, position), ...entry }] : [];
  });
  return {
    curated: [...new Set(found.map(({ key }) => key))],
    verified: Object.fromEntries(
      found
        .filter(({ poem }) => poem.verificationStatus === 'verified')
        .map(({ key, verse }) => [key, { sadr: verse.sadr, ajuz: verse.ajuz }]),
    ),
  };
}
