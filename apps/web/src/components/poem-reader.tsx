import Link from 'next/link';
import type { ReactNode } from 'react';
import { Fragment } from 'react';
import { BreadcrumbSeparator } from '@/components/breadcrumb-separator';
import { FavoriteButton } from '@/components/favorite-button';
import { ReadingFontScope } from '@/components/reading-font-scope';
import { ShareButton } from '@/components/share-button';
import { Verse } from '@/components/verse';
import { formatCount, formatInteger, VERSE_FORMS } from '@/lib/format';
import { poemDisplayTitle } from '@/lib/poem-title';

export interface ReaderVerse {
  id: string;
  position: number;
  sourceLine: number | null;
  sadr: string;
  ajuz: string | null;
}

export interface ReaderPoemLink {
  slug: string;
  titleAr: string | null;
  firstSadr: string | null;
}

export interface ReaderPoem {
  /** Needed to save the poem; without it the save button is not shown. */
  id: string | null;
  slug: string;
  titleAr: string | null;
  poetName: string | null;
  poetSlug: string | null;
  eraName: string | null;
  meterName: string | null;
  rhymeLetter: string | null;
  completeness: string;
  verses: ReaderVerse[];
}

const chip = 'rounded-full border border-line bg-paper px-3 py-0.5';

function NeighbourLink({ link, direction }: { link: ReaderPoemLink; direction: 'prev' | 'next' }) {
  const prev = direction === 'prev';
  return (
    <Link
      href={`/poems/${link.slug}`}
      rel={direction}
      className={`flex min-h-16 min-w-0 flex-col justify-center rounded-(--radius-sheet) border border-line bg-surface px-4 py-2.5 transition-colors duration-150 hover:border-ink-soft ${
        prev ? '' : 'text-end'
      }`}
    >
      <span className="text-sm text-ink-soft">
        {prev ? '→ القصيدة السابقة' : 'القصيدة التالية ←'}
      </span>
      <span className="line-clamp-2 font-verse text-lg leading-snug">
        {poemDisplayTitle(link.titleAr, link.firstSadr)}
      </span>
    </Link>
  );
}

/**
 * The one poem reader, used for curated and archive poems alike: header, a single toolbar
 * (save · share · font size), numbered verses on an open canvas, neighbouring poems, and a
 * footer slot for provenance.
 */
export function PoemReader({
  poem,
  curated,
  trust,
  previousPoem,
  nextPoem,
  children,
}: {
  poem: ReaderPoem;
  /** Curated poems have verse pages and a shareable page of their own. */
  curated: boolean;
  trust?: ReactNode;
  previousPoem?: ReaderPoemLink | null;
  nextPoem?: ReaderPoemLink | null;
  children?: ReactNode;
}) {
  const first = poem.verses[0];
  const title = poemDisplayTitle(poem.titleAr, first?.sadr);
  const lines = poem.verses.map((verse) =>
    verse.ajuz ? `${verse.sadr} … ${verse.ajuz}` : verse.sadr,
  );
  const shareText = curated
    ? (lines[0] ?? '')
    : `${title}${poem.poetName ? ` — ${poem.poetName}` : ''}\n\n${lines.join('\n')}`;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-8 pb-36 sm:px-6 sm:pt-12 sm:pb-24">
      <nav aria-label="مسار التصفح" className="text-sm text-ink-soft">
        <Link href="/library" className="hover:text-ink hover:underline">
          المكتبة
        </Link>
        {poem.poetSlug && poem.poetName ? (
          <>
            <BreadcrumbSeparator />
            <Link href={`/poets/${poem.poetSlug}`} className="hover:text-ink hover:underline">
              {poem.poetName}
            </Link>
          </>
        ) : null}
      </nav>

      <header className="manuscript-frame mt-4 space-y-3 p-5 sm:p-8">
        <div aria-hidden="true" className="flex items-center gap-2">
          <span className="size-1.5 rotate-45 bg-rubric" />
          <span className="h-px flex-1 bg-line/70" />
        </div>
        <h1 className="font-verse text-3xl leading-[1.5] font-bold sm:text-4xl">{title}</h1>
        <p className="text-lg">
          {poem.poetSlug && poem.poetName ? (
            <Link href={`/poets/${poem.poetSlug}`} className="underline-offset-4 hover:underline">
              {poem.poetName}
            </Link>
          ) : (
            (poem.poetName ?? 'مجهول القائل')
          )}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          {poem.eraName ? <span className={chip}>{poem.eraName}</span> : null}
          {poem.meterName ? <span className={chip}>بحر {poem.meterName}</span> : null}
          {poem.rhymeLetter ? <span className={chip}>قافيتها {poem.rhymeLetter}</span> : null}
          <span className={`${chip} tabular-nums`}>
            {formatCount(poem.verses.length, VERSE_FORMS)}
          </span>
        </div>
        {trust}
      </header>

      <ReadingFontScope
        baseRem={1.65}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {poem.id ? (
              <FavoriteButton
                kind="poem"
                targetId={poem.id}
                label={title}
                compact
                className="justify-center px-3.5"
              />
            ) : null}
            <ShareButton
              title={title}
              text={shareText}
              path={curated ? `/poems/${poem.slug}` : null}
              appearance="pill"
            />
            {poem.id ? (
              <Link
                href={`/compose?poem=${poem.id}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:border-ink-soft"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
                  <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                  <path
                    d="M6 11a6 6 0 0 0 12 0M12 17v4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
                إضافة تسجيل
              </Link>
            ) : null}
          </div>
        }
      >
        {poem.completeness === 'excerpt' ? (
          <p className="mt-5 border-s-2 border-rubric ps-4 text-sm text-ink-soft">
            نعرض هنا {formatCount(poem.verses.length, VERSE_FORMS)} من القصيدة، لا القصيدة كاملة.
            الأرقام ترتيب البيت في المرجع حيث تحققنا منه، والنقاط موضع أبيات لم ننشرها.
          </p>
        ) : null}

        <ol className="mt-3 divide-y divide-line/60 border-y border-line/60" aria-label="الأبيات">
          {poem.verses.map((verse, index) => {
            const previous = poem.verses[index - 1];
            const gap =
              index > 0 &&
              verse.sourceLine !== null &&
              previous?.sourceLine !== null &&
              previous !== undefined &&
              verse.sourceLine !== (previous.sourceLine ?? 0) + 1;
            const number = verse.sourceLine ?? index + 1;
            return (
              <Fragment key={verse.id}>
                {gap ? (
                  <li
                    aria-hidden="true"
                    className="py-1 text-center text-xl tracking-[0.6em] text-ink-soft"
                  >
                    ⋯
                  </li>
                ) : null}
                <li
                  id={`v${verse.position}`}
                  className="grid scroll-mt-24 grid-cols-[1.75rem_1fr] items-start gap-1.5 py-4 sm:grid-cols-[2.5rem_1fr] sm:gap-2"
                >
                  {curated ? (
                    <Link
                      href={`/verses/${verse.id}`}
                      className="mt-2 text-xs text-ink-soft/70 tabular-nums hover:text-rubric sm:text-sm"
                      aria-label={`افتح البيت ${formatInteger(number)}`}
                    >
                      {formatInteger(number)}
                    </Link>
                  ) : (
                    <span className="mt-2 text-xs text-ink-soft/70 tabular-nums sm:text-sm">
                      {formatInteger(number)}
                    </span>
                  )}
                  <Verse
                    verseId={curated ? verse.id : undefined}
                    sadr={verse.sadr}
                    ajuz={verse.ajuz}
                    poetName={poem.poetName}
                    poemTitle={title}
                    sharePath={curated ? `/verses/${verse.id}` : null}
                  />
                </li>
              </Fragment>
            );
          })}
        </ol>
      </ReadingFontScope>

      {previousPoem || nextPoem ? (
        <nav
          aria-label={poem.poetName ? `قصائد ${poem.poetName}` : 'قصائد الشاعر'}
          className="mt-8 grid grid-cols-2 gap-3"
        >
          {previousPoem ? <NeighbourLink link={previousPoem} direction="prev" /> : <span />}
          {nextPoem ? <NeighbourLink link={nextPoem} direction="next" /> : null}
        </nav>
      ) : null}

      {children ? <div className="mt-6">{children}</div> : null}
    </div>
  );
}
