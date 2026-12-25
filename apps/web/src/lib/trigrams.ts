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

/** A text's trigrams in order, each packed into one number (16 bits a character). */
export type Trigrams = Float64Array;

export function trigramsOf(text: string): Trigrams {
  const packed: number[] = [];
  for (const word of text.split(' ')) {
    if (word === '') continue;
    // Each word is padded with two spaces before and one after.
    const padded = `  ${word} `;
    for (let i = 0; i + 2 < padded.length; i += 1) {
      packed.push(
        (padded.charCodeAt(i) * 0x10000 + padded.charCodeAt(i + 1)) * 0x10000 +
          padded.charCodeAt(i + 2),
      );
    }
  }
  return Float64Array.from(packed);
}

/**
 * How similar the most similar part of a text is to the query, from 0 to 1. Anything below
 * `atLeast` is answered with 0, which is much quicker to tell.
 */
export function createWordMatcher(query: string, atLeast = 0): (target: Trigrams) => number {
  const wanted = new Set(trigramsOf(query));
  return (target) => {
    if (wanted.size === 0) return 0;
    // Most verses share too little to get there; leave them out cheaply.
    const shared = new Set<number>();
    for (const trigram of target) if (wanted.has(trigram)) shared.add(trigram);
    if (shared.size / wanted.size < atLeast) return 0;
    const similarity = wordSimilarity(wanted, target);
    return similarity >= atLeast ? similarity : 0;
  };
}

/**
 * pg_trgm's `iterate_word_similarity`: walk the text's trigrams, keeping the window that shares
 * the most with the query for its size. A window starts and ends on a shared trigram.
 */
function wordSimilarity(wanted: ReadonlySet<number>, target: Trigrams): number {
  const lastPosition = new Map<number, number>();
  const similarityOf = (shared: number, size: number) =>
    // Postgres computes in 32-bit floats; so do we, to round (and rank) the same.
    Math.fround(shared / (wanted.size + size - shared));
  let best = 0;
  let lower = -1;
  let size = 0;
  let shared = 0;

  for (let upper = 0; upper < target.length; upper += 1) {
    const trigram = target[upper]!;
    const found = wanted.has(trigram);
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
        if (wanted.has(first)) windowShared -= 1;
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
