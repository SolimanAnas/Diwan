'use client';

import { useEffect, useRef } from 'react';
import { duelSound } from '@/lib/duels/duel-sound';
import type { DuelView } from '@/lib/duels/shared';

/**
 * Turns changes in the duel (as the server reports them) into foley cues. Nothing is played
 * for the state the page opens with, except the opening knock of a duel that has just begun.
 */
export function useDuelSounds(view: DuelView, offset: number) {
  const prev = useRef<DuelView | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const latest = useRef({ view, offset });
  useEffect(() => {
    latest.current = { view, offset };
  });

  // Unlock on the first gesture inside the room (a reload or a shared link has no earlier one).
  useEffect(() => {
    const unlock = () => {
      duelSound.unlock();
      void duelSound.preload();
    };
    unlock();
    const events = ['pointerdown', 'keydown', 'touchstart'] as const;
    events.forEach((name) =>
      document.addEventListener(name, unlock, { once: true, passive: true }),
    );
    const pending = timers.current;
    return () => {
      events.forEach((name) => document.removeEventListener(name, unlock));
      pending.forEach(clearTimeout);
      pending.clear();
      duelSound.setMicActive(false);
      duelSound.stopAll();
    };
  }, []);

  const later = (ms: number, fn: () => void) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      fn();
    }, ms);
    timers.current.add(timer);
  };

  // Lifecycle cues, from the difference between the previous and the new view.
  useEffect(() => {
    const before = prev.current;
    prev.current = view;
    const mySeat = view.viewerSeat;

    if (!before) {
      if (view.status === 'active' && view.history.length === 0 && view.turn?.number === 1) {
        duelSound.play('matchStart');
      }
    } else {
      let turnSound = false;
      if (before.status === 'lobby' && view.status === 'active') {
        duelSound.play('matchStart');
        turnSound = true;
      }

      if (view.history.length > before.history.length) {
        const latestTurn = view.history[0];
        if (latestTurn) {
          const mine = latestTurn.seat === mySeat;
          const cue =
            latestTurn.verdict === 'timed_out'
              ? 'timeExpired'
              : latestTurn.verdict === 'invalid' || latestTurn.verdict === 'passed'
                ? 'mistake'
                : mine
                  ? latestTurn.verdict === 'valid'
                    ? 'verseVerified'
                    : 'versePending'
                  : 'opponentVerse';
          duelSound.play(cue);
          turnSound = true;
        }
      } else if ((view.players[mySeat]?.strikes ?? 0) > (before.players[mySeat]?.strikes ?? 0)) {
        duelSound.play('mistake'); // an objection upheld against us
        turnSound = true;
      }

      if (before.status === 'active' && view.status === 'finished' && view.result) {
        const cue =
          view.result.winner === null ? null : view.result.winner === mySeat ? 'win' : 'lose';
        if (cue) later(turnSound ? 380 : 0, () => duelSound.play(cue));
      } else if (
        view.status === 'active' &&
        view.turn &&
        view.turn.seat === mySeat &&
        view.turn.phase === 'reciting' &&
        (before.turn?.number !== view.turn.number ||
          before.turn?.phase !== 'reciting' ||
          before.status !== 'active')
      ) {
        // Our turn begins: the tap lands a beat after any cue for the previous turn.
        later(turnSound ? 260 : 0, () => duelSound.play('turnReady'));
      }
    }
  }, [view]);

  // Final ten seconds of our own turn: a tick a second (haptic-only while recording or when muted).
  const deadline = view.status === 'active' && view.turn ? view.turn.deadline : null;
  const acting =
    view.status === 'active' && view.turn
      ? view.turn.phase === 'reviewing'
        ? 1 - view.turn.seat
        : view.turn.seat
      : null;
  const ticking = deadline !== null && acting === view.viewerSeat;
  useEffect(() => {
    if (!ticking || !deadline) return;
    let lastSecond = Infinity;
    const timer = setInterval(() => {
      const left = Math.ceil((Date.parse(deadline) - (Date.now() + latest.current.offset)) / 1000);
      if (left >= 1 && left <= 10 && left < lastSecond) {
        lastSecond = left;
        duelSound.play('countdownTick', { haptic: left <= 5 });
      }
    }, 200);
    return () => clearInterval(timer);
  }, [ticking, deadline]);
}
