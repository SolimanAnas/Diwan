import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Fragment } from 'react';
import { ReadingFontScope } from '@/components/reading-font-scope';
import { SaveButton, SaveVerse } from '@/components/save-button';
import { Verse } from '@/components/verse';
import { getLibrary, poemsInPoetOrder } from '@/lib/corpus';
import { formatCount, formatInteger, VERSE_FORMS } from '@/lib/format';
import {
  ATTRIBUTION_LABELS,
  RIGHTS_LABELS,
  TEXT_ORIGIN_LABELS,
  VERIFICATION_LABELS,
} from '@/lib/labels';

export const dynamicParams = false;

export function generateStaticParams() {
  return getLibrary().poems.map((poem) => ({ slug: poem.slug }));
}

function findPoem(slug: string) {
  return getLibrary().poems.find((poem) => poem.slug === slug) ?? null;
}

export async function generateMetadata({ params }: PageProps<'/poems/[slug]'>): Promise<Metadata> {
  const poem = findPoem((await params).slug);
  if (!poem) return {};
  const title = poem.titleAr ?? 'قصيدة';
  return {
    title: poem.poet ? `${title} — ${poem.poet.nameAr}` : title,
    description: poem.verses[0]
      ? `${poem.verses[0].sadr} … ${poem.verses[0].ajuz ?? ''}`
      : undefined,
  };
}

const chip = 'rounded-full border border-line bg-paper px-3 py-0.5';

export default async function PoemPage({ params }: PageProps<'/poems/[slug]'>) {
  const poem = findPoem((await params).slug);
  if (!poem) notFound();
  const { provenance } = poem;
  const source = provenance.source;
  const siblings = poem.poet ? poemsInPoetOrder(poem.poet.slug) : [];
  const at = siblings.findIndex((p) => p.slug === poem.slug);
  const previousPoem = at > 0 ? siblings[at - 1] : null;
  const nextPoem = at >= 0 && at < siblings.length - 1 ? siblings[at + 1] : null;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-10 pt-4 sm:px-6 sm:pb-14 sm:pt-14">
      <nav aria-label="مسار التصفح" className="text-sm text-ink-soft">
        <Link href="/library/" className="hover:text-ink hover:underline">
          المكتبة
        </Link>
        {poem.poet ? (
          <>
            <span aria-hidden="true" className="mx-2">
              ‹
            </span>
            <Link href={`/poets/${poem.poet.slug}/`} className="hover:text-ink hover:underline">
              {poem.poet.nameAr}
            </Link>
          </>
        ) : null}
      </nav>

      <header className="manuscript-frame mt-4 space-y-3 p-5 sm:p-8">
        <div aria-hidden="true" className="flex items-center gap-2">
          <span className="size-1.5 rotate-45 bg-rubric" />
          <span className="h-px flex-1 bg-line/70" />
        </div>
        <h1 className="font-verse text-3xl leading-[1.5] font-bold sm:text-4xl">
          {poem.titleAr ?? 'قصيدة بلا عنوان'}
        </h1>
        <p className="text-lg">
          {poem.poet ? (
            <Link href={`/poets/${poem.poet.slug}/`} className="underline-offset-4 hover:underline">
              {poem.poet.nameAr}
            </Link>
          ) : (
            'مجهول القائل'
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          {poem.poet?.era ? <span className={chip}>{poem.poet.era.nameAr}</span> : null}
          {poem.meterName ? <span className={chip}>بحر {poem.meterName}</span> : null}
          {poem.rhymeLetter ? <span className={chip}>قافيتها {poem.rhymeLetter}</span> : null}
          <span className={`${chip} tabular-nums`}>
            {formatCount(poem.verses.length, VERSE_FORMS)}
          </span>
          {provenance.verification.status === 'verified' ? (
            <span className={`${chip} font-semibold text-gilt`}>
              {VERIFICATION_LABELS.verified}
            </span>
          ) : null}
        </div>
        <SaveButton kind="poems" id={poem.slug} label="القصيدة" />
      </header>

      {poem.completeness === 'excerpt' ? (
        <p className="mt-8 border-s-2 border-rubric ps-4 text-sm text-ink-soft">
          نعرض هنا {formatCount(poem.verses.length, VERSE_FORMS)} من القصيدة، لا القصيدة كاملة.
          الأرقام ترتيب البيت في المرجع، والنقاط موضع أبيات لم ننشرها.
        </p>
      ) : null}

      <ReadingFontScope baseRem={1.65}>
        <ol
          className="mt-4 space-y-3 rounded-(--radius-sheet) border border-line bg-surface/75 px-3 py-4 sm:px-8 sm:py-8"
          aria-label="الأبيات"
        >
          {poem.verses.map((verse, index) => {
            const previous = poem.verses[index - 1];
            const gap =
              index > 0 &&
              verse.sourceLine !== null &&
              previous?.sourceLine != null &&
              verse.sourceLine !== previous.sourceLine + 1;
            return (
              <Fragment key={verse.position}>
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
                  className="-mx-2 grid scroll-mt-24 grid-cols-[2.25rem_1fr] items-start gap-2 rounded-xl px-2 py-2 target:bg-gilt/10 sm:grid-cols-[3rem_1fr]"
                >
                  <div className="flex flex-col items-center">
                    <span className="mt-3 text-sm text-ink-soft tabular-nums">
                      {formatInteger(verse.sourceLine ?? verse.position)}
                    </span>
                    <SaveVerse id={`${poem.slug}#${verse.position}`} />
                  </div>
                  <div>
                    <Verse
                      verseId={`${poem.slug}#${verse.position}`}
                      sadr={verse.sadr}
                      ajuz={verse.ajuz}
                      poetName={poem.poet?.nameAr}
                      poemTitle={poem.titleAr}
                      sharePath={`/poems/${poem.slug}/#v${verse.position}`}
                    />
                  </div>
                </li>
              </Fragment>
            );
          })}
        </ol>
      </ReadingFontScope>

      {previousPoem || nextPoem ? (
        <nav
          aria-label={poem.poet ? `قصائد ${poem.poet.nameAr}` : 'قصائد الشاعر'}
          className="mt-10 grid grid-cols-2 gap-3"
        >
          {previousPoem ? (
            <Link
              href={`/poems/${previousPoem.slug}/`}
              rel="prev"
              className="flex min-h-14 flex-col justify-center rounded-(--radius-sheet) border border-line bg-surface px-4 py-2 transition-colors duration-150 hover:border-ink-soft"
            >
              <span className="text-sm text-ink-soft">→ القصيدة السابقة</span>
              <span className="truncate font-verse text-lg">
                {previousPoem.titleAr ?? 'قصيدة بلا عنوان'}
              </span>
            </Link>
          ) : (
            <span />
          )}
          {nextPoem ? (
            <Link
              href={`/poems/${nextPoem.slug}/`}
              rel="next"
              className="flex min-h-14 flex-col justify-center rounded-(--radius-sheet) border border-line bg-surface px-4 py-2 text-end transition-colors duration-150 hover:border-ink-soft"
            >
              <span className="text-sm text-ink-soft">القصيدة التالية ←</span>
              <span className="truncate font-verse text-lg">
                {nextPoem.titleAr ?? 'قصيدة بلا عنوان'}
              </span>
            </Link>
          ) : null}
        </nav>
      ) : null}

      <details className="mt-8 rounded-(--radius-sheet) border border-line bg-surface p-5">
        <summary className="cursor-pointer font-medium">عن هذه القصيدة ومصدرها</summary>
        <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-ink-soft">المرجع</dt>
          <dd>
            {source.url ? (
              <a href={source.url} className="underline underline-offset-4" rel="noreferrer">
                {source.title}
              </a>
            ) : (
              source.title
            )}
            {source.authorOrEditor ? `، ${source.authorOrEditor}` : ''}
            {provenance.sourceLocator ? ` (${provenance.sourceLocator})` : ''}
          </dd>
          <dt className="text-ink-soft">النص</dt>
          <dd>{TEXT_ORIGIN_LABELS[provenance.textOrigin]}</dd>
          <dt className="text-ink-soft">النسبة</dt>
          <dd>{ATTRIBUTION_LABELS[provenance.attributionConfidence]}</dd>
          <dt className="text-ink-soft">المراجعة</dt>
          <dd>
            {VERIFICATION_LABELS[provenance.verification.status]}
            {provenance.verification.note ? `: ${provenance.verification.note}` : ''}
          </dd>
          <dt className="text-ink-soft">الحقوق</dt>
          <dd>
            {RIGHTS_LABELS[provenance.rightsStatus]}
            {provenance.rightsNote ? `. ${provenance.rightsNote}` : ''}
          </dd>
          {provenance.editorialNote ? (
            <>
              <dt className="text-ink-soft">ملاحظة التحرير</dt>
              <dd>{provenance.editorialNote}</dd>
            </>
          ) : null}
        </dl>
      </details>
    </div>
  );
}
