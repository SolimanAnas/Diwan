import { beforeEach, describe, expect, it, vi } from 'vitest';

const spies = vi.hoisted(() => ({ enqueue: vi.fn(), check: vi.fn() }));
vi.mock('@/lib/viewer', () => ({
  getViewer: async () => ({ user: { id: 'reader' }, profile: {} }),
}));
vi.mock('@/lib/http', () => ({ isSameOrigin: () => true }));
vi.mock('@/lib/duels/matchmaking', () => ({ enqueueRankedMatch: spies.enqueue }));
vi.mock('@/lib/db', () => ({ getDb: () => ({ execute: async () => [] }) }));
vi.mock('@/lib/voice', () => ({
  getAudioStorage: () => ({ check: spies.check, durableAndShared: true }),
}));

beforeEach(() => {
  vi.resetAllMocks();
  vi.resetModules();
  vi.useRealTimers();
});

describe('POST /api/duels/queue', () => {
  it('answers a failure with a fixed code, not the database error', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    spies.enqueue.mockRejectedValue(new Error('Failed query: insert into "duel_queue" params: x'));
    const { POST } = await import('./duels/queue/route');
    const response = await POST(
      new Request('http://localhost/', { method: 'POST', body: '{"mode":"last_letter"}' }),
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'matchmaking_failed' });
    expect(logged).toHaveBeenCalled();
  });
});

describe('GET /api/health', () => {
  it('checks storage at most once a minute, however often it is called', async () => {
    vi.useFakeTimers();
    spies.check.mockResolvedValue(undefined);
    const { GET } = await import('./health/route');
    const statuses = await Promise.all(
      Array.from({ length: 20 }, async () => (await GET()).status),
    );
    expect(new Set(statuses)).toEqual(new Set([200]));
    expect(spies.check).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(60_000);
    spies.check.mockRejectedValue(new Error('read-only'));
    expect((await GET()).status).toBe(503);
    expect(spies.check).toHaveBeenCalledTimes(2);
  });
});
