import { describe, expect, it, vi } from 'vitest';
import { createForegroundPoll } from './foreground-poll';

describe('foreground polling', () => {
  it('does not poll on mount, while idle or on rapid activity', async () => {
    let time = 0;
    const refresh = vi.fn();
    const poll = createForegroundPoll(
      refresh,
      () => true,
      () => time,
    );
    await poll.request('activity');
    time = 119_999;
    await poll.request('activity');
    expect(refresh).not.toHaveBeenCalled();
    time = 120_000;
    await poll.request('activity');
    await poll.request('activity');
    expect(refresh).toHaveBeenCalledTimes(1);
    time += 600_000;
    expect(refresh).toHaveBeenCalledTimes(1);
    await poll.request('activity');
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('skips hidden activity and throttles repeated focus/visibility events', async () => {
    let time = 0;
    let visible = false;
    const refresh = vi.fn();
    const poll = createForegroundPoll(
      refresh,
      () => visible,
      () => time,
    );
    time = 300_000;
    await poll.request('activity');
    await poll.request('resume');
    expect(refresh).not.toHaveBeenCalled();
    visible = true;
    await poll.request('resume');
    await poll.request('resume');
    await poll.request('activity');
    expect(refresh).toHaveBeenCalledTimes(1);
    time += 60_000;
    await poll.request('resume');
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('never overlaps requests and stops after unmount', async () => {
    let time = 0;
    let finish!: () => void;
    const refresh = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const poll = createForegroundPoll(
      refresh,
      () => true,
      () => time,
    );
    time = 120_000;
    const request = poll.request('activity');
    time += 120_000;
    await poll.request('resume');
    expect(refresh).toHaveBeenCalledTimes(1);
    poll.stop();
    finish();
    await request;
    await poll.request('activity');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('backs off failures and recovers on later activity', async () => {
    let time = 0;
    const refresh = vi.fn().mockRejectedValueOnce(new Error('quota')).mockResolvedValue(undefined);
    const poll = createForegroundPoll(
      refresh,
      () => true,
      () => time,
    );
    time = 120_000;
    await poll.request('activity');
    await poll.request('resume');
    expect(refresh).toHaveBeenCalledTimes(1);
    time += 120_000;
    await poll.request('activity');
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});

describe('foreground listener wiring', () => {
  it('does not run at idle, deduplicates foreground events and removes listeners', async () => {
    const windowTarget = new EventTarget();
    const documentTarget = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    vi.stubGlobal('window', windowTarget);
    vi.stubGlobal('document', documentTarget);
    vi.useFakeTimers();
    try {
      const { watchForegroundActivity } = await import('./foreground-poll');
      const refresh = vi.fn();
      const stop = watchForegroundActivity(refresh);
      await vi.advanceTimersByTimeAsync(600_000);
      expect(refresh).not.toHaveBeenCalled();
      documentTarget.visibilityState = 'hidden';
      windowTarget.dispatchEvent(new Event('pointerdown'));
      expect(refresh).not.toHaveBeenCalled();
      documentTarget.visibilityState = 'visible';
      documentTarget.dispatchEvent(new Event('visibilitychange'));
      windowTarget.dispatchEvent(new Event('focus'));
      expect(refresh).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(120_000);
      windowTarget.dispatchEvent(new Event('scroll'));
      expect(refresh).toHaveBeenCalledTimes(2);
      stop();
      await vi.advanceTimersByTimeAsync(120_000);
      windowTarget.dispatchEvent(new Event('keydown'));
      documentTarget.dispatchEvent(new Event('visibilitychange'));
      expect(refresh).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});
