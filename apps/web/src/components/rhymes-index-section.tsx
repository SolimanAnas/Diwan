'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatCount, formatInteger, VERSE_FORMS } from '@/lib/format';
import { libraryHref } from '@/lib/library-params';

interface RhymeItem {
  letter: string;
  verseCount: number;
}

export function RhymesIndexSection({
  allRhymes,
  popularRhymes,
}: {
  allRhymes: RhymeItem[];
  popularRhymes: RhymeItem[];
}) {
  const [mode, setMode] = useState<'all' | 'popular'>('all');
  const items = mode === 'popular' ? popularRhymes : allRhymes;

  return (
    <section aria-labelledby="rhymes-heading">
      <div className="flex items-center justify-between gap-2">
        <h2 id="rhymes-heading" className="font-verse text-2xl font-bold">
          القوافي
        </h2>

        <div
          role="group"
          aria-label="نطاق القوافي"
          className="relative grid shrink-0 grid-cols-2 rounded-full border border-line bg-paper/80 p-1 backdrop-blur-sm"
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-1 start-1 w-[calc(50%-0.25rem)] rounded-full bg-action shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              mode === 'popular' ? 'motion-safe:-translate-x-full' : 'translate-x-0'
            }`}
          />
          <button
            type="button"
            onClick={() => setMode('all')}
            aria-pressed={mode === 'all'}
            className={`relative z-10 min-h-8 cursor-pointer whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors duration-200 ${
              mode === 'all' ? 'text-on-action' : 'text-ink-soft hover:text-ink'
            }`}
          >
            الكل
          </button>
          <button
            type="button"
            onClick={() => setMode('popular')}
            aria-pressed={mode === 'popular'}
            className={`relative z-10 min-h-8 cursor-pointer whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors duration-200 ${
              mode === 'popular' ? 'text-on-action' : 'text-ink-soft hover:text-ink'
            }`}
          >
            الأكثر شهرة
          </button>
        </div>
      </div>

      <p className="mt-1 text-sm text-ink-soft">
        {mode === 'popular' ? 'الأبيات الموثّقة والمشهورة فقط' : 'حسب حرف نهاية البيت'}
      </p>

      <ul
        key={mode}
        className="mt-4 grid grid-cols-5 gap-2 motion-safe:animate-[verse-in_280ms_cubic-bezier(0.22,1,0.36,1)_both]"
      >
        {items.map((item) => (
          <li key={item.letter}>
            <Link
              href={libraryHref({ rhyme: item.letter, verified: mode === 'popular' })}
              className="flex aspect-square flex-col items-center justify-center rounded-(--radius-control) border border-line bg-surface shadow-[0_6px_18px_-14px_color-mix(in_srgb,var(--color-ink)_25%,transparent)] transition-all duration-150 hover:border-rubric hover:shadow-md motion-safe:active:scale-[0.97]"
              aria-label={`قافية ${item.letter}: ${formatCount(item.verseCount, VERSE_FORMS)}`}
            >
              <span className="font-verse text-2xl leading-none text-rubric">{item.letter}</span>
              <span className="mt-1 text-xs text-ink-soft tabular-nums">
                {formatInteger(item.verseCount)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
