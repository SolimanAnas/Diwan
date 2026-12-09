import { describe, expect, it } from 'vitest';
import {
  INITIAL_RATING,
  MIN_RATING,
  computeDuelProgression,
  kFactorFor,
  progressToNextRank,
  rankForRating,
  repeatOpponentMultiplier,
  xpLevelFor,
} from '../src';

describe('progression engine', () => {
  it('maps ratings to the 6 rank tiers and computes progress', () => {
    expect(rankForRating(500).id).toBe('novice');
    expect(rankForRating(800).id).toBe('narrator');
    expect(rankForRating(1000).id).toBe('poet');
    expect(rankForRating(1200).id).toBe('knight');
    expect(rankForRating(1400).id).toBe('prince');
    expect(rankForRating(1600).id).toBe('legend');

    const prog = progressToNextRank(1158);
    expect(prog.current.id).toBe('poet');
    expect(prog.next?.id).toBe('knight');
    expect(prog.pointsToNext).toBe(42);
    expect(prog.progressPct).toBe(79);

    expect(progressToNextRank(1700)).toMatchObject({
      next: null,
      pointsToNext: 0,
      progressPct: 100,
    });
  });

  it('uses provisional K=40 for first 10 ranked duels, then K=24', () => {
    expect(kFactorFor(0)).toBe(40);
    expect(kFactorFor(9)).toBe(40);
    expect(kFactorFor(10)).toBe(24);
  });

  it('applies ELO only to completed human ranked duels', () => {
    const ranked = computeDuelProgression({
      isRanked: true,
      isBotDuel: false,
      result: { winner: 0, reason: 'strikes' },
      turnsCompleted: 6,
      priorMatches24h: 0,
      seat0: { rating: INITIAL_RATING, rankedPlayed: 0 },
      seat1: { rating: 1200, rankedPlayed: 15 },
    });
    expect(ranked.ratingApplied).toBe(true);
    // Underdog provisional winner gains more than standard established loser loses
    expect(ranked.seats[0].ratingDelta).toBeGreaterThan(20);
    expect(ranked.seats[1].ratingDelta).toBeLessThan(0);
    expect(ranked.seats[0].xpEarned).toBeGreaterThan(ranked.seats[1].xpEarned);

    const bot = computeDuelProgression({
      isRanked: true,
      isBotDuel: true,
      result: { winner: 0, reason: 'strikes' },
      turnsCompleted: 4,
      priorMatches24h: 0,
      seat0: { rating: INITIAL_RATING, rankedPlayed: 0 },
      seat1: { rating: INITIAL_RATING, rankedPlayed: 0 },
    });
    expect(bot.ratingApplied).toBe(false);
    expect(bot.seats[0].ratingDelta).toBe(0);
    expect(bot.seats[0].xpEarned).toBeGreaterThan(0);
  });

  it('decays repeat-opponent rating changes and ignores 0-turn forfeits', () => {
    expect(repeatOpponentMultiplier(0)).toBe(1);
    expect(repeatOpponentMultiplier(1)).toBe(1);
    expect(repeatOpponentMultiplier(2)).toBe(0.5);
    expect(repeatOpponentMultiplier(3)).toBe(0.25);
    expect(repeatOpponentMultiplier(4)).toBe(0);

    const farmed = computeDuelProgression({
      isRanked: true,
      isBotDuel: false,
      result: { winner: 0, reason: 'strikes' },
      turnsCompleted: 5,
      priorMatches24h: 4,
      seat0: { rating: 1000, rankedPlayed: 12 },
      seat1: { rating: 1000, rankedPlayed: 12 },
    });
    expect(farmed.seats[0].ratingDelta).toBe(0);

    const zeroTurnForfeit = computeDuelProgression({
      isRanked: true,
      isBotDuel: false,
      result: { winner: 1, reason: 'forfeit' },
      turnsCompleted: 0,
      priorMatches24h: 0,
      seat0: { rating: 1000, rankedPlayed: 5 },
      seat1: { rating: 1000, rankedPlayed: 5 },
    });
    expect(zeroTurnForfeit.ratingApplied).toBe(false);
    expect(zeroTurnForfeit.seats[0].ratingDelta).toBe(0);
    expect(zeroTurnForfeit.seats[0].xpEarned).toBe(0);
    expect(zeroTurnForfeit.seats[1].xpEarned).toBe(15);
  });

  it('never drops rating below MIN_RATING', () => {
    const res = computeDuelProgression({
      isRanked: true,
      isBotDuel: false,
      result: { winner: 1, reason: 'strikes' },
      turnsCompleted: 4,
      priorMatches24h: 0,
      seat0: { rating: MIN_RATING, rankedPlayed: 0 },
      seat1: { rating: 1200, rankedPlayed: 10 },
    });
    expect(res.seats[0].ratingAfter).toBe(MIN_RATING);
  });
});

describe('xpLevelFor', () => {
  it('starts at level 1 with an empty bar', () => {
    expect(xpLevelFor(0)).toEqual({ level: 1, xpIntoLevel: 0, xpForLevel: 100, progressPct: 0 });
  });

  it('moves after every duel and rolls over into the next level', () => {
    expect(xpLevelFor(50).progressPct).toBe(50);
    expect(xpLevelFor(100)).toMatchObject({ level: 2, xpIntoLevel: 0, xpForLevel: 200 });
    expect(xpLevelFor(299)).toMatchObject({ level: 2, xpIntoLevel: 199 });
    expect(xpLevelFor(300).level).toBe(3);
  });

  it('ignores negative XP', () => {
    expect(xpLevelFor(-5).level).toBe(1);
  });
});
