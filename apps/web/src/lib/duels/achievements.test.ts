import { describe, expect, it } from 'vitest';
import { ACHIEVEMENT_MAP, ACHIEVEMENTS, unlockedAchievementKeys } from './achievements';

describe('duel achievements', () => {
  it('defines unique keys and lookup map entries for every achievement', () => {
    const keys = ACHIEVEMENTS.map((item) => item.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const item of ACHIEVEMENTS) {
      expect(ACHIEVEMENT_MAP.get(item.key)).toEqual(item);
    }
  });

  it('unlocks nothing for a fresh player with zero wins and base rating', () => {
    expect(
      unlockedAchievementKeys({
        wins: 0,
        rankedPlayed: 0,
        bestStreak: 0,
        peakRating: 1000,
      }),
    ).toEqual([]);
  });

  it('unlocks win, streak, ranked count, and rank tier thresholds cumulatively', () => {
    expect(
      unlockedAchievementKeys({
        wins: 1,
        rankedPlayed: 1,
        bestStreak: 1,
        peakRating: 1020,
      }),
    ).toEqual(['first_win']);

    expect(
      unlockedAchievementKeys({
        wins: 12,
        rankedPlayed: 10,
        bestStreak: 5,
        peakRating: 1850,
      }),
    ).toEqual([
      'first_win',
      'streak_3',
      'streak_5',
      'ranked_10',
      'rank_knight',
      'rank_prince',
      'rank_legend',
    ]);
  });
});
