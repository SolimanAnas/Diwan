import { normalizeForSearch } from '@workspace/arabic';
import {
  apply,
  DEFAULT_RULES,
  startDuel,
  type DuelState,
  type RecitedVerse,
} from '@workspace/duel-engine';
import { describe, expect, it } from 'vitest';
import { libraryTextChoice } from './library-text';

const at = new Date('2026-12-15T17:00:00Z');
const canonical = {
  verseId: 'amr-36',
  sadr: 'بِسُمْرٍ مِنْ قَنَا الخَطِّيِّ لُدْنٍ',
  ajuz: 'ذَوَابِلَ أَوْ بِبِيْضٍ يَخْتَلِيْنَا',
  firstLetter: 'ب',
  rhymeLetter: 'ن',
  verified: true,
};
const sadr = 'بسمر من قنا الخطي لدن';
const ajuz = 'ذوابل او ببيض يختلنا';
const heard: RecitedVerse = {
  verseId: canonical.verseId,
  sadr,
  ajuz,
  recognition: 'likely',
  score: 0.984,
  firstLetter: 'ب',
  lastLetter: 'ن',
  keys: [`text:${normalizeForSearch(sadr)}`],
  audioAssetId: 'recording',
  source: 'corrected',
};
function practice(letter = 'ب', opponent: 'human' | 'library_bot' = 'library_bot') {
  return startDuel({
    at,
    rules: { ...DEFAULT_RULES, mode: 'same_letter', letter },
    players: ['human', opponent],
    firstSeat: 0,
  }).state;
}
function finishTurn(state: DuelState, verse: RecitedVerse) {
  const submitted = apply(state, { type: 'submit', seat: 0, at, verse });
  if (!submitted.ok) throw new Error(submitted.error);
  const confirmed = apply(submitted.state, { type: 'confirm', seat: 0, at });
  if (!confirmed.ok) throw new Error(confirmed.error);
  return confirmed.state.history[0];
}

describe('confirming the library’s text in bot practice', () => {
  it('repairs the reported missing ي only when the player chooses the library’s text', () => {
    const state = practice();
    expect(finishTurn(state, heard)).toMatchObject({ points: 1, verdict: 'accepted_unverified' });
    const choice = libraryTextChoice(state, heard, canonical)!;
    expect(choice).toMatchObject({
      sadr: canonical.sadr,
      ajuz: canonical.ajuz,
      recognition: 'verified',
      source: 'corrected',
      audioAssetId: 'recording',
    });
    expect(finishTurn(state, choice)).toMatchObject({ points: 2, verdict: 'valid' });
  });

  it('accepts both hemistichs typed on one line', () => {
    expect(
      libraryTextChoice(practice(), { ...heard, sadr: `${sadr} ${ajuz}`, ajuz: null }, canonical),
    ).not.toBeNull();
  });

  it('does not supply a missing hemistich, missing word, or unrelated ending', () => {
    for (const incomplete of [null, 'أو ببيض يختلنا', 'هذا كلام آخر تمامًا']) {
      expect(libraryTextChoice(practice(), { ...heard, ajuz: incomplete }, canonical)).toBeNull();
    }
  });

  it('does not accept a different candidate ID or a non-verified library row', () => {
    expect(libraryTextChoice(practice(), heard, { ...canonical, verseId: 'another' })).toBeNull();
    expect(libraryTextChoice(practice(), heard, { ...canonical, verified: false })).toBeNull();
  });

  it('enforces the required letter and refuses an altered opening letter', () => {
    expect(libraryTextChoice(practice('ق'), heard, canonical)).toBeNull();
    expect(libraryTextChoice(practice(), { ...heard, firstLetter: 'ق' }, canonical)).toBeNull();
  });

  it('enforces repeats by canonical ID or by normalized text', () => {
    for (const key of [
      `verse:${canonical.verseId}`,
      `text:${normalizeForSearch(canonical.sadr)}`,
    ]) {
      expect(libraryTextChoice({ ...practice(), usedKeys: [key] }, heard, canonical)).toBeNull();
    }
  });

  it('does not change matches against another human', () => {
    expect(libraryTextChoice(practice('ب', 'human'), heard, canonical)).toBeNull();
  });
});
