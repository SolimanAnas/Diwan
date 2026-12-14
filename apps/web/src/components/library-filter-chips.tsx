import Link from 'next/link';
import { libraryHref, type LibraryQuery } from '@/lib/library-params';

/** Display names for the slugs in the active filters; a slug is shown when its name is unknown. */
export interface FilterNames {
  poet?: string;
  era?: string;
  meter?: string;
}

/** Removable chips for the active filters, plus a link that clears the whole search. */
export function FilterChips({ query, names }: { query: LibraryQuery; names: FilterNames }) {
  const chips: { label: string; href: string }[] = [];
  if (query.poet) {
    chips.push({
      label: `الشاعر: ${names.poet ?? query.poet}`,
      href: libraryHref({ ...query, poet: null, page: 1 }),
    });
  }
  if (query.era) {
    chips.push({
      label: `العصر: ${names.era ?? query.era}`,
      href: libraryHref({ ...query, era: null, page: 1 }),
    });
  }
  if (query.meter) {
    chips.push({
      label: `البحر: ${names.meter ?? query.meter}`,
      href: libraryHref({ ...query, meter: null, page: 1 }),
    });
  }
  if (query.start) {
    chips.push({
      label: `بداية البيت: ${query.start}`,
      href: libraryHref({ ...query, start: null, page: 1 }),
    });
  }
  if (query.rhyme) {
    chips.push({
      label: `القافية: ${query.rhyme}`,
      href: libraryHref({ ...query, rhyme: null, page: 1 }),
    });
  }
  if (query.matchWords) {
    chips.push({
      label: 'طابق الكلمات كاملة',
      href: libraryHref({ ...query, matchWords: false, page: 1 }),
    });
  }
  if (query.verified) {
    chips.push({
      label: 'الأبيات الموثّقة فقط',
      href: libraryHref({ ...query, verified: false, page: 1 }),
    });
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <Link
          key={chip.label}
          href={chip.href}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-sm text-ink transition-colors duration-150 hover:border-rubric"
          aria-label={`أزل تصفية ${chip.label}`}
        >
          <span>{chip.label}</span>
          <span aria-hidden="true" className="text-ink-soft">
            ×
          </span>
        </Link>
      ))}
      <Link
        href="/library"
        className="inline-flex min-h-9 items-center px-2 text-sm text-ink-soft underline underline-offset-4 transition-colors hover:text-ink"
      >
        امسح البحث والتصفية
      </Link>
    </div>
  );
}
