/**
 * Passive badges and feeds should not keep a sleeping database awake.
 * Real foreground activity can refresh at most once every two minutes;
 * returning to a tab can refresh after one minute. There is no idle timer.
 */
export const ACTIVITY_REFRESH_MS = 120_000;
export const RESUME_REFRESH_MS = 60_000;

type RefreshReason = 'activity' | 'resume';

export function createForegroundPoll(
  refresh: () => void | Promise<void>,
  isVisible: () => boolean,
  now: () => number = Date.now,
) {
  let lastAttempt = now();
  let pending = false;
  let stopped = false;

  async function request(reason: RefreshReason): Promise<void> {
    const current = now();
    const minimum = reason === 'resume' ? RESUME_REFRESH_MS : ACTIVITY_REFRESH_MS;
    if (stopped || pending || !isVisible() || current - lastAttempt < minimum) return;
    lastAttempt = current;
    pending = true;
    try {
      await refresh();
    } catch {
      // A subsequent eligible interaction retries; never spin on an outage.
    } finally {
      pending = false;
    }
  }

  return {
    request,
    stop: () => {
      stopped = true;
    },
  };
}

/** Attach only passive listeners. All work is bounded by the shared gate. */
export function watchForegroundActivity(refresh: () => void | Promise<void>): () => void {
  const poll = createForegroundPoll(refresh, () => document.visibilityState === 'visible');
  const activity = () => void poll.request('activity');
  const resume = () => void poll.request('resume');

  window.addEventListener('pointerdown', activity, { passive: true });
  window.addEventListener('keydown', activity);
  // Capture nested scroll containers too.
  window.addEventListener('scroll', activity, { capture: true, passive: true });
  window.addEventListener('focus', resume);
  window.addEventListener('online', resume);
  document.addEventListener('visibilitychange', resume);

  return () => {
    poll.stop();
    window.removeEventListener('pointerdown', activity);
    window.removeEventListener('keydown', activity);
    window.removeEventListener('scroll', activity, true);
    window.removeEventListener('focus', resume);
    window.removeEventListener('online', resume);
    document.removeEventListener('visibilitychange', resume);
  };
}
