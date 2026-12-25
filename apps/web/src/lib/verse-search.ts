import 'server-only';
import { firstLetter, normalizeForSearch } from '@workspace/arabic';
import { correctedPoetEraSlug } from '@workspace/archive-client/poet-eras';
import type { LibraryPoem, LibraryPoet, LibraryVerse } from '@workspace/db/library';
import {
  LIBRARY_PAGE_SIZE,
  verseWordPatterns,
  wawVariants,
  type LibraryQuery,
} from './library-params';
import { poemSlugsNamed } from './poem-names';
import type { PublishedLibrary, PublishedVerse } from './published-library';
import { createTrigramIndex, SIMILAR_ENOUGH, type TrigramIndex } from './trigrams';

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

const TOTAL_COUNT_CAP = 1000;
const FUZZY_MIN_QUERY_LENGTH = 3;

/** Search keys, derived from the text on first use and kept: they never change while running. */
const textNorms = new WeakMap<LibraryVerse, string>();
const firstLetters = new WeakMap<LibraryVerse, string>();
const verseTrigrams = new WeakMap<PublishedLibrary, TrigramIndex<LibraryVerse>>();
const poetTrigrams = new WeakMap<PublishedLibrary, TrigramIndex<LibraryPoet>>();

function remember<K extends object, V>(store: WeakMap<K, V>, key: K, derive: () => V): V {
  let value = store.get(key);
  if (value === undefined) {
    value = derive();
    store.set(key, value);
  }
  return value;
}

/** The whole verse, normalised for search. */
export function verseTextNorm(verse: LibraryVerse): string {
  return remember(textNorms, verse, () =>
    normalizeForSearch(verse.ajuz ? `${verse.sadr} ${verse.ajuz}` : verse.sadr),
  );
}

/** The verse's first letter as a comparison class (أ → ا). */
export function verseFirstLetter(verse: LibraryVerse): string {
  return remember(firstLetters, verse, () => firstLetter(verse.sadr)?.letter ?? '');
}

/** How similar a verse is to a normalised query; 0 when it is not similar enough to match. */
function createVerseMatcher(library: PublishedLibrary, qNorm: string) {
  return remember(verseTrigrams, library, () =>
    createTrigramIndex(library.verses.map(({ verse }) => [verse, verseTextNorm(verse)])),
  ).matcher(qNorm, SIMILAR_ENOUGH);
}

/** How similar a poet's name is to a normalised query, by the same rule as similar verses. */
export function createPoetMatcher(library: PublishedLibrary, qNorm: string) {
  return remember(poetTrigrams, library, () =>
    createTrigramIndex(library.poets.map((poet) => [poet, poet.nameNorm])),
  ).matcher(qNorm);
}

/** The poet's era, after the editorial corrections. */
export function poetEraSlug(poet: LibraryPoet): string | null {
  return correctedPoetEraSlug(poet.slug) ?? poet.era?.slug ?? null;
}

function toHit({ verse, poem }: PublishedVerse): VerseHit {
  return {
    id: verse.id,
    sadr: verse.sadr,
    ajuz: verse.ajuz,
    sourceLine: verse.sourceLine,
    poemSlug: poem.slug,
    poemTitle: poem.titleAr,
    poetSlug: poem.poet?.slug ?? null,
    poetName: poem.poet?.nameAr ?? null,
    meterName: poem.meter?.nameAr ?? null,
    verified: poem.verificationStatus === 'verified',
  };
}

function pageOf(matches: readonly PublishedVerse[], page: number): VerseSearchResult {
  const offset = (page - 1) * LIBRARY_PAGE_SIZE;
  return {
    hits: matches.slice(offset, offset + LIBRARY_PAGE_SIZE).map(toHit),
    total: Math.min(matches.length, TOTAL_COUNT_CAP),
    totalCapped: matches.length > TOTAL_COUNT_CAP,
    hasMore: matches.length > offset + LIBRARY_PAGE_SIZE,
  };
}

/** The verses the filters leave, in the library's order. */
function filterVerses(library: PublishedLibrary, query: LibraryQuery): PublishedVerse[] {
  const keepPoem = (poem: LibraryPoem) =>
    (!query.era || (poem.poet !== null && poetEraSlug(poem.poet) === query.era)) &&
    (!query.meter || poem.meter?.slug === query.meter) &&
    (!query.poet || poem.poet?.slug === query.poet) &&
    (!query.verified || poem.verificationStatus === 'verified');
  const kept = new Set(library.poems.filter(keepPoem));
  return library.verses.filter(
    ({ verse, poem }) =>
      kept.has(poem) &&
      (!query.rhyme || verse.rhymeLetter === query.rhyme) &&
      (!query.start || verseFirstLetter(verse) === query.start),
  );
}

/** Whether a verse padded with one space at each end fits a pattern of `verseWordPatterns`. */
function fitsPattern(padded: string, pattern: string): boolean {
  const text = pattern.replace(/%/gu, '');
  if (!pattern.startsWith('%')) return padded.startsWith(text);
  if (!pattern.endsWith('%')) return padded.endsWith(text);
  return padded.includes(text);
}

/**
 * Verse search: diacritics-insensitive and spelling-variant tolerant (both sides are normalised by
 * packages/arabic), partial (substring), and forgiving of a misspelt word (shared trigrams). A
 * query also matches poet names and poem titles.
 *
 * Ranking: exact verse text > poet or title match > similar text, most similar first. Within each,
 * verses keep the library's order. Every match is found and counted, whatever the page.
 */
export function searchVersesIn(library: PublishedLibrary, query: LibraryQuery): VerseSearchResult {
  const candidates = filterVerses(library, query);
  const q = query.qNorm;

  // Whole-word and positional modes apply only to verse text, not its metadata.
  const wordGroups = verseWordPatterns(query);
  if (!q || wordGroups.length > 0) {
    return pageOf(
      candidates.filter(({ verse }) => {
        if (wordGroups.length === 0) return true;
        const padded = ` ${verseTextNorm(verse)} `;
        return wordGroups.every((patterns) =>
          patterns.some((pattern) => fitsPattern(padded, pattern)),
        );
      }),
      query.page,
    );
  }

  const phrases = wawVariants(q, query.q);
  const named = new Set(poemSlugsNamed(q));
  const namedPoems = new Set(
    library.poems.filter(
      (poem) =>
        poem.poet?.nameNorm.includes(q) || poem.titleNorm?.includes(q) || named.has(poem.slug),
    ),
  );
  const similarTo = q.length >= FUZZY_MIN_QUERY_LENGTH ? createVerseMatcher(library, q) : null;

  const exact: PublishedVerse[] = [];
  const byName: PublishedVerse[] = [];
  const similar: { entry: PublishedVerse; similarity: number }[] = [];
  for (const entry of candidates) {
    const text = verseTextNorm(entry.verse);
    if (phrases.some((phrase) => text.includes(phrase))) exact.push(entry);
    else if (namedPoems.has(entry.poem)) byName.push(entry);
    else if (similarTo) {
      const similarity = similarTo(entry.verse);
      if (similarity > 0) similar.push({ entry, similarity });
    }
  }
  similar.sort((a, b) => b.similarity - a.similarity);
  const matches = [...exact, ...byName, ...similar.map(({ entry }) => entry)];

  if (matches.length === 0 && q.includes(' ')) {
    const relaxed = searchVersesIn(library, { ...query, matchWords: true });
    return { ...relaxed, relaxedWords: relaxed.total > 0 };
  }
  return pageOf(matches, query.page);
}
