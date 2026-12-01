/** Levenshtein edit distance between two strings (by UTF-16 unit; normalised Arabic is BMP). */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  let current = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost);
    }
    [previous, current] = [current, previous];
  }
  return previous[b.length]!;
}

/** 1 for identical words, falling towards 0 as they differ. */
export function wordSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  return longest === 0 ? 1 : 1 - editDistance(a, b) / longest;
}

/** Words closer than this count as the same word with a spelling slip. */
const WORD_MATCH_FLOOR = 0.7;

/**
 * Order-preserving alignment of two word sequences (weighted LCS): each pair of
 * aligned words contributes its similarity, if it is above the floor. Returns a
 * Dice-style score in [0, 1]: 1 means the same words in the same order.
 */
export function alignmentScore(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const table = new Float64Array(rows * cols);
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const similarity = wordSimilarity(a[i - 1]!, b[j - 1]!);
      const diagonal =
        table[(i - 1) * cols + (j - 1)]! + (similarity >= WORD_MATCH_FLOOR ? similarity : 0);
      table[i * cols + j] = Math.max(
        diagonal,
        table[(i - 1) * cols + j]!,
        table[i * cols + (j - 1)]!,
      );
    }
  }
  return (2 * table[rows * cols - 1]!) / (a.length + b.length);
}
