import { describe, expect, it } from 'vitest';
import { filterLibraryPoets, groupLibraryPoets, orderLibraryPoets } from './library-poet-order';

describe('library poet order', () => {
  const prolific = { slug: 'prolific', nameAr: 'أديب الرومي', poemCount: 3000 };
  const mutanabbi = { slug: 'al-mutanabbi', nameAr: 'المتنبي', poemCount: 10 };
  const imru = { slug: 'imru-al-qays', nameAr: 'امرؤ القيس', poemCount: 1 };
  const archiveAlias = {
    slug: 'old-catalog-99',
    nameAr: 'أَبُو الطَّيِّبِ المُتَنَبِّي',
    poemCount: 3,
  };
  const other = { slug: 'other', nameAr: 'بشار بن برد', poemCount: 100 };

  it('features المتنبي before prolific catalog entries and includes the poets of the Mu’allaqat', () => {
    const input = [prolific, imru, other, mutanabbi];
    expect(orderLibraryPoets(input, 'popular')).toEqual([mutanabbi, imru, prolific, other]);
    expect(input[0]).toBe(prolific);
  });

  it('recognizes an exact normalized archive alias without requiring the curated slug', () => {
    expect(orderLibraryPoets([prolific, archiveAlias, imru], 'popular')).toEqual([
      archiveAlias,
      imru,
      prolific,
    ]);
  });

  it('features the canonical entry once and keeps alternate records in the alphabetical remainder', () => {
    expect(orderLibraryPoets([archiveAlias, imru, mutanabbi], 'popular')).toEqual([
      mutanabbi,
      imru,
      archiveAlias,
    ]);
  });

  it('keeps the explicitly alphabetical order independent of fame', () => {
    expect(orderLibraryPoets([other, mutanabbi, prolific], 'name')).toEqual([
      prolific,
      mutanabbi,
      other,
    ]);
  });
});

describe('Arabic alphabet and dependent poet options', () => {
  it('groups Alef variants and intersects era with meter', () => {
    const candidates = [
      { slug: 'ahmad', nameAr: 'أحمد', eraSlug: 'modern', meterSlugs: ['kamil'] },
      { slug: 'ismail', nameAr: 'إسماعيل', eraSlug: 'modern', meterSlugs: ['tawil'] },
      { slug: 'jarir', nameAr: 'جرير', eraSlug: 'umayyad', meterSlugs: ['kamil'] },
    ];
    expect(
      groupLibraryPoets(candidates).map(({ letter, entries }) => [letter, entries.length]),
    ).toEqual([
      ['ا', 2],
      ['ج', 1],
    ]);
    expect(filterLibraryPoets(candidates, 'modern', 'kamil').map(({ slug }) => slug)).toEqual([
      'ahmad',
    ]);
    expect(filterLibraryPoets(candidates, 'umayyad', 'tawil')).toEqual([]);
    expect(
      filterLibraryPoets(candidates, 'modern', 'kamil', 'jarir').map(({ slug }) => slug),
    ).toEqual(['ahmad', 'jarir']);
  });
});
