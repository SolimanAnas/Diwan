import 'server-only';
import {
  containsArabic,
  finalLetter,
  firstLetter,
  normalizeForSearch,
  rhymeLetterClass,
  splitVerse,
} from '@workspace/arabic';
import type { RecitedVerse, TextSource } from '@workspace/duel-engine';
import { suggestAttribution, type AttributionSuggestion } from '../attribution';

export interface Recitation {
  verse: RecitedVerse;
  /** Null when there was no Arabic text to match. */
  suggestion: AttributionSuggestion | null;
}

/**
 * Turn what a player recited (as transcribed, typed or corrected) into what
 * the duel engine judges: identification, letters, and repeat keys.
 *
 * - Letters come from the corpus when the verse is identified (its first
 *   letter and rhyme letter), otherwise from the text itself (`finalLetter`:
 *   a final weak letter counts only when it belongs to the word).
 * - Repeat keys cover the corpus verse and the normalised صدر, so the same
 *   verse cannot come back typed differently.
 */
export async function recite(
  text: string,
  options: { source: TextSource; audioAssetId: string | null },
): Promise<Recitation> {
  const trimmed = text.trim();
  const { sadr, ajuz } = splitVerse(trimmed);
  if (!trimmed || !containsArabic(trimmed)) {
    return {
      verse: {
        sadr: trimmed,
        ajuz: null,
        verseId: null,
        recognition: 'failed',
        score: 0,
        firstLetter: null,
        lastLetter: null,
        keys: [],
        audioAssetId: options.audioAssetId,
        source: options.source,
      },
      suggestion: null,
    };
  }

  const suggestion = await suggestAttribution({ sadr, ajuz });
  const best = suggestion.decision === 'none' ? null : suggestion.best;
  const keys = new Set<string>([`text:${normalizeForSearch(sadr)}`]);
  if (suggestion.decision === 'verified' && best) {
    keys.add(`verse:${best.verseId}`);
    keys.add(`text:${normalizeForSearch(best.sadr)}`);
  }

  // A verse found in the library is shown as the library has it: fully voweled, split into
  // its hemistichs, whatever was heard or typed.
  const fromLibrary = suggestion.decision === 'verified' && best !== null;
  return {
    verse: {
      sadr: fromLibrary ? best.sadr : sadr,
      ajuz: fromLibrary ? best.ajuz : ajuz,
      verseId: best?.verseId ?? null,
      recognition: suggestion.decision,
      score: best?.score ?? 0,
      firstLetter:
        suggestion.decision === 'verified' && best
          ? best.firstLetter
          : (firstLetter(sadr)?.letter ?? null),
      lastLetter: best?.rhymeLetter
        ? rhymeLetterClass(best.rhymeLetter)
        : finalLetter(ajuz ?? sadr),
      keys: [...keys],
      audioAssetId: options.audioAssetId,
      source: options.source,
    },
    suggestion,
  };
}
