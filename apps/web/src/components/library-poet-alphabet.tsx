import type { ReactNode } from 'react';
import { groupLibraryPoets } from '@/lib/library-poet-order';

/** A side index on phones, with standard links for keyboard and screen-reader users. */
export function PoetAlphabet<T extends { slug: string; nameAr: string }>({
  poets,
  renderPoet,
}: {
  poets: readonly T[];
  renderPoet: (poet: T) => ReactNode;
}) {
  const sections = groupLibraryPoets(poets);
  return (
    <div
      className="mt-3 grid grid-cols-[minmax(0,1fr)_2.75rem] items-start gap-2"
      data-testid="library-poet-order"
    >
      <div className="min-w-0 space-y-4">
        {sections.map(({ letter, index, entries }) => (
          <section
            key={letter}
            id={`poet-letter-${index}`}
            className="scroll-mt-24"
            aria-labelledby={`poet-heading-${index}`}
          >
            <h4
              id={`poet-heading-${index}`}
              className="rounded-xl bg-selected px-3 py-1 font-verse text-lg font-bold text-ink"
            >
              {letter}
            </h4>
            <ul className="divide-y divide-line md:columns-2 md:gap-x-6 [&>li]:break-inside-avoid">
              {entries.map(renderPoet)}
            </ul>
          </section>
        ))}
      </div>
      <nav
        aria-label="فهرس حروف الشعراء"
        className="sticky top-20 max-h-[calc(100svh-8rem)] overflow-y-auto rounded-xl border border-line bg-surface py-1"
      >
        {sections.map(({ letter, index }) => (
          <a
            key={letter}
            href={`#poet-letter-${index}`}
            aria-label={`انتقل إلى حرف ${letter}`}
            className="grid min-h-8 place-items-center font-verse text-base font-bold text-ink hover:bg-selected focus-visible:bg-selected"
          >
            {letter}
          </a>
        ))}
      </nav>
    </div>
  );
}
