'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** Smallest size a verse shrinks to before a hemistich is allowed to wrap. */
const MIN_VERSE_PX = 15;

/**
 * Size the verses in `box` so that every hemistich sits on one line: as large as
 * the design allows, smaller only when a hemistich would otherwise wrap. One size
 * for the whole post, so the verses of a poem stay even. Below the minimum, the
 * hemistichs wrap into balanced lines instead of shrinking further.
 */
function fitVerses(box: HTMLElement) {
  const verses = [...box.querySelectorAll<HTMLElement>('.verse')];
  if (verses.length === 0) return;
  box.dataset.fit = 'measure';
  for (const verse of verses) verse.style.removeProperty('font-size');
  const base = parseFloat(getComputedStyle(verses[0]!).fontSize);
  let scale = 1;
  for (const verse of verses) {
    const room = verse.clientWidth;
    for (const half of verse.querySelectorAll<HTMLElement>('.verse-hemistich')) {
      if (half.scrollWidth > room) scale = Math.min(scale, room / half.scrollWidth);
    }
  }
  let size = scale < 1 ? Math.floor(base * scale * 0.97) : base;
  box.dataset.fit = 'line';
  if (size < MIN_VERSE_PX) {
    size = MIN_VERSE_PX;
    box.dataset.fit = 'wrap';
  }
  if (size !== base) for (const verse of verses) verse.style.fontSize = `${size}px`;
}

/**
 * Verse in a post: the most prominent thing on the card, centred on a parchment
 * surface. Each hemistich keeps to one line (the type shrinks to fit when it must),
 * and the side ornaments only appear where there is room for them.
 */
export function PostVerse({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    let width = -1;
    const refit = () => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      fitVerses(element);
    };
    refit();
    const observer = new ResizeObserver(refit);
    observer.observe(element);
    // The verse font may arrive after the first measure, and it changes the widths.
    void document.fonts?.ready.then(() => {
      width = -1;
      refit();
    });
    return () => observer.disconnect();
  }, []);

  const flourish =
    'hidden h-9 w-auto shrink-0 select-none opacity-40 saturate-[0.35] sm:block sm:h-10';
  return (
    <div className="post-verse flex items-center justify-center gap-3 rounded-2xl border border-line/60 bg-paper/75 px-3.5 py-3 sm:px-5 sm:py-3.5">
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny fixed ornament */}
      <img
        src="/brand/verse-ornament.webp"
        alt=""
        aria-hidden="true"
        className={`${flourish} -scale-x-100`}
      />
      <div ref={box} className="verse-post-box min-w-0 flex-1">
        {children}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny fixed ornament */}
      <img src="/brand/verse-ornament.webp" alt="" aria-hidden="true" className={flourish} />
    </div>
  );
}
