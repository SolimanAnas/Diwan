import { describe, expect, it } from 'vitest';
import { chooseBotVerse, EASY_LAPSE_RATE } from './bot';

const openings = new Map([
  ['م', 400],
  ['ل', 300],
  ['ب', 100],
  ['ث', 2],
  ['ظ', 1],
]);
const candidates = ['م', 'ل', 'ب', 'ث', 'ظ', 'م', 'ل', 'ب'].map((letter, index) => ({
  id: `v${index}`,
  lastLetter: letter,
}));
const always = (value: number) => () => value;

describe('chooseBotVerse', () => {
  it('passes when there is nothing to recite', () => {
    expect(chooseBotVerse([], 'hard', openings)).toBeNull();
  });

  it('the easy opponent sometimes lapses, and otherwise leaves an easy letter', () => {
    expect(chooseBotVerse(candidates, 'easy', openings, always(EASY_LAPSE_RATE / 2))).toBeNull();
    const pick = chooseBotVerse(candidates, 'easy', openings, always(0.5));
    expect(pick?.lastLetter).toBe('م');
  });

  it('the hard opponent never lapses and leaves the hardest letters', () => {
    for (const value of [0, 0.1, 0.5, 0.99]) {
      const pick = chooseBotVerse(candidates, 'hard', openings, always(value));
      expect(['ظ', 'ث']).toContain(pick?.lastLetter);
    }
  });

  it('the middle opponent picks any verse and never lapses', () => {
    expect(chooseBotVerse(candidates, 'medium', openings, always(0))?.id).toBe('v0');
    expect(chooseBotVerse(candidates, 'medium', openings, always(0.99))?.id).toBe('v7');
  });
});
