/*
 * How the practice opponent picks its verse, by level. Pure, so it can be
 * tested without a database; the service supplies the candidates.
 */
import type { BotLevel } from './shared';

export interface BotCandidate {
  id: string;
  /** Comparison class of the letter the verse ends on (what the player must answer). */
  lastLetter: string | null;
}

/** How often النديم (easy) lets a turn pass although it has a verse. */
export const EASY_LAPSE_RATE = 0.2;

/**
 * Pick a verse, or null to pass.
 * - easy: sometimes lapses; otherwise prefers verses ending on letters that
 *   many verses start with, so the player has an easy answer;
 * - medium: any verse;
 * - hard: never lapses, and prefers verses ending on the letters fewest verses
 *   start with.
 * `openings` counts library verses by first letter; `random` returns [0, 1).
 */
export function chooseBotVerse<T extends BotCandidate>(
  candidates: readonly T[],
  level: BotLevel,
  openings: ReadonlyMap<string, number>,
  random: () => number = Math.random,
): T | null {
  if (candidates.length === 0) return null;
  if (level === 'easy' && random() < EASY_LAPSE_RATE) return null;
  if (level === 'medium') return candidates[Math.floor(random() * candidates.length)]!;

  const ease = (candidate: T) => openings.get(candidate.lastLetter ?? '') ?? 0;
  const sorted = [...candidates].sort((a, b) =>
    level === 'easy' ? ease(b) - ease(a) : ease(a) - ease(b),
  );
  // Choose among the best few, so the bot is not predictable.
  const pool = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 4)));
  return pool[Math.floor(random() * pool.length)]!;
}
