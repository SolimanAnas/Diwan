import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  GRACE_MS,
  RECOGNITION_SECONDS,
  actingSeat,
  advance,
  apply,
  checkRules,
  countsWithoutReview,
  currentDeadline,
  startDuel,
  type ApplyResult,
  type Command,
  type DuelRules,
  type DuelState,
  type RecitedVerse,
  type Seat,
} from '../src';

const T0 = new Date('2026-12-01T10:00:00.000Z');
const later = (seconds: number) => new Date(T0.getTime() + seconds * 1000);

function verse(first: string, last: string, overrides: Partial<RecitedVerse> = {}): RecitedVerse {
  const id = overrides.verseId ?? `${first}-${last}-${Math.random()}`;
  return {
    sadr: `${first}… ${last}`,
    ajuz: null,
    verseId: id,
    recognition: 'verified',
    score: 0.97,
    firstLetter: first,
    lastLetter: last,
    keys: [`verse:${id}`],
    audioAssetId: null,
    source: 'speech',
    ...overrides,
  };
}

function unidentified(first: string | null, last: string | null, text = 'نص'): RecitedVerse {
  return verse(first ?? 'x', last ?? 'x', {
    verseId: null,
    recognition: 'none',
    score: 0.3,
    firstLetter: first,
    lastLetter: last,
    keys: [`text:${text}`],
  });
}

function ok(result: ApplyResult): Extract<ApplyResult, { ok: true }> {
  if (!result.ok) throw new Error(`expected ok, got ${result.error}`);
  return result;
}

function run(state: DuelState, ...commands: Command[]): DuelState {
  return commands.reduce((current, command) => ok(apply(current, command)).state, state);
}

function start(
  rules: Partial<DuelRules> = {},
  players: ['human' | 'library_bot', 'human' | 'library_bot'] = ['human', 'human'],
) {
  return startDuel({ rules: { ...DEFAULT_RULES, ...rules }, players, firstSeat: 0, at: T0 });
}

const submit = (seat: Seat, v: RecitedVerse, at = later(5)): Command => ({
  type: 'submit',
  seat,
  verse: v,
  at,
});

describe('startDuel', () => {
  it('opens the first turn for the first seat with a free letter in last-letter mode', () => {
    const { state, events } = start();
    expect(state.status).toBe('active');
    expect(state.turn).toMatchObject({
      number: 1,
      seat: 0,
      requiredLetter: null,
      phase: 'reciting',
      deadline: later(DEFAULT_RULES.turnSeconds).toISOString(),
    });
    expect(events).toEqual([
      { type: 'turn_started', turn: 1, seat: 0, requiredLetter: null, at: T0.toISOString() },
    ]);
    expect(actingSeat(state)).toBe(0);
    expect(currentDeadline(state)).toEqual(later(60));
  });

  it('requires the chosen letter from the first turn in same-letter mode', () => {
    const { state } = start({ mode: 'same_letter', letter: 'ق' });
    expect(state.turn?.requiredLetter).toBe('ق');
  });
});

describe('verified verses', () => {
  it('count at once, score 2 and hand the last letter to the opponent', () => {
    const { state } = start();
    const result = ok(apply(state, submit(0, verse('ق', 'ل'))));
    expect(result.state.history[0]).toMatchObject({ verdict: 'valid', points: 2, seat: 0 });
    expect(result.state.players[0].score).toBe(2);
    expect(result.state.turn).toMatchObject({ number: 2, seat: 1, requiredLetter: 'ل' });
    expect(result.events.map((event) => event.type)).toEqual(['turn_resolved', 'turn_started']);
  });

  it('compare letters by class, so أ answers ا', () => {
    const { state } = start({ mode: 'same_letter', letter: 'ا' });
    const next = run(state, submit(0, verse('أ', 'م')));
    expect(next.history[0]?.verdict).toBe('valid');
  });

  it('never change the input state', () => {
    const { state } = start();
    const snapshot = JSON.parse(JSON.stringify(state)) as DuelState;
    apply(state, submit(0, verse('ق', 'ل')));
    expect(state).toEqual(snapshot);
  });

  it('keep the same letter in same-letter mode', () => {
    const { state } = start({ mode: 'same_letter', letter: 'م' });
    const next = run(state, submit(0, verse('م', 'ب')));
    expect(next.turn?.requiredLetter).toBe('م');
  });
});

describe('rule breaks', () => {
  it('send a verified verse with the wrong letter back to the reciter instead of striking', () => {
    let { state } = start();
    state = run(state, submit(0, verse('ق', 'ل')));
    const result = ok(apply(state, submit(1, verse('ب', 'ر'), later(10))));
    expect(result.state.turn).toMatchObject({ phase: 'confirming', seat: 1 });
    expect(result.state.players[1].strikes).toBe(0);
  });

  it('strike once the reciter confirms a wrong-letter verse, and keep the letter', () => {
    let { state } = start();
    state = run(state, submit(0, verse('ق', 'ل')), submit(1, verse('ب', 'ر'), later(10)), {
      type: 'confirm',
      seat: 1,
      at: later(12),
    });
    expect(state.history[1]).toMatchObject({
      verdict: 'invalid',
      reason: 'wrong_letter',
      points: 0,
    });
    expect(state.players[1].strikes).toBe(1);
    expect(state.turn).toMatchObject({ seat: 0, requiredLetter: 'ل' });
  });

  it('detect a repeated verse by any shared key', () => {
    const repeated = verse('ل', 'ل', { verseId: 'v1', keys: ['verse:v1', 'text:a'] });
    let { state } = start();
    state = run(state, submit(0, repeated));
    const again = unidentified('ل', 'ل', 'a');
    state = run(state, submit(1, again, later(10)), { type: 'confirm', seat: 1, at: later(11) });
    expect(state.history[1]).toMatchObject({ verdict: 'invalid', reason: 'repeated' });
  });

  it('let the reciter correct the transcript, which then goes to the opponent', () => {
    let { state } = start();
    state = run(state, submit(0, verse('ق', 'ل')), submit(1, verse('ب', 'ر'), later(10)));
    const corrected = ok(
      apply(state, submit(1, verse('ل', 'م', { source: 'corrected' }), later(15))),
    );
    expect(corrected.state.turn).toMatchObject({ seat: 1, phase: 'confirming' });
    state = run(corrected.state, { type: 'confirm', seat: 1, at: later(16) });
    expect(state.turn).toMatchObject({ seat: 1, phase: 'reviewing' });
  });
});

describe('typed and corrected verses always go to the opponent', () => {
  for (const source of ['typed', 'corrected'] as const) {
    it(`a verified corpus verse that was ${source} is not accepted without review`, () => {
      let { state } = start();
      const typed = verse('ق', 'ل', { source });
      const submitted = ok(apply(state, submit(0, typed)));
      expect(submitted.state.history).toHaveLength(0);
      expect(submitted.state.turn).toMatchObject({ phase: 'confirming' });
      state = run(submitted.state, { type: 'confirm', seat: 0, at: later(6) });
      expect(state.turn).toMatchObject({ phase: 'reviewing', seat: 0 });
      expect(state.history).toHaveLength(0);
    });
  }

  it('a challenged typed verse is disputed: no points, no strike, the letter stays', () => {
    let { state } = start();
    state = run(
      state,
      submit(0, verse('ق', 'ل', { source: 'typed' })),
      { type: 'confirm', seat: 0, at: later(6) },
      { type: 'review', seat: 1, accept: false, at: later(7) },
    );
    expect(state.history[0]).toMatchObject({
      verdict: 'disputed',
      points: 0,
      review: 'challenged',
    });
    expect(state.players[0]).toMatchObject({ strikes: 0, score: 0 });
    expect(state.turn).toMatchObject({ seat: 1, requiredLetter: null });
    expect(state.usedKeys).toEqual([]);
  });

  it('an accepted verified text keeps the scoring (2), and records who accepted it', () => {
    let { state } = start();
    state = run(
      state,
      submit(0, verse('ق', 'ل', { source: 'typed' })),
      { type: 'confirm', seat: 0, at: later(6) },
      { type: 'review', seat: 1, accept: true, at: later(7) },
    );
    expect(state.history[0]).toMatchObject({ verdict: 'valid', points: 2, review: 'accepted' });
    expect(state.turn).toMatchObject({ seat: 1, requiredLetter: 'ل' });
  });

  it('an unreviewed typed verse is accepted when the review time runs out', () => {
    let { state } = start();
    state = run(state, submit(0, verse('ق', 'ل', { source: 'corrected' })), {
      type: 'confirm',
      seat: 0,
      at: later(6),
    });
    state = advance(state, later(6 + DEFAULT_RULES.reviewSeconds + 3)).state;
    expect(state.history[0]).toMatchObject({ verdict: 'valid', review: 'expired' });
  });

  it('the practice bot accepts typed verses after confirmation', () => {
    let { state } = start({}, ['human', 'library_bot']);
    state = run(state, submit(0, verse('ق', 'ل', { source: 'typed' })), {
      type: 'confirm',
      seat: 0,
      at: later(6),
    });
    expect(state.history[0]).toMatchObject({ verdict: 'valid', review: 'library_bot' });
  });

  it('only unedited speech and library verses count without review', () => {
    expect(countsWithoutReview(verse('ق', 'ل', { source: 'speech' }))).toBe(true);
    expect(countsWithoutReview(verse('ق', 'ل', { source: 'library' }))).toBe(true);
    expect(countsWithoutReview(verse('ق', 'ل', { source: 'typed' }))).toBe(false);
    expect(countsWithoutReview(verse('ق', 'ل', { source: 'corrected' }))).toBe(false);
    expect(countsWithoutReview(verse('ق', 'ل', { recognition: 'likely' }))).toBe(false);
  });
});

describe('unidentified verses', () => {
  it('go to confirming, then to the opponent for review', () => {
    let { state } = start();
    const pending = ok(apply(state, submit(0, unidentified('ق', 'ل'))));
    expect(pending.state.turn).toMatchObject({
      phase: 'confirming',
      deadline: later(5 + DEFAULT_RULES.reviewSeconds).toISOString(),
    });
    expect(pending.events[0]).toMatchObject({ type: 'verse_pending', recognition: 'none' });
    state = run(pending.state, { type: 'confirm', seat: 0, at: later(8) });
    expect(state.turn).toMatchObject({ phase: 'reviewing', seat: 0 });
    expect(actingSeat(state)).toBe(1);
  });

  it('score 1 when the opponent accepts, and continue the chain', () => {
    let { state } = start();
    state = run(
      state,
      submit(0, unidentified('ق', 'ل')),
      { type: 'confirm', seat: 0, at: later(8) },
      { type: 'review', seat: 1, accept: true, at: later(10) },
    );
    expect(state.history[0]).toMatchObject({ verdict: 'accepted_unverified', points: 1 });
    expect(state.turn).toMatchObject({ seat: 1, requiredLetter: 'ل' });
  });

  it('are disputed without a strike when challenged, and the letter stays', () => {
    let { state } = start({ mode: 'last_letter' });
    state = run(state, submit(0, verse('ق', 'ل')));
    state = run(
      state,
      submit(1, unidentified('ل', 'ن'), later(10)),
      { type: 'confirm', seat: 1, at: later(12) },
      { type: 'review', seat: 0, accept: false, at: later(14) },
    );
    expect(state.history[1]).toMatchObject({ verdict: 'disputed', points: 0 });
    expect(state.players[1].strikes).toBe(0);
    expect(state.turn).toMatchObject({ seat: 0, requiredLetter: 'ل' });
    // A disputed verse is not "used": it may be recited again.
    expect(state.usedKeys).not.toContain('text:نص');
  });

  it('are accepted automatically against the library bot', () => {
    let { state } = start({}, ['human', 'library_bot']);
    state = run(state, submit(0, unidentified('ق', 'ل')), {
      type: 'confirm',
      seat: 0,
      at: later(8),
    });
    expect(state.history[0]).toMatchObject({ verdict: 'accepted_unverified' });
    expect(state.turn?.seat).toBe(1);
  });

  it('cannot be confirmed while the transcript has no Arabic letter', () => {
    let { state } = start();
    state = run(state, submit(0, unidentified(null, null, '')));
    expect(apply(state, { type: 'confirm', seat: 0, at: later(6) })).toEqual({
      ok: false,
      error: 'empty_verse',
    });
  });
});

describe('recognition window', () => {
  it('stops the recitation clock while a recording is recognised', () => {
    let { state } = start();
    const late = later(DEFAULT_RULES.turnSeconds - 1);
    const received = ok(apply(state, { type: 'received', seat: 0, audioAssetId: 'a1', at: late }));
    expect(received.state.turn).toMatchObject({
      phase: 'recognizing',
      audioAssetId: 'a1',
      deadline: new Date(late.getTime() + RECOGNITION_SECONDS * 1000).toISOString(),
    });
    expect(received.events).toEqual([
      { type: 'recognizing', turn: 1, seat: 0, at: late.toISOString() },
    ]);
    // Recognition finishes after the original deadline: the verse still counts.
    state = run(received.state, submit(0, verse('ق', 'ل'), later(DEFAULT_RULES.turnSeconds + 8)));
    expect(state.history[0]).toMatchObject({ verdict: 'valid', seat: 0 });
  });

  it('falls back to confirming with an empty transcript when recognition never returns', () => {
    let { state } = start();
    state = run(state, { type: 'received', seat: 0, audioAssetId: 'a1', at: later(5) });
    state = advance(state, later(5 + RECOGNITION_SECONDS + 3)).state;
    expect(state.turn).toMatchObject({ phase: 'confirming', seat: 0 });
    expect(state.turn?.pending).toMatchObject({
      recognition: 'failed',
      sadr: '',
      audioAssetId: 'a1',
    });
    expect(state.players[0].strikes).toBe(0);
    // The reciter types the verse instead; it goes to the opponent.
    state = run(
      state,
      submit(0, verse('ق', 'ل', { source: 'corrected', audioAssetId: 'a1' }), later(40)),
      { type: 'confirm', seat: 0, at: later(41) },
      { type: 'review', seat: 1, accept: true, at: later(42) },
    );
    expect(state.history[0]).toMatchObject({ verdict: 'valid', review: 'accepted' });
  });

  it('accepts one recording per turn, from the reciter only', () => {
    let { state } = start();
    expect(apply(state, { type: 'received', seat: 1, audioAssetId: 'x', at: later(1) })).toEqual({
      ok: false,
      error: 'not_your_turn',
    });
    state = run(state, { type: 'received', seat: 0, audioAssetId: 'a1', at: later(1) });
    expect(apply(state, { type: 'received', seat: 0, audioAssetId: 'a2', at: later(2) })).toEqual({
      ok: false,
      error: 'wrong_phase',
    });
  });

  it('lets the reciter pass while recognising', () => {
    let { state } = start();
    state = run(
      state,
      { type: 'received', seat: 0, audioAssetId: 'a1', at: later(1) },
      { type: 'pass', seat: 0, at: later(2) },
    );
    expect(state.history[0]?.verdict).toBe('passed');
  });
});

describe('who may act', () => {
  it('rejects a submission from the waiting seat', () => {
    const { state } = start();
    expect(apply(state, submit(1, verse('ق', 'ل')))).toEqual({ ok: false, error: 'not_your_turn' });
  });

  it('rejects a review from the reciter and outside the review phase', () => {
    let { state } = start();
    expect(apply(state, { type: 'review', seat: 1, accept: true, at: later(1) })).toEqual({
      ok: false,
      error: 'wrong_phase',
    });
    state = run(state, submit(0, unidentified('ق', 'ل')), {
      type: 'confirm',
      seat: 0,
      at: later(6),
    });
    expect(apply(state, { type: 'review', seat: 0, accept: true, at: later(7) })).toEqual({
      ok: false,
      error: 'not_reviewer',
    });
  });

  it('rejects confirming during recitation and passing during review', () => {
    let { state } = start();
    expect(apply(state, { type: 'confirm', seat: 0, at: later(1) })).toEqual({
      ok: false,
      error: 'wrong_phase',
    });
    state = run(state, submit(0, unidentified('ق', 'ل')), {
      type: 'confirm',
      seat: 0,
      at: later(6),
    });
    expect(apply(state, { type: 'pass', seat: 0, at: later(7) })).toEqual({
      ok: false,
      error: 'wrong_phase',
    });
    expect(apply(state, submit(0, verse('ق', 'ل'), later(7)))).toEqual({
      ok: false,
      error: 'wrong_phase',
    });
  });

  it('rejects everything once the duel is over', () => {
    let { state } = start();
    state = run(state, { type: 'forfeit', seat: 0, at: later(1) });
    expect(apply(state, submit(1, verse('ق', 'ل')))).toEqual({ ok: false, error: 'not_active' });
    expect(advance(state, later(500)).events).toEqual([]);
  });
});

describe('passing and timeouts', () => {
  it('a pass costs a strike and hands the same letter on', () => {
    let { state } = start();
    state = run(state, submit(0, verse('ق', 'ل')), { type: 'pass', seat: 1, at: later(10) });
    expect(state.history[1]).toMatchObject({ verdict: 'passed' });
    expect(state.players[1].strikes).toBe(1);
    expect(state.turn).toMatchObject({ seat: 0, requiredLetter: 'ل' });
  });

  it('nothing expires before the deadline plus grace', () => {
    const { state } = start();
    const deadline = DEFAULT_RULES.turnSeconds * 1000 + GRACE_MS;
    expect(advance(state, new Date(T0.getTime() + deadline - 1)).events).toEqual([]);
    const expired = advance(state, new Date(T0.getTime() + deadline));
    expect(expired.state.history[0]).toMatchObject({ verdict: 'timed_out', seat: 0 });
    expect(expired.state.players[0].strikes).toBe(1);
  });

  it('accepts a submission that arrives within the grace period', () => {
    const { state } = start();
    const late = new Date(T0.getTime() + DEFAULT_RULES.turnSeconds * 1000 + GRACE_MS - 1);
    expect(ok(apply(state, submit(0, verse('ق', 'ل'), late))).state.history[0]?.verdict).toBe(
      'valid',
    );
  });

  it('a late submission finds the turn already timed out', () => {
    const { state } = start();
    expect(apply(state, submit(0, verse('ق', 'ل'), later(300)))).toEqual({
      ok: false,
      error: 'not_your_turn',
    });
  });

  it('an expired confirmation sends the transcript on as it stands', () => {
    let { state } = start();
    state = run(state, submit(0, unidentified('ق', 'ل')));
    state = advance(state, later(5 + DEFAULT_RULES.reviewSeconds + 3)).state;
    expect(state.turn).toMatchObject({ phase: 'reviewing', seat: 0 });
  });

  it('an expired confirmation with an empty transcript times out', () => {
    let { state } = start();
    state = run(state, submit(0, unidentified(null, null, '')));
    state = advance(state, later(5 + DEFAULT_RULES.reviewSeconds + 3)).state;
    expect(state.history[0]).toMatchObject({ verdict: 'timed_out' });
  });

  it('an expired review counts as accepted', () => {
    let { state } = start();
    state = run(state, submit(0, unidentified('ق', 'ل')), {
      type: 'confirm',
      seat: 0,
      at: later(8),
    });
    state = advance(state, later(8 + DEFAULT_RULES.reviewSeconds + 3)).state;
    expect(state.history[0]).toMatchObject({ verdict: 'accepted_unverified', points: 1 });
  });

  it('a long pause resolves one phase at a time, and the next turn gets its full time', () => {
    const { state } = start();
    const resumed = advance(state, later(3600));
    expect(resumed.state.history).toHaveLength(1);
    expect(resumed.state.turn).toMatchObject({
      seat: 1,
      deadline: later(3600 + DEFAULT_RULES.turnSeconds).toISOString(),
    });
  });
});

describe('finishing', () => {
  it('a player loses on reaching the strike limit', () => {
    let { state } = start({ strikesToLose: 2 });
    state = run(
      state,
      { type: 'pass', seat: 0, at: later(1) },
      { type: 'pass', seat: 1, at: later(2) },
      { type: 'pass', seat: 0, at: later(3) },
    );
    expect(state.status).toBe('finished');
    expect(state.result).toEqual({ winner: 1, reason: 'strikes' });
    expect(state.turn).toBeNull();
    expect(actingSeat(state)).toBeNull();
    expect(currentDeadline(state)).toBeNull();
  });

  it('after the last turn the higher score wins', () => {
    let { state } = start({ maxTurns: 4 });
    state = run(
      state,
      submit(0, verse('ق', 'ل'), later(1)),
      submit(1, verse('ل', 'م'), later(2)),
      submit(0, verse('م', 'ب'), later(3)),
      { type: 'pass', seat: 1, at: later(4) },
    );
    expect(state.result).toEqual({ winner: 0, reason: 'max_turns' });
  });

  it('equal scores after the last turn are a draw', () => {
    let { state } = start({ maxTurns: 4 });
    state = run(
      state,
      submit(0, verse('ق', 'ل'), later(1)),
      submit(1, verse('ل', 'م'), later(2)),
      submit(0, verse('م', 'ب'), later(3)),
      submit(1, verse('ب', 'ر'), later(4)),
    );
    expect(state.result).toEqual({ winner: null, reason: 'max_turns' });
  });

  it('a forfeit ends the duel at once, even outside your turn', () => {
    const { state } = start();
    const result = ok(apply(state, { type: 'forfeit', seat: 1, at: later(1) }));
    expect(result.state.result).toEqual({ winner: 0, reason: 'forfeit' });
    expect(result.events).toEqual([
      {
        type: 'duel_finished',
        result: { winner: 0, reason: 'forfeit' },
        at: later(1).toISOString(),
      },
    ]);
  });
});

describe('checkRules', () => {
  it('accepts the defaults', () => {
    expect(checkRules(DEFAULT_RULES)).toEqual([]);
  });

  it('needs a single comparison-class letter in same-letter mode only', () => {
    expect(checkRules({ ...DEFAULT_RULES, mode: 'same_letter', letter: null })).toEqual([
      'letter_required',
    ]);
    expect(checkRules({ ...DEFAULT_RULES, mode: 'same_letter', letter: 'أ' })).toEqual([
      'letter_invalid',
    ]);
    expect(checkRules({ ...DEFAULT_RULES, mode: 'same_letter', letter: 'قل' })).toEqual([
      'letter_invalid',
    ]);
    expect(checkRules({ ...DEFAULT_RULES, mode: 'same_letter', letter: 'ق' })).toEqual([]);
    expect(checkRules({ ...DEFAULT_RULES, letter: 'ق' })).toEqual(['letter_not_allowed']);
  });

  it('bounds timings and limits', () => {
    expect(
      checkRules({ ...DEFAULT_RULES, turnSeconds: 5, strikesToLose: 0, maxTurns: 1.5 }),
    ).toEqual(['turnSeconds', 'strikesToLose', 'maxTurns']);
  });
});
