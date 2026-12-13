'use client';

import { useState } from 'react';
import { useMyLibrary } from './my-library-provider';
import { UiIcon } from './ui-icon';

export function FavoriteButton({
  kind,
  targetId,
  label,
  variant = 'pill',
  compact = false,
  className = '',
}: {
  kind: 'poet' | 'poem';
  targetId: string;
  label?: string;
  variant?: 'pill' | 'icon';
  /** Short labels («حفظ» / «محفوظة») for tight toolbars. */
  compact?: boolean;
  className?: string;
}) {
  const { isPoetSaved, isPoemSaved, togglePoet, togglePoem } = useMyLibrary();
  const [busy, setBusy] = useState(false);

  const saved = kind === 'poet' ? isPoetSaved(targetId) : isPoemSaved(targetId);
  const actionLabel = saved
    ? label
      ? `إزالة ${label} من محفوظاتي`
      : 'إزالة من محفوظاتي'
    : label
      ? `حفظ ${label} في محفوظاتي`
      : 'حفظ في محفوظاتي';

  async function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (busy) return;
    setBusy(true);
    try {
      if (kind === 'poet') {
        await togglePoet(targetId);
      } else {
        await togglePoem(targetId);
      }
    } finally {
      setBusy(false);
    }
  }

  const icon = <UiIcon name={saved ? 'heart-filled' : 'heart-outline'} size="sm" />;

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        aria-pressed={saved}
        aria-label={actionLabel}
        title={actionLabel}
        data-testid={`favorite-${kind}-${targetId}`}
        className={`grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border transition-colors ${
          saved
            ? 'border-rubric/60 bg-rubric/10 text-rubric'
            : 'border-line bg-surface text-ink-soft hover:border-ink-soft hover:text-ink'
        } ${className}`}
      >
        {icon}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      aria-pressed={saved}
      aria-label={actionLabel}
      data-testid={`favorite-${kind}`}
      className={`inline-flex cursor-pointer items-center gap-2 rounded-full border text-sm font-medium transition-colors ${
        compact ? 'min-h-11 min-w-0 w-full justify-center px-2 text-center' : 'min-h-11 px-4'
      } ${
        saved
          ? 'border-rubric/60 bg-rubric/10 text-rubric'
          : 'border-line bg-surface text-ink hover:border-ink-soft'
      } ${className}`}
    >
      {icon}
      <span className={compact ? 'wrap-anywhere' : undefined}>
        {compact ? (saved ? 'محفوظة' : 'حفظ') : saved ? 'في محفوظاتي' : 'أضف إلى محفوظاتي'}
      </span>
    </button>
  );
}
