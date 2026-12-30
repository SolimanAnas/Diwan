import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTION_LIMITS, withinActionLimit } from './action-limits';

const hit = vi.hoisted(() => vi.fn());
vi.mock('./fixed-window', () => ({ hitFixedWindow: hit }));

beforeEach(() => hit.mockReset());

describe('action limits', () => {
  it('counts each action per reader in its own window', async () => {
    hit.mockResolvedValue(true);
    expect(await withinActionLimit('reader-1', 'like')).toBe(true);
    expect(hit).toHaveBeenCalledWith(
      'action:like:reader-1',
      ACTION_LIMITS.like.max,
      ACTION_LIMITS.like.windowMs,
      undefined,
    );
  });

  it('reports when the reader is over the limit', async () => {
    hit.mockResolvedValue(false);
    expect(await withinActionLimit('reader-1', 'follow')).toBe(false);
  });

  it('leaves room for normal use in every window', () => {
    for (const { max, windowMs } of Object.values(ACTION_LIMITS)) {
      expect(max).toBeGreaterThanOrEqual(5);
      expect([60_000, 3_600_000, 86_400_000]).toContain(windowMs);
    }
  });
});
