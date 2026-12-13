'use client';

import { useArchiveFacets, useArchiveGate } from '@/components/archive-gate';
import { FilterChips } from '@/components/library-filter-chips';
import { FilterGrid } from '@/components/library-filter-grid';
import type { LibraryQuery } from '@/lib/library-params';

/** The filter row filled from the local archive (all poets, eras, meters, rhymes). */
export function ArchiveFilterGrid({ query }: { query: LibraryQuery }) {
  const gate = useArchiveGate();
  const facets = useArchiveFacets(gate.state === 'ready');
  if (!facets) {
    return (
      <p className="mt-3 border-t border-line/70 pt-3 text-sm text-ink-soft" aria-live="polite">
        {gate.state === 'unavailable'
          ? gate.status.temporarilyUnavailable
            ? 'خيارات الأرشيف غير متاحة مؤقتًا.'
            : 'عادت المكتبة إلى النسخة الموثّقة…'
          : 'جارٍ تحضير خيارات الأرشيف…'}
      </p>
    );
  }
  return <FilterGrid query={query} facets={facets} />;
}

/** Active-filter chips named from the local archive. */
export function ArchiveActiveFilters({ query }: { query: LibraryQuery }) {
  const gate = useArchiveGate();
  const facets = useArchiveFacets(gate.state === 'ready');
  return (
    <FilterChips
      query={query}
      names={{
        poet: facets?.poets.find((poet) => poet.slug === query.poet)?.nameAr,
        era: facets?.eras.find((era) => era.slug === query.era)?.nameAr,
        meter: facets?.meters.find((meter) => meter.slug === query.meter)?.nameAr,
      }}
    />
  );
}
