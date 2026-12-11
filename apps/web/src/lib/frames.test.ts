import { describe, expect, it } from 'vitest';
import { FRAME_KEYS, FRAMES, isFrameKey, isVipActive, longestDailyRun } from './frames';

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

  it('is VIP while the email is listed or the membership date is still ahead', () => {
    const now = new Date('2026-12-12T12:00:00Z');
    const ahead = new Date('2026-12-13T00:00:00Z');
    const past = new Date('2026-12-11T00:00:00Z');
    expect(isVipActive(null, false, now)).toBe(false);
    expect(isVipActive(undefined, false, now)).toBe(false);
    expect(isVipActive(ahead, false, now)).toBe(true);
    expect(isVipActive(past, false, now)).toBe(false);
    expect(isVipActive(now, false, now)).toBe(false);
    expect(isVipActive(null, true, now)).toBe(true);
    expect(isVipActive(past, true, now)).toBe(true);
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
