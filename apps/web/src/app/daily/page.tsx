import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { connection } from 'next/server';
import { CompleteVerseGame } from '@/components/complete-verse-game';
import { DailyStage } from '@/components/daily-stage';
import { ProvenancePanel } from '@/components/provenance-panel';
import { ShareButton } from '@/components/share-button';
import { TrustMarks } from '@/components/trust-marks';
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
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 pt-4 pb-36 sm:space-y-8 sm:px-6 sm:pt-10">
      <header className="space-y-1">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-verse text-2xl font-bold sm:text-4xl">الورد اليومي</h1>
          <p className="text-xs whitespace-nowrap text-ink-soft sm:text-sm">{formatDate(now)}</p>
        </div>
        <p className="text-sm text-ink-soft">بيتٌ موثّق كل يوم، وتحدٍّ لإكماله.</p>
      </header>

      <section aria-labelledby="daily-verse-heading" className="space-y-6">
        <h2 id="daily-verse-heading" className="sr-only">
          بيت اليوم
        </h2>

        {daily ? (
          <DailyStage>
            <Verse
              sadr={daily.verse.sadr}
              ajuz={daily.verse.ajuz}
              className="verse-hero"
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
                className="mx-auto mb-3 h-auto w-40 opacity-80"
              />
              <p className="font-verse text-xl font-bold sm:text-2xl">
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
                <p className="mt-1 text-ink-soft">
                  من{' '}
                  <Link
                    href={`/poems/${daily.verse.poem.slug}`}
                    className="underline-offset-4 hover:text-ink hover:underline"
                  >
                    «{daily.verse.poem.titleAr}»
                  </Link>
                </p>
              ) : null}
              <TrustMarks provenance={daily.verse.provenance} className="justify-center pt-2" />

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                {daily.verse.poem.titleAr ? (
                  <Link
                    href={`/poems/${daily.verse.poem.slug}`}
                    className="inline-flex min-h-10 items-center rounded-full bg-action px-5 text-sm font-medium text-on-action transition-colors hover:bg-action/90"
                  >
                    اقرأ القصيدة كاملة
                  </Link>
                ) : null}
                <ShareButton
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
                <Link
                  href={`/verses/${daily.verse.id}`}
                  className="inline-flex min-h-10 items-center text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline"
                >
                  صفحة البيت ←
                </Link>
              </div>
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
          <p className="manuscript-frame p-6 text-center text-ink-soft">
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
