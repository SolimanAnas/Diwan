import type { LibraryFacets } from './library';
import type { LibraryQuery } from './library-params';

/** Only a bounded set of common, published category URLs may create persistent entries. */
export function libraryFilterPolicy(
  query: LibraryQuery,
  facets: LibraryFacets,
): 'cache' | 'live' | 'empty' {
  if (query.qNorm) return 'live';
  if (
    (query.era && !facets.eras.some((item) => item.slug === query.era)) ||
    (query.meter && !facets.meters.some((item) => item.slug === query.meter)) ||
    (query.poet && !facets.poets.some((item) => item.slug === query.poet)) ||
    (query.rhyme && !facets.rhymes.some((item) => item.letter === query.rhyme)) ||
    (query.start && !facets.starts.some((item) => item.letter === query.start))
  ) {
    return 'empty';
  }
  // Keep single-category browsing and its first three pages warm. Valid complex
  // combinations and deep pagination still work, but cannot multiply cache keys.
  const categories = [query.era, query.meter, query.poet, query.rhyme, query.start].filter(Boolean);
  return categories.length <= 1 && query.page <= 3 ? 'cache' : 'live';
}
