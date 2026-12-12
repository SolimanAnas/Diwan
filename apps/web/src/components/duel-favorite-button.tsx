'use client';

import { useState } from 'react';
import {
  duelFavoriteKey,
  toggleDuelFavorite,
  useDuelFavorites,
  type DuelFavorite,
} from '@/lib/duels/duel-favorites';
import { UiIcon } from './ui-icon';

export function DuelFavoriteButton({ verse }: { verse: DuelFavorite }) {
  const favorites = useDuelFavorites();
  const [message, setMessage] = useState('');
  const key = duelFavoriteKey(verse);
  const saved = favorites.some((item) => duelFavoriteKey(item) === key);
  return (
    <>
      <button
        type="button"
        aria-label="حفظ البيت في أبيات السجال"
        aria-pressed={saved}
        title={saved ? 'إزالة من أبيات السجال' : 'حفظ في أبيات السجال'}
        onClick={() =>
          setMessage(
            toggleDuelFavorite(verse)
              ? saved
                ? 'أُزيل البيت من أبيات السجال.'
                : 'حُفظ البيت في أبيات السجال.'
              : 'تعذّر تعديل محفوظات السجال على هذا الجهاز.',
          )
        }
        className={`inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 ${saved ? 'text-rubric' : 'text-ink-soft'}`}
      >
        <UiIcon name={saved ? 'heart-filled' : 'heart-outline'} size="sm" />
      </button>
      <span
        role="status"
        className={message.startsWith('تعذّر') ? 'basis-full text-xs text-danger' : 'sr-only'}
      >
        {message}
      </span>
    </>
  );
}
