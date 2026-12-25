'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { authClient } from './auth-client';
import { watchForegroundActivity } from './foreground-poll';
import type { FrameKey } from './frames';

export interface ViewerSummary {
  readonly user: {
    id: string;
    role: 'user' | 'moderator' | 'admin';
  };
  readonly profile: {
    handle: string;
    displayName: string;
    avatarUrl: string | null;
    /** The avatar frame worn, if any. */
    frameKey: FrameKey | null;
  } | null;
  /** Unread notifications, for the bell. */
  readonly unreadNotifications: number;
}

interface ViewerState {
  readonly status: 'loading' | 'ready';
  readonly signedIn: boolean;
  readonly viewer: ViewerSummary | null;
}

const VIEWER_REFRESH_EVENT = 'diwan:viewer-refresh';

/** Ask the header to re-read the viewer after a profile mutation. */
export function refreshViewer(): void {
  window.dispatchEvent(new Event(VIEWER_REFRESH_EVENT));
}

/**
 * Reads the auth session in the browser, then loads the profile summary only
 * when someone is signed in. Public visitors make no viewer request, so the
 * static shell stays cacheable and cheap.
 */
export function useViewer(): ViewerState {
  const pathname = usePathname();
  const { data: session, isPending } = authClient.useSession();
  const userId = session?.user.id ?? null;
  const [viewer, setViewer] = useState<ViewerSummary | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const onRefresh = () => setRevision((value) => value + 1);
    window.addEventListener(VIEWER_REFRESH_EVENT, onRefresh);
    // Only signed-in readers need automatic badge refreshes. Idle tabs never
    // trigger this refresh; explicit mutations and route changes remain immediate.
    const stop = userId && !isPending ? watchForegroundActivity(onRefresh) : undefined;
    return () => {
      stop?.();
      window.removeEventListener(VIEWER_REFRESH_EVENT, onRefresh);
    };
  }, [userId, isPending]);

  useEffect(() => {
    if (isPending || !userId) return;

    let active = true;
    const controller = new AbortController();

    void fetch('/api/viewer', {
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`viewer request failed: ${response.status}`);
        return (await response.json()) as { viewer?: ViewerSummary | null };
      })
      .then((data) => {
        if (!active) return;
        setViewer(data.viewer ?? null);
        setLoadedFor(userId);
      })
      .catch(() => {
        if (!active) return;
        // The session is still valid; the header falls back to the settings link.
        setViewer(null);
        setLoadedFor(userId);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [isPending, userId, pathname, revision]);

  const loading = isPending || (userId !== null && loadedFor !== userId);

  return {
    status: loading ? 'loading' : 'ready',
    signedIn: !isPending && userId !== null,
    viewer: loadedFor === userId ? viewer : null,
  };
}
