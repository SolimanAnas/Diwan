'use client';

import { useEffect } from 'react';
import { DuelSoundToggle } from '@/components/duel-sound-toggle';
import { duelSound } from '@/lib/duels/duel-sound';

/**
 * The same mute switch (and the same saved choice) as the duel room. Also unlocks audio on the
 * first gesture so the page's cues can play: browsers block sound until the reader interacts.
 */
export function DailySoundToggle() {
  useEffect(() => {
    const unlock = () => {
      duelSound.unlock();
      void duelSound.preload();
    };
    const events = ['pointerdown', 'keydown', 'touchstart'] as const;
    events.forEach((name) =>
      document.addEventListener(name, unlock, { once: true, passive: true }),
    );
    return () => {
      events.forEach((name) => document.removeEventListener(name, unlock));
      duelSound.stopAll();
    };
  }, []);
  return <DuelSoundToggle className="size-8!" />;
}
