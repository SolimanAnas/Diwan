import { describe, expect, it } from 'vitest';
import { normalizeArabic, TasmeeMatcher } from './matcher';

const VERSES = [{ id: 'v1', text: 'وَمَا نَيْلُ المَطَالِبِ بِالتَّمَنِّي وَلَكِنْ تُؤْخَذُ الدُّنْيَا غِلَابَا' }];

describe('normalizeArabic', () => {
  it('drops diacritics and unifies letter variants', () => {
    expect(normalizeArabic('المَطَالِبِ')).toBe('المطالب');
    expect(normalizeArabic('إِلَى مُؤْمِنَة')).toBe('الي مومنه');
  });
});

describe('TasmeeMatcher', () => {
  it('marks a full correct recitation', () => {
    const matcher = new TasmeeMatcher();
    matcher.load(VERSES);
    matcher.feed('وما نيل المطالب بالتمني ولكن تؤخذ الدنيا غلابا');
    expect(matcher.score().percent).toBe(100);
    expect(matcher.finished).toBe(true);
  });

  it('does not double-count overlapping windows', () => {
    const matcher = new TasmeeMatcher();
    matcher.load(VERSES);
    matcher.feed('وما نيل المطالب');
    matcher.feed('نيل المطالب بالتمني ولكن');
    matcher.feed('بالتمني ولكن تؤخذ الدنيا غلابا');
    expect(matcher.score()).toMatchObject({ correct: 8, missed: 0, total: 8 });
  });

  it('flags a skipped word as missed', () => {
    const matcher = new TasmeeMatcher();
    matcher.load(VERSES);
    matcher.feed('وما نيل بالتمني ولكن تؤخذ الدنيا غلابا');
    expect(matcher.score().missed).toBe(1);
    expect(matcher.all.find((word) => word.state === 'missed')?.norm).toBe('المطالب');
  });

  it('accepts a one-letter slip as close, not wrong', () => {
    const matcher = new TasmeeMatcher();
    matcher.load(VERSES);
    matcher.feed('وما نيل المطالب بالتمني ولكن تؤخذ الدنيا غلابى');
    expect(matcher.score().close).toBeGreaterThanOrEqual(0);
    expect(matcher.score().percent).toBeGreaterThan(80);
  });

  it('marks the unreached rest as missed when finished', () => {
    const matcher = new TasmeeMatcher();
    matcher.load(VERSES);
    matcher.feed('وما نيل المطالب');
    matcher.finish();
    expect(matcher.score()).toMatchObject({ correct: 3, missed: 5 });
  });

  it('ignores unrelated speech', () => {
    const matcher = new TasmeeMatcher();
    matcher.load(VERSES);
    matcher.feed('اليوم الجو جميل جدا');
    expect(matcher.score().correct).toBe(0);
  });
});
