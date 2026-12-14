import { describe, expect, it } from 'vitest';
import {
  hasSearch,
  libraryHref,
  parseLibraryQuery,
  verseWordPatterns,
  wawVariants,
} from './library-params';

describe('parseLibraryQuery', () => {
  it('normalises the query for matching but keeps what the reader typed', () => {
    const query = parseLibraryQuery({ q: '  الخَيْلُ وَاللَّيْلُ ' });
    expect(query.q).toBe('الخَيْلُ وَاللَّيْلُ');
    expect(query.qNorm).toBe('الخيل والليل');
  });

  it('accepts only kebab-case slugs for filters', () => {
    const query = parseLibraryQuery({
      era: 'abbasid',
      meter: "tawil'; drop",
      poet: 'al-mutanabbi',
    });
    expect(query.era).toBe('abbasid');
    expect(query.meter).toBeNull();
    expect(query.poet).toBe('al-mutanabbi');
  });

  it('accepts a single Arabic rhyme letter as written (a hamza rawi stays ء)', () => {
    expect(parseLibraryQuery({ rhyme: 'ء' }).rhyme).toBe('ء');
    expect(parseLibraryQuery({ rhyme: 'م' }).rhyme).toBe('م');
    expect(parseLibraryQuery({ rhyme: 'مم' }).rhyme).toBeNull();
    expect(parseLibraryQuery({ rhyme: 'm' }).rhyme).toBeNull();
  });

  it('accepts a single Arabic starting letter and folds it to its comparison class', () => {
    expect(parseLibraryQuery({ start: 'أ' }).start).toBe('ا');
    expect(parseLibraryQuery({ start: 'ب' }).start).toBe('ب');
    expect(parseLibraryQuery({ start: 'بب' }).start).toBeNull();
    expect(parseLibraryQuery({ start: 'b' }).start).toBeNull();
    expect(hasSearch(parseLibraryQuery({ start: 'ب' }))).toBe(true);
  });

  it('clamps the page number', () => {
    expect(parseLibraryQuery({ page: '0' }).page).toBe(1);
    expect(parseLibraryQuery({ page: '9999' }).page).toBe(50);
    expect(parseLibraryQuery({ page: 'x' }).page).toBe(1);
  });

  it('caps very long queries', () => {
    expect(parseLibraryQuery({ q: 'ب'.repeat(500) }).q).toHaveLength(200);
  });

  it('uses the first value when a parameter is repeated', () => {
    expect(parseLibraryQuery({ era: ['jahili', 'modern'] }).era).toBe('jahili');
  });

  it('treats punctuation-only queries as no query', () => {
    const query = parseLibraryQuery({ q: '***' });
    expect(query.qNorm).toBe('');
    expect(hasSearch(query)).toBe(false);
  });

  it('parses poetSort and defaults invalid values to era', () => {
    expect(parseLibraryQuery({}).poetSort).toBe('era');
    expect(parseLibraryQuery({ poetSort: 'name' }).poetSort).toBe('name');
    expect(parseLibraryQuery({ poetSort: 'popular' }).poetSort).toBe('popular');
    expect(parseLibraryQuery({ poetSort: 'unknown' }).poetSort).toBe('era');
    expect(hasSearch(parseLibraryQuery({ poetSort: 'popular' }))).toBe(false);
  });

  it('parses verified filter flag', () => {
    expect(parseLibraryQuery({}).verified).toBe(false);
    expect(parseLibraryQuery({ verified: '1' }).verified).toBe(true);
    expect(parseLibraryQuery({ verified: 'true' }).verified).toBe(true);
    expect(hasSearch(parseLibraryQuery({ verified: '1' }))).toBe(true);
  });
});

describe('libraryHref', () => {
  it('builds stable URLs and omits defaults', () => {
    expect(libraryHref({})).toBe('/library');
    expect(libraryHref({ q: 'قفا', meter: 'tawil', page: 1 })).toBe(
      '/library?q=%D9%82%D9%81%D8%A7&meter=tawil',
    );
    expect(libraryHref({ rhyme: 'م', page: 2 })).toBe('/library?rhyme=%D9%85&page=2');
    expect(libraryHref({ start: 'ب', page: 2 })).toBe('/library?start=%D8%A8&page=2');
    expect(libraryHref({ poetSort: 'era' })).toBe('/library');
    expect(libraryHref({ poetSort: 'popular' })).toBe('/library?poetSort=popular');
    expect(libraryHref({ rhyme: 'م', verified: true })).toBe('/library?rhyme=%D9%85&verified=1');
  });
});

describe('whole words and verse-edge search', () => {
  it('normalizes a standalone waw before the next Arabic word', () => {
    const attached = parseLibraryQuery({ q: 'يا منزل الآيات والفرقان' });
    const detached = parseLibraryQuery({ q: 'يا مُنزِل الآيات و الفرقان' });
    expect(detached.qNorm).toBe(attached.qNorm);
    expect(detached.q).toContain('و الفرقان');
  });

  it('accepts mixed conjunction spellings without splitting ordinary waw words', () => {
    expect(wawVariants('منزل الايات والفرقان')).toEqual([
      'منزل الايات والفرقان',
      'منزل الايات و الفرقان',
    ]);
    expect(wawVariants('في وطن والدك')).toEqual(['في وطن والدك']);
    expect(wawVariants('والدنيا')).toEqual(['والدنيا', 'و الدنيا']);
    expect(wawVariants('وعلي والفرقان', 'و علي والفرقان')).toEqual([
      'وعلي والفرقان',
      'و علي والفرقان',
      'وعلي و الفرقان',
      'و علي و الفرقان',
    ]);
    expect(wawVariants('والنور والعلم والخير والعدل والفضل').length).toBeLessThanOrEqual(16);
    expect(verseWordPatterns(parseLibraryQuery({ q: 'و محمد', words: '1' }))).toEqual([
      ['% ومحمد %', '% و محمد %'],
    ]);
  });

  it('anchors opening and closing words, with or without spaces', () => {
    for (const q of ['مصر*', 'مصر *']) {
      expect(verseWordPatterns(parseLibraryQuery({ q }))).toEqual([[' مصر %']]);
    }
    for (const q of ['*مصر', '* مصر']) {
      expect(verseWordPatterns(parseLibraryQuery({ q }))).toEqual([['% مصر ']]);
    }
    expect(verseWordPatterns(parseLibraryQuery({ q: '*' }))).toEqual([]);
  });

  it('keeps whole-word mode through pagination and requires all normalized words', () => {
    const query = parseLibraryQuery({ q: 'الآيات و الفرقان', words: '1' });
    expect(verseWordPatterns(query)).toEqual([['% الايات %'], ['% والفرقان %', '% و الفرقان %']]);
    expect(libraryHref({ ...query, page: 2 })).toContain('words=1');
  });
});
