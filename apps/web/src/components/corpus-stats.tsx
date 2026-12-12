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
  /** Static edition uses trailing slashes on links. */
  trailingSlash?: boolean;
}

/**
 * Manuscript-styled counter strip for the main screen showing the size of the
 * curated collection: الأبيات، القصائد، الشعراء.
 */
export function CorpusStats({ verses, poems, poets, trailingSlash = false }: CorpusStatsProps) {
  const suffix = trailingSlash ? '/' : '';
  const items: StatItem[] = [
    { label: 'أبيات مختارة', value: verses, href: `/library${suffix}` },
    { label: 'القصائد', value: poems, href: `/library${suffix}` },
    { label: 'الشعراء', value: poets, href: `/library${suffix}#poets` },
  ];

  return (
    <section aria-label="إحصاءات مختارات الديوان" className="mx-auto max-w-2xl">
      <ul className="manuscript-frame grid grid-cols-3 divide-x divide-line/70 overflow-hidden text-center">
        {items.map((item) => (
          <li key={item.label} className="min-w-0">
            <Link
              href={item.href}
              className="group flex flex-col items-center justify-center gap-0.5 px-2 py-2 transition-colors duration-200 hover:bg-paper/55 active:scale-[0.98] sm:px-6 sm:py-5"
            >
              <span className="font-verse text-xl font-bold leading-none text-ink tabular-nums transition-colors duration-200 group-hover:text-rubric sm:text-4xl">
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
