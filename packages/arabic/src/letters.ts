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

const ALEF_MAQSURA = '\u0649'; // ى
const ALEF = '\u0627'; // ا
const YEH = '\u064A'; // ي
const WAW = '\u0648'; // و
const SHADDA = '\u0651';

interface LetterUnit {
  letter: string;
  /** The letter carries a shadda (it is doubled, so consonantal). */
  shadda: boolean;
}

/** The last word of a text as letters, each noting whether it carries a shadda. */
function lastWordUnits(text: string): LetterUnit[] {
  const cleaned = text.normalize('NFKC').replace(FORMAT_CHARS_RE, '').replace(TATWEEL_RE, '');
  const words = cleaned
    .split(/[^\p{L}\p{M}]+/u)
    .filter((word) => [...word].some((char) => isArabicLetter(char)));
  const word = words.at(-1);
  if (!word) return [];
  const units: LetterUnit[] = [];
  for (const char of word) {
    if (isArabicLetter(char)) units.push({ letter: char, shadda: false });
    else if (char === SHADDA && units.length > 0) units.at(-1)!.shadda = true;
  }
  return units;
}

/** Letters after a leading article (ال, optionally after و ف ب ك, or ل + ل), and whether there was one. */
function stem(letters: readonly string[]): { length: number; definite: boolean } {
  let start = 0;
  if (
    letters.length > 4 &&
    'وفبك'.includes(letters[0]!) &&
    letters[1] === ALEF &&
    letters[2] === 'ل'
  ) {
    start = 3; // والقلم
  } else if (letters.length > 3 && letters[0] === ALEF && letters[1] === 'ل') {
    start = 2; // القلم
  } else if (letters.length > 3 && letters[0] === 'ل' && letters[1] === 'ل') {
    start = 2; // للحق
  }
  return { length: letters.length - start, definite: start > 0 };
}

/**
 * The comparison class of a corpus rhyme letter (رويّ) for chain rules: like
 * `letterClass`, except that alef maqsura sounds as alef (الدجى، التقى), as in
 * `finalLetter`.
 */
export function rhymeLetterClass(letter: string): string {
  return letter === ALEF_MAQSURA ? ALEF : letterClass(letter);
}

/**
 * The letter a verse ends on, as it sounds, for chain rules (مساجلة): in
 * "last letter" duels the next verse must begin with it. Use the corpus rhyme
 * letter (`rhymeLetterClass`) when the verse is identified; this heuristic is
 * for text that is not.
 *
 * A final weak letter (ا، و، ي) counts only when it belongs to the word, not
 * when it lengthens the rhyme or is a suffix:
 * - a final alef is dropped on words longer than three letters (غشينا → ن،
 *   مقرنينا → ن، غلابا → ب، حولًا → ل), and kept on short ones (دنا، النقا، لا);
 * - a final ي or و is dropped (تعرفي → ف، حياتي → ت، واسلمي → م، قالوا → ل)
 *   unless it is doubled (حارثيّ), voiced before a dropped alef (شافيا،
 *   العطايا), a ي after the article (القاضي), or a و ending a short word (أبو);
 * - alef maqsura is always part of the word and sounds as alef (الدجى → ا).
 *
 * Diacritics, tatweel and punctuation are ignored; hamza forms count as alef
 * and teh marbuta as heh, like `letterClass`. Returns null without Arabic letters.
 */
export function finalLetter(text: string): string | null {
  const units = lastWordUnits(text);
  if (units.length === 0) return null;
  const letters = units.map((unit) => unit.letter);
  const { length: stemLength, definite } = stem(letters);
  let end = units.length - 1;
  let droppedAlef = false;

  if (letters[end] === ALEF && end >= 1 && stemLength > 3) {
    end -= 1;
    droppedAlef = true;
  }

  const last = units[end]!;
  if (last.letter === ALEF_MAQSURA) return ALEF;

  if ((last.letter === YEH || last.letter === WAW) && end >= 1) {
    const original =
      last.shadda ||
      (last.letter === YEH && (droppedAlef || definite)) ||
      (last.letter === WAW && !droppedAlef && stemLength <= 3);
    if (!original) end -= 1;
  }
  return letterClass(units[end]!.letter);
}
