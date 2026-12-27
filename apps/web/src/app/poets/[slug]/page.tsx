import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { ArchivePoet, ArchivePoetMore } from '@/components/archive-views';
import { FavoriteButton } from '@/components/favorite-button';
import { PageHero } from '@/components/page-hero';
import { PoetProfileCard } from '@/components/poet-profile-card';
import { Verse } from '@/components/verse';
import { formatCount, formatHijriGregorian, VERSE_FORMS } from '@/lib/format';
import type { PoemListItem, PoetPoemSort } from '@/lib/library';
import { getCachedPoet } from '@/lib/library-cache';
import { libraryHref } from '@/lib/library-params';
import { poemDisplayTitle } from '@/lib/poem-title';
import { JsonLd } from '@/components/json-ld';
import { publicMetadata, publicUrl } from '@/lib/seo';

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

const loadPoet = cache(async (slug: string) => (SLUG_RE.test(slug) ? getCachedPoet(slug) : null));

export async function generateMetadata({ params }: PageProps<'/poets/[slug]'>): Promise<Metadata> {
  const page = await loadPoet((await params).slug);
  if (!page) return { title: 'شاعر من الأرشيف', robots: { index: false, follow: false } };
  const { poet, profile } = page;
  return publicMetadata({
    path: `/poets/${poet.slug}`,
    title: profile ? `قصائد ${poet.nameAr} | السيرة والديوان` : `قصائد ${poet.nameAr}`,
    description:
      profile?.bio ??
      `اقرأ قصائد ${poet.nameAr} وأبياته، وتعرّف على بحورها وقوافيها ومصادرها في مكتبة الشعر العربي.`,
  });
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

  const { profile } = page;
  const lifespan = [born ? `وُلد ${born}` : null, died ? `تُوفي ${died}` : null].filter(Boolean);

  return (
    <>
      <JsonLd
        data={{
          '@type': 'Person',
          name: poet.nameAr,
          alternateName:
            poet.fullNameAr && poet.fullNameAr !== poet.nameAr ? poet.fullNameAr : undefined,
          description: profile?.bio,
          url: publicUrl(`/poets/${poet.slug}`),
        }}
      />
      <PageHero
        src="/brand/library-banner2.webp"
        darkSrc="/brand/library-banner-dark.webp"
        width={1200}
        height={298}
        title={poet.nameAr}
        tagline={profile?.epithet ?? poet.fullNameAr ?? poet.eraName}
      />
      <div className="mx-auto w-full max-w-3xl px-3 pt-1 pb-36 sm:px-6 sm:pb-24">
        <header className="manuscript-frame p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              {poet.fullNameAr && poet.fullNameAr !== poet.nameAr ? (
                <p className="text-base font-medium text-ink">{poet.fullNameAr}</p>
              ) : null}
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-ink-soft">
                <Link href="/library" className="hover:text-ink hover:underline">
                  المكتبة
                </Link>
                {poet.eraSlug && poet.eraName ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <Link
                      href={libraryHref({ era: poet.eraSlug })}
                      className="font-medium text-ink underline-offset-4 hover:underline"
                    >
                      {poet.eraName}
                    </Link>
                  </>
                ) : null}
                {profile?.place ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{profile.place}</span>
                  </>
                ) : null}
              </p>
              {lifespan.length > 0 ? (
                <p className="flex flex-wrap gap-x-3 text-sm text-ink-soft">
                  {lifespan.map((item) => (
                    <span key={item} className="whitespace-nowrap">
                      {item}
                    </span>
                  ))}
                </p>
              ) : null}
            </div>
            <FavoriteButton
              kind="poet"
              targetId={poet.id}
              label={poet.nameAr}
              variant="icon"
              className="size-10"
            />
          </div>
          {profile ? (
            <div className="mt-3 border-t border-line/70 pt-3">
              <PoetProfileCard profile={profile} full />
            </div>
          ) : null}
        </header>

        <section id="poems" aria-labelledby="poems-heading" className="mt-4 scroll-mt-20">
          <h2 id="poems-heading" className="sr-only">
            القصائد في المكتبة
          </h2>
          <nav
            aria-label="أقسام الشاعر"
            className="grid grid-cols-2 rounded-full border border-line bg-surface p-1"
          >
            <Link
              href={`/poets/${poet.slug}#poems`}
              aria-current="page"
              className="flex min-h-11 items-center justify-center rounded-full bg-action px-2 text-sm font-semibold text-on-action"
            >
              القصائد في المكتبة
            </Link>
            <Link
              href={libraryHref({ poet: poet.slug })}
              className="flex min-h-11 items-center justify-center rounded-full px-2 text-sm text-ink-soft transition-colors duration-150 hover:text-ink"
            >
              كل أبياته
            </Link>
          </nav>
          <nav aria-label="ترتيب القصائد" className="mt-2 grid grid-cols-3 gap-2">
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
                  aria-current={active ? 'true' : undefined}
                  className={`flex min-h-10 items-center justify-center rounded-full border px-2 text-center text-sm font-medium transition-colors duration-150 ${
                    active
                      ? 'border-ink bg-selected text-ink'
                      : 'border-line bg-surface/80 text-ink-soft hover:border-ink-soft hover:text-ink'
                  }`}
                >
                  {option.label}
                </Link>
              );
            })}
          </nav>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {poems.map((poem) => (
              <li key={poem.slug} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <Link
                    prefetch={false}
                    href={`/poems/${poem.slug}`}
                    className="min-w-0 flex-1 rounded-(--radius-sheet) px-2 -mx-2 py-1 transition-colors duration-150 hover:bg-surface hover:text-ink"
                  >
                    <span className="font-verse text-xl font-bold">
                      {poemDisplayTitle(poem.titleAr, poem.firstSadr)}
                    </span>
                    <span className="mt-1 block text-sm text-ink-soft">
                      {[
                        poem.meterName,
                        poem.rhymeLetter ? `القافية: ${poem.rhymeLetter}` : null,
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
                      className="verse-compact mt-2"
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

        {profile ? null : (
          <p className="mt-6 text-sm text-ink-soft">
            لم ننشر سيرة للشاعر بعد: لا ننشر سيرة إلا بمرجع موثّق.
          </p>
        )}
      </div>
    </>
  );
}
