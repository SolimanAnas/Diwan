import type { Metadata } from 'next';
import Link from 'next/link';
import { SaveButton } from '@/components/save-button';
import { notFound } from 'next/navigation';
import { Verse } from '@/components/verse';
import { getLibrary, poemsBy } from '@/lib/corpus';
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
  const poems = [...poemsBy(poet.slug)].sort((a, b) => {
    const aVerified = a.provenance.verification.status === 'verified' ? 1 : 0;
    const bVerified = b.provenance.verification.status === 'verified' ? 1 : 0;
    if (bVerified !== aVerified) return bVerified - aVerified;
    if (b.verses.length !== a.verses.length) return b.verses.length - a.verses.length;
    return (a.titleAr ?? '').localeCompare(b.titleAr ?? '', 'ar');
  });
  const born = formatHijriGregorian(poet.birthYearAh, poet.birthYearCe);
  const died = formatHijriGregorian(poet.deathYearAh, poet.deathYearCe);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-10 pt-4 sm:px-6 sm:pb-14 sm:pt-14">
      <nav aria-label="مسار التصفح" className="text-sm text-ink-soft">
        <Link href="/library/" className="hover:text-ink hover:underline">
          المكتبة
        </Link>
      </nav>
      <header className="manuscript-frame mt-4 space-y-2 p-6 sm:p-8">
        <h1 className="font-verse text-3xl leading-[1.5] font-bold sm:text-4xl">{poet.nameAr}</h1>
        <SaveButton kind="poets" id={poet.slug} label="الشاعر" />
        {poet.fullNameAr && poet.fullNameAr !== poet.nameAr ? (
          <p className="text-ink-soft">{poet.fullNameAr}</p>
        ) : null}
        <div className="flex flex-wrap gap-2 pt-1 text-sm text-ink-soft">
          {poet.era ? (
            <span className="rounded-full border border-line bg-paper px-3 py-0.5">
              {poet.era.nameAr}
            </span>
          ) : null}
          {born ? (
            <span className="rounded-full border border-line bg-paper px-3 py-0.5">وُلد {born}</span>
          ) : null}
          {died ? (
            <span className="rounded-full border border-line bg-paper px-3 py-0.5">
              توفي {died}
            </span>
          ) : null}
        </div>
      </header>

      <h2 className="mt-10 font-verse text-2xl font-bold">
        {formatCount(poems.length, POEM_FORMS)} في المكتبة
      </h2>
      <ul className="mt-4 space-y-3">
        {poems.map((poem) => (
          <li key={poem.slug}>
            <Link
              href={`/poems/${poem.slug}/`}
              className="block rounded-(--radius-sheet) border border-line bg-surface p-4 hover:border-ink-soft"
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
  );
}
