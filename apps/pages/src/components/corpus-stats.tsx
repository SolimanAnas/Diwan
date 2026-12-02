import Link from 'next/link';
import { formatInteger } from '@/lib/format';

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
 * offline library: الأبيات، القصائد، الشعراء.
 */
export function CorpusStats({ verses, poems, poets }: CorpusStatsProps) {
  const items: StatItem[] = [
    { label: 'الأبيات', value: verses, href: '/library/' },
    { label: 'القصائد', value: poems, href: '/library/' },
    { label: 'الشعراء', value: poets, href: '/library/#poets' },
  ];

  return (
    <section aria-label="إحصاءات المكتبة" className="mx-auto max-w-2xl">
      <dl className="manuscript-frame grid grid-cols-3 divide-x divide-x-reverse divide-line/70 overflow-hidden text-center">
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
            <Link
              href={item.href}
              className="group flex flex-col items-center justify-center gap-1 px-2 py-4 transition-colors duration-200 hover:bg-paper/55 active:scale-[0.98] sm:px-6 sm:py-5"
            >
              <dd className="font-verse text-2xl font-bold leading-none text-ink tabular-nums transition-colors duration-200 group-hover:text-rubric sm:text-4xl">
                {formatInteger(item.value)}
              </dd>
              <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-soft sm:text-sm">
                <span
                  aria-hidden="true"
                  className="hidden h-1 w-1 rotate-45 bg-rubric/70 transition-colors group-hover:bg-rubric sm:inline-block"
                />
                {item.label}
              </dt>
            </Link>
          </div>
        ))}
      </dl>
    </section>
  );
}
