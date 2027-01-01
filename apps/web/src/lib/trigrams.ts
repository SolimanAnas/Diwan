/*
 * Word similarity by shared trigrams, as Postgres' pg_trgm computes it (`word_similarity` and the
 * `<%` operator). The library's search used pg_trgm while it ran in the database; the same rule
 * here keeps its forgiving matches («العزايم» finds «العزائم»). trigrams.integration.test.ts
 * compares the two on the whole library.
 *
 * Text must already be normalised for search: words of letters and digits separated by spaces.
 */

/** From here on two texts count as a match: pg_trgm.word_similarity_threshold, at its default. */
export const SIMILAR_ENOUGH = 0.6;

/** A word's trigrams in order, each packed into one number (16 bits a character). */
function wordTrigrams(word: string): number[] {
  const packed: number[] = [];
  // Each word is padded with two spaces before and one after.
  const padded = `  ${word} `;
  for (let i = 0; i + 2 < padded.length; i += 1) {
    packed.push(
      (padded.charCodeAt(i) * 0x10000 + padded.charCodeAt(i + 1)) * 0x10000 +
        padded.charCodeAt(i + 2),
    );
  }
  return packed;
}

const wordsOf = (text: string) => text.split(' ').filter((word) => word !== '');

/** The trigrams of a set of texts, ready to be compared with one query after another. */
export interface TrigramIndex<T> {
  /**
   * How similar the most similar part of an indexed text is to the query, from 0 to 1. Anything
   * below `atLeast` is answered with 0, which is much quicker to tell.
   */
  matcher(query: string, atLeast?: number): (key: T) => number;
}

/**
 * Index texts by their trigrams. Every distinct trigram gets a small number, so comparing a text
 * with a query reads arrays and allocates nothing unless the two are close.
 */
export function createTrigramIndex<T>(texts: Iterable<readonly [T, string]>): TrigramIndex<T> {
  const numbers = new Map<number, number>();
  const numberOf = (trigram: number) => {
    let number = numbers.get(trigram);
    if (number === undefined) {
      number = numbers.size;
      numbers.set(trigram, number);
    }
    return number;
  };
  // Words repeat across texts, so each is taken apart once.
  const words = new Map<string, number[]>();
  const targets = new Map<T, Int32Array>();
  for (const [key, text] of texts) {
    const target: number[] = [];
    for (const word of wordsOf(text)) {
      let trigrams = words.get(word);
      if (!trigrams) {
        trigrams = wordTrigrams(word).map(numberOf);
        words.set(word, trigrams);
      }
      for (const trigram of trigrams) target.push(trigram);
    }
    targets.set(key, Int32Array.from(target));
  }

  return {
    matcher(query, atLeast = 0) {
      const distinct = new Set(wordsOf(query).flatMap(wordTrigrams));
      // Trigrams no text has still count towards the query's size.
      const wanted = new Uint8Array(numbers.size);
      for (const trigram of distinct) {
        const number = numbers.get(trigram);
        if (number !== undefined) wanted[number] = 1;
      }
      const lastText = new Uint32Array(numbers.size);
      let textCount = 0;
      return (key) => {
        const target = targets.get(key);
        if (!target || distinct.size === 0) return 0;
        // Most texts share too little to get there; leave them out cheaply.
        textCount += 1;
        let shared = 0;
        for (let i = 0; i < target.length; i += 1) {
          const trigram = target[i]!;
          if (wanted[trigram] === 1 && lastText[trigram] !== textCount) {
            lastText[trigram] = textCount;
            shared += 1;
          }
        }
        if (shared === 0 || shared / distinct.size < atLeast) return 0;
        const similarity = wordSimilarity(wanted, distinct.size, target);
        return similarity >= atLeast ? similarity : 0;
      };
    },
  };
}

/**
 * pg_trgm's `iterate_word_similarity`: walk the text's trigrams, keeping the window that shares
 * the most with the query for its size. A window starts and ends on a shared trigram.
 */
function wordSimilarity(wanted: Uint8Array, wantedSize: number, target: Int32Array): number {
  const lastPosition = new Map<number, number>();
  const similarityOf = (shared: number, size: number) =>
    // Postgres computes in 32-bit floats; so do we, to round (and rank) the same.
    Math.fround(shared / (wantedSize + size - shared));
  let best = 0;
  let lower = -1;
  let size = 0;
  let shared = 0;

  for (let upper = 0; upper < target.length; upper += 1) {
    const trigram = target[upper]!;
    const found = wanted[trigram] === 1;
    if (lower >= 0 || found) {
      if (!lastPosition.has(trigram)) {
        size += 1;
        if (found) shared += 1;
      }
      lastPosition.set(trigram, upper);
    }
    if (!found) continue;
    if (lower === -1) {
      lower = upper;
      size = 1;
    }

    // Moving the start of the window forward may make it more similar.
    let current = similarityOf(shared, size);
    const previousLower = lower;
    let windowShared = shared;
    let windowSize = size;
    for (let start = previousLower; start <= upper; start += 1) {
      const similarity = similarityOf(windowShared, windowSize);
      if (similarity > current) {
        current = similarity;
        size = windowSize;
        lower = start;
        shared = windowShared;
      }
      const first = target[start]!;
      if (lastPosition.get(first) === start) {
        windowSize -= 1;
        if (wanted[first] === 1) windowShared -= 1;
      }
    }
    best = Math.max(best, current);
    for (let start = previousLower; start < lower; start += 1) {
      const dropped = target[start]!;
      if (lastPosition.get(dropped) === start) lastPosition.delete(dropped);
    }
  }
  return best;
}
