import { normalizeForSearch } from './normalize';

/** A piece of display text, marked when it is part of a search match. */
export interface HighlightSegment {
  text: string;
  match: boolean;
}

const SEPARATOR_RE = /[\s\p{P}\p{S}]/u;
const COMBINING_RE = /[\p{M}ـ]/u;

/**
 * Split display text into matched and unmatched segments for a search query.
 *
 * The match is found on the search key (no diacritics, folded letters), then
 * mapped back onto the original text, so «قِفا نَبكِ» is marked for the query
 * «قفا نبك» with its diacritics kept inside the mark. Each query word of two
 * letters or more is marked wherever it occurs, including inside a longer word
 * («الديار» marks «ديار»), matching how the search itself finds prefixed words.
 */
export function highlightSegments(text: string, query: string): HighlightSegment[] {
  const words = [...new Set(normalizeForSearch(query).split(' '))].filter((w) => w.length >= 2);
  if (words.length === 0 || text === '') return [{ text, match: false }];

  // Search key built one source character at a time, remembering where each key
  // character came from.
  let key = '';
  const origin: number[] = [];
  let offset = 0;
  for (const char of text) {
    const folded = SEPARATOR_RE.test(char) ? ' ' : normalizeForSearch(char);
    for (const k of folded) {
      key += k;
      origin.push(offset);
    }
    offset += char.length;
  }

  const marked = new Array<boolean>(text.length).fill(false);
  for (const word of words) {
    for (let at = key.indexOf(word); at !== -1; at = key.indexOf(word, at + 1)) {
      const start = origin[at]!;
      let end = origin[at + word.length - 1]!;
      // Take the last letter whole, then any diacritics or tatweel that follow it.
      end += text.codePointAt(end)! > 0xffff ? 2 : 1;
      while (end < text.length && COMBINING_RE.test(text[end]!)) end += 1;
      marked.fill(true, start, end);
    }
  }

  const segments: HighlightSegment[] = [];
  for (let i = 0; i < text.length;) {
    const match = marked[i]!;
    let j = i + 1;
    while (j < text.length && marked[j] === match) j += 1;
    segments.push({ text: text.slice(i, j), match });
    i = j;
  }
  return segments;
}
