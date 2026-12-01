/**
 * Unicode building blocks for Arabic text handling.
 *
 * Kept in one place so every normaliser and every test agrees on what counts as
 * a diacritic, an invisible formatting character, or an Arabic letter.
 */

/**
 * Combining marks used for vocalisation (tashkeel) and Quranic annotation:
 * - U+0610–U+061A  small honorific / annotation signs
 * - U+064B–U+065F  tanween, harakat, shadda, sukun, maddah, hamza above/below, …
 * - U+0670         superscript (dagger) alef
 * - U+06D6–U+06DC, U+06DF–U+06E4, U+06E7–U+06E8, U+06EA–U+06ED  Quranic marks
 * - U+08D3–U+08E1, U+08E3–U+08FF  extended Arabic marks
 */
export const DIACRITICS_PATTERN =
  '[\\u0610-\\u061A\\u064B-\\u065F\\u0670\\u06D6-\\u06DC\\u06DF-\\u06E4\\u06E7\\u06E8\\u06EA-\\u06ED\\u08D3-\\u08E1\\u08E3-\\u08FF]';

/** Arabic tatweel / kashida (U+0640): purely typographic elongation. */
export const TATWEEL = '\u0640';

/**
 * Invisible formatting characters that commonly leak into copied text:
 * zero-width space/joiners, LRM/RLM, bidi embeddings/isolates, BOM, Arabic
 * letter mark, soft hyphen, and U+08E2 (an Arabic format character).
 */
export const FORMAT_CHARS_PATTERN =
  '[\\u00AD\\u061C\\u08E2\\u200B-\\u200F\\u202A-\\u202E\\u2060\\u2066-\\u2069\\uFEFF]';

/** Core Arabic letters (hamza … yeh) plus the extended letters used in Arabic-script text. */
export const ARABIC_LETTER_PATTERN = '[\\u0621-\\u063A\\u0641-\\u064A\\u0671-\\u06D3\\u06D5]';

export const DIACRITICS_RE = new RegExp(DIACRITICS_PATTERN, 'gu');
export const FORMAT_CHARS_RE = new RegExp(FORMAT_CHARS_PATTERN, 'gu');
export const TATWEEL_RE = new RegExp(TATWEEL, 'gu');
const ARABIC_LETTER_TEST_RE = new RegExp(`^${ARABIC_LETTER_PATTERN}$`, 'u');
const CONTAINS_ARABIC_RE = new RegExp(ARABIC_LETTER_PATTERN, 'u');

export function isArabicLetter(char: string): boolean {
  return ARABIC_LETTER_TEST_RE.test(char);
}

export function containsArabic(text: string): boolean {
  return CONTAINS_ARABIC_RE.test(text);
}
