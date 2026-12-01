/** Version of the rules implementation, stored with every duel. */
export const ENGINE_VERSION = 'sijal-1';

export type DuelMode = 'last_letter' | 'same_letter';
export type Seat = 0 | 1;

export interface DuelRules {
  mode: DuelMode;
  /** Same-letter mode: the letter (comparison class) every verse must begin with. */
  letter: string | null;
  /** Seconds a player has to recite. */
  turnSeconds: number;
  /** Seconds to correct and confirm a transcript, and for the opponent to review it. */
  reviewSeconds: number;
  /** Strikes that lose the duel. */
  strikesToLose: number;
  /** After this many turns the duel ends and the higher score wins. */
  maxTurns: number;
}

export interface PlayerState {
  seat: Seat;
  kind: 'human' | 'library_bot';
  strikes: number;
  score: number;
}

/** What the server established about a recited (or typed, or corrected) verse. */
export interface RecitedVerse {
  sadr: string;
  ajuz: string | null;
  /** Corpus verse it was identified as, if any. */
  verseId: string | null;
  /** How sure recognition is that this is the corpus verse (see packages/matching). */
  recognition: 'verified' | 'likely' | 'none' | 'failed';
  /** Matcher confidence, 0–1. */
  score: number;
  /** Comparison class of the first letter. */
  firstLetter: string | null;
  /** Comparison class of the final letter: the corpus rhyme letter when identified. */
  lastLetter: string | null;
  /**
   * Identities for the no-repeats rule, e.g. the corpus verse id and the
   * normalised text. A verse repeats an earlier one when any key is shared.
   */
  keys: string[];
  audioAssetId: string | null;
  /** voice: recorded and transcribed; typed: the typed fallback; library: the practice bot. */
  inputMode: 'voice' | 'typed' | 'library';
}

export type Verdict =
  'valid' | 'accepted_unverified' | 'disputed' | 'invalid' | 'timed_out' | 'passed';

export type InvalidReason = 'wrong_letter' | 'repeated';

export interface TurnRecord {
  number: number;
  seat: Seat;
  requiredLetter: string | null;
  verse: RecitedVerse | null;
  verdict: Verdict;
  reason: InvalidReason | null;
  points: number;
  startedAt: string;
  resolvedAt: string;
}

/**
 * reciting    – the player records (or types) a verse.
 * recognizing – a recording arrived in time and is being transcribed; the
 *               recitation clock is stopped so provider latency never costs
 *               a turn.
 * confirming  – the verse was not identified with certainty (or breaks a
 *               rule); the reciter may correct the transcript, send it to
 *               the opponent, or pass.
 * reviewing   – the opponent accepts or challenges an unidentified verse.
 */
export type Phase = 'reciting' | 'recognizing' | 'confirming' | 'reviewing';

export interface CurrentTurn {
  number: number;
  seat: Seat;
  requiredLetter: string | null;
  phase: Phase;
  startedAt: string;
  deadline: string;
  pending: RecitedVerse | null;
  /** The recording received for this turn, while it is being recognised. */
  audioAssetId: string | null;
}

export interface DuelResult {
  /** Null for a draw. */
  winner: Seat | null;
  reason: 'strikes' | 'max_turns' | 'forfeit';
}

export interface DuelState {
  version: 1;
  rules: DuelRules;
  status: 'active' | 'finished';
  startedAt: string;
  players: [PlayerState, PlayerState];
  turn: CurrentTurn | null;
  history: TurnRecord[];
  usedKeys: string[];
  result: DuelResult | null;
}

export type Command =
  | { type: 'received'; seat: Seat; audioAssetId: string; at: Date }
  | { type: 'submit'; seat: Seat; verse: RecitedVerse; at: Date }
  | { type: 'confirm'; seat: Seat; at: Date }
  | { type: 'review'; seat: Seat; accept: boolean; at: Date }
  | { type: 'pass'; seat: Seat; at: Date }
  | { type: 'forfeit'; seat: Seat; at: Date }
  | { type: 'tick'; at: Date };

export type EngineError =
  | 'not_active'
  | 'not_your_turn'
  | 'wrong_phase'
  | 'not_reviewer'
  /** The verse has no Arabic letter to check, so it cannot be confirmed. */
  | 'empty_verse';

export type DuelEvent =
  | { type: 'turn_started'; turn: number; seat: Seat; requiredLetter: string | null; at: string }
  | { type: 'recognizing'; turn: number; seat: Seat; at: string }
  | {
      type: 'verse_pending';
      turn: number;
      seat: Seat;
      recognition: RecitedVerse['recognition'];
      at: string;
    }
  | { type: 'review_requested'; turn: number; seat: Seat; at: string }
  | { type: 'turn_resolved'; record: TurnRecord }
  | { type: 'duel_finished'; result: DuelResult; at: string };

export type ApplyResult =
  { ok: true; state: DuelState; events: DuelEvent[] } | { ok: false; error: EngineError };
