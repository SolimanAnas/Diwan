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
        className="@container/reader mt-3 rounded-2xl border border-line/80 bg-paper/90 p-2 lg:sticky lg:top-14 lg:z-10 lg:backdrop-blur-xl"
        data-testid="reader-toolbar"
      >
        <div
          className={
            actions
              ? 'grid gap-2 @min-[42rem]/reader:grid-cols-[minmax(0,1fr)_auto] @min-[42rem]/reader:items-start @min-[42rem]/reader:gap-3'
              : ''
          }
        >
          {actions}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 ${
              actions
                ? 'border-t border-line/60 pt-2 @min-[42rem]/reader:border-0 @min-[42rem]/reader:pt-0'
                : ''
            }`}
          >
            <span
              className={`ps-1 text-xs text-ink-soft ${actions ? '@min-[42rem]/reader:sr-only' : ''}`}
            >
              حجم الخط
            </span>
            <div
              role="group"
              aria-label="حجم خط القراءة"
              className="inline-flex items-center rounded-full border border-line bg-surface"
            >
              <button
                type="button"
                onClick={() => updateScale(scale - FONT_SCALE_STEP)}
                disabled={scale <= MIN_FONT_SCALE}
                aria-label="تصغير الخط"
                data-testid="font-decrease"
                className="grid size-11 cursor-pointer place-items-center rounded-full font-verse text-ink transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span aria-hidden="true" className="text-base leading-none">
                  أ<span className="text-sm">−</span>
                </span>
              </button>
              <span
                className="min-w-9 text-center text-xs font-medium text-ink-soft tabular-nums"
                data-testid="font-scale-value"
              >
                <bdi dir="ltr">{formatInteger(Math.round(scale * 100))}٪</bdi>
              </span>
              <button
                type="button"
                onClick={() => updateScale(scale + FONT_SCALE_STEP)}
                disabled={scale >= MAX_FONT_SCALE}
                aria-label="تكبير الخط"
                data-testid="font-increase"
                className="grid size-11 cursor-pointer place-items-center rounded-full font-verse text-ink transition-colors hover:bg-paper disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span aria-hidden="true" className="text-xl leading-none">
                  أ<span className="text-sm">+</span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}
