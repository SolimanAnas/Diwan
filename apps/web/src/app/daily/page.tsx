import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { connection } from 'next/server';
import { CompleteVerseGame } from '@/components/complete-verse-game';
import { DailySoundToggle } from '@/components/daily-sound-toggle';
import { DailyRefreshLink } from '@/components/daily-refresh-link';
import { DailyStage } from '@/components/daily-stage';
import { FavoriteVerseButton } from '@/components/favorite-verse-button';
import { ProvenancePanel } from '@/components/provenance-panel';
import { ShareButton } from '@/components/share-button';
import { TrustMarks, VerifiedSeal } from '@/components/trust-marks';
import { Verse } from '@/components/verse';
import { PoetProfileCard } from '@/components/poet-profile-card';
import { getCompleteVersePuzzle, getDailyVerse, getPoetOfTheDay } from '@/lib/daily';
import { buildDayKey } from '@/lib/daily-rules';
import { formatDate, formatHijriGregorian } from '@/lib/format';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({
  path: '/daily',
  title: 'بيت اليوم وتحدي أكمل البيت',
  description: 'بيت اليوم من الشعر العربي الموثّق، وشاعر اليوم، وتحدّي أكمل البيت اليومي.',
});

/** A non-negative shift from the query string (how far past today's pick to step). */
function parseShift(raw: string | string[] | undefined): number {
  const value = Number.parseInt(Array.isArray(raw) ? (raw[0] ?? '') : (raw ?? ''), 10);
  return Number.isFinite(value) && value > 0 ? Math.min(value, 9999) : 0;
}

export default async function DailyPage({ searchParams }: PageProps<'/daily'>) {
  await connection();
  const query = await searchParams;
  const verseShift = parseShift(query.verse);
  const poetShift = parseShift(query.poet);
  const refreshHref = (verse: number, poet: number) => {
    const params = new URLSearchParams();
    if (verse > 0) params.set('verse', String(verse));
    if (poet > 0) params.set('poet', String(poet));
    const qs = params.toString();
    return qs ? `/daily?${qs}` : '/daily';
  };
  const now = new Date();
  const dayKey = buildDayKey(now);
  const [daily, puzzle, poetDay] = await Promise.all([
    getDailyVerse(now, verseShift),
    getCompleteVersePuzzle({ dayKey }),
    getPoetOfTheDay(now, poetShift),
  ]);
  const poetDates = poetDay
    ? [
        formatHijriGregorian(poetDay.page.poet.birthYearAh, poetDay.page.poet.birthYearCe),
        formatHijriGregorian(poetDay.page.poet.deathYearAh, poetDay.page.poet.deathYearCe),
      ]
    : [];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-3 px-3 pt-2 pb-32 sm:space-y-6 sm:px-6 sm:pt-8">
      <header className="space-y-0.5 px-1">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-verse text-xl font-bold leading-tight sm:text-4xl">الورد اليومي</h1>
          <div className="flex items-center gap-2">
            <p className="text-xs whitespace-nowrap text-ink-soft sm:text-sm">{formatDate(now)}</p>
            <DailySoundToggle />
          </div>
        </div>
        <p className="text-xs leading-snug text-ink-soft sm:text-sm">
          بيتٌ موثّق، وشاعرٌ نتعرّف عليه، وتحدٍّ لإكمال البيت.
        </p>
      </header>

      <section aria-labelledby="daily-verse-heading" className="space-y-3">
        <h2 id="daily-verse-heading" className="sr-only">
          بيت اليوم
        </h2>

        {daily ? (
          <DailyStage
            action={
              <DailyRefreshLink href={refreshHref(verseShift + 1, poetShift)} label="بيت آخر" />
            }
            badge={
              daily.verse.provenance.verificationStatus === 'verified' ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-gilt/40 bg-gilt/10 py-0.5 pe-2 ps-1.5 text-xs font-semibold text-gilt">
                  <VerifiedSeal className="size-3.5" />
                  موثّق
                </span>
              ) : null
            }
          >
            <Verse
              sadr={daily.verse.sadr}
              ajuz={daily.verse.ajuz}
              className="verse-hero verse-tight"
              poetName={daily.verse.poet?.nameAr}
              poemTitle={daily.verse.poem.titleAr}
              sharePath={`/verses/${daily.verse.id}`}
            />

            <div className="text-center">
              <Image
                src="/brand/ornament-floral.webp"
                alt=""
                width={640}
                height={62}
                className="mx-auto mb-1.5 h-auto w-28 opacity-80"
              />
              <p className="font-verse text-lg font-bold leading-tight sm:text-2xl">
                {daily.verse.poet ? (
                  <Link
                    href={`/poets/${daily.verse.poet.slug}`}
                    className="underline-offset-8 hover:underline"
                  >
                    {daily.verse.poet.nameAr}
                  </Link>
                ) : (
                  'مجهول القائل'
                )}
              </p>
              {daily.verse.poem.titleAr ? (
                <p className="text-sm leading-snug text-ink-soft">
                  من{' '}
                  <Link
                    href={`/poems/${daily.verse.poem.slug}`}
                    className="underline-offset-4 hover:text-ink hover:underline"
                  >
                    «{daily.verse.poem.titleAr}»
                  </Link>
                </p>
              ) : null}
              {daily.verse.provenance.attributionConfidence !== 'established' ? (
                <TrustMarks
                  provenance={{
                    ...daily.verse.provenance,
                    verificationStatus: 'unreviewed',
                  }}
                  className="justify-center pt-1"
                />
              ) : null}

              <div
                className={`mt-3 grid items-stretch gap-2 ${daily.verse.poem.titleAr ? 'grid-cols-3' : 'grid-cols-2'}`}
              >
                {daily.verse.poem.titleAr ? (
                  <Link
                    href={`/poems/${daily.verse.poem.slug}`}
                    className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-(--radius-control) border border-line bg-surface px-2 text-sm font-medium text-ink transition-colors hover:border-ink-soft"
                  >
                    اقرأ القصيدة
                  </Link>
                ) : null}
                <div className="min-w-0">
                  <FavoriteVerseButton verseId={daily.verse.id} />
                </div>
                <div className="min-w-0">
                  <ShareButton
                    compact
                    title={daily.verse.poet?.nameAr ?? 'بيت اليوم'}
                    text={`${daily.verse.sadr} … ${daily.verse.ajuz ?? ''}`}
                    path={`/verses/${daily.verse.id}`}
                    verse={{
                      sadr: daily.verse.sadr,
                      ajuz: daily.verse.ajuz,
                      poetName: daily.verse.poet?.nameAr,
                      poemTitle: daily.verse.poem.titleAr,
                    }}
                  />
                </div>
              </div>
              <Link
                href={`/verses/${daily.verse.id}`}
                className="mt-1.5 inline-flex min-h-8 items-center text-xs text-ink-soft underline-offset-4 hover:text-ink hover:underline"
              >
                صفحة البيت ←
              </Link>
            </div>

            <ProvenancePanel
              poet={daily.verse.poet}
              poem={daily.verse.poem}
              rhymeLetter={daily.verse.rhymeLetter}
              provenance={daily.verse.provenance}
              summary="عن بيت اليوم ومصدره"
              embedded
            />
          </DailyStage>
        ) : (
          <p className="manuscript-frame p-4 text-center text-ink-soft">
            لا توجد أبيات موثّقة بعد لعرض بيت اليوم.
          </p>
        )}
      </section>

      {poetDay ? (
        <section aria-labelledby="daily-poet-heading">
          <h2 id="daily-poet-heading" className="sr-only">
            شاعر اليوم
          </h2>
          <div className="manuscript-frame space-y-2.5 p-4 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft">
                  <span aria-hidden="true" className="size-1.5 rotate-45 bg-rubric" />
                  شاعر اليوم
                </p>
                <p className="font-verse text-2xl leading-tight font-bold sm:text-3xl">
                  <Link
                    href={`/poets/${poetDay.page.poet.slug}`}
                    className="underline-offset-8 hover:underline"
                  >
                    {poetDay.page.poet.nameAr}
                  </Link>
                </p>
                <p className="text-sm text-ink-soft">
                  {[poetDay.profile.epithet, poetDay.page.poet.eraName, poetDay.profile.place]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {poetDates.some(Boolean) ? (
                  <p className="text-xs text-ink-soft">
                    {[
                      poetDates[0] ? `وُلد ${poetDates[0]}` : null,
                      poetDates[1] ? `تُوفي ${poetDates[1]}` : null,
                    ]
                      .filter(Boolean)
                      .join('، ')}
                  </p>
                ) : null}
              </div>
              <DailyRefreshLink href={refreshHref(verseShift, poetShift + 1)} label="شاعر آخر" />
            </div>
            <PoetProfileCard profile={poetDay.profile} />
            {poetDay.featured ? (
              <div className="rounded-(--radius-control) border border-line/80 bg-paper/75 px-3 py-2 text-center">
                <Verse
                  sadr={poetDay.featured.firstSadr}
                  ajuz={poetDay.featured.firstAjuz}
                  className="verse-compact"
                />
                <Link
                  href={`/poems/${poetDay.featured.slug}`}
                  className="mt-1 inline-flex min-h-8 items-center text-xs text-ink-soft underline-offset-4 hover:text-ink hover:underline"
                >
                  من «{poetDay.featured.titleAr ?? 'القصيدة'}» ←
                </Link>
              </div>
            ) : null}
            <Link
              href={`/poets/${poetDay.page.poet.slug}`}
              className="inline-flex h-10 w-full items-center justify-center rounded-(--radius-control) border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:border-ink-soft"
            >
              صفحة الشاعر وقصائده
            </Link>
          </div>
        </section>
      ) : null}

      {puzzle ? (
        <section aria-label="أكمل البيت">
          <CompleteVerseGame initialPuzzle={puzzle} />
        </section>
      ) : null}
    </div>
  );
}
