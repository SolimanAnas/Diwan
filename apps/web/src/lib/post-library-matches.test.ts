import { describe, expect, it } from 'vitest';
import { summarizeLibraryMatches } from './post-library-matches';

const text = 'لولا الحياء لعادني استعبار';
const row = {
  textNorm: text,
  poetId: 'p1',
  poetName: 'الشاعر الأول',
  poetSlug: 'first-poet',
  poemSlug: 'first-edition',
  poemTitle: 'نسخة أولى',
  position: 1,
};

describe('Majlis exact library matches', () => {
  it('marks the same verse under different poets as disputed', () => {
    const second = { ...row, poetId: 'p2', poetName: 'الشاعر الثاني', poemSlug: 'other' };
    for (const rows of [
      [row, second],
      [second, row],
    ]) {
      expect(summarizeLibraryMatches(rows).get(text)?.disputed).toBe(true);
    }
  });

  it('does not flag alternate editions from the same poet as disputed', () => {
    const result = summarizeLibraryMatches([row, { ...row, poemSlug: 'another-edition' }]);
    expect(result.get(text)).toMatchObject({ disputed: false, poemSlug: 'first-edition' });
  });

  it('does not confuse different texts or an unattributed edition with a named poet', () => {
    const result = summarizeLibraryMatches([
      row,
      { ...row, textNorm: 'بيت آخر', poetId: 'p2' },
      { ...row, poetId: null, poetName: null },
    ]);
    expect(result.get(text)?.disputed).toBe(true);
    expect(result.get('بيت آخر')?.disputed).toBe(false);
  });
});
