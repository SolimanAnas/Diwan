'use client';

import type { CSSProperties, ReactNode } from 'react';
import { useSyncExternalStore } from 'react';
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
  actions,
  children,
}: {
  baseRem?: number;
  /** Buttons shown on the toolbar row beside the font-size stepper. */
  actions?: ReactNode;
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
      <div
        className="majlis-tabs sticky top-14 z-10 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line/80 bg-paper/90 px-3 py-2 backdrop-blur-xl"
        data-testid="reader-toolbar"
      >
        {actions}
        <div
          role="group"
          aria-label="حجم خط القراءة"
          className="ms-auto inline-flex items-center rounded-full border border-line bg-surface"
        >
          <button
            type="button"
            onClick={() => updateScale(scale - FONT_SCALE_STEP)}
            disabled={scale <= MIN_FONT_SCALE}
            aria-label="تصغير الخط"
            data-testid="font-decrease"
            className="grid size-9 cursor-pointer place-items-center rounded-full font-verse text-ink transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span aria-hidden="true" className="text-base leading-none">
              أ<span className="text-sm">−</span>
            </span>
          </button>
          <span
            className="min-w-10 text-center text-xs font-medium text-ink-soft tabular-nums"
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
            className="grid size-9 cursor-pointer place-items-center rounded-full font-verse text-ink transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span aria-hidden="true" className="text-xl leading-none">
              أ<span className="text-sm">+</span>
            </span>
          </button>
        </div>
      </div>
      {children}
    </div>
  );
}
