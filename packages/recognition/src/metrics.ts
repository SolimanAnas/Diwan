import { normalizeForSearch } from '@workspace/arabic';

/** Levenshtein distance between two sequences. */
export function sequenceDistance<T>(a: readonly T[], b: readonly T[]): number {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  let current = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost);
    }
    [previous, current] = [current, previous];
  }
  return previous[b.length]!;
}

export interface ErrorCount {
  /** Edits needed to turn the hypothesis into the reference. */
  edits: number;
  /** Length of the reference. */
  length: number;
}

/**
 * Character errors, compared after `normalizeForSearch`: diacritics, tatweel,
 * hamza and other letter variants, and punctuation do not count. A recognizer
 * that drops every short vowel is not penalised, because the matcher ignores
 * them too.
 */
export function characterErrors(reference: string, hypothesis: string): ErrorCount {
  const ref = [...normalizeForSearch(reference)];
  const hyp = [...normalizeForSearch(hypothesis)];
  return { edits: sequenceDistance(ref, hyp), length: ref.length };
}

/** Word errors, compared after `normalizeForSearch`. */
export function wordErrors(reference: string, hypothesis: string): ErrorCount {
  const words = (text: string) => normalizeForSearch(text).split(' ').filter(Boolean);
  const ref = words(reference);
  return { edits: sequenceDistance(ref, words(hypothesis)), length: ref.length };
}

/** Error rate pooled over many items (total edits / total reference length). */
export function pooledRate(counts: readonly ErrorCount[]): number | null {
  const length = counts.reduce((sum, count) => sum + count.length, 0);
  if (length === 0) return null;
  return counts.reduce((sum, count) => sum + count.edits, 0) / length;
}

/** Nearest-rank percentile (p in 0–100) of a list of numbers, or null when empty. */
export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1]!;
}
