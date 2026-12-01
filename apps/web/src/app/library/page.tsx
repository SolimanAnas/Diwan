import type { Metadata } from 'next';
import Link from 'next/link';
import { FilterSelect } from '@/components/filter-select';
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
import { hasSearch, libraryHref, parseLibraryQuery, type LibraryQuery } from '@/lib/library-params';

export const metadata: Metadata = {
  title: 'المكتبة',
  description: 'ابحث في الشعر العربي الموثّق بالكلمة أو الشاعر أو البحر أو الرويّ.',
};

const selectClass =
  'block w-full min-h-11 rounded-(--radius-control) border border-line bg-surface px-3 text-base text-ink hover:border-ink-soft';

function SearchForm({
  query,
  facets,
}: {
  query: LibraryQuery;
  facets: Awaited<ReturnType<typeof getLibraryFacets>>;
}) {
  return (
    <form action="/library" method="get" role="search" className="space-y-4">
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
          className="min-h-12 min-w-0 flex-1 rounded-(--radius-control) border border-line bg-surface px-4 text-lg text-ink placeholder:text-ink-soft/70 hover:border-ink-soft"
        />
        <button type="submit" className={buttonClass('primary', 'min-h-12 shrink-0')}>
          ابحث
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
          <span className="text-ink-soft">الرويّ</span>
          <FilterSelect name="rhyme" defaultValue={query.rhyme ?? ''} className={selectClass}>
            <option value="">كل القوافي</option>
            {facets.rhymes.map((rhyme) => (
              <option key={rhyme.letter} value={rhyme.letter}>
                {rhyme.letter}
              </option>
            ))}
          </FilterSelect>
        </label>
      </div>
      <noscript>
        <button type="submit" className={buttonClass('secondary')}>
          طبّق التصفية
        </button>
      </noscript>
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
        <Verse sadr={hit.sadr} ajuz={hit.ajuz} className="verse-compact" />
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
        className="flex min-h-12 items-baseline justify-between gap-4 rounded-lg py-2 hover:text-ink"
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
  const filtered = Boolean(query.era || query.meter || query.rhyme || query.poet);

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

async function Browse({ facets }: { facets: Awaited<ReturnType<typeof getLibraryFacets>> }) {
  const poets = await listPoets();
  const byEra = new Map<string, { name: string; poets: PoetSummary[] }>();
  for (const poet of poets) {
    const key = poet.eraSlug ?? 'unknown';
    const group = byEra.get(key) ?? { name: poet.eraName ?? 'عصر غير محدد', poets: [] };
    group.poets.push(poet);
    byEra.set(key, group);
  }

  return (
    <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_18rem]">
      <section aria-labelledby="poets-heading">
        <h2 id="poets-heading" className="font-verse text-2xl font-bold">
          الشعراء
        </h2>
        <div className="mt-4 space-y-8">
          {[...byEra.entries()].map(([slug, group]) => (
            <div key={slug}>
              <h3 className="text-sm font-medium text-ink-soft">
                <Link
                  href={libraryHref({ era: slug === 'unknown' ? null : slug })}
                  className="hover:text-ink hover:underline"
                >
                  {group.name}
                </Link>
              </h3>
              <ul className="mt-1 divide-y divide-line border-y border-line">
                {group.poets.map((poet) => (
                  <PoetLine key={poet.slug} poet={poet} />
                ))}
              </ul>
            </div>
          ))}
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
                  className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm hover:border-ink-soft"
                >
                  {meter.nameAr}
                  <span className="text-ink-soft">{formatInteger(meter.verseCount)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="rhymes-heading">
          <h2 id="rhymes-heading" className="font-verse text-2xl font-bold">
            القوافي
          </h2>
          <p className="mt-1 text-sm text-ink-soft">حسب حرف الرويّ</p>
          <ul className="mt-4 grid grid-cols-5 gap-2">
            {facets.rhymes.map((rhyme) => (
              <li key={rhyme.letter}>
                <Link
                  href={libraryHref({ rhyme: rhyme.letter })}
                  className="flex aspect-square flex-col items-center justify-center rounded-(--radius-control) border border-line bg-surface hover:border-rubric"
                  aria-label={`قافية ${rhyme.letter}: ${formatCount(rhyme.verseCount, VERSE_FORMS)}`}
                >
                  <span className="font-verse text-2xl leading-none text-rubric">
                    {rhyme.letter}
                  </span>
                  <span className="mt-1 text-xs text-ink-soft">
                    {formatInteger(rhyme.verseCount)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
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
        شعر موثّق بنسبته ومرجعه. ابحث بالكلمة مشكولةً أو غير مشكولة، أو تصفّح بالشاعر والبحر والرويّ.
      </p>
      <div className="mt-8">
        <SearchForm query={query} facets={facets} />
      </div>
      {searching ? (
        <>
          <p className="mt-4 text-sm">
            <Link
              href="/library"
              className="text-ink-soft underline underline-offset-4 hover:text-ink"
            >
              امسح البحث والتصفية
            </Link>
          </p>
          <Results query={query} />
        </>
      ) : (
        <Browse facets={facets} />
      )}
    </div>
  );
}
