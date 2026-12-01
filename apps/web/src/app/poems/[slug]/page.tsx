import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache, Fragment } from 'react';
import { ProvenancePanel } from '@/components/provenance-panel';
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
  if (!poem) return { title: 'قصيدة غير موجودة' };
  const title = poem.titleAr ?? 'قصيدة';
  return {
    title: poem.poet ? `${title} — ${poem.poet.nameAr}` : title,
    description: poem.verses[0]
      ? `${poem.verses[0].sadr} … ${poem.verses[0].ajuz ?? ''}`
      : undefined,
  };
}

export default async function PoemPage({ params }: PageProps<'/poems/[slug]'>) {
  const poem = await loadPoem((await params).slug);
  if (!poem) notFound();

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

      <header className="mt-4 space-y-2">
        <h1 className="font-verse text-3xl font-bold leading-[1.6] sm:text-4xl">
          {poem.titleAr ?? 'قصيدة بلا عنوان'}
        </h1>
        <p className="text-lg">
          {poem.poet ? (
            <Link href={`/poets/${poem.poet.slug}`} className="hover:underline underline-offset-4">
              {poem.poet.nameAr}
            </Link>
          ) : (
            'مجهول القائل'
          )}
        </p>
        <p className="text-sm text-ink-soft">
          {[
            poem.poet?.eraName,
            poem.meterName ? `بحر ${poem.meterName}` : null,
            poem.rhymeLetter ? `رويّها ${poem.rhymeLetter}` : null,
          ]
            .filter(Boolean)
            .join('، ')}
        </p>
        <TrustMarks provenance={poem.provenance} />
      </header>

      {poem.completeness === 'excerpt' ? (
        <p className="mt-8 border-s-2 border-rubric ps-4 text-sm text-ink-soft">
          نعرض هنا {formatCount(poem.verses.length, VERSE_FORMS)} من القصيدة، لا القصيدة كاملة.
          الأرقام ترتيب البيت في المرجع حيث تحققنا منه، والنقاط موضع أبيات لم ننشرها.
        </p>
      ) : null}

      <ol className="mt-10 space-y-6" aria-label="الأبيات">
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
                id={`v${verse.position}`}
                className="grid grid-cols-[2.25rem_1fr] items-start gap-2 sm:grid-cols-[3rem_1fr]"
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
                <Verse sadr={verse.sadr} ajuz={verse.ajuz} />
              </li>
            </Fragment>
          );
        })}
      </ol>

      <div className="mt-10 flex flex-wrap items-center gap-3">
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
