import type { Metadata } from 'next';
import Link from 'next/link';
import { LibrarySwitch } from '@/components/library-switch';
import { RhymesIndexSection, StartsIndexSection } from '@/components/letter-index-sections';
import { LibrarySearch } from '@/components/search';
import { SqliteArchiveCard } from '@/components/sqlite-archive-card';
import { getLetterFacets, getLibrary, poemsBy, type Poet } from '@/lib/corpus';
import { formatCount, formatInteger, POEM_FORMS, POET_FORMS, VERSE_FORMS } from '@/lib/format';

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

export const metadata: Metadata = {
  title: 'المكتبة',
  description: 'شعر عربي موثّق بنسبته ومرجعه، يُقرأ ويُبحث فيه دون اتصال.',
};

export default function LibraryPage() {
  const library = getLibrary();
  const facets = getLetterFacets();
  const muallaqatPoets = library.poets
    .filter((poet) => MUALLAQAT_ORDER.has(poet.slug))
    .sort((a, b) => (MUALLAQAT_ORDER.get(a.slug) ?? 99) - (MUALLAQAT_ORDER.get(b.slug) ?? 99));

  const eras = new Map<string, { name: string; poets: Poet[] }>();
  for (const poet of library.poets) {
    if (MUALLAQAT_ORDER.has(poet.slug)) continue;
    const key = poet.era?.slug ?? 'unknown';
    const group = eras.get(key) ?? { name: poet.era?.nameAr ?? 'عصر غير محدد', poets: [] };
    group.poets.push(poet);
    eras.set(key, group);
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-10 pt-4 sm:px-6 sm:pb-14 sm:pt-14">
      <LibrarySwitch active="library" />
      <h1 className="font-verse text-3xl font-bold sm:text-4xl">المكتبة</h1>
      <p className="mt-2 text-ink-soft">
        {formatCount(library.poems.length, POEM_FORMS)}،{' '}
        {formatCount(library.verseCount, VERSE_FORMS)}، لـ
        {formatCount(library.poets.length, POET_FORMS)}. كل قصيدة بنسبتها ومرجعها.
      </p>

      <div className="mt-8 space-y-8">
        <LibrarySearch />
        <SqliteArchiveCard />
      </div>

      <div className="mt-10 space-y-10">
        <RhymesIndexSection allRhymes={facets.rhymes} popularRhymes={facets.popularRhymes} />
        <StartsIndexSection allStarts={facets.starts} popularStarts={facets.popularStarts} />
      </div>

      <section id="poets" aria-labelledby="poets-title" className="mt-14 scroll-mt-20">
        <h2 id="poets-title" className="font-verse text-2xl font-bold">
          الشعراء
        </h2>

        {muallaqatPoets.length > 0 ? (
          <div className="manuscript-frame mt-5 p-4 sm:p-5">
            <h3 className="flex items-center justify-between gap-2 text-sm font-semibold text-ink">
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="size-1.5 rotate-45 bg-rubric" />
                <span>شعراء المعلّقات</span>
              </span>
              <span className="text-xs font-normal text-ink-soft tabular-nums">
                {formatInteger(muallaqatPoets.length)}
              </span>
            </h3>
            <ul className="mt-2 grid gap-x-8 sm:grid-cols-2">
              {muallaqatPoets.map((poet) => (
                <li key={poet.slug}>
                  <Link
                    href={`/poets/${poet.slug}/`}
                    className="flex min-h-12 items-baseline justify-between gap-3 border-b border-line/60 py-2 hover:text-rubric"
                  >
                    <span className="font-verse text-xl">{poet.nameAr}</span>
                    <span className="text-sm text-ink-soft tabular-nums">
                      {formatCount(poemsBy(poet.slug).length, POEM_FORMS)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-6 space-y-3">
          {[...eras.values()].map((era) => (
            <details
              key={era.name}
              className="group rounded-(--radius-control) border border-line/80 bg-surface/65 backdrop-blur-sm transition-colors hover:border-ink-soft/60"
            >
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
                <span className="inline-flex items-center gap-2.5">
                  <span aria-hidden="true" className="size-1.5 rotate-45 bg-rubric" />
                  <span>{era.name}</span>
                </span>
                <span className="inline-flex items-center gap-2.5 text-xs font-normal text-ink-soft tabular-nums">
                  <span>{formatInteger(era.poets.length)} شاعرًا</span>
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
              <ul className="grid gap-x-8 border-t border-line/70 px-4 pb-3 sm:grid-cols-2">
                {era.poets.map((poet) => (
                  <li key={poet.slug}>
                    <Link
                      href={`/poets/${poet.slug}/`}
                      className="flex min-h-12 items-baseline justify-between gap-3 border-b border-line/60 py-2 hover:text-rubric"
                    >
                      <span className="font-verse text-xl">{poet.nameAr}</span>
                      <span className="text-sm text-ink-soft tabular-nums">
                        {formatCount(poemsBy(poet.slug).length, POEM_FORMS)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
