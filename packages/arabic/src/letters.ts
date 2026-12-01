import { DIACRITICS_RE, FORMAT_CHARS_RE, TATWEEL_RE, isArabicLetter } from './chars';

/**
 * Letter classes used when comparing a single letter, e.g. "does this verse
 * begin with the required letter?". The default equivalences follow common
 * مساجلة practice:
 * - every hamza and alef form counts as alef,
 * - alef maqsura counts as yeh,
 * - teh marbuta counts as heh.
 *
 * Duel rooms can layer stricter or looser house rules on top of this later.
 */
const LETTER_CLASS: Readonly<Record<string, string>> = {
  '\u0621': '\u0627', // ء
  '\u0622': '\u0627', // آ
  '\u0623': '\u0627', // أ
  '\u0625': '\u0627', // إ
  '\u0671': '\u0627', // ٱ
  '\u0624': '\u0627', // ؤ (cannot normally start a word; kept for completeness)
  '\u0626': '\u0627', // ئ
  '\u0649': '\u064A', // ى
  '\u06CC': '\u064A', // ی
  '\u0629': '\u0647', // ة
  '\u06A9': '\u0643', // ک
};

/** Map a single Arabic letter to its comparison class (see `LETTER_CLASS`). */
export function letterClass(letter: string): string {
  return LETTER_CLASS[letter] ?? letter;
}

/** True when two letters belong to the same comparison class. */
export function sameLetter(a: string, b: string): boolean {
  return letterClass(a) === letterClass(b);
}

function cleanForLetters(text: string): string {
  return text
    .normalize('NFKC')
    .replace(FORMAT_CHARS_RE, '')
    .replace(DIACRITICS_RE, '')
    .replace(TATWEEL_RE, '');
}

export interface FirstLetter {
  /** The letter exactly as written (after removing diacritics), e.g. "أ". */
  readonly written: string;
  /** Its comparison class, e.g. "ا". */
  readonly letter: string;
}

/**
 * The first Arabic letter of a text, skipping leading punctuation, spaces,
 * digits and diacritics. Returns `null` when the text contains no Arabic letter.
 */
export function firstLetter(text: string): FirstLetter | null {
  for (const char of cleanForLetters(text)) {
    if (isArabicLetter(char)) {
      return { written: char, letter: letterClass(char) };
    }
  }
  return null;
}

export interface SplitVerse {
  readonly sadr: string;
  readonly ajuz: string | null;
}

/**
 * Separators people commonly type between the two hemistichs of a verse:
 * asterisks, ellipses, dashes, slashes, pipes, tabs, or a line break.
 * Order matters: longer and more specific separators are tried first.
 */
const HEMISTICH_SEPARATORS: readonly RegExp[] = [
  /\s*\r?\n+\s*/u,
  /\s*\t+\s*/u,
  /\s*\*{2,}\s*/u,
  /\s*(?:\.{3,}|…+)\s*/u,
  /\s+[-–—]{1,3}\s+/u,
  /\s+[/|]{1,2}\s+/u,
  /\s+\*\s+/u,
];

/**
 * Split a typed verse into صدر and عجز. When no separator is found the whole
 * text is returned as the صدر with a `null` عجز. A single verse is expected;
 * text after a second separator stays in the عجز.
 */
export function splitVerse(text: string): SplitVerse {
  const trimmed = text.trim();
  for (const separator of HEMISTICH_SEPARATORS) {
    const match = separator.exec(trimmed);
    if (match && match.index > 0) {
      const sadr = trimmed.slice(0, match.index).trim();
      const ajuz = trimmed.slice(match.index + match[0].length).trim();
      if (sadr !== '' && ajuz !== '') {
        return { sadr, ajuz };
      }
    }
  }
  return { sadr: trimmed, ajuz: null };
}

const ALEF_MAQSURA = 'ى';
const ALEF = 'ا';

/**
 * The letter a verse ends on, for chain rules (مساجلة): in "last letter" duels
 * the next verse must begin with it. Use the corpus rhyme letter (رويّ) when
 * the verse is identified; this heuristic is for text that is not.
 *
 * Looks at the last word, ignoring diacritics, tatweel and punctuation, then:
 * - drops a final alef of elongation or tanween on words of three letters or
 *   more (غلابا → ب، حولًا → ل);
 * - treats alef maqsura as alef (الدجى → ا) and teh marbuta as heh;
 * - folds hamza forms into alef, like `letterClass`.
 * Returns the letter's comparison class, or null when there is no Arabic letter.
 */
export function finalLetter(text: string): string | null {
  const letters = [...cleanForLetters(text)].filter(isArabicLetter);
  if (letters.length === 0) return null;

  // Find the last word's letters by walking back over the cleaned text.
  const words = cleanForLetters(text)
    .split(/[^\p{L}]+/u)
    .map((word) => [...word].filter(isArabicLetter))
    .filter((word) => word.length > 0);
  const last = words.at(-1);
  if (!last) return null;

  let end = last.length - 1;
  if (last[end] === ALEF && end >= 2) end -= 1;
  const letter = last[end]!;
  return letter === ALEF_MAQSURA ? ALEF : letterClass(letter);
}
