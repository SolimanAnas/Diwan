'use client';

import { useSyncExternalStore } from 'react';
import { duelSound } from '@/lib/duels/duel-sound';

/** Mute / unmute the duel's foley. The choice is kept on this device. */
export function DuelSoundToggle({ className = '' }: { className?: string }) {
  const muted = useSyncExternalStore(duelSound.subscribe, duelSound.isMuted, () => false);
  const label = muted ? 'تفعيل أصوات السجال' : 'كتم أصوات السجال';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={muted}
      onClick={() => {
        duelSound.unlock();
        duelSound.toggleMute();
      }}
      className={`inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-ink-soft transition-colors hover:border-ink-soft hover:text-ink ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" />
        {muted ? (
          <path d="m16 9.5 4.5 5m0-5-4.5 5" />
        ) : (
          <>
            <path d="M15.5 9a4 4 0 0 1 0 6" />
            <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
          </>
        )}
      </svg>
    </button>
  );
}
