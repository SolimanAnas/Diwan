import { sameLetter } from '@workspace/arabic';
import type {
  ApplyResult,
  Command,
  DuelEvent,
  DuelResult,
  DuelRules,
  DuelState,
  EngineError,
  InvalidReason,
  PlayerState,
  RecitedVerse,
  ReviewOutcome,
  Seat,
  TurnRecord,
  Verdict,
} from './types';

/**
 * Network tolerance after a deadline: a submission that arrives this late is
 * still accepted, and a phase only expires once it has passed.
 */
export const GRACE_MS = 2_000;

/**
 * How long recognition may take once a recording has arrived. If it takes
 * longer, the turn moves on to confirming with an empty transcript, so the
 * reciter can type the verse instead of losing the turn.
 */
export const RECOGNITION_SECONDS = 20;

/** Points for a turn. Verified verses are worth more than accepted unverified ones. */
export const POINTS: Readonly<Record<Verdict, number>> = {
  valid: 2,
  accepted_unverified: 1,
  disputed: 0,
  invalid: 0,
  timed_out: 0,
  passed: 0,
};

/** Verdicts that cost the reciter a strike. A disputed verse never does. */
const STRIKES: ReadonlySet<Verdict> = new Set(['invalid', 'timed_out', 'passed']);

/** Verdicts whose verse stays in the chain: it sets the next letter and cannot be repeated. */
const COUNTED: ReadonlySet<Verdict> = new Set(['valid', 'accepted_unverified']);

export function opponent(seat: Seat): Seat {
  return seat === 0 ? 1 : 0;
}

/** The seat that must act now, or null when the duel is over. */
export function actingSeat(state: DuelState): Seat | null {
  const turn = state.turn;
  if (state.status !== 'active' || !turn) return null;
  return turn.phase === 'reviewing' ? opponent(turn.seat) : turn.seat;
}

/** When the current phase expires (before the grace period), or null. */
export function currentDeadline(state: DuelState): Date | null {
  return state.status === 'active' && state.turn ? new Date(state.turn.deadline) : null;
}

/** The letter a new turn must start with, given how the last turn ended. */
function nextRequiredLetter(
  rules: DuelRules,
  record: Pick<TurnRecord, 'requiredLetter' | 'verdict' | 'verse'>,
): string | null {
  if (rules.mode === 'same_letter') return rules.letter;
  if (COUNTED.has(record.verdict)) return record.verse?.lastLetter ?? null;
  // A verse that did not count leaves the chain where it was.
  return record.requiredLetter;
}

function addSeconds(at: Date, seconds: number): string {
  return new Date(at.getTime() + seconds * 1000).toISOString();
}

function beginTurn(
  state: DuelState,
  seat: Seat,
  requiredLetter: string | null,
  at: Date,
  events: DuelEvent[],
): void {
  const number = state.history.length + 1;
  state.turn = {
    number,
    seat,
    requiredLetter,
    phase: 'reciting',
    startedAt: at.toISOString(),
    deadline: addSeconds(at, state.rules.turnSeconds),
    pending: null,
    audioAssetId: null,
  };
  events.push({ type: 'turn_started', turn: number, seat, requiredLetter, at: at.toISOString() });
}

function finish(state: DuelState, result: DuelResult, at: Date, events: DuelEvent[]): void {
  state.status = 'finished';
  state.turn = null;
  state.result = result;
  events.push({ type: 'duel_finished', result, at: at.toISOString() });
}

function byScore(players: readonly [PlayerState, PlayerState]): Seat | null {
  const [a, b] = players;
  if (a.score === b.score) return null;
  return a.score > b.score ? 0 : 1;
}

function resolve(
  state: DuelState,
  outcome: {
    verdict: Verdict;
    verse: RecitedVerse | null;
    reason?: InvalidReason;
    review?: ReviewOutcome;
  },
  at: Date,
  events: DuelEvent[],
): void {
  const turn = state.turn!;
  const player = state.players[turn.seat];
  const record: TurnRecord = {
    number: turn.number,
    seat: turn.seat,
    requiredLetter: turn.requiredLetter,
    verse: outcome.verse,
    verdict: outcome.verdict,
    reason: outcome.reason ?? null,
    points: POINTS[outcome.verdict],
    review: outcome.review ?? null,
    startedAt: turn.startedAt,
    resolvedAt: at.toISOString(),
  };

  player.score += record.points;
  if (STRIKES.has(record.verdict)) player.strikes += 1;
  if (COUNTED.has(record.verdict) && record.verse) {
    for (const key of record.verse.keys) {
      if (!state.usedKeys.includes(key)) state.usedKeys.push(key);
    }
  }
  state.history.push(record);
  state.turn = null;
  events.push({ type: 'turn_resolved', record });

  if (player.strikes >= state.rules.strikesToLose) {
    finish(state, { winner: opponent(turn.seat), reason: 'strikes' }, at, events);
  } else if (state.history.length >= state.rules.maxTurns) {
    finish(state, { winner: byScore(state.players), reason: 'max_turns' }, at, events);
  } else {
    beginTurn(state, opponent(turn.seat), nextRequiredLetter(state.rules, record), at, events);
  }
}

/**
 * Whether a verse may count without the opponent's review: a verified corpus
 * verse heard by the speech provider (unedited), or recited by the library
 * bot. Anything a player typed — the typed fallback or a corrected
 * transcript — is always reviewed, even when it is a verified corpus verse.
 */
export function countsWithoutReview(verse: RecitedVerse): boolean {
  return (
    verse.recognition === 'verified' && (verse.source === 'speech' || verse.source === 'library')
  );
}

/**
 * The verdict for a reviewed verse that was accepted: a verified corpus text
 * is valid (the opponent has vouched for the recitation); anything else is
 * accepted unverified.
 */
function accepted(verse: RecitedVerse | null): Verdict {
  return verse?.recognition === 'verified' ? 'valid' : 'accepted_unverified';
}

/** Why a verse breaks the rules for the current turn, or null when it does not. */
export function ruleProblem(state: DuelState, verse: RecitedVerse): InvalidReason | null {
  const required = state.turn?.requiredLetter ?? null;
  if (
    required !== null &&
    (verse.firstLetter === null || !sameLetter(verse.firstLetter, required))
  ) {
    return 'wrong_letter';
  }
  if (verse.keys.some((key) => state.usedKeys.includes(key))) return 'repeated';
  return null;
}

function enterConfirming(state: DuelState, verse: RecitedVerse, at: Date, events: DuelEvent[]) {
  const turn = state.turn!;
  if (turn.phase !== 'confirming') {
    turn.phase = 'confirming';
    turn.deadline = addSeconds(at, state.rules.reviewSeconds);
  }
  turn.pending = verse;
  events.push({
    type: 'verse_pending',
    turn: turn.number,
    seat: turn.seat,
    recognition: verse.recognition,
    at: at.toISOString(),
  });
}

/** The reciter sends the pending verse on: it is judged, then reviewed by the opponent. */
function confirmPending(state: DuelState, at: Date, events: DuelEvent[]): void {
  const turn = state.turn!;
  const verse = turn.pending!;
  const problem = ruleProblem(state, verse);
  if (problem) {
    resolve(state, { verdict: 'invalid', verse, reason: problem }, at, events);
  } else if (countsWithoutReview(verse)) {
    resolve(state, { verdict: 'valid', verse }, at, events);
  } else if (state.players[opponent(turn.seat)].kind === 'library_bot') {
    // The practice bot never challenges.
    resolve(state, { verdict: accepted(verse), verse, review: 'library_bot' }, at, events);
  } else {
    turn.phase = 'reviewing';
    turn.deadline = addSeconds(at, state.rules.reviewSeconds);
    events.push({
      type: 'review_requested',
      turn: turn.number,
      seat: turn.seat,
      at: at.toISOString(),
    });
  }
}

/**
 * Resolve the current phase if its deadline (plus grace) has passed:
 * reciting → timed out (a strike); confirming → the transcript is sent as it
 * stands, or timed out when it is empty; reviewing → accepted.
 * At most one phase expires per call: the next phase starts at `at`, so a
 * server pause never cascades into several timeouts.
 */
function expire(state: DuelState, at: Date, events: DuelEvent[]): void {
  const turn = state.turn;
  if (state.status !== 'active' || !turn) return;
  if (at.getTime() < Date.parse(turn.deadline) + GRACE_MS) return;

  switch (turn.phase) {
    case 'reciting':
      resolve(state, { verdict: 'timed_out', verse: null }, at, events);
      return;
    case 'recognizing':
      enterConfirming(state, unrecognised(turn.audioAssetId), at, events);
      return;
    case 'confirming':
      if (turn.pending?.firstLetter) {
        confirmPending(state, at, events);
      } else {
        resolve(state, { verdict: 'timed_out', verse: turn.pending }, at, events);
      }
      return;
    case 'reviewing':
      resolve(
        state,
        { verdict: accepted(turn.pending), verse: turn.pending, review: 'expired' },
        at,
        events,
      );
      return;
  }
}

/** A recording whose recognition never came back. */
function unrecognised(audioAssetId: string | null): RecitedVerse {
  return {
    sadr: '',
    ajuz: null,
    verseId: null,
    recognition: 'failed',
    score: 0,
    firstLetter: null,
    lastLetter: null,
    keys: [],
    audioAssetId,
    source: 'speech',
  };
}

function fail(error: EngineError): ApplyResult {
  return { ok: false, error };
}

/**
 * Apply one command to a duel. Pure: the input state is never modified, and
 * the same state and command always give the same result.
 *
 * Expired phases are resolved first (as for a `tick` at the command's time).
 * When a command is rejected that work is discarded too, so servers should
 * persist `advance(state, now)` before applying player commands.
 */
export function apply(state: DuelState, command: Command): ApplyResult {
  // The state is plain JSON (it is stored as jsonb), so a JSON copy is exact.
  const draft = JSON.parse(JSON.stringify(state)) as DuelState;
  const events: DuelEvent[] = [];
  const at = command.at;

  expire(draft, at, events);
  if (command.type === 'tick') return { ok: true, state: draft, events };

  const turn = draft.turn;
  if (draft.status !== 'active' || !turn) return fail('not_active');

  switch (command.type) {
    case 'forfeit':
      finish(draft, { winner: opponent(command.seat), reason: 'forfeit' }, at, events);
      break;

    case 'received':
      if (command.seat !== turn.seat) return fail('not_your_turn');
      if (turn.phase !== 'reciting') return fail('wrong_phase');
      turn.phase = 'recognizing';
      turn.audioAssetId = command.audioAssetId;
      turn.deadline = addSeconds(at, RECOGNITION_SECONDS);
      events.push({
        type: 'recognizing',
        turn: turn.number,
        seat: turn.seat,
        at: at.toISOString(),
      });
      break;

    case 'submit': {
      if (command.seat !== turn.seat) return fail('not_your_turn');
      if (turn.phase === 'reviewing') return fail('wrong_phase');
      const verse = command.verse;
      if (countsWithoutReview(verse) && ruleProblem(draft, verse) === null) {
        resolve(draft, { verdict: 'valid', verse }, at, events);
      } else {
        // Everything else goes back to the reciter first, who sees the
        // transcript, how it was identified and any rule problem, and may
        // correct it, send it to the opponent, or pass. Recognition
        // confidence alone never costs a strike.
        enterConfirming(draft, verse, at, events);
      }
      break;
    }

    case 'confirm':
      if (command.seat !== turn.seat) return fail('not_your_turn');
      if (turn.phase !== 'confirming') return fail('wrong_phase');
      if (!turn.pending?.firstLetter) return fail('empty_verse');
      confirmPending(draft, at, events);
      break;

    case 'review':
      if (command.seat === turn.seat) return fail('not_reviewer');
      if (turn.phase !== 'reviewing') return fail('wrong_phase');
      resolve(
        draft,
        command.accept
          ? { verdict: accepted(turn.pending), verse: turn.pending, review: 'accepted' }
          : { verdict: 'disputed', verse: turn.pending, review: 'challenged' },
        at,
        events,
      );
      break;

    case 'pass':
      if (command.seat !== turn.seat) return fail('not_your_turn');
      if (turn.phase === 'reviewing') return fail('wrong_phase');
      resolve(draft, { verdict: 'passed', verse: null }, at, events);
      break;
  }

  return { ok: true, state: draft, events };
}

/** Resolve whatever has expired by `at`. Always succeeds. */
export function advance(state: DuelState, at: Date): { state: DuelState; events: DuelEvent[] } {
  const result = apply(state, { type: 'tick', at });
  // A tick cannot be rejected.
  if (!result.ok) throw new Error(`tick rejected: ${result.error}`);
  return { state: result.state, events: result.events };
}

export interface NewDuel {
  rules: DuelRules;
  players: readonly [PlayerState['kind'], PlayerState['kind']];
  firstSeat: Seat;
  at: Date;
}

/** Start a duel: both seats are filled and the first turn begins at `at`. */
export function startDuel(input: NewDuel): { state: DuelState; events: DuelEvent[] } {
  const events: DuelEvent[] = [];
  const state: DuelState = {
    version: 1,
    rules: { ...input.rules },
    status: 'active',
    startedAt: input.at.toISOString(),
    players: [
      { seat: 0, kind: input.players[0], strikes: 0, score: 0 },
      { seat: 1, kind: input.players[1], strikes: 0, score: 0 },
    ],
    turn: null,
    history: [],
    usedKeys: [],
    result: null,
  };
  const firstLetter = input.rules.mode === 'same_letter' ? input.rules.letter : null;
  beginTurn(state, input.firstSeat, firstLetter, input.at, events);
  return { state, events };
}
