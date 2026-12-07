import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache, Fragment } from 'react';
import { FavoriteButton } from '@/components/favorite-button';
import { ArchivePoem } from '@/components/archive-views';
import { ProvenancePanel } from '@/components/provenance-panel';
import { ReadingFontScope } from '@/components/reading-font-scope';
import { ShareButton } from '@/components/share-button';
import { TrustMarks } from '@/components/trust-marks';
import { Verse } from '@/components/verse';
import { formatCount, formatInteger, VERSE_FORMS } from '@/lib/format';
import { getPoemPage } from '@/lib/library';
import { ReportButton } from '@/components/report-button';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

const loadPoem = cache(async (slug: string) => (SLUG_RE.test(slug) ? getPoemPage(slug) : null));

export async function generateMetadata({ params }: PageProps<'/poems/[slug]'>): Promise<Metadata> {
  const poem = await loadPoem((await params).slug);
  if (!poem) return { title: 'قصيدة من الأرشيف', robots: { index: false, follow: false } };
  const title = poem.titleAr ?? 'قصيدة';
  return {
    title: poem.poet ? `${title} — ${poem.poet.nameAr}` : title,
    description: poem.verses[0]
      ? `${poem.verses[0].sadr} … ${poem.verses[0].ajuz ?? ''}`
      : undefined,
  };
}

export default async function PoemPage({ params }: PageProps<'/poems/[slug]'>) {
  const { slug } = await params;
  const poem = await loadPoem(slug);
  // Not in the curated library: it may be in the reader's local archive.
  if (!poem) return SLUG_RE.test(slug) ? <ArchivePoem slug={slug} /> : notFound();

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <nav aria-label="مسار التصفح" className="text-sm text-ink-soft">
        <Link href="/library" className="hover:text-ink hover:underline">
          المكتبة
        </Link>
        {poem.poet ? (
          <>
            <span aria-hidden="true" className="mx-2">
              ‹
            </span>
            <Link href={`/poets/${poem.poet.slug}`} className="hover:text-ink hover:underline">
              {poem.poet.nameAr}
            </Link>
          </>
        ) : null}
      </nav>

      <header className="manuscript-frame mt-4 space-y-3 p-6 sm:p-8">
        <div aria-hidden="true" className="flex items-center gap-2">
          <span className="size-1.5 rotate-45 bg-rubric" />
          <span className="h-px flex-1 bg-line/70" />
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="font-verse text-3xl font-bold leading-[1.5] sm:text-4xl">
            {poem.titleAr ?? 'قصيدة بلا عنوان'}
          </h1>
          <FavoriteButton kind="poem" targetId={poem.id} label={poem.titleAr ?? 'القصيدة'} />
        </div>
        <p className="text-lg">
          {poem.poet ? (
            <Link href={`/poets/${poem.poet.slug}`} className="hover:underline underline-offset-4">
              {poem.poet.nameAr}
            </Link>
          ) : (
            'مجهول القائل'
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          {poem.poet?.eraName ? (
            <span className="rounded-full border border-line bg-paper px-3 py-0.5">
              {poem.poet.eraName}
            </span>
          ) : null}
          {poem.meterName ? (
            <span className="rounded-full border border-line bg-paper px-3 py-0.5">
              بحر {poem.meterName}
            </span>
          ) : null}
          {poem.rhymeLetter ? (
            <span className="rounded-full border border-line bg-paper px-3 py-0.5">
              قافيتها {poem.rhymeLetter}
            </span>
          ) : null}
          <span className="rounded-full border border-line bg-paper px-3 py-0.5 tabular-nums">
            {formatCount(poem.verses.length, VERSE_FORMS)}
          </span>
        </div>
        <TrustMarks provenance={poem.provenance} className="pt-1" />
      </header>

      {poem.completeness === 'excerpt' ? (
        <p className="mt-8 border-s-2 border-rubric ps-4 text-sm text-ink-soft">
          نعرض هنا {formatCount(poem.verses.length, VERSE_FORMS)} من القصيدة، لا القصيدة كاملة.
          الأرقام ترتيب البيت في المرجع حيث تحققنا منه، والنقاط موضع أبيات لم ننشرها.
        </p>
      ) : null}

      <ReadingFontScope baseRem={1.65}>
        <ol
          className="mt-4 space-y-5 rounded-(--radius-sheet) border border-line bg-surface/75 px-4 py-6 sm:px-8 sm:py-8"
          aria-label="الأبيات"
        >
          {poem.verses.map((verse, index) => {
            const previous = poem.verses[index - 1];
            const gap =
              index > 0 &&
              !(
                verse.sourceLine !== null &&
                previous?.sourceLine !== null &&
                verse.sourceLine === (previous?.sourceLine ?? 0) + 1
              );
            return (
              <Fragment key={verse.id}>
                {gap ? (
                  <li
                    aria-hidden="true"
                    className="text-center text-xl tracking-[0.6em] text-ink-soft"
                  >
                    ⋯
                  </li>
                ) : null}
                <li
                  key={verse.id}
                  id={`v${verse.position}`}
                  className="grid grid-cols-[2.25rem_1fr] items-start gap-2 rounded-xl px-2 -mx-2 py-2 transition-colors duration-150 hover:bg-surface/80 sm:grid-cols-[3rem_1fr]"
                >
                  <Link
                    href={`/verses/${verse.id}`}
                    className="mt-3 text-sm text-ink-soft tabular-nums hover:text-rubric"
                    aria-label={
                      verse.sourceLine !== null
                        ? `افتح البيت ${formatInteger(verse.sourceLine)}`
                        : 'افتح صفحة البيت'
                    }
                  >
                    {verse.sourceLine !== null ? formatInteger(verse.sourceLine) : '•'}
                  </Link>
                  <Verse
                    verseId={verse.id}
                    sadr={verse.sadr}
                    ajuz={verse.ajuz}
                    poetName={poem.poet?.nameAr}
                    poemTitle={poem.titleAr}
                    sharePath={`/verses/${verse.id}`}
                  />
                </li>
              </Fragment>
            );
          })}
        </ol>
      </ReadingFontScope>

      {poem.previousPoem || poem.nextPoem ? (
        <nav
          aria-label={poem.poet ? `قصائد ${poem.poet.nameAr}` : 'قصائد الشاعر'}
          className="mt-10 grid grid-cols-2 gap-3"
        >
          {poem.previousPoem ? (
            <Link
              href={`/poems/${poem.previousPoem.slug}`}
              rel="prev"
              className="flex min-h-14 flex-col justify-center rounded-(--radius-sheet) border border-line bg-surface px-4 py-2 transition-colors duration-150 hover:border-ink-soft"
            >
              <span className="text-sm text-ink-soft">→ القصيدة السابقة</span>
              <span className="truncate font-verse text-lg">
                {poem.previousPoem.titleAr ?? 'قصيدة بلا عنوان'}
              </span>
            </Link>
          ) : (
            <span />
          )}
          {poem.nextPoem ? (
            <Link
              href={`/poems/${poem.nextPoem.slug}`}
              rel="next"
              className="flex min-h-14 flex-col justify-center rounded-(--radius-sheet) border border-line bg-surface px-4 py-2 text-end transition-colors duration-150 hover:border-ink-soft"
            >
              <span className="text-sm text-ink-soft">القصيدة التالية ←</span>
              <span className="truncate font-verse text-lg">
                {poem.nextPoem.titleAr ?? 'قصيدة بلا عنوان'}
              </span>
            </Link>
          ) : null}
        </nav>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <ShareButton
          title={poem.titleAr ?? 'قصيدة'}
          text={poem.verses[0] ? `${poem.verses[0].sadr} … ${poem.verses[0].ajuz ?? ''}` : ''}
          path={`/poems/${poem.slug}`}
        />
      </div>

      <div className="mt-6">
        <ProvenancePanel
          poet={poem.poet}
          poem={{ slug: poem.slug, titleAr: poem.titleAr, meterName: poem.meterName }}
          rhymeLetter={poem.rhymeLetter}
          provenance={poem.provenance}
          linkPoem={false}
          summary="عن هذه القصيدة ومصدرها"
          footer={
            <ReportButton target={{ type: 'poem', id: poem.id }} returnTo={`/poems/${poem.slug}`} />
          }
        />
      </div>
    </div>
  );
}
