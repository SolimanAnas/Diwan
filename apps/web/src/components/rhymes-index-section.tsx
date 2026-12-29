'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatCount, formatInteger, VERSE_FORMS } from '@/lib/format';
import { libraryHref } from '@/lib/library-params';

interface LetterItem {
  letter: string;
  verseCount: number;
}

export function LetterToggleIndexSection({
  headingId,
  title,
  toggleAriaLabel,
  allSubtitle,
  popularSubtitle,
  kind,
  allItems,
  popularItems,
  showPopularToggle = true,
}: {
  headingId: string;
  title: string;
  toggleAriaLabel: string;
  allSubtitle: string;
  popularSubtitle: string;
  kind: 'rhyme' | 'start';
  allItems: LetterItem[];
  popularItems: LetterItem[];
  /** Off for the rhymes list until the curated corpus is large enough to rank them. */
  showPopularToggle?: boolean;
}) {
  const [mode, setMode] = useState<'all' | 'popular'>('all');
  const items = mode === 'popular' ? popularItems : allItems;

  return (
    <section aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} className="font-verse text-2xl font-bold">
          {title}
        </h2>

        {showPopularToggle ? (
          <div
            role="group"
            aria-label={toggleAriaLabel}
            className="relative grid max-w-full grid-cols-2 rounded-full border border-line bg-paper/80 p-1 backdrop-blur-sm"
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
              className={`relative z-10 min-h-8 cursor-pointer rounded-full px-3 text-xs wrap-anywhere font-medium transition-colors duration-200 ${
                mode === 'all' ? 'text-on-action' : 'text-ink-soft hover:text-ink'
              }`}
            >
              الكل
            </button>
            <button
              type="button"
              onClick={() => setMode('popular')}
              aria-pressed={mode === 'popular'}
              className={`relative z-10 min-h-8 cursor-pointer rounded-full px-3 text-xs wrap-anywhere font-medium transition-colors duration-200 ${
                mode === 'popular' ? 'text-on-action' : 'text-ink-soft hover:text-ink'
              }`}
            >
              الأكثر شهرة
            </button>
          </div>
        ) : null}
      </div>

      <p className="mt-1 text-sm text-ink-soft">
        {mode === 'popular' ? popularSubtitle : allSubtitle}
      </p>

      <ul
        key={mode}
        className="mt-4 grid grid-cols-5 gap-2 motion-safe:animate-[verse-in_280ms_cubic-bezier(0.22,1,0.36,1)_both]"
      >
        {items.map((item) => {
          const href =
            kind === 'rhyme'
              ? libraryHref({ rhyme: item.letter, verified: mode === 'popular' })
              : libraryHref({ start: item.letter, verified: mode === 'popular' });
          const ariaLabel =
            kind === 'rhyme'
              ? `قافية ${item.letter}: ${formatCount(item.verseCount, VERSE_FORMS)}`
              : `بداية البيت بحرف ${item.letter}: ${formatCount(item.verseCount, VERSE_FORMS)}`;

          return (
            <li key={item.letter}>
              <Link
                prefetch={false}
                href={href}
                className="flex aspect-square flex-col items-center justify-center rounded-(--radius-control) border border-line bg-surface shadow-[0_6px_18px_-14px_color-mix(in_srgb,var(--color-ink)_25%,transparent)] transition-all duration-150 hover:border-rubric hover:shadow-md motion-safe:active:scale-[0.97]"
                aria-label={ariaLabel}
              >
                <span className="font-verse text-2xl leading-none text-rubric">{item.letter}</span>
                <span className="mt-1 text-xs text-ink-soft tabular-nums">
                  {formatInteger(item.verseCount)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function RhymesIndexSection({
  allRhymes,
  popularRhymes,
}: {
  allRhymes: LetterItem[];
  popularRhymes: LetterItem[];
}) {
  return (
    <LetterToggleIndexSection
      headingId="rhymes-heading"
      title="القوافي"
      toggleAriaLabel="نطاق القوافي"
      allSubtitle="حسب حرف الروي (نهاية البيت)"
      popularSubtitle="الأبيات الموثّقة والمشهورة فقط"
      kind="rhyme"
      allItems={allRhymes}
      popularItems={popularRhymes}
    />
  );
}
