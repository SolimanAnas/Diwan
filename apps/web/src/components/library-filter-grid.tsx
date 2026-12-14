'use client';

import { FilterSelect } from '@/components/filter-select';
import {
  filterLibraryPoets,
  groupLibraryPoets,
  type PoetFilterOption,
} from '@/lib/library-poet-order';
import type { LibraryQuery } from '@/lib/library-params';

/** The option lists the filter row needs; both the curated and the archive facets provide them. */
export interface FilterFacets {
  eras: { slug: string; nameAr: string }[];
  meters: { slug: string; nameAr: string }[];
  rhymes: { letter: string }[];
  starts: { letter: string }[];
  poets: PoetFilterOption[];
}

const selectClass =
  'block w-full min-h-11 rounded-(--radius-control) border border-line bg-surface/85 px-3 text-base text-ink backdrop-blur-sm transition-colors duration-150 hover:border-ink-soft';

/** The filter selects of the library search form (poet, era, meter, start, rhyme, verified). */
export function FilterGrid({ query, facets }: { query: LibraryQuery; facets: FilterFacets }) {
  const matching = filterLibraryPoets(facets.poets, query.era, query.meter);
  // A shared link may name a poet outside its era or meter: keep it selectable and say so.
  const unmatchedPoet =
    query.poet && !matching.some((poet) => poet.slug === query.poet) ? query.poet : null;
  const groups = groupLibraryPoets(
    filterLibraryPoets(facets.poets, query.era, query.meter, unmatchedPoet),
  );
  function clearIncompatiblePoet(select: HTMLSelectElement) {
    const form = select.form;
    const poet = form?.elements.namedItem('poet');
    const era = form?.elements.namedItem('era');
    const meter = form?.elements.namedItem('meter');
    if (
      !(poet instanceof HTMLSelectElement) ||
      !(era instanceof HTMLSelectElement) ||
      !(meter instanceof HTMLSelectElement)
    )
      return;
    const allowed = filterLibraryPoets(facets.poets, era.value || null, meter.value || null);
    if (poet.value && !allowed.some((option) => option.slug === poet.value)) poet.value = '';
  }
  return (
    <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line/70 pt-3 sm:grid-cols-5">
      <label className="space-y-1 text-sm">
        <span className="text-ink-soft">الشاعر</span>
        <FilterSelect
          name="poet"
          defaultValue={query.poet ?? ''}
          key={`${query.era}/${query.meter}/${query.poet}`}
          className={selectClass}
        >
          <option value="">كل الشعراء</option>
          {groups.map(({ letter, entries }) => (
            <optgroup key={letter} label={letter}>
              {entries.map((poet) => (
                <option key={poet.slug} value={poet.slug}>
                  {poet.slug === unmatchedPoet
                    ? `${poet.nameAr} (لا يطابق العصر أو البحر)`
                    : poet.nameAr}
                </option>
              ))}
            </optgroup>
          ))}
        </FilterSelect>
      </label>
      <label className="space-y-1 text-sm">
        <span className="text-ink-soft">العصر</span>
        <FilterSelect
          name="era"
          onChange={(event) => clearIncompatiblePoet(event.currentTarget)}
          defaultValue={query.era ?? ''}
          className={selectClass}
        >
          <option value="">كل العصور</option>
          {facets.eras.map((era) => (
            <option key={era.slug} value={era.slug}>
              {era.nameAr}
            </option>
          ))}
        </FilterSelect>
      </label>
      <label className="space-y-1 text-sm">
        <span className="text-ink-soft">البحر</span>
        <FilterSelect
          name="meter"
          onChange={(event) => clearIncompatiblePoet(event.currentTarget)}
          defaultValue={query.meter ?? ''}
          className={selectClass}
        >
          <option value="">كل البحور</option>
          {facets.meters.map((meter) => (
            <option key={meter.slug} value={meter.slug}>
              {meter.nameAr}
            </option>
          ))}
        </FilterSelect>
      </label>
      <label className="space-y-1 text-sm">
        <span className="text-ink-soft">بداية البيت</span>
        <FilterSelect name="start" defaultValue={query.start ?? ''} className={selectClass}>
          <option value="">كل الحروف</option>
          {facets.starts.map((item) => (
            <option key={item.letter} value={item.letter}>
              {item.letter}
            </option>
          ))}
        </FilterSelect>
      </label>
      <label className="col-span-2 space-y-1 text-sm sm:col-span-1">
        <span className="text-ink-soft">القافية</span>
        <FilterSelect name="rhyme" defaultValue={query.rhyme ?? ''} className={selectClass}>
          <option value="">كل القوافي</option>
          {facets.rhymes.map((rhyme) => (
            <option key={rhyme.letter} value={rhyme.letter}>
              {rhyme.letter}
            </option>
          ))}
        </FilterSelect>
      </label>
      <label className="col-span-2 flex min-h-10 cursor-pointer items-center gap-2 text-sm text-ink-soft sm:col-span-5">
        <input
          type="checkbox"
          name="verified"
          value="1"
          defaultChecked={query.verified}
          className="size-4 accent-rubric"
        />
        <span>الأبيات الموثّقة والمشهورة فقط</span>
      </label>
    </div>
  );
}
