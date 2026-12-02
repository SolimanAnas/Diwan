/** UTC calendar day key (YYYY-MM-DD) for deterministic daily challenges. */
export function buildDayKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** Deterministic non-negative integer hash (FNV-1a 32-bit) for a string key. */
export function hashSeed(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic index in `[0, length)` for a given seed key. */
export function deterministicIndex(key: string, length: number): number {
  if (length <= 0) return 0;
  return hashSeed(key) % length;
}

/** Deterministic Fisher-Yates shuffle seeded by `key`. */
export function shuffleDeterministic<T>(items: readonly T[], key: string): T[] {
  const copy = [...items];
  let state = hashSeed(key) || 1;
  for (let i = copy.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}
