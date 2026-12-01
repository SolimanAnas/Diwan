import { isArabicLetter, letterClass, normalizeForSearch } from '@workspace/arabic';

/** Library search parameters, parsed defensively from the URL. */
export interface LibraryQuery {
  /** Raw query as typed (shown back in the search box). */
  q: string;
  /** Normalised query used for matching; empty when there is no query. */
  qNorm: string;
  era: string | null;
  meter: string | null;
  /** Rhyme letter (رويّ), exactly as stored. */
  rhyme: string | null;
  /** Starting letter comparison class (أ → ا), matching `verses.firstLetter`. */
  start: string | null;
  poet: string | null;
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

export function parseLibraryQuery(params: Params): LibraryQuery {
  const q = first(params.q).slice(0, MAX_QUERY_LENGTH);
  const rhyme = singleArabicLetter(first(params.rhyme));
  const startLetter = singleArabicLetter(first(params.start));
  const start = startLetter ? letterClass(startLetter) : null;
  const pageNumber = Number.parseInt(first(params.page), 10);

  return {
    q,
    qNorm: normalizeForSearch(q),
    era: slugOrNull(first(params.era)),
    meter: slugOrNull(first(params.meter)),
    rhyme,
    start,
    poet: slugOrNull(first(params.poet)),
    page: Number.isFinite(pageNumber) ? Math.min(Math.max(pageNumber, 1), MAX_PAGE) : 1,
  };
}

/** True when the reader asked for verses (a query or any filter). */
export function hasSearch(query: LibraryQuery): boolean {
  return Boolean(
    query.qNorm || query.era || query.meter || query.rhyme || query.start || query.poet,
  );
}

/** Build a /library URL, keeping the current query and replacing the given parts. */
export function libraryHref(
  query: Partial<Pick<LibraryQuery, 'q' | 'era' | 'meter' | 'rhyme' | 'start' | 'poet' | 'page'>>,
): string {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.poet) params.set('poet', query.poet);
  if (query.era) params.set('era', query.era);
  if (query.meter) params.set('meter', query.meter);
  if (query.rhyme) params.set('rhyme', query.rhyme);
  if (query.start) params.set('start', query.start);
  if (query.page && query.page > 1) params.set('page', String(query.page));
  const search = params.toString();
  return search ? `/library?${search}` : '/library';
}
