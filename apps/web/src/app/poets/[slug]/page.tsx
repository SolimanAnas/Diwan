import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { ArchivePoet, ArchivePoetMore } from '@/components/archive-views';
import { FavoriteButton } from '@/components/favorite-button';
import { Verse } from '@/components/verse';
import { formatCount, formatHijriGregorian, VERSE_FORMS } from '@/lib/format';
import { getPoetPage, type PoemListItem, type PoetPoemSort } from '@/lib/library';
import { libraryHref } from '@/lib/library-params';

const POEM_SORT_OPTIONS: { value: PoetPoemSort; label: string }[] = [
  { value: 'popular', label: 'الأكثر شهرة' },
  { value: 'title', label: 'حسب العنوان' },
  { value: 'length', label: 'الأطول' },
];

function parseSort(raw: string | string[] | undefined): PoetPoemSort {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (val === 'title' || val === 'length') return val;
  return 'popular';
}

function sortPoems(poems: PoemListItem[], sort: PoetPoemSort): PoemListItem[] {
  const copy = [...poems];
  if (sort === 'title') {
    return copy.sort(
      (a, b) =>
        (a.titleAr ?? '').localeCompare(b.titleAr ?? '', 'ar') || a.slug.localeCompare(b.slug),
    );
  }
  if (sort === 'length') {
    return copy.sort((a, b) => b.verseCount - a.verseCount || a.slug.localeCompare(b.slug));
  }
  return copy.sort(
    (a, b) =>
      b.popularityScore - a.popularityScore ||
      (a.titleAr ?? '').localeCompare(b.titleAr ?? '', 'ar'),
  );
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

const loadPoet = cache(async (slug: string) => (SLUG_RE.test(slug) ? getPoetPage(slug) : null));

export async function generateMetadata({ params }: PageProps<'/poets/[slug]'>): Promise<Metadata> {
  const page = await loadPoet((await params).slug);
  if (!page) return { title: 'شاعر من الأرشيف', robots: { index: false, follow: false } };
  return {
    title: page.poet.nameAr,
    description: `قصائد ${page.poet.nameAr} في المكتبة، بنسبتها ومراجعها.`,
  };
}

export default async function PoetPage({ params, searchParams }: PageProps<'/poets/[slug]'>) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const page = await loadPoet(slug);
  if (!page) return SLUG_RE.test(slug) ? <ArchivePoet slug={slug} /> : notFound();
  const sort = parseSort(query.sort);
  const { poet } = page;
  const poems = sortPoems(page.poems, sort);
  // Only a hint: the component validates the real archive and renders nothing without one.
  const archiveHint = (await cookies()).get('diwan-archive')?.value === '1';
  const born = formatHijriGregorian(poet.birthYearAh, poet.birthYearCe);
  const died = formatHijriGregorian(poet.deathYearAh, poet.deathYearCe);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <nav aria-label="مسار التصفح" className="text-sm text-ink-soft">
        <Link href="/library" className="hover:text-ink hover:underline">
          المكتبة
        </Link>
        {poet.eraSlug ? (
          <>
            <span aria-hidden="true" className="mx-2">
              ‹
            </span>
            <Link
              href={libraryHref({ era: poet.eraSlug })}
              className="hover:text-ink hover:underline"
            >
              {poet.eraName}
            </Link>
          </>
        ) : null}
      </nav>

      <header className="manuscript-frame mt-4 p-6 sm:p-8">
        <div aria-hidden="true" className="mb-3 flex items-center gap-2">
          <span className="size-1.5 rotate-45 bg-rubric" />
          <span className="h-px flex-1 bg-line/70" />
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-verse text-4xl font-bold leading-[1.4]">{poet.nameAr}</h1>
            {poet.fullNameAr ? (
              <p className="mt-1 text-lg text-ink-soft">{poet.fullNameAr}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <FavoriteButton kind="poet" targetId={poet.id} label={poet.nameAr} />
            {poet.eraSlug && poet.eraName ? (
              <Link
                href={libraryHref({ era: poet.eraSlug })}
                className="inline-flex min-h-9 items-center rounded-full border border-line bg-paper px-3.5 text-sm text-ink-soft transition-colors duration-150 hover:border-ink-soft hover:text-ink"
              >
                {poet.eraName}
              </Link>
            ) : null}
          </div>
        </div>
        {born || died ? (
          <p className="mt-3 text-sm text-ink-soft">
            {[born ? `وُلد ${born}` : null, died ? `تُوفي ${died}` : null].filter(Boolean).join('، ')}
          </p>
        ) : null}
      </header>

      <section id="poems" aria-labelledby="poems-heading" className="mt-10 scroll-mt-20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <h2 id="poems-heading" className="font-verse text-2xl font-bold">
              القصائد في المكتبة
            </h2>
            <Link
              href={libraryHref({ poet: poet.slug })}
              className="text-sm text-ink-soft underline-offset-4 transition-colors hover:text-ink hover:underline"
            >
              كل أبياته
            </Link>
          </div>
          <nav aria-label="ترتيب القصائد" className="flex flex-wrap items-center gap-1.5">
            {POEM_SORT_OPTIONS.map((option) => {
              const active = sort === option.value;
              const href =
                option.value === 'popular'
                  ? `/poets/${poet.slug}#poems`
                  : `/poets/${poet.slug}?sort=${option.value}#poems`;
              return (
                <Link
                  key={option.value}
                  href={href}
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
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {poems.map((poem) => (
            <li key={poem.slug} className="py-6">
              <div className="flex items-start justify-between gap-3">
                <Link
                  href={`/poems/${poem.slug}`}
                  className="min-w-0 flex-1 rounded-(--radius-sheet) px-2 -mx-2 py-1 transition-colors duration-150 hover:bg-surface hover:text-ink"
                >
                  <span className="font-verse text-xl font-bold">
                    {poem.titleAr ?? 'قصيدة بلا عنوان'}
                  </span>
                  <span className="mt-1 block text-sm text-ink-soft">
                    {[
                      poem.meterName,
                      poem.rhymeLetter ? `قافيتها ${poem.rhymeLetter}` : null,
                      poem.completeness === 'excerpt'
                        ? `${formatCount(poem.verseCount, VERSE_FORMS)} مختارة`
                        : formatCount(poem.verseCount, VERSE_FORMS),
                    ]
                      .filter(Boolean)
                      .join('، ')}
                  </span>
                  <Verse
                    sadr={poem.firstSadr}
                    ajuz={poem.firstAjuz}
                    className="verse-compact mt-4"
                  />
                </Link>
                <FavoriteButton
                  kind="poem"
                  targetId={poem.id}
                  label={poem.titleAr ?? 'القصيدة'}
                  variant="icon"
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      {archiveHint ? (
        <ArchivePoetMore slug={poet.slug} curatedSlugs={page.poems.map((poem) => poem.slug)} />
      ) : null}

      <p className="mt-10 text-sm text-ink-soft">
        لم ننشر سيرة للشاعر بعد: لا ننشر سيرة إلا بمرجع موثّق.
      </p>
    </div>
  );
}
