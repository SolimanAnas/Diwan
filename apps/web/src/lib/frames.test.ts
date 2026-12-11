import { describe, expect, it } from 'vitest';
import { FRAME_KEYS, FRAMES, isFrameKey, longestDailyRun } from './frames';

describe('avatar frames', () => {
  it('describes every frame key once, in display order', () => {
    expect(FRAMES.map((frame) => frame.key)).toEqual([...FRAME_KEYS]);
    for (const frame of FRAMES) {
      expect(frame.award === 'earned').toBe(frame.target !== undefined);
      expect(frame.circle.r).toBeGreaterThan(0.2);
      expect(frame.circle.cy + frame.circle.r).toBeLessThanOrEqual(1);
    }
    expect(isFrameKey('crown')).toBe(true);
    expect(isFrameKey('throne')).toBe(false);
    expect(isFrameKey(null)).toBe(false);
  });

  it('measures the longest run of consecutive days', () => {
    expect(longestDailyRun([])).toBe(0);
    expect(longestDailyRun(['2026-12-01'])).toBe(1);
    expect(
      longestDailyRun(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-03', '2026-03-04']),
    ).toBe(3);
    expect(longestDailyRun(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])).toBe(4);
  });
});
