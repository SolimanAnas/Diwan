import { formatCount, formatHijriGregorian, POEM_FORMS } from '@/lib/format';

/** Keep short Arabic metadata together while allowing the date and count to wrap separately. */
export function PoetRowMeta({
  poet,
}: {
  poet: { deathYearAh: number | null; deathYearCe: number | null; poemCount: number };
}) {
  const years = formatHijriGregorian(poet.deathYearAh, poet.deathYearCe);
  return (
    <span
      className="flex max-w-full flex-wrap items-baseline gap-x-1 gap-y-0.5 text-sm leading-snug text-ink-soft"
      data-testid="poet-row-meta"
    >
      {years ? <span className="whitespace-nowrap">ت {years}،</span> : null}
      <span className="whitespace-nowrap">{formatCount(poet.poemCount, POEM_FORMS)}</span>
    </span>
  );
}
