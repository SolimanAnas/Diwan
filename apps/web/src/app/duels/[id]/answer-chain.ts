import { isArabicLetter, letterClass } from '@workspace/arabic';

/**
 * Splits `text` around the last letter of its last word that belongs to `letter`'s class, so the
 * letter the next verse must start with can be marked where it ends the verse. Returns null when
 * the word has no such letter (the chain letter can differ from the written one, as with a
 * trailing alef of prolongation).
 */
export function splitAtFinalLetter(
  text: string,
  letter: string,
): { before: string; mark: string; after: string } | null {
  const chars = Array.from(text);
  let seenLetter = false;
  for (let index = chars.length - 1; index >= 0; index -= 1) {
    const char = chars[index]!;
    if (/\s/u.test(char)) {
      if (seenLetter) return null;
      continue;
    }
    if (!isArabicLetter(char)) continue;
    seenLetter = true;
    if (letterClass(char) !== letter) continue;
    let end = index + 1;
    while (end < chars.length && !isArabicLetter(chars[end]!) && !/\s/u.test(chars[end]!)) {
      end += 1;
    }
    return {
      before: chars.slice(0, index).join(''),
      mark: chars.slice(index, end).join(''),
      after: chars.slice(end).join(''),
    };
  }
  return null;
}

/** The newest verse that counted in the chain: the one the player now has to answer. */
export function latestCountedVerse<
  T extends { verdict: string; verse: { sadr: string; ajuz: string | null } | null },
>(newestFirst: readonly T[]): T | null {
  return (
    newestFirst.find(
      (entry) =>
        entry.verse && (entry.verdict === 'valid' || entry.verdict === 'accepted_unverified'),
    ) ?? null
  );
}
