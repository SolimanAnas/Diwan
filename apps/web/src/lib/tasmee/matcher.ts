/**
 * Word-by-word alignment of a recited transcript against known verses (تسميع).
 *
 * Ported from the Tasbee7 app's `TasmeeMatcher` (DOM-free, engine-agnostic) and generalised from
 * Quran ayahs to any list of verses. It is streaming-safe: the recogniser emits overlapping
 * transcript windows, so `feed()` re-anchors at the current position each tick and only ever moves
 * forward, which means overlapping words are never counted twice.
 *
 * It judges words only. It does not judge tajweed, meter or voice quality.
 */

// \u escapes on purpose: an RTL-edited literal class once corrupted these ranges.
const TASHKEEL_RE = new RegExp(
  '[\\u064B-\\u065F\\u0610-\\u061A\\u06D6-\\u06DC\\u06DF-\\u06EA]',
  'g',
);
const ZERO_WIDTH_RE = new RegExp('[\\u200B-\\u200F\\uFEFF]', 'g');
const NUMBER_MARK_RE = new RegExp('[\\u0660-\\u0669\\u06F0-\\u06F9\\u06DD]', 'g');
const WAQF_RE = new RegExp('[\\u06D6-\\u06ED]', 'g');

export type WordState = 'pending' | 'active' | 'correct' | 'close' | 'missed';

export interface TasmeeVerse {
  id: string;
  text: string;
}

export interface TasmeeWord {
  index: number;
  verseId: string;
  indexInVerse: number;
  raw: string;
  norm: string;
  state: WordState;
}

export interface TasmeeScore {
  correct: number;
  close: number;
  missed: number;
  total: number;
  /** Share of words recited correctly or nearly so, 0–100. */
  percent: number;
}

export interface TasmeeCallbacks {
  onWord?: (word: TasmeeWord, state: WordState) => void;
  onExtra?: (norm: string) => void;
}

/** Forgiving spelling normalisation for comparing recited words with written ones. */
export function normalizeArabic(input: string): string {
  if (!input) return '';
  return input
    .replace(/ٰ/g, 'ا')
    .replace(WAQF_RE, '')
    .replace(TASHKEEL_RE, '')
    .replace(ZERO_WIDTH_RE, '')
    .replace(NUMBER_MARK_RE, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ـ/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function split(input: string): string[] {
  return input
    .replace(ZERO_WIDTH_RE, ' ')
    .replace(NUMBER_MARK_RE, ' ')
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean);
}

/** True when the two words differ by at most one edit (and are close in length). */
function nearlyEqual(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] =
        a[i - 1] === b[j - 1]
          ? (previous[j - 1] ?? 0)
          : 1 + Math.min(previous[j] ?? 0, row[j - 1] ?? 0, previous[j - 1] ?? 0);
    }
    previous = row;
  }
  return (previous[b.length] ?? 2) <= 1;
}

/** How many words ahead of the current position a spoken word may anchor. */
const LOOKAHEAD = 8;
/** How many words a reciter may skip before the word counts as extra. */
const SKIP_LIMIT = 3;

export class TasmeeMatcher {
  private words: TasmeeWord[] = [];
  private position = 0;
  private extraWords: string[] = [];

  constructor(private readonly callbacks: TasmeeCallbacks = {}) {}

  load(verses: TasmeeVerse[]): TasmeeWord[] {
    const words: TasmeeWord[] = [];
    for (const verse of verses) {
      split(verse.text).forEach((raw, indexInVerse) => {
        const norm = normalizeArabic(raw);
        if (!norm) return;
        words.push({
          index: words.length,
          verseId: verse.id,
          indexInVerse,
          raw,
          norm,
          state: 'pending',
        });
      });
    }
    this.words = words;
    this.position = 0;
    this.extraWords = [];
    this.activate(0);
    return words;
  }

  get all(): readonly TasmeeWord[] {
    return this.words;
  }

  get cursor(): number {
    return this.position;
  }

  get extras(): readonly string[] {
    return this.extraWords;
  }

  get finished(): boolean {
    return this.words.length > 0 && this.position >= this.words.length;
  }

  reset(): void {
    this.load(
      Array.from(new Set(this.words.map((word) => word.verseId))).map((id) => ({
        id,
        text: this.words
          .filter((word) => word.verseId === id)
          .map((word) => word.raw)
          .join(' '),
      })),
    );
  }

  private mark(index: number, state: WordState): void {
    const word = this.words[index];
    if (!word || word.state === state) return;
    if ((word.state === 'correct' || word.state === 'close') && state === 'missed') return;
    word.state = state;
    this.callbacks.onWord?.(word, state);
  }

  private activate(index: number): void {
    const word = this.words[index];
    if (word?.state === 'pending') {
      word.state = 'active';
      this.callbacks.onWord?.(word, 'active');
    }
  }

  private missUpTo(target: number): void {
    for (let i = this.position; i <= target && i < this.words.length; i += 1) {
      const state = this.words[i]?.state;
      if (state === 'pending' || state === 'active') this.mark(i, 'missed');
    }
  }

  /** Feed the latest transcript window. May repeat words already matched. */
  feed(transcript: string): void {
    const spoken = split(transcript).map(normalizeArabic).filter(Boolean);
    const total = this.words.length;
    if (!spoken.length || this.position >= total) return;

    // Anchor on the first spoken word that matches near the current position.
    const lo = this.position;
    const hi = Math.min(total - 1, this.position + LOOKAHEAD);
    let anchorSpoken = -1;
    let anchorWord = -1;
    for (let s = 0; s < spoken.length && anchorSpoken < 0; s += 1) {
      for (let w = lo; w <= hi; w += 1) {
        const target = this.words[w];
        if (target && nearlyEqual(spoken[s] ?? '', target.norm)) {
          anchorSpoken = s;
          anchorWord = w;
          break;
        }
      }
    }
    if (anchorSpoken < 0) return;
    if (anchorWord > this.position) this.missUpTo(anchorWord - 1);
    this.position = anchorWord;

    for (let s = anchorSpoken; s < spoken.length && this.position < total; s += 1) {
      const word = spoken[s] ?? '';
      const expected = this.words[this.position];
      if (!expected) break;
      if (word === expected.norm) {
        this.mark(this.position, 'correct');
        this.position += 1;
      } else if (nearlyEqual(word, expected.norm)) {
        this.mark(this.position, 'close');
        this.position += 1;
      } else {
        let found = false;
        for (let ahead = 1; ahead <= SKIP_LIMIT && this.position + ahead < total; ahead += 1) {
          const target = this.words[this.position + ahead];
          if (target && nearlyEqual(word, target.norm)) {
            this.missUpTo(this.position + ahead - 1);
            this.mark(this.position + ahead, word === target.norm ? 'correct' : 'close');
            this.position += ahead + 1;
            found = true;
            break;
          }
        }
        if (!found && word.length >= 2) {
          this.extraWords.push(word);
          this.callbacks.onExtra?.(word);
        }
      }
    }
    if (this.position < total) this.activate(this.position);
  }

  /** Mark everything not yet reached as missed (the reciter stopped). */
  finish(): void {
    for (let i = this.position; i < this.words.length; i += 1) this.mark(i, 'missed');
    this.position = this.words.length;
  }

  score(): TasmeeScore {
    let correct = 0;
    let close = 0;
    let missed = 0;
    for (const word of this.words) {
      if (word.state === 'correct') correct += 1;
      else if (word.state === 'close') close += 1;
      else if (word.state === 'missed') missed += 1;
    }
    const total = this.words.length;
    return {
      correct,
      close,
      missed,
      total,
      percent: total ? ((correct + close) / total) * 100 : 0,
    };
  }
}
