import { describe, expect, it } from 'vitest';
import { latestCountedVerse, splitAtFinalLetter } from './answer-chain';

describe('splitAtFinalLetter', () => {
  it('marks the last letter of the verse with its vowel', () => {
    expect(splitAtFinalLetter('يَتَذامَرونَ كَرَرْتُ غَيْرَ مُذَمَّمِ', 'م')).toEqual({
      before: 'يَتَذامَرونَ كَرَرْتُ غَيْرَ مُذَمَّ',
      mark: 'مِ',
      after: '',
    });
  });

  it('finds the chain letter before a trailing alef of prolongation', () => {
    expect(splitAtFinalLetter('لِسانُ الفَتى نِصْفٌ وَنِصْفٌ فُؤادُهُ', 'د')).toEqual({
      before: 'لِسانُ الفَتى نِصْفٌ وَنِصْفٌ فُؤا',
      mark: 'دُ',
      after: 'هُ',
    });
  });

  it('gives up when the last word has no letter of that class', () => {
    expect(splitAtFinalLetter('بسقط اللوى بين الدخول فحومل', 'ر')).toBeNull();
  });
});

describe('latestCountedVerse', () => {
  const verse = (sadr: string) => ({ sadr, ajuz: null });
  it('skips passes and rejected verses', () => {
    const newestFirst = [
      { verdict: 'passed', verse: null },
      { verdict: 'invalid', verse: verse('خطأ') },
      { verdict: 'accepted_unverified', verse: verse('مقبول') },
      { verdict: 'valid', verse: verse('أقدم') },
    ];
    expect(latestCountedVerse(newestFirst)?.verse?.sadr).toBe('مقبول');
  });

  it('returns null before any verse counts', () => {
    expect(latestCountedVerse([{ verdict: 'timed_out', verse: null }])).toBeNull();
  });
});
