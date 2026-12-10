import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Compare two secrets without leaking, through response time, how many leading characters
 * matched. Both sides are hashed first so the comparison has a fixed length whatever the input.
 */
export function secretsMatch(given: string, expected: string): boolean {
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}
