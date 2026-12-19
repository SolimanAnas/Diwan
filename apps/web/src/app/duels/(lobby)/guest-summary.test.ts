import type { TurnRecord } from '@workspace/duel-engine';
import { describe, expect, it } from 'vitest';
import { summarizeTrial } from './guest-summary';

let clock = Date.parse('2026-12-17T00:00:00Z');
function turn(
  seat: 0 | 1,
  verdict: TurnRecord['verdict'],
  seconds = 10,
  reason: TurnRecord['reason'] = null,
): TurnRecord {
  const startedAt = new Date(clock).toISOString();
  clock += seconds * 1000;
  return {
    number: 0,
    seat,
    requiredLetter: null,
    verse: null,
    verdict,
    reason,
    points: 0,
    review: null,
    startedAt,
    resolvedAt: new Date(clock).toISOString(),
  };
}

describe('summarizeTrial', () => {
  it('counts accepted verses, the longest chain and the average reply time', () => {
    const summary = summarizeTrial([
      turn(0, 'valid', 20),
      turn(1, 'valid', 1),
      turn(0, 'accepted_unverified', 30),
      turn(1, 'valid', 1),
      turn(0, 'passed'),
      turn(1, 'valid', 1),
    ]);
    expect(summary.accepted).toBe(2);
    expect(summary.longestChain).toBe(4);
    expect(summary.averageSeconds).toBe(25);
  });

  it('says why each attempt was lost', () => {
    const summary = summarizeTrial([
      turn(0, 'invalid', 5, 'wrong_letter'),
      turn(1, 'valid'),
      turn(0, 'invalid', 5, 'repeated'),
      turn(1, 'passed'),
      turn(0, 'timed_out'),
      turn(0, 'invalid', 5, 'wrong_letter'),
    ]);
    expect(summary.lost).toEqual({ wrongLetter: 2, repeated: 1, passed: 0, timedOut: 1 });
    expect(summary.accepted).toBe(0);
    expect(summary.averageSeconds).toBeNull();
  });

  it('counts only the given seat', () => {
    const summary = summarizeTrial([turn(1, 'valid'), turn(1, 'passed')], 1);
    expect(summary.accepted).toBe(1);
    expect(summary.lost.passed).toBe(1);
  });
});
