'use client';

import Image from 'next/image';
import Link from 'next/link';
import { formatCount, formatInteger, POEM_FORMS, POET_FORMS, VERSE_FORMS } from '@/lib/format';
import { withBase } from '@/lib/paths';
import { useSqliteStatus } from '@/lib/sqlite/client';

interface StatItem {
  label: string;
  value: number;
  href: string;
}

interface CorpusStatsProps {
  verses: number;
  poems: number;
  poets: number;
}

/**
 * Manuscript-styled counter strip for the main screen showing the size of the
 * offline library: الأبيات، القصائد، الشعراء. When the full SQLite archive is
 * installed, it updates to the archive counts and links to /archive/.
 */
export function CorpusStats({ verses, poems, poets }: CorpusStatsProps) {
  const sqlite = useSqliteStatus();
  const counts = sqlite?.installed && sqlite.counts ? sqlite.counts : null;
  const target = counts ? '/archive/' : '/library/';

  const items: StatItem[] = [
    { label: 'الأبيات', value: counts?.verses ?? verses, href: target },
    { label: 'القصائد', value: counts?.poems ?? poems, href: target },
    {
      label: 'الشعراء',
      value: counts?.poets ?? poets,
      href: counts ? '/archive/' : '/library/#poets',
    },
  ];

  return (
    <section aria-label="إحصاءات المكتبة" className="mx-auto max-w-2xl">
      <ul className="manuscript-frame grid grid-cols-3 divide-x divide-line/70 overflow-hidden text-center">
        {items.map((item) => (
          <li key={item.label} className="min-w-0">
            <Link
              href={item.href}
              className="group flex flex-col items-center justify-center gap-1 px-2 py-4 transition-colors duration-200 hover:bg-paper/55 active:scale-[0.98] sm:px-6 sm:py-5"
            >
              <span className="font-verse text-2xl font-bold leading-none text-ink tabular-nums transition-colors duration-200 group-hover:text-rubric sm:text-4xl">
                {formatInteger(item.value)}
              </span>
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink-soft sm:text-sm">
                <span
                  aria-hidden="true"
                  className="hidden h-1 w-1 rotate-45 bg-rubric/70 transition-colors group-hover:bg-rubric sm:inline-block"
                />
                {item.label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The "اقرأ الشعر،" home door, updating its counts and destination to
 * الأرشيف الكامل once the full SQLite archive is downloaded.
 */
export function HomeLibraryDoor({ verses, poems, poets }: CorpusStatsProps) {
  const sqlite = useSqliteStatus();
  const counts = sqlite?.installed && sqlite.counts ? sqlite.counts : null;

  return (
    <Link href={counts ? '/archive/' : '/library/'} className="tagline-door group">
      <Image
        src={withBase('/brand/door-library.webp')}
        alt=""
        width={300}
        height={242}
        className="tagline-icon"
      />
      <span className="tagline-body">
        <span className="tagline-clause">اقرأ الشعر،</span>
        <span className="sr-only md:not-sr-only md:mt-3 md:block md:text-base md:font-semibold md:text-ink">
          {counts ? 'الأرشيف الكامل' : 'المكتبة'}
        </span>
        <span className="mt-0.5 block text-pretty text-sm leading-6 text-ink-soft md:mx-auto md:mt-1 md:max-w-[34ch]">
          {`${formatCount(counts?.verses ?? verses, VERSE_FORMS)} من ${formatCount(counts?.poems ?? poems, POEM_FORMS)}، و${formatCount(counts?.poets ?? poets, POET_FORMS)}، كلها بنسبتها ومرجعها.`}
        </span>
      </span>
    </Link>
  );
}

/**
 * Subtitle for /library/ that reflects the full SQLite archive counts and
 * links to /archive/ once the user has downloaded the offline database.
 */
export function LibraryHeaderSummary({ verses, poems, poets }: CorpusStatsProps) {
  const sqlite = useSqliteStatus();
  const counts = sqlite?.installed && sqlite.counts ? sqlite.counts : null;

  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
      <p className="text-ink-soft">
        {formatCount(counts?.poems ?? poems, POEM_FORMS)}،{' '}
        {formatCount(counts?.verses ?? verses, VERSE_FORMS)}، لـ
        {formatCount(counts?.poets ?? poets, POET_FORMS)}. كل قصيدة بنسبتها ومرجعها.
      </p>
      {counts ? (
        <Link
          href="/archive/"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-rubric/40 bg-rubric/10 px-4 text-sm font-medium text-rubric transition-colors hover:bg-rubric/15"
        >
          <span>تصفّح الأرشيف الكامل</span>
          <span aria-hidden="true">←</span>
        </Link>
      ) : null}
    </div>
  );
}
