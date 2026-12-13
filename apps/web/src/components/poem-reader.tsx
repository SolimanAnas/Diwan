import type { PoetProfile } from '@workspace/db/poet-profile';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Fragment } from 'react';
import { BreadcrumbSeparator } from '@/components/breadcrumb-separator';
import { FavoriteButton } from '@/components/favorite-button';
import { PoemTasmee } from '@/components/poem-tasmee';
import { PoetProfileCard } from '@/components/poet-profile-card';
import { ReadingFontScope } from '@/components/reading-font-scope';
import { ShareButton } from '@/components/share-button';
import { Verse } from '@/components/verse';
import { formatCount, formatInteger, VERSE_FORMS } from '@/lib/format';
import type { VerseGloss } from '@/lib/verse-gloss-segments';
import { poemDisplayTitle } from '@/lib/poem-title';

export interface ReaderVerse {
  id: string;
  position: number;
  sourceLine: number | null;
  sadr: string;
  ajuz: string | null;
  glosses?: VerseGloss[];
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

const readerAction =
  'inline-flex min-h-11 min-w-0 items-center justify-center gap-x-1.5 rounded-full border border-line bg-surface px-2 py-1.5 text-center text-sm font-medium text-ink transition-colors hover:border-ink-soft';

const chip = 'rounded-full border border-line bg-paper px-2.5 py-0.5';

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path
        d="M6 11a6 6 0 0 0 12 0M12 17v4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function TasmeeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0">
      <path
        d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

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
 * (save · share · recordings · font size), numbered verses on an open canvas, readers'
 * recordings, neighbouring poems, and a footer slot for provenance.
 */
export function PoemReader({
  poem,
  curated,
  trust,
  previousPoem,
  nextPoem,
  recordings,
  recordingCount = 0,
  recordable = false,
  poetProfile = null,
  children,
}: {
  poem: ReaderPoem;
  /** Curated poems have verse pages and a shareable page of their own. */
  curated: boolean;
  trust?: ReactNode;
  previousPoem?: ReaderPoemLink | null;
  nextPoem?: ReaderPoemLink | null;
  /** Readers' published recordings of this poem (curated poems only). */
  recordings?: ReactNode;
  recordingCount?: number;
  /** Show the recordings section and «أضف تسجيلك» (database-backed curated poems). */
  recordable?: boolean;
  /** The poet's written biography, when the library has one. */
  poetProfile?: PoetProfile | null;
  children?: ReactNode;
}) {
  const canRecord = recordable && curated && poem.id !== null;
  const first = poem.verses[0];
  const title = poemDisplayTitle(poem.titleAr, first?.sadr);
  const lines = poem.verses.map((verse) =>
    verse.ajuz ? `${verse.sadr} … ${verse.ajuz}` : verse.sadr,
  );
  const shareText = curated
    ? (lines[0] ?? '')
    : `${title}${poem.poetName ? ` — ${poem.poetName}` : ''}\n\n${lines.join('\n')}`;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-4 pb-32 sm:px-6 sm:pt-8 sm:pb-24">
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

      <header className="manuscript-frame mt-3 space-y-3 p-4 text-center sm:p-7">
        <div aria-hidden="true" className="flex items-center justify-center gap-2.5">
          <span className="h-px flex-1 bg-line/70" />
          <span className="size-1.5 rotate-45 bg-rubric" />
          <span className="h-px flex-1 bg-line/70" />
        </div>
        <h1 className="font-verse text-2xl font-bold leading-[1.45] sm:text-4xl">{title}</h1>
        <p className="text-base font-medium text-rubric sm:text-lg">
          {poem.poetSlug && poem.poetName ? (
            <Link href={`/poets/${poem.poetSlug}`} className="underline-offset-4 hover:underline">
              {poem.poetName}
            </Link>
          ) : (
            (poem.poetName ?? 'مجهول القائل')
          )}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs text-ink-soft sm:text-sm">
          {poem.eraName ? <span className={chip}>{poem.eraName}</span> : null}
          {poem.meterName ? <span className={chip}>بحر {poem.meterName}</span> : null}
          {poem.rhymeLetter ? <span className={chip}>القافية: {poem.rhymeLetter}</span> : null}
          <span className={`${chip} tabular-nums`}>
            {formatCount(poem.verses.length, VERSE_FORMS)}
          </span>
        </div>
        {trust ? <div className="flex justify-center">{trust}</div> : null}
      </header>

      <ReadingFontScope
        baseRem={1.65}
        actions={
          <div
            role="group"
            aria-label="أدوات القصيدة"
            className={`grid min-w-0 grid-cols-2 items-start gap-2 ${
              canRecord
                ? '@min-[30rem]/reader:grid-cols-4'
                : poem.id
                  ? '@min-[22rem]/reader:grid-cols-3'
                  : ''
            }`}
          >
            {poem.id ? (
              <FavoriteButton kind="poem" targetId={poem.id} label={title} compact />
            ) : null}
            <ShareButton
              title={title}
              text={shareText}
              path={curated ? `/poems/${poem.slug}` : null}
              appearance="pill"
              compact
            />
            <a href="#tasmee" className={readerAction}>
              <TasmeeIcon />
              تسميع
            </a>
            {canRecord ? (
              <a href="#recordings" className={`${readerAction} flex-wrap`}>
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <MicIcon />
                  <span className="wrap-anywhere">التسجيلات</span>
                </span>
                {recordingCount > 0 ? (
                  <span className="rounded-full bg-rubric/10 px-1.5 text-xs text-rubric tabular-nums">
                    {formatInteger(recordingCount)}
                  </span>
                ) : null}
              </a>
            ) : null}
          </div>
        }
      >
        <div className="manuscript-frame mt-3 overflow-hidden px-3 py-2 sm:px-6 sm:py-4">
          {poem.completeness === 'excerpt' ? (
            <p className="mb-3 border-s-2 border-rubric ps-3 text-xs leading-relaxed text-ink-soft sm:text-sm">
              نعرض هنا {formatCount(poem.verses.length, VERSE_FORMS)} من القصيدة، لا القصيدة كاملة.
              الأرقام ترتيب البيت في المرجع حيث تحققنا منه، والنقاط موضع أبيات لم ننشرها.
            </p>
          ) : null}

          <p className="border-b border-line/50 pb-2 text-center text-xs text-ink-soft">
            اضغط مطوّلًا على أي بيت لحفظه أو مشاركته بطاقةً
            {poem.verses.some((verse) => verse.glosses?.length) ? (
              <span className="mt-1 block">
                اضغط على الكلمة التي تحتها خط لقراءة معناها في البيت.
              </span>
            ) : null}
          </p>

          <ol className="divide-y divide-line/60" aria-label="الأبيات">
            {poem.verses.map((verse, index) => {
              const previous = poem.verses[index - 1];
              const gap =
                index > 0 &&
                verse.sourceLine !== null &&
                previous?.sourceLine !== null &&
                previous !== undefined &&
                verse.sourceLine !== (previous.sourceLine ?? 0) + 1;
              const number = verse.sourceLine ?? index + 1;
              const numBadgeClass =
                'grid size-7 place-items-center rounded-full border border-line/75 bg-paper text-xs font-medium text-ink-soft tabular-nums transition-colors hover:border-rubric hover:text-rubric';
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
                    className="grid scroll-mt-24 grid-cols-[2rem_minmax(0,1fr)] items-center gap-2 py-3.5 sm:grid-cols-[2.5rem_minmax(0,1fr)] sm:gap-3 sm:py-4 lg:scroll-mt-36"
                  >
                    {curated ? (
                      <Link
                        href={`/verses/${verse.id}`}
                        className={numBadgeClass}
                        aria-label={`افتح البيت ${formatInteger(number)}`}
                      >
                        {formatInteger(number)}
                      </Link>
                    ) : (
                      <span className={numBadgeClass}>{formatInteger(number)}</span>
                    )}
                    <Verse
                      verseId={curated ? verse.id : undefined}
                      glosses={verse.glosses}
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
        </div>
      </ReadingFontScope>

      <PoemTasmee verses={poem.verses} />

      {poetProfile && poem.poetSlug ? (
        <section aria-labelledby="about-poet-heading" className="manuscript-frame mt-6 p-4 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <h2 id="about-poet-heading" className="font-verse text-xl font-bold sm:text-2xl">
              عن الشاعر
            </h2>
            {poetProfile.epithet ? (
              <p className="text-sm text-ink-soft">{poetProfile.epithet}</p>
            ) : null}
          </div>
          <PoetProfileCard profile={poetProfile} className="mt-2" />
          <Link
            href={`/poets/${poem.poetSlug}`}
            className="mt-3 inline-flex min-h-10 items-center text-sm font-medium text-rubric underline-offset-4 hover:underline"
          >
            السيرة كاملة ←
          </Link>
        </section>
      ) : null}

      {canRecord ? (
        <section
          id="recordings"
          aria-labelledby="recordings-heading"
          className="manuscript-frame mt-6 scroll-mt-20 p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="recordings-heading"
                className="flex items-center gap-2 font-verse text-xl font-bold"
              >
                <MicIcon />
                التسجيلات
                {recordingCount > 0 ? (
                  <span className="font-sans text-sm font-normal text-ink-soft tabular-nums">
                    ({formatInteger(recordingCount)})
                  </span>
                ) : null}
              </h2>
              <p className="mt-0.5 text-sm text-ink-soft">أصوات القرّاء وهم يُلقون هذه القصيدة.</p>
            </div>
            <Link
              href={`/compose?poem=${poem.id}`}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-action px-4 text-sm font-semibold text-on-action transition-opacity hover:opacity-90"
            >
              <MicIcon />
              أضف تسجيلك
            </Link>
          </div>
          {recordingCount > 0 && recordings ? (
            <div className="mt-4 divide-y divide-line/70 border-t border-line/70">{recordings}</div>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-line bg-paper/60 p-4 text-center text-sm text-ink-soft">
              لا تسجيلات لهذه القصيدة بعد. كن أول من يُلقيها.
            </p>
          )}
        </section>
      ) : null}

      {previousPoem || nextPoem ? (
        <nav
          aria-label={poem.poetName ? `قصائد ${poem.poetName}` : 'قصائد الشاعر'}
          className="mt-8 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3"
        >
          {previousPoem ? <NeighbourLink link={previousPoem} direction="prev" /> : <span />}
          {nextPoem ? <NeighbourLink link={nextPoem} direction="next" /> : null}
        </nav>
      ) : null}

      {children ? <div className="mt-6">{children}</div> : null}
    </div>
  );
}
