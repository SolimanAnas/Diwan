import { finalLetter, normalizeForSearch, rhymeLetterClass, sameLetter } from '@workspace/arabic';
import { ruleProblem, type DuelState, type RecitedVerse } from '@workspace/duel-engine';
import { alignmentScore } from '@workspace/matching';

interface LibraryText {
  verseId: string;
  sadr: string;
  ajuz: string | null;
  firstLetter: string;
  rhymeLetter: string | null;
  verified: boolean;
}

export function isBotTurn(state: DuelState): boolean {
  return state.turn !== null && state.players[state.turn.seat === 0 ? 1 : 0].kind === 'library_bot';
}

const words = (text: string) => normalizeForSearch(text).split(' ').filter(Boolean);

function closeText(heard: string[], canonical: string[], threshold: number): boolean {
  return (
    heard.length > 0 &&
    heard.length === canonical.length &&
    alignmentScore(heard, canonical) >= threshold
  );
}

/** Confirmation repairs a close, complete transcription, never supplies a missing hemistich. */
export function libraryTextChoice(
  state: DuelState,
  verse: RecitedVerse,
  candidate: LibraryText | null,
): RecitedVerse | null {
  if (
    !isBotTurn(state) ||
    verse.recognition !== 'likely' ||
    !candidate?.verified ||
    !candidate.ajuz ||
    candidate.verseId !== verse.verseId ||
    !verse.firstLetter ||
    !sameLetter(verse.firstLetter, candidate.firstLetter)
  )
    return null;

  const sadr = words(candidate.sadr);
  const ajuz = words(candidate.ajuz);
  const heard = words(verse.sadr);
  // Also accept both hemistichs entered on one line. In that case the original
  // draft (not a client-supplied replacement verse) is still what we check.
  const heardSadr = verse.ajuz ? heard : heard.slice(0, sadr.length);
  const heardAjuz = verse.ajuz ? words(verse.ajuz) : heard.slice(sadr.length);
  if (
    !closeText(heardSadr, sadr, 0.9) ||
    !closeText(heardAjuz, ajuz, 0.9) ||
    !closeText([...heardSadr, ...heardAjuz], [...sadr, ...ajuz], 0.97)
  )
    return null;

  const canonical: RecitedVerse = {
    ...verse,
    sadr: candidate.sadr,
    ajuz: candidate.ajuz,
    recognition: 'verified',
    firstLetter: candidate.firstLetter,
    lastLetter: candidate.rhymeLetter
      ? rhymeLetterClass(candidate.rhymeLetter)
      : finalLetter(candidate.ajuz),
    keys: [
      ...new Set([
        ...verse.keys,
        `verse:${candidate.verseId}`,
        `text:${normalizeForSearch(candidate.sadr)}`,
      ]),
    ],
  };
  return ruleProblem(state, canonical) ? null : canonical;
}
