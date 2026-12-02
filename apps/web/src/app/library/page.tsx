import type { Metadata } from 'next';
import Link from 'next/link';
import { FilterSelect } from '@/components/filter-select';
import { RhymesIndexSection } from '@/components/rhymes-index-section';
import { VerifiedSeal } from '@/components/trust-marks';
import { buttonClass } from '@/components/ui/button';
import { Verse } from '@/components/verse';
import {
  formatCount,
  formatHijriGregorian,
  formatInteger,
  POEM_FORMS,
  RESULT_FORMS,
  VERSE_FORMS,
} from '@/lib/format';
import {
  getLibraryFacets,
  listPoets,
  searchPoets,
  searchVerses,
  type PoetSummary,
  type VerseHit,
} from '@/lib/library';
import {
  hasSearch,
  libraryHref,
  parseLibraryQuery,
  type LibraryQuery,
  type PoetSort,
} from '@/lib/library-params';

export const metadata: Metadata = {
  title: 'المكتبة',
  description: 'ابحث في الشعر العربي الموثّق بالكلمة أو الشاعر أو البحر أو القافية.',
};

const selectClass =
  'block w-full min-h-11 rounded-(--radius-control) border border-line bg-surface/85 px-3 text-base text-ink backdrop-blur-sm transition-colors duration-150 hover:border-ink-soft';

function SearchForm({
  query,
  facets,
}: {
  query: LibraryQuery;
  facets: Awaited<ReturnType<typeof getLibraryFacets>>;
}) {
  const activeFilterCount = [
    query.poet,
    query.era,
    query.meter,
    query.start,
    query.rhyme,
    query.verified,
  ].filter(Boolean).length;

  return (
    <form action="/library" method="get" role="search" className="space-y-3">
      <div className="flex gap-2">
        <label htmlFor="library-q" className="sr-only">
          ابحث في المكتبة
        </label>
        <input
          id="library-q"
          name="q"
          type="search"
          defaultValue={query.q}
          placeholder="كلمة من بيت، أو اسم شاعر أو قصيدة"
          enterKeyHint="search"
          autoComplete="off"
          className="min-h-12 min-w-0 flex-1 rounded-(--radius-control) border border-line bg-surface px-4 text-base text-ink placeholder:text-ink-soft/70 hover:border-ink-soft sm:text-lg"
        />
        <button type="submit" className={buttonClass('primary', 'min-h-12 shrink-0 px-4 sm:px-5')}>
          ابحث
        </button>
      </div>

      <details className="group" open={activeFilterCount > 0 || undefined}>
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 rounded-(--radius-control) px-1 text-sm font-medium text-ink-soft transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
          <span className="inline-flex items-center gap-2">
            <span>خيارات التصفية</span>
            {activeFilterCount > 0 ? (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-rubric/12 px-2 py-0.5 text-xs font-semibold text-rubric tabular-nums">
                {formatInteger(activeFilterCount)}
              </span>
            ) : null}
          </span>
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
        </summary>

        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line/70 pt-3 sm:grid-cols-5">
          <label className="space-y-1 text-sm">
            <span className="text-ink-soft">الشاعر</span>
            <FilterSelect name="poet" defaultValue={query.poet ?? ''} className={selectClass}>
              <option value="">كل الشعراء</option>
              {facets.poets.map((poet) => (
                <option key={poet.slug} value={poet.slug}>
                  {poet.nameAr}
                </option>
              ))}
            </FilterSelect>
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-ink-soft">العصر</span>
            <FilterSelect name="era" defaultValue={query.era ?? ''} className={selectClass}>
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
            <FilterSelect name="meter" defaultValue={query.meter ?? ''} className={selectClass}>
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
        <noscript>
          <button type="submit" className={buttonClass('secondary', 'mt-3')}>
            طبّق التصفية
          </button>
        </noscript>
      </details>
    </form>
  );
}

function ResultItem({ hit }: { hit: VerseHit }) {
  return (
    <li className="py-6">
      <Link
        href={`/verses/${hit.id}`}
        className="block rounded-lg focus-visible:outline-offset-8"
        aria-label={`افتح البيت: ${hit.sadr}`}
      >
        <Verse
          sadr={hit.sadr}
          ajuz={hit.ajuz}
          className="verse-compact"
          poetName={hit.poetName}
          poemTitle={hit.poemTitle}
          sharePath={`/verses/${hit.id}`}
        />
      </Link>
      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
        {hit.verified ? (
          <span className="inline-flex items-center text-gilt" title="موثّق">
            <VerifiedSeal className="size-4" />
            <span className="sr-only">موثّق</span>
          </span>
        ) : null}
        {hit.poetSlug ? (
          <Link href={`/poets/${hit.poetSlug}`} className="font-medium text-ink hover:underline">
            {hit.poetName}
          </Link>
        ) : (
          <span>مجهول القائل</span>
        )}
        {hit.poemTitle ? (
          <>
            <span aria-hidden="true">،</span>
            <Link href={`/poems/${hit.poemSlug}`} className="hover:text-ink hover:underline">
              «{hit.poemTitle}»
            </Link>
          </>
        ) : null}
        {hit.meterName ? <span className="text-ink-soft">— {hit.meterName}</span> : null}
      </p>
    </li>
  );
}

function PoetLine({ poet }: { poet: PoetSummary }) {
  const years = formatHijriGregorian(poet.deathYearAh, poet.deathYearCe);
  return (
    <li>
      <Link
        href={`/poets/${poet.slug}`}
        className="flex min-h-12 items-baseline justify-between gap-4 rounded-lg px-3 -mx-3 py-2 transition-colors duration-150 hover:bg-surface hover:text-ink"
      >
        <span className="font-verse text-xl font-bold">{poet.nameAr}</span>
        <span className="shrink-0 text-sm text-ink-soft">
          {years ? `ت ${years}، ` : ''}
          {formatCount(poet.poemCount, POEM_FORMS)}
        </span>
      </Link>
    </li>
  );
}

async function Results({ query }: { query: LibraryQuery }) {
  const [result, poets] = await Promise.all([searchVerses(query), searchPoets(query.qNorm)]);
  const filtered = Boolean(query.era || query.meter || query.rhyme || query.start || query.poet);

  return (
    <section aria-labelledby="results-heading" className="mt-10">
      {poets.length > 0 && query.page === 1 ? (
        <div className="mb-8">
          <h2 className="mb-2 text-sm font-medium text-ink-soft">شعراء</h2>
          <ul className="divide-y divide-line border-y border-line">
            {poets.map((poet) => (
              <PoetLine key={poet.slug} poet={poet} />
            ))}
          </ul>
        </div>
      ) : null}

      <h2 id="results-heading" className="text-sm font-medium text-ink-soft" aria-live="polite">
        {result.total === 0 ? 'لا نتائج' : formatCount(result.total, RESULT_FORMS)}
      </h2>

      {result.hits.length === 0 ? (
        <div className="mt-6 rounded-(--radius-sheet) border border-line bg-surface p-6">
          <p>لم نجد أبياتًا تطابق بحثك في المكتبة.</p>
          <ul className="mt-3 list-inside list-disc space-y-1 text-sm text-ink-soft">
            <li>جرّب كلمة واحدة مميزة من البيت بدل البيت كاملًا.</li>
            {filtered ? (
              <li>
                <Link href={libraryHref({ q: query.q })} className="text-ink underline">
                  أزل التصفية وابحث في المكتبة كلها
                </Link>
              </li>
            ) : null}
            <li>المكتبة في بدايتها، وما لم نوثّقه بعد لا يظهر فيها.</li>
          </ul>
        </div>
      ) : (
        <ol className="divide-y divide-line">
          {result.hits.map((hit) => (
            <ResultItem key={hit.id} hit={hit} />
          ))}
        </ol>
      )}

      {query.page > 1 || result.hasMore ? (
        <nav aria-label="صفحات النتائج" className="mt-6 flex items-center justify-between gap-4">
          {query.page > 1 ? (
            <Link
              href={libraryHref({ ...query, page: query.page - 1 })}
              className={buttonClass('secondary')}
              rel="prev"
            >
              السابق
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-ink-soft">الصفحة {formatInteger(query.page)}</span>
          {result.hasMore ? (
            <Link
              href={libraryHref({ ...query, page: query.page + 1 })}
              className={buttonClass('secondary')}
              rel="next"
            >
              التالي
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </section>
  );
}

function LetterIndexSection({
  headingId,
  title,
  subtitle,
  items,
  hrefFor,
  labelFor,
}: {
  headingId: string;
  title: string;
  subtitle: string;
  items: { letter: string; verseCount: number }[];
  hrefFor: (letter: string) => string;
  labelFor: (letter: string, verseCount: number) => string;
}) {
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="font-verse text-2xl font-bold">
        {title}
      </h2>
      <p className="mt-1 text-sm text-ink-soft">{subtitle}</p>
      <ul className="mt-4 grid grid-cols-5 gap-2">
        {items.map((item) => (
          <li key={item.letter}>
            <Link
              href={hrefFor(item.letter)}
              className="flex aspect-square flex-col items-center justify-center rounded-(--radius-control) border border-line bg-surface shadow-[0_6px_18px_-14px_color-mix(in_srgb,var(--color-ink)_25%,transparent)] transition-all duration-150 hover:border-rubric hover:shadow-md motion-safe:active:scale-[0.97]"
              aria-label={labelFor(item.letter, item.verseCount)}
            >
              <span className="font-verse text-2xl leading-none text-rubric">{item.letter}</span>
              <span className="mt-1 text-xs text-ink-soft">{formatInteger(item.verseCount)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const MUALLAQAT_SLUGS = [
  'imru-al-qays',
  'tarafa-bin-al-abd',
  'zuhayr-bin-abi-sulma',
  'labid-bin-rabia',
  'amr-bin-kulthum',
  'antara-bin-shaddad',
  'al-harith-bin-hilliza',
  'al-nabigha-al-dhubyani',
  'abid-bin-al-abras',
] as const;

const MUALLAQAT_ORDER = new Map<string, number>(
  MUALLAQAT_SLUGS.map((slug, index) => [slug, index]),
);

const POET_SORT_OPTIONS: { value: PoetSort; label: string }[] = [
  { value: 'era', label: 'حسب العصر' },
  { value: 'name', label: 'حسب الاسم' },
  { value: 'popular', label: 'حسب الشهرة' },
];

function sortPoetsList(list: PoetSummary[], poetSort: PoetSort): PoetSummary[] {
  const copy = [...list];
  if (poetSort === 'name') {
    return copy.sort((a, b) => a.nameAr.localeCompare(b.nameAr, 'ar'));
  }
  if (poetSort === 'popular') {
    return copy.sort((a, b) => b.poemCount - a.poemCount || a.nameAr.localeCompare(b.nameAr, 'ar'));
  }
  return copy;
}

async function Browse({
  facets,
  poetSort,
}: {
  facets: Awaited<ReturnType<typeof getLibraryFacets>>;
  poetSort: PoetSort;
}) {
  const allPoets = await listPoets();
  const muallaqatPoets = allPoets
    .filter((p) => MUALLAQAT_ORDER.has(p.slug))
    .sort((a, b) => (MUALLAQAT_ORDER.get(a.slug) ?? 99) - (MUALLAQAT_ORDER.get(b.slug) ?? 99));
  const muallaqatOrdered =
    poetSort === 'era' ? muallaqatPoets : sortPoetsList(muallaqatPoets, poetSort);

  const restPoets = allPoets.filter((p) => !MUALLAQAT_ORDER.has(p.slug));

  const byEra = new Map<string, { name: string; poets: PoetSummary[] }>();
  if (poetSort === 'era') {
    for (const poet of restPoets) {
      const key = poet.eraSlug ?? 'unknown';
      const group = byEra.get(key) ?? { name: poet.eraName ?? 'عصر غير محدد', poets: [] };
      group.poets.push(poet);
      byEra.set(key, group);
    }
  }
  const flatSorted = poetSort === 'era' ? [] : sortPoetsList(restPoets, poetSort);

  return (
    <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_18rem]">
      <section id="poets" aria-labelledby="poets-heading" className="scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="poets-heading" className="font-verse text-2xl font-bold">
            الشعراء
          </h2>
          <nav aria-label="ترتيب الشعراء" className="flex flex-wrap items-center gap-1.5">
            {POET_SORT_OPTIONS.map((option) => {
              const active = poetSort === option.value;
              return (
                <Link
                  key={option.value}
                  href={`${libraryHref({ poetSort: option.value })}#poets`}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-medium transition-colors duration-150 sm:text-sm ${
                    active
                      ? 'border-action bg-action text-on-action'
                      : 'border-line bg-surface/80 text-ink-soft hover:border-ink-soft hover:text-ink'
                  }`}
                >
                  {option.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {muallaqatOrdered.length > 0 ? (
          <div className="manuscript-frame mt-5 p-4 sm:p-5">
            <h3 className="flex items-center justify-between gap-2 text-sm font-semibold text-ink">
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="size-1.5 rotate-45 bg-rubric" />
                <span>شعراء المعلّقات</span>
              </span>
              <span className="text-xs font-normal text-ink-soft tabular-nums">
                {formatInteger(muallaqatOrdered.length)}
              </span>
            </h3>
            <ul className="mt-2 divide-y divide-line/70 border-t border-line/70 md:columns-2 md:gap-x-10 [&>li]:break-inside-avoid">
              {muallaqatOrdered.map((poet) => (
                <PoetLine key={poet.slug} poet={poet} />
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-6 space-y-3">
          {poetSort === 'era' ? (
            [...byEra.entries()].map(([slug, group]) => (
              <details
                key={slug}
                className="group rounded-(--radius-control) border border-line/80 bg-surface/65 backdrop-blur-sm transition-colors hover:border-ink-soft/60"
              >
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  <span className="inline-flex items-center gap-2.5">
                    <span aria-hidden="true" className="size-1.5 rotate-45 bg-rubric" />
                    <span>{group.name}</span>
                  </span>
                  <span className="inline-flex items-center gap-2.5 text-xs font-normal text-ink-soft tabular-nums">
                    <span>{formatInteger(group.poets.length)} شاعرًا</span>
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
                        تصفّح قصائد {group.name} ←
                      </Link>
                    </div>
                  ) : null}
                  {/* Two columns on wide screens: a long era reads as an index, not a scroll. */}
                  <ul className="mt-1 divide-y divide-line md:columns-2 md:gap-x-10 [&>li]:break-inside-avoid">
                    {group.poets.map((poet) => (
                      <PoetLine key={poet.slug} poet={poet} />
                    ))}
                  </ul>
                </div>
              </details>
            ))
          ) : (
            <div>
              <h3 className="flex items-center justify-between gap-2 text-sm font-medium text-ink-soft">
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="size-1.5 rotate-45 bg-rubric" />
                  <span>
                    {poetSort === 'popular'
                      ? 'سائر الشعراء — الأكثر قصائد'
                      : 'سائر الشعراء — أبجديًا'}
                  </span>
                </span>
                <span className="text-xs tabular-nums">{formatInteger(flatSorted.length)}</span>
              </h3>
              <ul
                className={`mt-1 divide-y divide-line border-y border-line ${
                  poetSort === 'popular'
                    ? 'md:grid md:grid-cols-2 md:gap-x-10'
                    : 'md:columns-2 md:gap-x-10 [&>li]:break-inside-avoid'
                }`}
              >
                {flatSorted.map((poet) => (
                  <PoetLine key={poet.slug} poet={poet} />
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <div className="space-y-10">
        <section aria-labelledby="meters-heading">
          <h2 id="meters-heading" className="font-verse text-2xl font-bold">
            البحور
          </h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {facets.meters.map((meter) => (
              <li key={meter.slug}>
                <Link
                  href={libraryHref({ meter: meter.slug })}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm transition-colors duration-150 hover:border-ink-soft"
                >
                  {meter.nameAr}
                  <span className="text-ink-soft">{formatInteger(meter.verseCount)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <RhymesIndexSection allRhymes={facets.rhymes} popularRhymes={facets.popularRhymes} />

        <LetterIndexSection
          headingId="starts-heading"
          title="أوائل الأبيات"
          subtitle="حسب حرف بداية البيت"
          items={facets.starts}
          hrefFor={(letter) => libraryHref({ start: letter })}
          labelFor={(letter, verseCount) =>
            `بداية البيت بحرف ${letter}: ${formatCount(verseCount, VERSE_FORMS)}`
          }
        />
      </div>
    </div>
  );
}

function ActiveFilters({
  query,
  facets,
}: {
  query: LibraryQuery;
  facets: Awaited<ReturnType<typeof getLibraryFacets>>;
}) {
  const chips: { label: string; href: string }[] = [];
  if (query.poet) {
    const name = facets.poets.find((p) => p.slug === query.poet)?.nameAr ?? query.poet;
    chips.push({ label: `الشاعر: ${name}`, href: libraryHref({ ...query, poet: null, page: 1 }) });
  }
  if (query.era) {
    const name = facets.eras.find((e) => e.slug === query.era)?.nameAr ?? query.era;
    chips.push({ label: `العصر: ${name}`, href: libraryHref({ ...query, era: null, page: 1 }) });
  }
  if (query.meter) {
    const name = facets.meters.find((m) => m.slug === query.meter)?.nameAr ?? query.meter;
    chips.push({ label: `البحر: ${name}`, href: libraryHref({ ...query, meter: null, page: 1 }) });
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

export default async function LibraryPage({ searchParams }: PageProps<'/library'>) {
  const query = parseLibraryQuery(await searchParams);
  const facets = await getLibraryFacets();
  const searching = hasSearch(query);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-verse text-3xl font-bold sm:text-4xl">المكتبة</h1>
      <p className="mt-2 max-w-[60ch] text-ink-soft">
        شعر موثّق بنسبته ومرجعه. ابحث بالكلمة مشكولةً أو غير مشكولة، أو تصفّح بالشاعر والبحر والقافية.
      </p>
      <div className="manuscript-frame mt-8 p-4 sm:p-6">
        <SearchForm query={query} facets={facets} />
      </div>
      {searching ? (
        <>
          <ActiveFilters query={query} facets={facets} />
          <Results query={query} />
        </>
      ) : (
        <Browse facets={facets} poetSort={query.poetSort} />
      )}
    </div>
  );
}
