import {
  advance,
  apply,
  GRACE_MS,
  computeDuelProgression,
  DEFAULT_RULES,
  startDuel,
  type Command,
  type DuelRules,
  type DuelState,
  type RecitedVerse,
} from '@workspace/duel-engine';
import { sameLetter } from '@workspace/arabic';
import { botRecitation, type ClientLibrary, type LibraryVerse } from './library';
import type { BotLevel } from './duel-meta';
import { newId, type LocalState, type StoredDuel } from './store';

/*
 * The duel against the virtual opponent, entirely in the browser. It runs the
 * same rules engine as the full app (packages/duel-engine); only the clock,
 * the opponent and the storage differ. Typed verses only: voice recitation
 * and duels with other people need the full app.
 */

export const MAX_STORED_DUELS = 12;

/** How often النديم lets a turn pass although it has a verse. */
const EASY_LAPSE_RATE = 0.2;

export interface NewDuelInput {
  mode: DuelRules['mode'];
  letter: string | null;
  botLevel: BotLevel;
  turnSeconds: number;
  strikesToLose: number;
}

export function createDuel(input: NewDuelInput, now: Date = new Date()): StoredDuel {
  const rules: DuelRules = {
    ...DEFAULT_RULES,
    mode: input.mode,
    letter: input.mode === 'same_letter' ? input.letter : null,
    turnSeconds: input.turnSeconds,
    strikesToLose: input.strikesToLose,
  };
  const { state } = startDuel({ rules, players: ['human', 'library_bot'], firstSeat: 0, at: now });
  return {
    id: newId('duel'),
    createdAt: now.toISOString(),
    botLevel: input.botLevel,
    rules,
    state,
    settled: false,
    progression: null,
  };
}

/** Pick the opponent's verse (the same policy as the full app's bot). */
export function chooseBotVerse(
  library: ClientLibrary,
  state: DuelState,
  level: BotLevel,
  random: () => number = Math.random,
): LibraryVerse | null {
  if (level === 'easy' && random() < EASY_LAPSE_RATE) return null;
  const required = state.turn?.requiredLetter ?? null;
  const used = new Set(state.usedKeys);
  const candidates = library.playable.filter(
    (verse) =>
      (required === null || sameLetter(verse.firstLetter, required)) &&
      !used.has(`verse:${verse.id}`) &&
      !used.has(`text:${verse.sadrNorm}`),
  );
  if (candidates.length === 0) return null;
  if (level === 'medium') return candidates[Math.floor(random() * candidates.length)]!;
  const ease = (verse: LibraryVerse) => library.openings.get(verse.lastLetter) ?? 0;
  const sorted = [...candidates].sort((a, b) =>
    level === 'easy' ? ease(b) - ease(a) : ease(a) - ease(b),
  );
  const pool = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 4)));
  return pool[Math.floor(random() * pool.length)]!;
}

/** Let the opponent answer if it is its turn. Returns the same duel when it is not. */
export function botTurn(
  library: ClientLibrary,
  duel: StoredDuel,
  now: Date = new Date(),
  random: () => number = Math.random,
): StoredDuel {
  const turn = duel.state.turn;
  if (duel.state.status !== 'active' || !turn || turn.seat !== 1 || turn.phase !== 'reciting') {
    return duel;
  }
  const verse = chooseBotVerse(library, duel.state, duel.botLevel, random);
  const command: Command = verse
    ? { type: 'submit', seat: 1, verse: botRecitation(verse) as RecitedVerse, at: now }
    : { type: 'pass', seat: 1, at: now };
  const result = apply(duel.state, command);
  return result.ok ? { ...duel, state: result.state } : duel;
}

/** Resolve an expired clock, if any. */
export function tick(duel: StoredDuel, now: Date = new Date()): StoredDuel {
  const turn = duel.state.turn;
  if (duel.state.status !== 'active' || !turn) return duel;
  // Nothing to resolve until the phase has run out (the engine allows a short grace).
  if (now.getTime() < Date.parse(turn.deadline) + GRACE_MS) return duel;
  return { ...duel, state: advance(duel.state, now).state };
}

export function command(
  duel: StoredDuel,
  cmd: Command,
): { duel: StoredDuel; error: string | null } {
  const result = apply(duel.state, cmd);
  if (!result.ok) return { duel, error: result.error };
  return { duel: { ...duel, state: result.state }, error: null };
}

/**
 * Count a finished duel in the career, once. As in the full app, a duel
 * against the practice opponent earns experience but never changes the rating.
 */
export function settle(state: LocalState, duelId: string): LocalState {
  const duel = state.duels[duelId];
  if (!duel || duel.settled || duel.state.status !== 'finished' || !duel.state.result) return state;
  const result = duel.state.result;
  const outcome = computeDuelProgression({
    isRanked: false,
    isBotDuel: true,
    result,
    turnsCompleted: duel.state.history.length,
    priorMatches24h: 0,
    seat0: { rating: state.career.rating, rankedPlayed: 0 },
    seat1: { rating: state.career.rating, rankedPlayed: 0 },
  });
  const mine = outcome.seats[0];
  const won = result.winner === 0;
  const lost = result.winner === 1;
  const streak = won ? state.career.streak + 1 : lost ? 0 : state.career.streak;
  return {
    ...state,
    career: {
      ...state.career,
      xp: state.career.xp + mine.xpEarned,
      played: state.career.played + 1,
      wins: state.career.wins + (won ? 1 : 0),
      losses: state.career.losses + (lost ? 1 : 0),
      draws: state.career.draws + (result.winner === null ? 1 : 0),
      streak,
      bestStreak: Math.max(state.career.bestStreak, streak),
    },
    duels: {
      ...state.duels,
      [duelId]: { ...duel, settled: true, progression: mine },
    },
  };
}

/** Keep only the newest duels, so storage stays small. */
export function trimDuels(duels: Record<string, StoredDuel>): Record<string, StoredDuel> {
  const entries = Object.values(duels).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return Object.fromEntries(entries.slice(0, MAX_STORED_DUELS).map((duel) => [duel.id, duel]));
}
