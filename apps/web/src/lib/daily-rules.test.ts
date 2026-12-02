import { describe, expect, it } from 'vitest';
import { buildDayKey, deterministicIndex, shuffleDeterministic } from './daily-rules';

describe('daily-rules', () => {
  it('formats UTC day keys consistently', () => {
    expect(buildDayKey(new Date('2026-12-02T23:59:59Z'))).toBe('2026-12-02');
    expect(buildDayKey(new Date('2026-12-03T00:00:00Z'))).toBe('2026-12-03');
  });

  it('produces stable deterministic indices within bounds', () => {
    const a = deterministicIndex('2026-12-02', 3345);
    const b = deterministicIndex('2026-12-02', 3345);
    const c = deterministicIndex('2026-12-03', 3345);
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(3345);
    expect(c).not.toBe(a);
  });

  it('shuffles items deterministically without losing elements', () => {
    const input = ['a', 'b', 'c', 'd'];
    const first = shuffleDeterministic(input, '2026-12-02');
    const second = shuffleDeterministic(input, '2026-12-02');
    expect(first).toEqual(second);
    expect([...first].sort()).toEqual(input);
  });
});
