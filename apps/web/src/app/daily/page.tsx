import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { connection } from 'next/server';
import { CompleteVerseGame } from '@/components/complete-verse-game';
import { DailySoundToggle } from '@/components/daily-sound-toggle';
import { DailyStage } from '@/components/daily-stage';
import { FavoriteVerseButton } from '@/components/favorite-verse-button';
import { ProvenancePanel } from '@/components/provenance-panel';
import { ShareButton } from '@/components/share-button';
import { TrustMarks, VerifiedSeal } from '@/components/trust-marks';
import { Verse } from '@/components/verse';
import { getCompleteVersePuzzle, getDailyVerse } from '@/lib/daily';
import { buildDayKey } from '@/lib/daily-rules';
import { formatDate } from '@/lib/format';

export const metadata: Metadata = {
  title: 'بيت اليوم وأكمل البيت',
  description: 'بيت اليوم من الشعر العربي الموثّق وتحدّي أكمل البيت اليومي.',
};

export default async function DailyPage() {
  await connection();
  const now = new Date();
  const dayKey = buildDayKey(now);
  const [daily, puzzle] = await Promise.all([
    getDailyVerse(now),
    getCompleteVersePuzzle({ dayKey }),
  ]);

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
          بيتٌ موثّق كل يوم، وتحدٍّ لإكماله.
        </p>
      </header>

      <section aria-labelledby="daily-verse-heading" className="space-y-3">
        <h2 id="daily-verse-heading" className="sr-only">
          بيت اليوم
        </h2>

        {daily ? (
          <DailyStage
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

      {puzzle ? (
        <section aria-label="أكمل البيت">
          <CompleteVerseGame initialPuzzle={puzzle} />
        </section>
      ) : null}
    </div>
  );
}
