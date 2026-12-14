import { isArabicLetter, letterClass, normalizeForSearch } from '@workspace/arabic';

export type VersePosition = 'first' | 'last' | null;
export type PoetSort = 'era' | 'name' | 'popular';

/** Library search parameters, parsed defensively from the URL. */
export interface LibraryQuery {
  /** Raw query as typed (shown back in the search box). */
  q: string;
  /** Normalised query used for matching; empty when there is no query. */
  qNorm: string;
  matchWords?: boolean;
  position?: VersePosition;
  era: string | null;
  meter: string | null;
  /** Rhyme letter (رويّ), exactly as stored. */
  rhyme: string | null;
  /** Starting letter comparison class (أ → ا), matching `verses.firstLetter`. */
  start: string | null;
  poet: string | null;
  poetSort: PoetSort;
  verified: boolean;
  page: number;
}

export const LIBRARY_PAGE_SIZE = 20;
const MAX_QUERY_LENGTH = 200;
const MAX_PAGE = 50;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

function slugOrNull(value: string): string | null {
  return SLUG_RE.test(value) && value.length <= 64 ? value : null;
}

function singleArabicLetter(raw: string): string | null {
  return [...raw].length === 1 && isArabicLetter(raw) ? raw : null;
}

function parsePoetSort(raw: string): PoetSort {
  if (raw === 'name' || raw === 'popular') return raw;
  return 'era';
}

export function parseLibraryQuery(params: Params): LibraryQuery {
  const q = first(params.q).slice(0, MAX_QUERY_LENGTH);
  const rhyme = singleArabicLetter(first(params.rhyme));
  const startLetter = singleArabicLetter(first(params.start));
  const start = startLetter ? letterClass(startLetter) : null;
  const pageNumber = Number.parseInt(first(params.page), 10);

  const position =
    q.startsWith('*') && !q.endsWith('*')
      ? 'last'
      : q.endsWith('*') && !q.startsWith('*')
        ? 'first'
        : null;
  return {
    q,
    qNorm: normalizeLibraryText(q),
    matchWords: first(params.words) === '1',
    position: position && normalizeLibraryText(q) ? position : null,
    era: slugOrNull(first(params.era)),
    meter: slugOrNull(first(params.meter)),
    rhyme,
    start,
    poet: slugOrNull(first(params.poet)),
    poetSort: parsePoetSort(first(params.poetSort)),
    verified: first(params.verified) === '1' || first(params.verified) === 'true',
    page: Number.isFinite(pageNumber) ? Math.min(Math.max(pageNumber, 1), MAX_PAGE) : 1,
  };
}

/** True when the reader asked for verses (a query or any filter). */
export function hasSearch(query: LibraryQuery): boolean {
  return Boolean(
    query.qNorm ||
    query.era ||
    query.meter ||
    query.rhyme ||
    query.start ||
    query.poet ||
    query.verified,
  );
}

/** Build a /library URL, keeping the current query and replacing the given parts. */
export function libraryHref(
  query: Partial<
    Pick<
      LibraryQuery,
      | 'q'
      | 'era'
      | 'meter'
      | 'rhyme'
      | 'start'
      | 'poet'
      | 'poetSort'
      | 'verified'
      | 'matchWords'
      | 'page'
    >
  >,
): string {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.poet) params.set('poet', query.poet);
  if (query.era) params.set('era', query.era);
  if (query.meter) params.set('meter', query.meter);
  if (query.rhyme) params.set('rhyme', query.rhyme);
  if (query.start) params.set('start', query.start);
  if (query.verified) params.set('verified', '1');
  if (query.matchWords) params.set('words', '1');
  if (query.poetSort && query.poetSort !== 'era') params.set('poetSort', query.poetSort);
  if (query.page && query.page > 1) params.set('page', String(query.page));
  const search = params.toString();
  return search ? `/library?${search}` : '/library';
}

/** The written conjunction و may be typed with or without a following space. */
export function normalizeLibraryText(raw: string): string {
  return normalizeForSearch(raw).replace(/(^| )و (?=\p{L})/gu, '$1و');
}

const MAX_WAW_VARIANTS = 16;

function explicitWawWords(raw: string): Set<string> {
  return new Set(
    Array.from(normalizeForSearch(raw).matchAll(/(?:^| )و (\p{L}+)/gu), ([, word]) => 'و' + word),
  );
}

function canDetachWaw(word: string, explicit: Set<string>): boolean {
  // An explicit space is evidence of a conjunction. Without it, be conservative:
  // allow و + ال, but not obvious lexical forms such as والد and والدين.
  const parentForm = /^والد(?:ا|ان|ين|ات|ه|ها|هم|هما|هن|ك|كم|كما|كن|نا|ي|يه|ته|تها|تك|تنا|تي)?$/u;
  return explicit.has(word) || (/^وال\p{L}{2,}$/u.test(word) && !parentForm.test(word));
}

/** Preserve the literal spelling and try bounded combinations of proven or likely conjunctions. */
export function wawVariants(text: string, raw = text): string[] {
  if (!text) return [];
  const explicit = explicitWawWords(raw);
  const tokens = text.split(' ');
  const fullyDetached = tokens
    .map((word) => (canDetachWaw(word, explicit) ? 'و ' + word.slice(1) : word))
    .join(' ');
  let variants = [''];
  for (const word of tokens) {
    const append = (prefix: string, token: string) => (prefix ? prefix + ' ' + token : token);
    variants = [
      ...variants.map((prefix) => append(prefix, word)),
      ...(canDetachWaw(word, explicit)
        ? variants.map((prefix) => append(prefix, 'و ' + word.slice(1)))
        : []),
    ].slice(0, MAX_WAW_VARIANTS - 1);
  }
  return [...new Set([...variants, fullyDetached])];
}

/**
 * Every group is required; the patterns within a group are alternatives.
 * Match against a normalized verse padded with a single space at each end.
 */
export function verseWordPatterns(
  query: Pick<LibraryQuery, 'q' | 'qNorm' | 'matchWords' | 'position'>,
): string[][] {
  if (!query.qNorm || (!query.matchWords && !query.position)) return [];
  const phrases = query.position ? [query.qNorm] : [...new Set(query.qNorm.split(' '))];
  return phrases.map((phrase) => {
    return wawVariants(phrase, query.q).map(
      (text) =>
        (query.position === 'first' ? '' : '%') +
        ' ' +
        text +
        ' ' +
        (query.position === 'last' ? '' : '%'),
    );
  });
}
