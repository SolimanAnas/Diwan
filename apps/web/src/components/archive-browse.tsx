'use client';

import { orderLibraryPoets } from '@/lib/library-poet-order';

import { PoetAlphabet } from '@/components/library-poet-alphabet';
import { PoetSortNav } from './library-poet-sort';

import { getSqliteStatus } from '@workspace/archive-client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useArchiveFacets, useArchiveGate, type ArchiveFacetData } from '@/components/archive-gate';
import { MetersSection } from '@/components/library-meters';
import { PoetRowMeta } from '@/components/library-poet-meta';
import { LetterToggleIndexSection, RhymesIndexSection } from '@/components/rhymes-index-section';
import { eraDisplayName, formatCount, formatInteger, POET_FORMS } from '@/lib/format';
import { Button } from './ui/button';
import { libraryHref, type PoetSort } from '@/lib/library-params';

type ArchivePoetRow = ArchiveFacetData['poets'][number];

function PoetLine({ poet }: { poet: ArchivePoetRow }) {
  return (
    <li className="py-1">
      <Link
        prefetch={false}
        href={`/poets/${poet.slug}`}
        className="flex min-h-11 min-w-0 flex-col items-start gap-x-4 gap-y-0.5 rounded-lg px-2 py-1.5 transition-colors duration-150 hover:bg-surface hover:text-ink sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between"
      >
        <span
          data-testid="poet-row-name"
          className="block max-w-full min-w-0 font-verse text-xl font-bold wrap-break-word"
        >
          {poet.nameAr}
        </span>
        <PoetRowMeta poet={poet} />
      </Link>
    </li>
  );
}

/**
 * The library index (all poets, meters, rhymes, first letters) read from the reader's
 * local archive. Only the poet list and the small facet tables are loaded: poems and
 * verses stay in the database and are queried a page at a time.
 */
export function ArchiveBrowse({ poetSort }: { poetSort: PoetSort }) {
  const gate = useArchiveGate();
  const router = useRouter();
  const facets = useArchiveFacets(gate.state === 'ready');

  const temporary = gate.state === 'unavailable' && gate.status.temporarilyUnavailable;
  useEffect(() => {
    // The hint cookie is already cleared; ask the server for the curated index.
    if (gate.state === 'unavailable' && !temporary) router.refresh();
  }, [gate.state, router, temporary]);

  if (gate.state === 'unavailable' && temporary) {
    return (
      <div className="mt-6 space-y-3">
        <p role="status">{gate.status.unsupportedReason}</p>
        <Button variant="secondary" onClick={() => void getSqliteStatus()}>
          أعد المحاولة
        </Button>
      </div>
    );
  }

  if (!facets) {
    return (
      <p className="mt-12 text-sm text-ink-soft" aria-live="polite">
        {gate.state === 'unavailable'
          ? 'عادت المكتبة إلى النسخة الموثّقة…'
          : 'جارٍ فتح الأرشيف المحلي…'}
      </p>
    );
  }

  const byEra = new Map<string, { name: string; order: number; poets: ArchivePoetRow[] }>();
  if (poetSort === 'era') {
    for (const poet of facets.poets) {
      const key = poet.eraSlug ?? 'unknown';
      const group = byEra.get(key) ?? {
        name: poet.eraName ?? 'عصر غير محدد',
        order: poet.eraOrder ?? 999,
        poets: [],
      };
      group.poets.push(poet);
      byEra.set(key, group);
    }
  }
  const eraGroups = [...byEra.entries()].sort((a, b) => a[1].order - b[1].order);
  const flat = poetSort === 'era' ? [] : orderLibraryPoets(facets.poets, poetSort);

  return (
    <div
      className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]"
      data-testid="archive-browse"
    >
      <section id="poets" aria-labelledby="poets-heading" className="scroll-mt-20">
        <div className="space-y-3">
          <h2 id="poets-heading" className="font-verse text-2xl font-bold">
            الشعراء
          </h2>
          <PoetSortNav poetSort={poetSort} />
        </div>

        <div className="mt-6 space-y-3">
          {poetSort === 'era' ? (
            eraGroups.map(([slug, group]) => (
              <details
                key={slug}
                className="group rounded-2xl border border-line/80 bg-surface shadow-[0_6px_16px_-12px_rgb(80_55_10/0.3)] transition-colors hover:border-accent"
              >
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  <span className="inline-flex items-center gap-2.5">
                    <span aria-hidden="true" className="size-1.5 rotate-45 bg-accent" />
                    <span>{eraDisplayName(group.name)}</span>
                  </span>
                  <span className="inline-flex items-center gap-2.5 text-xs font-normal text-ink-soft tabular-nums">
                    <span>{formatCount(group.poets.length, POET_FORMS)}</span>
                    <svg
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                      className="size-4 transition-transform duration-200 group-open:rotate-180"
                    >
                      <path
                        d="M3.5 6l4.5 4.5L12.5 6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </summary>
                <div className="border-t border-line/70 px-4 pb-3">
                  {slug !== 'unknown' ? (
                    <div className="flex justify-end pt-2">
                      <Link
                        href={libraryHref({ era: slug })}
                        className="text-xs text-ink-soft underline-offset-4 hover:text-ink hover:underline"
                      >
                        تصفّح أبيات {eraDisplayName(group.name)} ←
                      </Link>
                    </div>
                  ) : null}
                  <ul className="mt-1 divide-y divide-line md:columns-2 md:gap-x-10 [&>li]:break-inside-avoid">
                    {orderLibraryPoets(group.poets, 'name').map((poet) => (
                      <PoetLine key={poet.slug} poet={poet} />
                    ))}
                  </ul>
                </div>
              </details>
            ))
          ) : (
            <div>
              <h3 className="flex items-center justify-between gap-2 text-sm font-medium text-ink-soft">
                <span>{poetSort === 'popular' ? 'الشعراء — حسب الشهرة' : 'الشعراء — أبجديًا'}</span>
                <span className="text-xs tabular-nums">{formatInteger(flat.length)}</span>
              </h3>
              {poetSort === 'popular' ? (
                <p className="mt-1 text-xs text-ink-soft">
                  اختيار تحريري للأشهر، ثم بقية الشعراء أبجديًا.
                </p>
              ) : null}
              {poetSort === 'name' ? (
                <PoetAlphabet
                  poets={flat}
                  renderPoet={(poet) => <PoetLine key={poet.slug} poet={poet} />}
                />
              ) : (
                <ul
                  data-testid="library-poet-order"
                  className={`mt-1 divide-y divide-line border-y border-line ${
                    poetSort === 'popular'
                      ? 'md:grid md:grid-cols-2 md:gap-x-10'
                      : 'md:columns-2 md:gap-x-10 [&>li]:break-inside-avoid'
                  }`}
                >
                  {flat.map((poet) => (
                    <PoetLine key={poet.slug} poet={poet} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="space-y-10">
        <MetersSection meters={facets.meters} />

        <div id="rhymes" className="scroll-mt-20">
          <RhymesIndexSection allRhymes={facets.rhymes} popularRhymes={facets.popularRhymes} />
        </div>

        <LetterToggleIndexSection
          headingId="starts-heading"
          title="أوائل الأبيات"
          toggleAriaLabel="نطاق أوائل الأبيات"
          allSubtitle="حسب حرف بداية البيت"
          popularSubtitle="الأبيات الموثّقة والمشهورة فقط"
          kind="start"
          allItems={facets.starts}
          popularItems={facets.popularStarts}
        />
      </div>
    </div>
  );
}
