import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { BannerArt } from '@/components/page-hero';
import { ArchiveLibrarySummary, LazyArchivePanel } from '@/components/archive-panel';
import { ArchiveResults } from '@/components/archive-views';
import { FavoriteButton } from '@/components/favorite-button';
import { ArchiveBrowse } from '@/components/archive-browse';
import { ArchiveActiveFilters, ArchiveFilterGrid } from '@/components/archive-filters';
import { TopicLinks } from '@/components/topic-links';
import { LibraryDiscovery } from '@/components/library-discovery';
import { PoetAlphabet } from '@/components/library-poet-alphabet';
import { PoetSortNav } from '@/components/library-poet-sort';
import { FilterChips } from '@/components/library-filter-chips';
import { FilterGrid } from '@/components/library-filter-grid';
import { MetersSection } from '@/components/library-meters';
import { PoetRowMeta } from '@/components/library-poet-meta';
import { LetterToggleIndexSection, RhymesIndexSection } from '@/components/rhymes-index-section';
import { VerifiedSeal } from '@/components/trust-marks';
import { buttonClass } from '@/components/ui/button';
import { orderLibraryPoets } from '@/lib/library-poet-order';
import { VoiceSearchButton } from '@/components/voice-search-button';
import { Verse } from '@/components/verse';
import {
  eraDisplayName,
  formatCount,
  formatInteger,
  POET_FORMS,
  RESULT_FORMS,
  VERSE_FORMS,
} from '@/lib/format';
import {
  searchPoemsByName,
  searchPoets,
  type LibraryFacets,
  type NamedPoem,
  type PoetSummary,
  type VerseHit,
} from '@/lib/library';
import { cachedLibraryFacets, cachedPoets, findVerses } from '@/lib/library-cache';
import {
  hasSearch,
  libraryHref,
  parseLibraryQuery,
  type LibraryQuery,
  type PoetSort,
} from '@/lib/library-params';
import { publicMetadata } from '@/lib/seo';

export async function generateMetadata({ searchParams }: PageProps<'/library'>): Promise<Metadata> {
  const query = parseLibraryQuery(await searchParams);
  if (hasSearch(query) || query.q || query.page > 1) {
    return { title: 'نتائج البحث في مكتبة الشعر العربي', robots: { index: false, follow: true } };
  }
  return publicMetadata({
    path: '/library',
    title: 'مكتبة الشعر العربي والبحث في القصائد والأبيات',
    description:
      'ابحث عن بيت شعر بكلمة من مطلعه أو باسم الشاعر، وتصفّح دواوين الشعراء حسب العصر والبحر والقافية. اقرأ القصيدة وراجع مصدرها ونسبتها.',
  });
}

function SearchForm({
  query,
  facets,
}: {
  query: LibraryQuery;
  /** Curated facets, or null while the reader's own archive supplies the options. */
  facets: LibraryFacets | null;
}) {
  const activeFilterCount = [
    query.poet,
    query.era,
    query.meter,
    query.start,
    query.rhyme,
    query.verified,
    query.matchWords,
  ].filter(Boolean).length;

  return (
    <form action="/library" method="get" role="search" className="relative">
      <div className="flex items-center gap-2.5 pe-[min(3.5rem,64px)]">
        <label htmlFor="library-q" className="sr-only">
          ابحث في المكتبة
        </label>
        <div className="relative min-w-0 flex-1">
          <input
            id="library-q"
            name="q"
            type="search"
            defaultValue={query.q}
            placeholder="بيت، شاعر أو قصيدة"
            enterKeyHint="search"
            autoComplete="off"
            className="min-h-12 w-full rounded-full border border-line bg-surface ps-[min(2.75rem,54px)] pe-[min(2.75rem,54px)] text-base text-ink shadow-[0_2px_8px_-4px_color-mix(in_srgb,var(--color-ink)_35%,transparent)] placeholder:text-ink-soft hover:border-ink-soft focus:border-accent sm:text-lg"
          />
          <button
            type="submit"
            aria-label="ابحث"
            className="absolute start-[min(0.25rem,4px)] top-1/2 grid size-[min(2.25rem,44px)] -translate-y-1/2 place-items-center rounded-full text-ink hover:bg-selected"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="size-5 fill-none stroke-current"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" />
            </svg>
          </button>
          <VoiceSearchButton inputId="library-q" />
        </div>
      </div>

      <details className="group" open={activeFilterCount > 0 || undefined}>
        <summary
          aria-label="خيارات التصفية"
          className="absolute end-0 top-0 grid h-12 w-[min(3rem,56px)] cursor-pointer list-none place-items-center rounded-2xl border border-line bg-surface text-ink shadow-[0_2px_8px_-4px_color-mix(in_srgb,var(--color-ink)_35%,transparent)] hover:border-accent group-open:bg-selected [&::-webkit-details-marker]:hidden"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-5 fill-none stroke-current"
            strokeWidth="1.7"
            strokeLinecap="round"
          >
            <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
            <circle cx="15" cy="7" r="2" />
            <circle cx="9" cy="17" r="2" />
          </svg>
          {activeFilterCount > 0 ? (
            <span className="absolute -start-1.5 -top-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-action px-1.5 text-xs font-semibold text-on-action tabular-nums">
              {formatInteger(activeFilterCount)}
            </span>
          ) : null}
          <span className="sr-only">خيارات التصفية</span>
        </summary>

        <div className="pt-3">
          <label className="flex min-h-10 w-fit cursor-pointer items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              name="words"
              value="1"
              defaultChecked={query.matchWords}
              className="size-4 accent-rubric"
            />
            طابق الكلمات كاملة
          </label>
          <p className="text-xs text-ink-soft">
            للبحث في أول البيت اكتب <bdi dir="rtl">مصر*</bdi>، وفي آخره <bdi dir="rtl">*مصر</bdi>.
          </p>
          <button type="submit" className={buttonClass('secondary', 'mt-2')}>
            طبّق البحث
          </button>
          {facets ? (
            <FilterGrid query={query} facets={facets} />
          ) : (
            <ArchiveFilterGrid query={query} />
          )}
          <noscript>
            <button type="submit" className={buttonClass('secondary', 'mt-3')}>
              طبّق التصفية
            </button>
          </noscript>
        </div>
      </details>
    </form>
  );
}

function ResultItem({ hit, q }: { hit: VerseHit; q: string }) {
  // The verse link is stretched over the whole row (after:inset-0), so a tap
  // anywhere opens the verse; the poet and poem links sit above it (relative z-10).
  return (
    <li className="relative py-6">
      <Link
        prefetch={false}
        href={`/verses/${hit.id}`}
        className="block rounded-lg after:absolute after:inset-0 after:content-[''] focus-visible:outline-offset-8"
        aria-label={`افتح البيت: ${hit.sadr}`}
      >
        <Verse
          verseId={hit.id}
          sadr={hit.sadr}
          ajuz={hit.ajuz}
          className="verse-compact"
          poetName={hit.poetName}
          poemTitle={hit.poemTitle}
          sharePath={`/verses/${hit.id}`}
          highlight={q}
        />
      </Link>
      <p className="relative z-10 mt-3 flex w-fit flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
        <span
          className="inline-flex items-center text-gilt"
          title={hit.verified ? 'موثّق' : 'موثّق في ديوان'}
        >
          <VerifiedSeal className="size-4" />
          <span className="sr-only">{hit.verified ? 'موثّق' : 'موثّق في ديوان'}</span>
        </span>
        {hit.poetSlug ? (
          <Link
            prefetch={false}
            href={`/poets/${hit.poetSlug}`}
            className="font-medium text-ink hover:underline"
          >
            {hit.poetName}
          </Link>
        ) : (
          <span>مجهول القائل</span>
        )}
        {hit.poemTitle ? (
          <>
            <span aria-hidden="true">،</span>
            <Link
              prefetch={false}
              href={`/poems/${hit.poemSlug}`}
              className="hover:text-ink hover:underline"
            >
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
  return (
    <li className="flex items-center justify-between gap-2 py-1">
      <Link
        prefetch={false}
        href={`/poets/${poet.slug}`}
        className="block min-h-11 min-w-0 flex-1 rounded-lg px-2 py-1.5 wrap-break-word transition-colors duration-150 hover:bg-surface hover:text-ink"
      >
        <span className="min-w-0 font-verse text-xl font-bold">{poet.nameAr}</span>
        {poet.epithet ? (
          <span className="block text-sm font-medium text-ink">{poet.epithet}</span>
        ) : null}
        <PoetRowMeta poet={poet} />
      </Link>
      <FavoriteButton kind="poet" targetId={poet.id} label={poet.nameAr} variant="icon" />
    </li>
  );
}

function NamedPoemLine({ poem }: { poem: NamedPoem }) {
  return (
    <li>
      <Link
        href={`/poems/${poem.slug}`}
        className="block min-h-11 rounded-lg px-2 py-1.5 transition-colors duration-150 hover:bg-surface hover:text-ink"
      >
        <span className="font-verse text-xl font-bold">{poem.name}</span>
        <span className="block text-sm text-ink-soft">
          {poem.poetName ? `${poem.poetName}، ` : ''}
          {poem.titleAr && poem.titleAr !== poem.name ? `«${poem.titleAr}»، ` : ''}
          {formatCount(poem.verseCount, VERSE_FORMS)}
        </span>
      </Link>
    </li>
  );
}

async function Results({ query }: { query: LibraryQuery }) {
  const [result, poets, namedPoems] = await Promise.all([
    findVerses(query),
    query.position || query.matchWords ? Promise.resolve([]) : searchPoets(query.qNorm, query.era),
    query.page === 1 && !query.position && !query.matchWords
      ? searchPoemsByName(query.qNorm, query.era)
      : Promise.resolve([]),
  ]);
  const filtered = Boolean(query.era || query.meter || query.rhyme || query.start || query.poet);

  return (
    <section aria-labelledby="results-heading" className="mt-10">
      {namedPoems.length > 0 ? (
        <div className="mb-8">
          <h2 className="mb-2 text-sm font-medium text-ink-soft">قصائد</h2>
          <ul className="divide-y divide-line border-y border-line" data-testid="named-poems">
            {namedPoems.map((poem) => (
              <NamedPoemLine key={poem.slug} poem={poem} />
            ))}
          </ul>
        </div>
      ) : null}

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
        {result.total === 0
          ? 'لا نتائج'
          : result.totalCapped
            ? `أكثر من ${formatCount(result.total, RESULT_FORMS)}`
            : formatCount(result.total, RESULT_FORMS)}
      </h2>
      {result.relaxedWords ? (
        <p className="mt-2 text-sm text-ink-soft" data-testid="relaxed-words-notice">
          لم نجد العبارة كما كتبتها، فهذه أبيات تضم كلماتها كلها بأي ترتيب.
        </p>
      ) : null}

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
            <ResultItem key={hit.id} hit={hit} q={query.q} />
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

async function Browse({ facets, poetSort }: { facets: LibraryFacets; poetSort: PoetSort }) {
  const allPoets = await cachedPoets();
  const muallaqatPoets = allPoets
    .filter((p) => MUALLAQAT_ORDER.has(p.slug))
    .sort((a, b) => (MUALLAQAT_ORDER.get(a.slug) ?? 99) - (MUALLAQAT_ORDER.get(b.slug) ?? 99));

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
  const flatSorted = poetSort === 'era' ? [] : orderLibraryPoets(allPoets, poetSort);

  return (
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <section id="poets" aria-labelledby="poets-heading" className="scroll-mt-20">
        <div className="space-y-3">
          <h2 id="poets-heading" className="font-verse text-2xl font-bold">
            الشعراء
          </h2>
          <PoetSortNav poetSort={poetSort} />
        </div>

        {poetSort === 'era' && muallaqatPoets.length > 0 ? (
          <details className="group mt-4 rounded-2xl border border-line/80 bg-surface shadow-[0_6px_16px_-12px_rgb(80_55_10/0.3)] transition-colors hover:border-accent">
            <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-1 text-sm font-semibold wrap-anywhere text-ink [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-2.5">
                <span aria-hidden="true" className="size-1.5 rotate-45 bg-accent" />
                <span>شعراء المعلّقات</span>
              </span>
              <span className="inline-flex items-center gap-2.5 text-xs font-normal text-ink-soft tabular-nums">
                <span>{formatCount(muallaqatPoets.length, POET_FORMS)}</span>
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
            <ul className="divide-y divide-line border-t border-line/70 px-4 pb-2 md:columns-2 md:gap-x-10 [&>li]:break-inside-avoid">
              {muallaqatPoets.map((poet) => (
                <PoetLine key={poet.slug} poet={poet} />
              ))}
            </ul>
          </details>
        ) : null}

        <div className="mt-6 space-y-3">
          {poetSort === 'era' ? (
            [...byEra.entries()].map(([slug, group]) => (
              <details
                key={slug}
                className="group rounded-2xl border border-line/80 bg-surface shadow-[0_6px_16px_-12px_rgb(80_55_10/0.3)] transition-colors hover:border-accent"
              >
                <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-1 text-sm font-semibold wrap-anywhere text-ink [&::-webkit-details-marker]:hidden">
                  <span className="inline-flex items-center gap-2.5">
                    <span aria-hidden="true" className="size-1.5 rotate-45 bg-accent" />
                    <span>{eraDisplayName(group.name)}</span>
                  </span>
                  <span className="inline-flex items-center gap-2.5 text-xs font-normal text-ink-soft tabular-nums">
                    <span>{formatCount(group.poets.length, POET_FORMS)}</span>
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
                        تصفّح قصائد {eraDisplayName(group.name)} ←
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
                  <span aria-hidden="true" className="size-1.5 rotate-45 bg-accent" />
                  <span>
                    {poetSort === 'popular' ? 'الشعراء — حسب الشهرة' : 'سائر الشعراء — أبجديًا'}
                  </span>
                </span>
                <span className="text-xs tabular-nums">{formatInteger(flatSorted.length)}</span>
              </h3>
              {poetSort === 'popular' ? (
                <p className="mt-1 text-xs text-ink-soft">
                  اختيار تحريري للأشهر، ثم بقية الشعراء أبجديًا.
                </p>
              ) : null}
              {poetSort === 'name' ? (
                <PoetAlphabet
                  poets={flatSorted}
                  renderPoet={(poet) => <PoetLine key={poet.slug} poet={poet} />}
                />
              ) : (
                <ul
                  data-testid="library-poet-order"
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
              )}
            </div>
          )}
        </div>
      </section>

      <div className="space-y-10">
        <MetersSection meters={facets.meters} />

        <div id="rhymes" className="scroll-mt-20">
          <RhymesIndexSection allRhymes={facets.rhymes} popularRhymes={facets.popularRhymes} />
        </div>

        <LetterToggleIndexSection
          headingId="starts-heading"
          title="أوائل الأبيات"
          toggleAriaLabel="نطاق أوائل الأبيات"
          allSubtitle="حسب حرف بداية البيت"
          popularSubtitle="الأبيات الموثّقة والمشهورة فقط"
          kind="start"
          allItems={facets.starts}
          popularItems={facets.popularStarts}
        />
      </div>
    </div>
  );
}

function ActiveFilters({ query, facets }: { query: LibraryQuery; facets: LibraryFacets }) {
  return (
    <FilterChips
      query={query}
      names={{
        poet: facets.poets.find((p) => p.slug === query.poet)?.nameAr,
        era: facets.eras.find((e) => e.slug === query.era)?.nameAr,
        meter: facets.meters.find((m) => m.slug === query.meter)?.nameAr,
      }}
    />
  );
}

export default async function LibraryPage({ searchParams }: PageProps<'/library'>) {
  const query = parseLibraryQuery(await searchParams);
  const searching = hasSearch(query);
  // The cookie is only a hint that this browser holds the archive; the client
  // validates the real database and asks the server for curated results if not.
  const archiveHint = (await cookies()).get('diwan-archive')?.value === '1';
  // With a hint the options come from the local archive, so Neon is not queried for them.
  const facets = archiveHint ? null : await cachedLibraryFacets();

  return (
    <>
      <section className="library-hero relative mx-auto grid w-full max-w-[1400px]">
        {/* The whole picture is shown (never cropped); its lower edge fades into the page. */}
        <BannerArt
          src="/brand/library-banner2.webp"
          darkSrc="/brand/library-banner-dark.webp"
          width={1200}
          height={298}
          className="library-hero-art col-start-1 row-start-1 self-start"
        />
        <div className="col-start-1 row-start-1 z-10 flex w-[52%] min-w-0 flex-col justify-center pt-1 pb-1 pe-3 ps-6 sm:pe-10">
          <h1 className="font-verse text-2xl font-bold leading-tight wrap-anywhere text-[#202B3D] sm:text-5xl dark:text-[#F3E2B3]">
            المكتبة
          </h1>
          <span aria-hidden="true" className="my-0.5 flex items-center gap-1.5 sm:my-2">
            <span className="h-px flex-1 bg-[#A7803F]/70" />
            <span className="size-1.5 rotate-45 bg-[#A7803F]" />
            <span className="h-px flex-1 bg-[#A7803F]/70" />
          </span>
          <p className="text-[0.75rem] leading-snug wrap-anywhere text-[#202B3D]/90 sm:text-lg dark:text-[#E6D5A8]">
            شعر موثّق بنسبته ومرجعه، تبحث فيه وتتصفّحه.
          </p>
        </div>
      </section>

      <div className="mx-auto w-full max-w-5xl px-3 pb-8 sm:px-6">
        <div className="pt-2 pb-1">
          <SearchForm query={query} facets={facets} />
        </div>
        {!searching ? (
          <Link
            href="/matun"
            aria-label="المتون العلمية — من حفظ المتون حاز الفنون"
            className="mt-2 block overflow-hidden rounded-2xl border border-line/80 bg-[#FCF8EC] shadow-[0_6px_16px_-12px_rgb(80_55_10/0.35)] transition-colors hover:border-accent"
          >
            <Image
              src="/brand/matun-banner-v3.webp"
              alt="المتون العلمية — من حفظ المتون حاز الفنون"
              width={2400}
              height={706}
              quality={92}
              sizes="(min-width: 1024px) 1024px, 100vw"
              className="matun-banner-art block h-auto w-full"
            />
          </Link>
        ) : null}
        {!searching ? <LibraryDiscovery /> : null}
        {!searching ? <TopicLinks /> : null}
        {searching ? (
          <>
            {facets ? (
              <ActiveFilters query={query} facets={facets} />
            ) : (
              <ArchiveActiveFilters query={query} />
            )}
            {archiveHint ? <ArchiveResults query={query} /> : <Results query={query} />}
          </>
        ) : facets ? (
          <Browse facets={facets} poetSort={query.poetSort} />
        ) : (
          <ArchiveBrowse poetSort={query.poetSort} />
        )}
        <details
          id="library-archive"
          className="manuscript-frame group mt-8 [&_summary::-webkit-details-marker]:hidden"
        >
          <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-2 sm:px-6">
            <ArchiveLibrarySummary />
            <Image
              src="/brand/lib2-dl.webp"
              alt=""
              width={417}
              height={400}
              sizes="56px"
              className="h-12 w-auto shrink-0"
            />
          </summary>
          <div className="border-t border-line/70 px-4 pt-4 pb-5 sm:px-6">
            <LazyArchivePanel />
          </div>
        </details>
      </div>
    </>
  );
}
