'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { DuelView } from '@/lib/duels/shared';

function offsetOf(view: DuelView): number {
  return Date.parse(view.serverNow) - Date.now();
}

function subscribeToVisibility(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

function usePageVisible(): boolean {
  return useSyncExternalStore(
    subscribeToVisibility,
    () => document.visibilityState === 'visible',
    () => true,
  );
}

/**
 * The duel as this browser knows it. Updates arrive from the server's event
 * stream and from the answers to our own commands; whichever is newer (by
 * event sequence) wins. Also tracks the server clock offset for timers.
 */
export function useDuel(initial: DuelView) {
  const [view, setView] = useState(initial);
  const [offset, setOffset] = useState(() => offsetOf(initial));
  const [connected, setConnected] = useState(true);
  const latest = useRef(initial);

  const accept = useCallback((next: DuelView) => {
    const current = latest.current;
    if (next.seq < current.seq && next.status === current.status) return;
    latest.current = next;
    setView(next);
    setOffset(offsetOf(next));
  }, []);

  // An open stream queries the database every few seconds. A lobby forgotten in a background tab
  // would keep it awake for hours, so waiting stops while the page is hidden; coming back opens a
  // new stream, which starts with the current state. A duel in play is never paused.
  const visible = usePageVisible();
  const live = view.status === 'active' || (view.status === 'lobby' && visible);
  useEffect(() => {
    if (!live) return;
    const source = new EventSource(`/api/duels/${initial.id}/stream`);
    source.addEventListener('snapshot', (event) => {
      setConnected(true);
      const next = JSON.parse((event as MessageEvent<string>).data) as DuelView;
      accept(next);
      if (next.status !== 'active' && next.status !== 'lobby') source.close();
    });
    source.addEventListener('error', () => setConnected(source.readyState === EventSource.OPEN));
    source.addEventListener('open', () => setConnected(true));
    return () => source.close();
  }, [initial.id, live, accept]);

  return { view, accept, offset, connected };
}

/** Milliseconds left until `deadline` on the server's clock, updated a few times a second. */
export function useRemaining(deadline: string | null, offset: number): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [deadline]);
  if (!deadline) return null;
  return Math.max(0, Date.parse(deadline) - (now + offset));
}
