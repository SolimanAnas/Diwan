'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { toggleSaveVerse } from '@/app/actions/social';
import { buttonClass } from './ui/button';

export function SaveVerseButton({
  verseId,
  initiallySaved,
}: {
  verseId: string;
  initiallySaved: boolean;
}) {
  const [saved, setSaved] = useState(initiallySaved);
  const [optimistic, setOptimistic] = useOptimistic(saved, (_current, next: boolean) => next);
  const [, startTransition] = useTransition();

  return (
    <button
      type="button"
      aria-pressed={optimistic}
      onClick={() =>
        startTransition(async () => {
          setOptimistic(!optimistic);
          const result = await toggleSaveVerse(verseId);
          if (result) setSaved(result.saved);
        })
      }
      className={buttonClass('secondary', 'min-h-11 px-4 text-sm')}
    >
      {optimistic ? 'محفوظ' : 'احفظ'}
    </button>
  );
}
