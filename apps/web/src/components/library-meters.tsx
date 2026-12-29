import Link from 'next/link';
import { formatInteger } from '@/lib/format';
import { libraryHref } from '@/lib/library-params';

/** The meters index: an even two-column grid, name at the start and verse count at the end. */
export function MetersSection({
  meters,
}: {
  meters: { slug: string; nameAr: string; verseCount: number }[];
}) {
  return (
    <section id="meters" aria-labelledby="meters-heading" className="scroll-mt-20">
      <h2 id="meters-heading" className="font-verse text-2xl font-bold">
        البحور
      </h2>
      <p className="mt-1 text-sm text-ink-soft">حسب الوزن الشعري • عدد الأبيات</p>
      <ul className="mt-4 grid grid-cols-2 gap-2.5">
        {meters.map((meter) => (
          <li key={meter.slug} className="min-w-0">
            <Link
              prefetch={false}
              href={libraryHref({ meter: meter.slug })}
              className="flex min-h-11 items-center justify-between gap-2 rounded-full border border-line bg-surface px-4 transition-colors duration-150 hover:border-accent"
            >
              <span className="min-w-0 truncate text-sm font-semibold text-ink">
                {meter.nameAr}
              </span>
              <span className="shrink-0 text-xs text-ink-soft tabular-nums">
                {formatInteger(meter.verseCount)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
