import { DIACRITICS_RE, FORMAT_CHARS_RE, TATWEEL_RE } from './chars';

/*
 * Arabic normalisation.
 *
 * IMPORTANT: canonical text is never modified. These functions derive *separate*
 * keys (stored in their own columns) for searching and matching. Display always
 * uses the original text.
 *
 * Three levels, from gentlest to most aggressive:
 *   1. stripDiacritics      — remove tashkeel only (display "hide diacritics").
 *   2. normalizeForSearch   — orthographic folding for search and exact identity.
 *   3. phoneticKey          — lossy key that tolerates common ASR / accent errors.
 */

/** Remove harakat, tanween, shadda, sukun and Quranic marks. Letters are untouched. */
export function stripDiacritics(text: string): string {
  return text.normalize('NFC').replace(DIACRITICS_RE, '');
}

/** Remove tatweel (ـ), the typographic elongation character. */
export function removeTatweel(text: string): string {
  return text.replace(TATWEEL_RE, '');
}

/** True when the text carries at least one Arabic diacritic. */
export function hasDiacritics(text: string): boolean {
  DIACRITICS_RE.lastIndex = 0;
  const found = DIACRITICS_RE.test(text.normalize('NFC'));
  DIACRITICS_RE.lastIndex = 0;
  return found;
}

/**
 * Letter folding applied for search. Each entry maps a variant to its search form.
 * - Alef with hamza / madda / wasla → bare alef (users rarely type hamza on alef).
 * - Alef maqsura and Persian yeh → yeh.
 * - Teh marbuta and heh variants → heh.
 * - Hamza on waw / yeh → standalone hamza, so "مسؤول" and "مسئول", or "شيء" and
 *   "شيئ", meet on one key.
 * - Keheh (Persian kaf) → kaf.
 */
export const SEARCH_LETTER_FOLDS: Readonly<Record<string, string>> = {
  '\u0622': '\u0627', // آ → ا
  '\u0623': '\u0627', // أ → ا
  '\u0625': '\u0627', // إ → ا
  '\u0671': '\u0627', // ٱ → ا
  '\u0672': '\u0627', // ٲ → ا
  '\u0673': '\u0627', // ٳ → ا
  '\u0675': '\u0627', // ٵ → ا
  '\u0649': '\u064A', // ى → ي
  '\u06CC': '\u064A', // ی → ي
  '\u0629': '\u0647', // ة → ه
  '\u06C3': '\u0647', // ۃ → ه
  '\u06C0': '\u0647', // ۀ → ه
  '\u06C1': '\u0647', // ہ → ه
  '\u06BE': '\u0647', // ھ → ه
  '\u06D5': '\u0647', // ە → ه
  '\u0624': '\u0621', // ؤ → ء
  '\u0626': '\u0621', // ئ → ء
  '\u06A9': '\u0643', // ک → ك
  '\u06AA': '\u0643', // ڪ → ك
};

const SEARCH_FOLD_RE = new RegExp(`[${Object.keys(SEARCH_LETTER_FOLDS).join('')}]`, 'gu');

/** Arabic-Indic (U+0660–0669) and Extended Arabic-Indic (U+06F0–06F9) digits → ASCII. */
export function toAsciiDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/gu, (digit) => {
    const code = digit.codePointAt(0)!;
    const base = code >= 0x06f0 ? 0x06f0 : 0x0660;
    return String(code - base);
  });
}

/**
 * Normalise text into a search key.
 *
 * Steps: NFKC (folds presentation forms and ligatures such as ﻻ → لا) → drop
 * invisible formatting characters → drop diacritics and tatweel → fold letter
 * variants → ASCII digits → punctuation becomes space → lowercase → collapse
 * whitespace.
 *
 * The result is stable: `normalizeForSearch(normalizeForSearch(x)) === normalizeForSearch(x)`.
 */
export function normalizeForSearch(text: string): string {
  return toAsciiDigits(
    text
      .normalize('NFKC')
      .replace(FORMAT_CHARS_RE, '')
      .replace(DIACRITICS_RE, '')
      .replace(TATWEEL_RE, '')
      .replace(SEARCH_FOLD_RE, (char) => SEARCH_LETTER_FOLDS[char] ?? char),
  )
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .toLowerCase()
    .replace(/\s+/gu, ' ')
    .trim();
}

/** Split text into normalised search tokens. */
export function tokenize(text: string): string[] {
  const normalized = normalizeForSearch(text);
  return normalized === '' ? [] : normalized.split(' ');
}

/**
 * Consonant classes that speech recognition and regional accents commonly
 * confuse in recited Arabic. Merged only inside the phonetic key.
 */
const PHONETIC_MERGES: Readonly<Record<string, string>> = {
  '\u062B': '\u0633', // ث → س
  '\u0635': '\u0633', // ص → س
  '\u0637': '\u062A', // ط → ت
  '\u0630': '\u0632', // ذ → ز
  '\u0638': '\u0636', // ظ → ض (merged in many accents)
  '\u062D': '\u0647', // ح → ه
};

const PHONETIC_MERGE_RE = new RegExp(`[${Object.keys(PHONETIC_MERGES).join('')}]`, 'gu');
const HAMZA_RE = /\u0621/gu;
const TRAILING_VOWEL_LETTERS_RE = /[\u0627\u0648\u064A]+$/u;

/**
 * A lossy "sounds-like" key for candidate retrieval when matching recognised
 * speech against the corpus. It is NOT an identity: never use it to decide that
 * two verses are the same, only to find candidates for a careful re-ranking.
 *
 * On top of `normalizeForSearch` it:
 * - merges commonly confused consonants (ث/ص→س, ط→ت, ظ→ض, ذ→ز, ح→ه),
 * - drops hamza (often elided in recitation),
 * - drops word-final long-vowel letters (alef of itlaq, ishba' yeh/waw, tanween alef),
 *   keeping at least one letter per word,
 * - collapses doubled letters (shadda already removed, so geminates look like repeats).
 */
export function phoneticKey(text: string): string {
  const merged = normalizeForSearch(text)
    .replace(PHONETIC_MERGE_RE, (char) => PHONETIC_MERGES[char] ?? char)
    .replace(HAMZA_RE, '');

  return merged
    .split(' ')
    .map((word) => {
      const stripped = word.replace(TRAILING_VOWEL_LETTERS_RE, '');
      const kept = stripped === '' ? word.slice(0, 1) : stripped;
      return kept.replace(/(.)\1+/gu, '$1');
    })
    .filter((word) => word !== '')
    .join(' ');
}
