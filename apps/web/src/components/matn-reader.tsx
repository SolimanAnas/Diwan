'use client';

import { useMemo, useState } from 'react';
import { normalizeArabic, type Matn } from '@/content/matun';
import { formatInteger } from '@/lib/format';

/** The reader for one matn: contents, search, and each verse with its explanation. */
export function MatnReader({ matn }: { matn: Matn }) {
  const [query, setQuery] = useState('');
  const [openNotes, setOpenNotes] = useState(false);
  const needle = normalizeArabic(query);

  const sections = useMemo(() => {
    if (!needle) return matn.sections;
    return matn.sections
      .map((section) => {
        const titleHit = normalizeArabic(section.title).includes(needle);
        const sharhHit = normalizeArabic(section.sharh).includes(needle);
        const verses = section.verses.filter((verse) =>
          normalizeArabic(`${verse.sadr} ${verse.ajuz} ${verse.note ?? ''}`).includes(needle),
        );
        if (titleHit || sharhHit) return { ...section, verses: section.verses };
        return { ...section, verses };
      })
      .filter(
        (section) =>
          section.verses.length > 0 ||
          normalizeArabic(section.title).includes(needle) ||
          normalizeArabic(section.sharh).includes(needle),
      );
  }, [matn.sections, needle]);

  const hasNotes = matn.sections.some((section) => section.verses.some((verse) => verse.note));

  return (
    <div>
      <div className="sticky top-14 z-10 -mx-3 border-b border-line/60 bg-paper/95 px-3 py-2 backdrop-blur sm:top-16 sm:mx-0 sm:rounded-(--radius-control) sm:border">
        <div className="flex items-center gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">ابحث في المتن</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث في أبيات المتن وشرحه…"
              className="h-10 w-full rounded-(--radius-control) border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-soft focus:border-ink-soft focus:outline-none"
            />
          </label>
          {hasNotes ? (
            <button
              type="button"
              aria-pressed={openNotes}
              onClick={() => setOpenNotes((value) => !value)}
              className={`h-10 shrink-0 cursor-pointer rounded-(--radius-control) border px-3 text-sm font-medium transition-colors ${
                openNotes
                  ? 'border-ink bg-ink text-paper'
                  : 'border-line bg-surface text-ink hover:border-ink-soft'
              }`}
            >
              {openNotes ? 'إخفاء شرح الأبيات' : 'شرح الأبيات'}
            </button>
          ) : null}
        </div>
        {needle ? (
          <p role="status" className="mt-1.5 text-xs text-ink-soft">
            {sections.length === 0
              ? 'لا نتائج.'
              : `${formatInteger(sections.reduce((total, section) => total + section.verses.length, 0))} بيت في ${formatInteger(sections.length)} باب.`}
          </p>
        ) : null}
      </div>

      {!needle ? (
        <nav
          aria-label="فهرس المتن"
          className="mt-4 rounded-(--radius-sheet) border border-line bg-surface/70 p-3"
        >
          <h2 className="mb-2 text-sm font-semibold">فهرس الأبواب</h2>
          <ol className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
            {matn.sections.map((section, index) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="flex min-h-8 items-baseline gap-2 text-ink-soft underline-offset-4 hover:text-ink hover:underline"
                >
                  <span className="w-5 shrink-0 text-xs tabular-nums text-gilt">
                    {formatInteger(index + 1)}
                  </span>
                  <span className="min-w-0">{section.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}

      <div className="mt-6 space-y-8">
        {sections.map((section) => {
          const index = matn.sections.findIndex((item) => item.id === section.id);
          return (
            <section
              key={section.id}
              id={section.id}
              aria-labelledby={`${section.id}-title`}
              className="scroll-mt-36"
            >
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-7 shrink-0 place-items-center rounded-full border border-gilt/50 text-xs font-semibold text-gilt tabular-nums"
                >
                  {formatInteger(index + 1)}
                </span>
                <h2 id={`${section.id}-title`} className="font-verse text-xl font-bold sm:text-2xl">
                  {section.title}
                </h2>
              </div>

              <div className="manuscript-frame mt-3 divide-y divide-line/50 px-3 py-1 sm:px-6">
                {section.verses.map((verse) => (
                  <article key={verse.n} className="py-3">
                    <div className="flex items-start gap-3">
                      <span
                        aria-label={`البيت ${formatInteger(verse.n)}`}
                        className="mt-1 w-6 shrink-0 text-xs tabular-nums text-ink-soft"
                      >
                        {formatInteger(verse.n)}
                      </span>
                      <p className="font-verse min-w-0 flex-1 text-center text-lg leading-loose text-ink sm:text-2xl">
                        <span className="block sm:inline">{verse.sadr}</span>
                        <span aria-hidden="true" className="mx-3 hidden text-gilt sm:inline">
                          ◆
                        </span>
                        <span className="block sm:inline">{verse.ajuz}</span>
                      </p>
                    </div>
                    {verse.note ? (
                      <details
                        key={String(openNotes)}
                        open={openNotes}
                        className="group mt-1 ms-9 text-sm"
                      >
                        <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-xs font-medium text-rubric [&::-webkit-details-marker]:hidden">
                          <svg
                            viewBox="0 0 16 16"
                            aria-hidden="true"
                            className="size-3.5 transition-transform group-open:rotate-180"
                          >
                            <path
                              d="M3.5 6l4.5 4.5L12.5 6"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.6"
                              strokeLinecap="round"
                            />
                          </svg>
                          معنى البيت
                        </summary>
                        <p className="mt-1 leading-relaxed text-ink-soft">{verse.note}</p>
                      </details>
                    ) : null}
                  </article>
                ))}
              </div>

              {section.sharh ? (
                <div className="mt-3 rounded-(--radius-sheet) border border-line bg-surface/70 p-4">
                  <h3 className="text-sm font-semibold">شرح الباب</h3>
                  <p className="mt-1.5 leading-loose text-ink-soft">{section.sharh}</p>
                  {section.points.length > 0 ? (
                    <ul className="mt-3 space-y-1.5 border-t border-line/60 pt-3 text-sm">
                      {section.points.map((point) => (
                        <li key={point} className="flex gap-2">
                          <span
                            aria-hidden="true"
                            className="mt-2 size-1.5 shrink-0 rotate-45 bg-gilt"
                          />
                          <span className="leading-relaxed">{point}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
