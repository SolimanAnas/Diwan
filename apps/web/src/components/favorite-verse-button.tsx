'use client';

import { useMyLibrary } from './my-library-provider';
import { duelSound } from '@/lib/duels/duel-sound';
import { UiIcon } from './ui-icon';

/** Adds or removes one verse from the reader's favourites; sized to sit in a toolbar row. */
export function FavoriteVerseButton({ verseId }: { verseId: string }) {
  const { ready, isVerseSaved, toggleVerse } = useMyLibrary();
  const saved = isVerseSaved(verseId);
  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() => {
        duelSound.unlock();
        if (!saved && ready) duelSound.play('verseVerified');
        void toggleVerse(verseId);
      }}
      className={`inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-(--radius-control) border bg-surface px-2 text-sm font-medium transition-colors ${
        saved ? 'border-rubric text-rubric' : 'border-line text-ink hover:border-ink-soft'
      }`}
    >
      <UiIcon name={saved ? 'heart-filled' : 'heart-outline'} size="xs" />
      مفضلة
    </button>
  );
}
