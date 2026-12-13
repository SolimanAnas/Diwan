'use client';

import type { CSSProperties, ReactNode } from 'react';
import { useEffect, useRef, useSyncExternalStore } from 'react';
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
  /** Poem actions, shown beside a font-size disclosure in one row. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const scale = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const sizeMenu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!actions) return;

    function dismissOutside(event: PointerEvent) {
      const menu = sizeMenu.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) {
        menu.open = false;
      }
    }

    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, [actions]);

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

  const stepper = (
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
        aria-live="polite"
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
  );

  return (
    <div style={style} data-font-scale={scale} className="reading-font-scope">
      <div
        className="relative isolate z-10 mt-3 rounded-2xl border border-line/80 bg-paper/90 p-1.5 lg:sticky lg:top-14 lg:backdrop-blur-xl"
        data-testid="reader-toolbar"
      >
        {actions ? (
          <div className="grid grid-cols-[minmax(0,1fr)_3rem] items-start gap-1 sm:grid-cols-[minmax(0,1fr)_5rem]">
            {actions}
            <details
              ref={sizeMenu}
              className="group/reading-size"
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !event.currentTarget.open) return;
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary')?.focus();
                event.stopPropagation();
              }}
            >
              <summary
                aria-label="حجم الخط"
                data-testid="font-size-toggle"
                className="flex min-h-12 cursor-pointer list-none flex-col items-center justify-center gap-0.5 rounded-xl border border-line bg-surface px-0.5 py-1 text-[0.6875rem] leading-tight font-medium text-ink hover:border-ink-soft group-open/reading-size:border-rubric/60 group-open/reading-size:bg-rubric/10 sm:text-xs [&::-webkit-details-marker]:hidden"
              >
                <span aria-hidden="true" className="font-verse text-lg leading-none text-rubric">
                  أ<span className="text-xs">أ</span>
                </span>
                الخط
              </summary>
              <div className="absolute end-1.5 top-full z-20 mt-1 flex max-w-[calc(100%-0.75rem)] flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface p-2 shadow-lg">
                <span className="ps-1 text-xs text-ink-soft">حجم الخط</span>
                {stepper}
              </div>
            </details>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="ps-1 text-xs text-ink-soft">حجم الخط</span>
            {stepper}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
