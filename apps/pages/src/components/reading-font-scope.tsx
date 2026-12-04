'use client';

import type { CSSProperties, ReactNode } from 'react';
import { useSyncExternalStore } from 'react';
import { UiIcon } from '@/components/ui-icon';
import { formatInteger } from '@/lib/format';
import {
  clampFontScale,
  FONT_SCALE_STEP,
  MAX_FONT_SCALE,
  MIN_FONT_SCALE,
  READING_FONT_STORAGE_KEY,
} from '@/lib/reading-font';

const listeners = new Set<() => void>();

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function getSnapshot(): number {
  try {
    const raw = window.localStorage.getItem(READING_FONT_STORAGE_KEY);
    return raw !== null ? clampFontScale(Number(raw)) : 1;
  } catch {
    return 1;
  }
}

function getServerSnapshot(): number {
  return 1;
}

export function ReadingFontScope({
  baseRem = 1.65,
  children,
}: {
  baseRem?: number;
  children: ReactNode;
}) {
  const scale = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  function updateScale(next: number) {
    const clamped = clampFontScale(next);
    try {
      window.localStorage.setItem(READING_FONT_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    for (const listener of listeners) listener();
  }

  const style = {
    '--verse-size': `${(baseRem * scale).toFixed(3)}rem`,
    '--reading-font-scale': String(scale),
  } as CSSProperties;

  return (
    <div style={style} data-font-scale={scale} className="reading-font-scope">
      <div className="mt-6 flex items-center justify-end gap-2">
        <div
          role="group"
          aria-label="حجم خط القراءة"
          className="inline-flex items-center gap-1 rounded-full border border-line bg-surface/90 p-1 shadow-xs"
        >
          <button
            type="button"
            onClick={() => updateScale(scale - FONT_SCALE_STEP)}
            disabled={scale <= MIN_FONT_SCALE}
            aria-label="تصغير الخط"
            data-testid="font-decrease"
            className="grid size-8 cursor-pointer place-items-center rounded-full text-base font-bold text-ink transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40"
          >
            <UiIcon name="font-minus" size="sm" />
          </button>
          <span
            className="min-w-12 text-center text-xs font-medium text-ink-soft tabular-nums"
            data-testid="font-scale-value"
          >
            {formatInteger(Math.round(scale * 100))}٪
          </span>
          <button
            type="button"
            onClick={() => updateScale(scale + FONT_SCALE_STEP)}
            disabled={scale >= MAX_FONT_SCALE}
            aria-label="تكبير الخط"
            data-testid="font-increase"
            className="grid size-8 cursor-pointer place-items-center rounded-full text-base font-bold text-ink transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40"
          >
            <UiIcon name="font-plus" size="sm" />
          </button>
        </div>
      </div>
      {children}
    </div>
  );
}
