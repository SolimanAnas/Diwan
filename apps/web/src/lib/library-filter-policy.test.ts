import { describe, expect, it } from 'vitest';
import { libraryFilterPolicy } from './library-filter-policy';
import type { LibraryFacets } from './library';
import type { LibraryQuery } from './library-params';

const facets: LibraryFacets = {
  eras: [{ slug: 'abbasid', nameAr: 'عباسي' }],
  meters: [{ slug: 'tawil', nameAr: 'طويل', verseCount: 10 }],
  poets: [
    {
      slug: 'mutanabbi',
      nameAr: 'المتنبي',
      eraSlug: 'abbasid',
      meterSlugs: ['tawil'],
    },
  ],
  rhymes: [{ letter: 'م', verseCount: 10 }],
  starts: [{ letter: 'ا', verseCount: 10 }],
  popularRhymes: [],
  popularStarts: [],
};
const base: LibraryQuery = {
  q: '',
  qNorm: '',
  era: null,
  meter: null,
  poet: null,
  rhyme: null,
  start: null,
  poetSort: 'era',
  verified: false,
  page: 1,
};
const policy = (options: Partial<LibraryQuery>) =>
  libraryFilterPolicy({ ...base, ...options }, facets);

describe('bounded filter cache', () => {
  it('allows real categories and common pages', () => {
    expect(policy({ poet: 'mutanabbi' })).toBe('cache');
    expect(policy({ rhyme: 'م', page: 3, verified: true })).toBe('cache');
  });
  it('rejects unknown categories without creating cache entries', () => {
    for (let i = 0; i < 100; i += 1) {
      expect(policy({ poet: `random-${i}` })).toBe('empty');
      expect(policy({ meter: `random-${i}` })).toBe('empty');
      expect(policy({ era: `random-${i}` })).toBe('empty');
    }
    expect(policy({ rhyme: 'ب' })).toBe('empty');
    expect(policy({ start: 'ب' })).toBe('empty');
  });
  it('keeps legitimate complex, deep and textual searches live', () => {
    expect(policy({ meter: 'tawil', poet: 'mutanabbi' })).toBe('live');
    expect(policy({ era: 'abbasid', page: 4 })).toBe('live');
    expect(policy({ q: 'شعر', qNorm: 'شعر' })).toBe('live');
  });
});
