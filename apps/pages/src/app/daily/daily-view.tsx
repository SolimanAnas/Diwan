'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/button';
import { DailyStage } from '@/components/daily-stage';
import { LibraryGate } from '@/components/use-library';
import { SaveButton } from '@/components/save-button';
import { Verse } from '@/components/verse';
import { DailyRefreshButton } from '@/components/daily-refresh-button';
import { PoetProfileCard } from '@/components/poet-profile-card';
import {
  completeVersePuzzle,
  dailyVerse,
  poetOfTheDay,
  verseHints,
  type Puzzle,
} from '@/lib/client/daily';
import { buildDayKey } from '@/lib/client/daily-rules';
import { poemOf, poetOf, type ClientLibrary } from '@/lib/client/library';
import { updateState, useLocalState } from '@/lib/client/store';
import { withBase } from '@/lib/paths';
import { formatDate, formatInteger } from '@/lib/format';

export function DailyView() {
  return <LibraryGate>{(library) => <Daily library={library} />}</LibraryGate>;
}

function Daily({ library }: { library: ClientLibrary }) {
  const now = new Date();
  const dayKey = buildDayKey(now);
  // How far past today's picks the refresh buttons have stepped (0 = what everyone sees today).
  const [verseShift, setVerseShift] = useState(0);
  const [poetShift, setPoetShift] = useState(0);
  const verse = dailyVerse(library, dayKey, verseShift);
  const poet = verse ? poetOf(library, verse) : null;
  const poem = verse ? poemOf(library, verse) : null;
  const poetDay = poetOfTheDay(library, dayKey, poetShift);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-3 pb-10 pt-4 sm:space-y-8 sm:px-6 sm:pb-14 sm:pt-14">
      <header className="space-y-2">
        <p className="text-sm text-ink-soft">{formatDate(now)}</p>
        <h1 className="font-verse text-3xl font-bold sm:text-4xl">الورد اليومي</h1>
        <p className="text-ink-soft">بيتٌ موثّق، وشاعرٌ نتعرّف عليه، وتحدّي «أكمل البيت».</p>
      </header>

      {verse && poem ? (
        <section aria-labelledby="daily-verse-heading" className="space-y-6">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="size-1.5 rotate-45 bg-rubric" />
            <h2 id="daily-verse-heading" className="font-verse text-2xl font-bold">
              بيت اليوم
            </h2>
          </div>
          <DailyStage
            action={
              <DailyRefreshButton onClick={() => setVerseShift((n) => n + 1)} label="بيت آخر" />
            }
          >
            <Verse
              sadr={verse.sadr}
              ajuz={verse.ajuz}
              className="verse-hero"
              poetName={poet?.name}
              poemTitle={poem.title}
            />
            <div className="text-center">
              <Image
                src={withBase('/brand/ornament-floral.webp')}
                alt=""
                width={640}
                height={62}
                className="mx-auto mb-5 h-auto w-48"
              />
              <p className="font-verse text-2xl font-bold">
                {poet ? (
                  <Link
                    href={`/poets/${poet.slug}/`}
                    className="underline-offset-8 hover:underline"
                  >
                    {poet.name}
                  </Link>
                ) : (
                  'مجهول القائل'
                )}
              </p>
              <p className="mt-1 text-ink-soft">
                من{' '}
                <Link
                  href={`/poems/${poem.slug}/#v${verse.position}`}
                  className="underline-offset-4 hover:text-ink hover:underline"
                >
                  «{poem.title}»
                </Link>
              </p>
              <div className="mt-5 flex justify-center">
                <SaveButton kind="verses" id={verse.id} label="البيت" />
              </div>
            </div>
          </DailyStage>
        </section>
      ) : null}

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
                    href={`/poets/${poetDay.poet.slug}/`}
                    className="underline-offset-8 hover:underline"
                  >
                    {poetDay.poet.name}
                  </Link>
                </p>
                <p className="text-sm text-ink-soft">
                  {[poetDay.profile.epithet, poetDay.poet.era, poetDay.profile.place]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <DailyRefreshButton onClick={() => setPoetShift((n) => n + 1)} label="شاعر آخر" />
            </div>
            <PoetProfileCard profile={poetDay.profile} />
            {poetDay.verse && poetDay.poem ? (
              <div className="rounded-(--radius-control) border border-line/80 bg-paper/75 px-3 py-2 text-center">
                <Verse
                  sadr={poetDay.verse.sadr}
                  ajuz={poetDay.verse.ajuz}
                  className="verse-compact"
                />
                <Link
                  href={`/poems/${poetDay.poem.slug}/`}
                  className="mt-1 inline-flex min-h-8 items-center text-xs text-ink-soft underline-offset-4 hover:text-ink hover:underline"
                >
                  من «{poetDay.poem.title || 'القصيدة'}» ←
                </Link>
              </div>
            ) : null}
            <Link
              href={`/poets/${poetDay.poet.slug}/`}
              className="inline-flex h-10 w-full items-center justify-center rounded-(--radius-control) border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:border-ink-soft"
            >
              صفحة الشاعر وقصائده
            </Link>
          </div>
        </section>
      ) : null}

      <section aria-label="أكمل البيت">
        <CompleteVerseGame library={library} dayKey={dayKey} />
      </section>
    </div>
  );
}

function CompleteVerseGame({ library, dayKey }: { library: ClientLibrary; dayKey: string }) {
  const state = useLocalState();
  const [puzzle, setPuzzle] = useState<Puzzle | null>(() => completeVersePuzzle(library, dayKey));
  const [practiceChoice, setPracticeChoice] = useState<string | null>(null);
  if (!puzzle) return null;

  const daily = puzzle.dayKey !== null;
  const solvedToday = state.daily.lastSolvedDay === dayKey;
  const selected = daily ? (solvedToday ? state.daily.choice : null) : practiceChoice;
  const answered = selected !== null;
  const correct = selected === puzzle.verse.id;
  const poet = poetOf(library, puzzle.verse);
  const poem = poemOf(library, puzzle.verse);
  const hints = verseHints(library, puzzle.verse);
  const streak = state.daily.streak;

  function choose(optionId: string) {
    if (answered) return;
    if (daily) {
      updateState((current) => ({
        ...current,
        daily: {
          lastSolvedDay: dayKey,
          choice: optionId,
          streak: optionId === puzzle!.verse.id ? current.daily.streak + 1 : 0,
        },
      }));
    } else {
      setPracticeChoice(optionId);
    }
  }

  return (
    <div className="manuscript-frame p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-2 text-xs font-medium text-ink-soft">
            <span aria-hidden="true" className="size-1.5 rotate-45 bg-rubric" />
            {daily ? 'تحدّي اليوم' : 'وضع التدريب'}
          </span>
          <h2 className="mt-1 font-verse text-2xl font-bold sm:text-3xl">أكمل البيت</h2>
        </div>
        {streak > 0 ? (
          <span className="rounded-full border border-gilt/40 bg-gilt/10 px-3.5 py-1 text-xs font-semibold text-gilt tabular-nums">
            سلسلة {formatInteger(streak)} {streak === 1 ? 'يوم' : 'أيام'}
          </span>
        ) : null}
      </div>
      {hints.length > 0 ? <p className="mt-2 text-sm text-ink-soft">{hints.join(' · ')}</p> : null}

      <div className="mt-6 rounded-(--radius-control) border border-line/80 bg-paper/75 p-5 text-center">
        {answered ? (
          <Verse
            sadr={puzzle.verse.sadr}
            ajuz={puzzle.verse.ajuz}
            poetName={poet?.name}
            poemTitle={poem.title}
          />
        ) : (
          <div className="space-y-2">
            <p className="font-verse text-2xl font-bold leading-relaxed text-ink sm:text-3xl">
              {puzzle.verse.sadr}
            </p>
            <p className="font-verse text-lg text-ink-soft">… اختر العجز الصحيح …</p>
          </div>
        )}
      </div>

      <div className="mt-5 grid gap-2.5" role="group" aria-label="خيارات إكمال البيت">
        {puzzle.options.map((option) => {
          let stateClass =
            'border-line bg-surface/85 text-ink hover:border-rubric/60 hover:-translate-y-0.5 hover:shadow-sm';
          if (answered) {
            if (option.id === puzzle.verse.id)
              stateClass = 'border-success bg-success/12 text-ink font-semibold';
            else if (option.id === selected) stateClass = 'border-danger bg-danger/10 text-ink';
            else stateClass = 'border-line/60 bg-paper/50 text-ink-soft opacity-70';
          }
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => choose(option.id)}
              disabled={answered}
              className={`min-h-13 w-full cursor-pointer rounded-(--radius-control) border px-4 py-3 text-start font-verse text-lg leading-relaxed transition-all duration-150 motion-safe:active:scale-[0.99] disabled:cursor-default sm:text-xl ${stateClass}`}
            >
              {option.ajuz}
            </button>
          );
        })}
      </div>

      {answered ? (
        <div className="mt-6 space-y-4 border-t border-line/70 pt-5">
          <p className={`text-sm font-semibold ${correct ? 'text-success' : 'text-danger'}`}>
            {correct ? 'أحسنت! إجابة صحيحة.' : 'ليست هذه؛ البيت الصحيح موضّح أعلاه.'}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                setPuzzle(completeVersePuzzle(library, null, puzzle.verse.id));
                setPracticeChoice(null);
              }}
            >
              تحدٍّ آخر (تدريب)
            </Button>
            <Link
              href={`/poems/${poem.slug}/#v${puzzle.verse.position}`}
              className="text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline"
            >
              القصيدة ←
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
