import { apply, startDuel } from '@workspace/duel-engine';
import { describe, expect, it } from 'vitest';
import { GUEST_RULES, guestAnswer, guestCorpusVerse, guestRecitation } from './guest-practice';

describe('the browser-only practice duel', () => {
  it('accepts a typed classic, then picks a sourced reply using the rhyme letter', () => {
    const at = new Date();
    const start = startDuel({
      rules: GUEST_RULES,
      players: ['human', 'library_bot'],
      firstSeat: 0,
      at,
    }).state;
    const verse = guestRecitation('قفا نبك من ذكرى حبيب ومنزل * بسقط اللوى بين الدخول فحومل');
    expect(verse.recognition).toBe('verified');
    const pending = apply(start, { type: 'submit', seat: 0, verse, at });
    if (!pending.ok) throw new Error(pending.error);
    expect(pending.state.turn?.phase).toBe('confirming');
    const confirmed = apply(pending.state, { type: 'confirm', seat: 0, at });
    if (!confirmed.ok) throw new Error(confirmed.error);
    expect(confirmed.state.players[0].score).toBe(2);
    const reply = guestAnswer(confirmed.state, () => 0);
    expect(reply?.firstLetter).toBe('ل');
    expect(guestCorpusVerse(reply?.verseId ?? null)?.poemSlug).toBeTruthy();
  });

  it('does not claim a source for an unmatched verse', () => {
    const verse = guestRecitation('لنا في التدريب نص غير مطابق');
    expect(verse.recognition).toBe('none');
    expect(guestCorpusVerse(verse.verseId)).toBeNull();
  });
});
