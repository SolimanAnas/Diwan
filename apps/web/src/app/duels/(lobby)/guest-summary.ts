import type { Seat, TurnRecord, Verdict } from '@workspace/duel-engine';

const COUNTED: ReadonlySet<Verdict> = new Set(['valid', 'accepted_unverified']);

/** Why each of a player's attempts was lost, counted from the turn records. */
export interface LostAttempts {
  wrongLetter: number;
  repeated: number;
  passed: number;
  timedOut: number;
}

export interface TrialSummary {
  /** The player's verses that counted toward the chain. */
  accepted: number;
  /** The longest run of consecutive counted verses, by either player. */
  longestChain: number;
  /** The player's average time to a counted verse, in whole seconds. */
  averageSeconds: number | null;
  lost: LostAttempts;
}

/** Figures for the guest trial's result screen. History is oldest first. */
export function summarizeTrial(history: readonly TurnRecord[], seat: Seat = 0): TrialSummary {
  const lost: LostAttempts = { wrongLetter: 0, repeated: 0, passed: 0, timedOut: 0 };
  let accepted = 0;
  let totalMs = 0;
  let run = 0;
  let longestChain = 0;

  for (const turn of history) {
    const counted = COUNTED.has(turn.verdict);
    run = counted ? run + 1 : 0;
    longestChain = Math.max(longestChain, run);
    if (turn.seat !== seat) continue;
    if (counted) {
      accepted += 1;
      totalMs += Math.max(0, Date.parse(turn.resolvedAt) - Date.parse(turn.startedAt));
    } else if (turn.verdict === 'passed') lost.passed += 1;
    else if (turn.verdict === 'timed_out') lost.timedOut += 1;
    else if (turn.verdict === 'invalid') {
      if (turn.reason === 'repeated') lost.repeated += 1;
      else lost.wrongLetter += 1;
    }
  }

  return {
    accepted,
    longestChain,
    averageSeconds: accepted ? Math.round(totalMs / accepted / 1000) : null,
    lost,
  };
}
