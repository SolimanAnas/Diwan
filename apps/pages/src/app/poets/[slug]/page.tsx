import type { Metadata } from 'next';
import Link from 'next/link';
import { getPoetProfile } from '@workspace/db/poet-profiles';
import { PageHero } from '@/components/page-hero';
import { PoetProfileCard } from '@/components/poet-profile-card';
import { SaveButton } from '@/components/save-button';
import { notFound } from 'next/navigation';
import { Verse } from '@/components/verse';
import { getLibrary, poemsInPoetOrder } from '@/lib/corpus';
import { formatCount, formatHijriGregorian, POEM_FORMS, VERSE_FORMS } from '@/lib/format';

export const dynamicParams = false;

export function generateStaticParams() {
  return getLibrary().poets.map((poet) => ({ slug: poet.slug }));
}

function findPoet(slug: string) {
  return getLibrary().poets.find((poet) => poet.slug === slug) ?? null;
}

export async function generateMetadata({ params }: PageProps<'/poets/[slug]'>): Promise<Metadata> {
  const poet = findPoet((await params).slug);
  return poet
    ? { title: poet.nameAr, description: `قصائد ${poet.nameAr} في المكتبة، بنسبتها ومراجعها.` }
    : {};
}

export default async function PoetPage({ params }: PageProps<'/poets/[slug]'>) {
  const poet = findPoet((await params).slug);
  if (!poet) notFound();
  const poems = poemsInPoetOrder(poet.slug);
  const born = formatHijriGregorian(poet.birthYearAh, poet.birthYearCe);
  const died = formatHijriGregorian(poet.deathYearAh, poet.deathYearCe);

  const profile = getPoetProfile(poet.slug);
  const lifespan = [born ? `وُلد ${born}` : null, died ? `توفي ${died}` : null].filter(Boolean);

  return (
    <>
      <PageHero
        src="/brand/library-banner2.webp"
        width={1200}
        height={298}
        title={poet.nameAr}
        tagline={profile?.epithet ?? poet.fullNameAr ?? poet.era?.nameAr}
      />
      <div className="mx-auto w-full max-w-4xl px-3 pb-10 pt-1 sm:px-6 sm:pb-14">
        <header className="manuscript-frame p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              {poet.fullNameAr && poet.fullNameAr !== poet.nameAr ? (
                <p className="text-base font-medium text-ink">{poet.fullNameAr}</p>
              ) : null}
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-ink-soft">
                <Link href="/library/" className="hover:text-ink hover:underline">
                  المكتبة
                </Link>
                {poet.era ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-ink">{poet.era.nameAr}</span>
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
            <SaveButton kind="poets" id={poet.slug} label="الشاعر" />
          </div>
          {profile ? (
            <div className="mt-3 border-t border-line/70 pt-3">
              <PoetProfileCard profile={profile} full />
            </div>
          ) : null}
        </header>

        <h2 className="mt-5 font-verse text-xl font-bold sm:text-2xl">
          {formatCount(poems.length, POEM_FORMS)} في المكتبة
        </h2>
        <ul className="mt-3 space-y-2">
          {poems.map((poem) => (
            <li key={poem.slug}>
              <Link
                href={`/poems/${poem.slug}/`}
                className="block rounded-(--radius-sheet) border border-line bg-surface p-3 hover:border-ink-soft"
              >
                <span className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-verse text-xl font-bold">{poem.titleAr ?? 'قصيدة'}</span>
                  <span className="text-sm text-ink-soft">
                    {[
                      poem.meterName ? `بحر ${poem.meterName}` : null,
                      poem.rhymeLetter ? `قافيتها ${poem.rhymeLetter}` : null,
                      formatCount(poem.verses.length, VERSE_FORMS),
                    ]
                      .filter(Boolean)
                      .join('، ')}
                  </span>
                </span>
                {poem.verses[0] ? (
                  <Verse
                    sadr={poem.verses[0].sadr}
                    ajuz={poem.verses[0].ajuz}
                    className="verse-compact mt-2"
                  />
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
