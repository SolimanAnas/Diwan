import type { DuelResult, Seat } from './types';

export const INITIAL_RATING = 1000;
export const MIN_RATING = 100;
export const PROVISIONAL_DUELS = 10;
export const PROVISIONAL_K = 40;
export const STANDARD_K = 24;

export type RankTierId = 'novice' | 'narrator' | 'poet' | 'knight' | 'prince' | 'legend';

export interface RankTier {
  id: RankTierId;
  nameAr: string;
  nameEn: string;
  minRating: number;
  maxRating: number | null;
}

export const RANK_TIERS: readonly RankTier[] = [
  { id: 'novice', nameAr: 'مبتدئ', nameEn: 'Novice', minRating: 0, maxRating: 799 },
  { id: 'narrator', nameAr: 'راوية', nameEn: 'Narrator', minRating: 800, maxRating: 999 },
  { id: 'poet', nameAr: 'شاعر', nameEn: 'Poet', minRating: 1000, maxRating: 1199 },
  {
    id: 'knight',
    nameAr: 'فارس القافية',
    nameEn: 'Knight of Rhyme',
    minRating: 1200,
    maxRating: 1399,
  },
  {
    id: 'prince',
    nameAr: 'أمير الشعر',
    nameEn: 'Prince of Poetry',
    minRating: 1400,
    maxRating: 1599,
  },
  {
    id: 'legend',
    nameAr: 'أسطورة الديوان',
    nameEn: 'Diwan Legend',
    minRating: 1600,
    maxRating: null,
  },
];

export interface RankProgress {
  current: RankTier;
  next: RankTier | null;
  pointsToNext: number;
  progressPct: number;
}

export function rankForRating(rating: number): RankTier {
  const clamped = Math.max(0, rating);
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (clamped >= RANK_TIERS[i]!.minRating) return RANK_TIERS[i]!;
  }
  return RANK_TIERS[0]!;
}

export function progressToNextRank(rating: number): RankProgress {
  const current = rankForRating(rating);
  const idx = RANK_TIERS.findIndex((t) => t.id === current.id);
  const next = idx >= 0 && idx < RANK_TIERS.length - 1 ? RANK_TIERS[idx + 1]! : null;
  if (!next) {
    return { current, next: null, pointsToNext: 0, progressPct: 100 };
  }
  const span = next.minRating - current.minRating;
  const gained = Math.max(0, rating - current.minRating);
  const pointsToNext = Math.max(0, next.minRating - rating);
  const progressPct = Math.min(100, Math.max(0, Math.round((gained / span) * 100)));
  return { current, next, pointsToNext, progressPct };
}

export interface XpLevel {
  level: number;
  /** XP earned inside the current level. */
  xpIntoLevel: number;
  /** XP the current level spans. */
  xpForLevel: number;
  progressPct: number;
}

/** XP needed to reach `level`: 0, 100, 300, 600… (each level asks 100 XP more than the last). */
function xpToReach(level: number): number {
  return 50 * level * (level - 1);
}

/** The player's XP level; unlike the rank, it moves after every duel. */
export function xpLevelFor(xp: number): XpLevel {
  const total = Math.max(0, Math.floor(xp));
  let level = 1;
  while (xpToReach(level + 1) <= total) level += 1;
  const start = xpToReach(level);
  const xpForLevel = xpToReach(level + 1) - start;
  const xpIntoLevel = total - start;
  return {
    level,
    xpIntoLevel,
    xpForLevel,
    progressPct: Math.min(100, Math.round((xpIntoLevel / xpForLevel) * 100)),
  };
}

export function kFactorFor(rankedPlayed: number): number {
  return rankedPlayed < PROVISIONAL_DUELS ? PROVISIONAL_K : STANDARD_K;
}

/**
 * Anti-farming multiplier for repeated ranked matches against the same opponent
 * within a 24-hour window (`priorMatches` = completed ranked duels against this
 * same opponent in the last 24h before the current duel).
 */
export function repeatOpponentMultiplier(priorMatches24h: number): number {
  if (priorMatches24h <= 1) return 1;
  if (priorMatches24h === 2) return 0.5;
  if (priorMatches24h === 3) return 0.25;
  return 0;
}

export interface PlayerProgressionInput {
  rating: number;
  rankedPlayed: number;
}

export interface DuelProgressionInput {
  isRanked: boolean;
  isBotDuel: boolean;
  result: DuelResult;
  turnsCompleted: number;
  priorMatches24h: number;
  seat0: PlayerProgressionInput;
  seat1: PlayerProgressionInput;
}

export interface SeatProgressionOutcome {
  ratingBefore: number;
  ratingAfter: number;
  ratingDelta: number;
  xpEarned: number;
}

export interface DuelProgressionOutcome {
  ratingApplied: boolean;
  seats: [SeatProgressionOutcome, SeatProgressionOutcome];
}

function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
}

function actualScore(winner: Seat | null, seat: Seat): number {
  if (winner === null) return 0.5;
  return winner === seat ? 1 : 0;
}

function computeXpForSeat(
  winner: Seat | null,
  seat: Seat,
  reason: DuelResult['reason'],
  turnsCompleted: number,
  isRankedHuman: boolean,
): number {
  if (reason === 'forfeit' && turnsCompleted === 0) {
    return winner === seat ? 15 : 0;
  }
  const turnXp = Math.min(turnsCompleted, 20) * 5;
  const outcomeBonus = winner === null ? 25 : winner === seat ? 50 : 15;
  const rankedBonus = isRankedHuman ? 20 : 0;
  return 20 + turnXp + outcomeBonus + rankedBonus;
}

export function computeDuelProgression(input: DuelProgressionInput): DuelProgressionOutcome {
  const isRankedHuman = input.isRanked && !input.isBotDuel;
  const abandonedBeforePlay = input.result.reason === 'forfeit' && input.turnsCompleted === 0;
  const ratingApplied = isRankedHuman && !abandonedBeforePlay;

  const mult = ratingApplied ? repeatOpponentMultiplier(input.priorMatches24h) : 0;

  const seats = ([0, 1] as const).map((seat) => {
    const me = seat === 0 ? input.seat0 : input.seat1;
    const other = seat === 0 ? input.seat1 : input.seat0;

    let ratingDelta = 0;
    if (ratingApplied && mult > 0) {
      const k = kFactorFor(me.rankedPlayed);
      const expected = expectedScore(me.rating, other.rating);
      const actual = actualScore(input.result.winner, seat);
      ratingDelta = Math.round(k * (actual - expected) * mult);
    }
    const ratingAfter = Math.max(MIN_RATING, me.rating + ratingDelta);
    const actualDelta = ratingAfter - me.rating;
    const xpEarned = computeXpForSeat(
      input.result.winner,
      seat,
      input.result.reason,
      input.turnsCompleted,
      isRankedHuman,
    );

    return {
      ratingBefore: me.rating,
      ratingAfter,
      ratingDelta: actualDelta,
      xpEarned,
    };
  }) as [SeatProgressionOutcome, SeatProgressionOutcome];

  return { ratingApplied, seats };
}
