import Link from 'next/link';
import { libraryHref, type PoetSort } from '@/lib/library-params';

const OPTIONS: { value: PoetSort; label: string }[] = [
  { value: 'era', label: 'حسب العصر' },
  { value: 'name', label: 'حسب الاسم' },
  { value: 'popular', label: 'حسب الشهرة' },
];

/** The three ways to order poets, as one segmented control. Each is a plain link, so it works without scripts. */
export function PoetSortNav({ poetSort }: { poetSort: PoetSort }) {
  return (
    <nav
      aria-label="ترتيب الشعراء"
      className="grid grid-cols-3 rounded-full border border-line bg-surface p-1"
    >
      {OPTIONS.map((option) => {
        const active = poetSort === option.value;
        return (
          <Link
            key={option.value}
            href={`${libraryHref({ poetSort: option.value })}#poets`}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-10 items-center justify-center rounded-full px-2 text-sm transition-colors duration-150 ${
              active ? 'bg-action font-semibold text-on-action' : 'text-ink-soft hover:text-ink'
            }`}
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}
