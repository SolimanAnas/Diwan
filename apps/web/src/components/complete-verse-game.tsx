'use client';

import { Glyph } from '@/components/glyph';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Verse } from '@/components/verse';
import type { CompleteVersePuzzle } from '@/lib/daily';
import { duelSound } from '@/lib/duels/duel-sound';
import { formatStreakDays } from '@/lib/format';

interface StreakState {
  lastSolvedDay: string | null;
  streak: number;
  dailyChoiceId: string | null;
}

const STORAGE_KEY = 'diwan_daily_complete_v1';
const SERVER_SNAPSHOT = JSON.stringify({
  lastSolvedDay: null,
  streak: 0,
  dailyChoiceId: null,
} satisfies StreakState);

const listeners = new Set<() => void>();

function subscribeStreak(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getStreakSnapshot(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? SERVER_SNAPSHOT;
  } catch {
    return SERVER_SNAPSHOT;
  }
}

function parseStreak(raw: string): StreakState {
  try {
    return JSON.parse(raw) as StreakState;
  } catch {
    return { lastSolvedDay: null, streak: 0, dailyChoiceId: null };
  }
}

export function CompleteVerseGame({ initialPuzzle }: { initialPuzzle: CompleteVersePuzzle }) {
  const [puzzle, setPuzzle] = useState(initialPuzzle);
  const [practiceChoiceId, setPracticeChoiceId] = useState<string | null>(null);
  const [loadingNext, setLoadingNext] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rawStreak = useSyncExternalStore(subscribeStreak, getStreakSnapshot, () => SERVER_SNAPSHOT);
  const saved = parseStreak(rawStreak);
  const streak = saved.streak;
  const isDailyMode = Boolean(puzzle.dayKey);
  const selectedId =
    isDailyMode && saved.lastSolvedDay === puzzle.dayKey ? saved.dailyChoiceId : practiceChoiceId;

  const answered = selectedId !== null;
  const isCorrect = selectedId === puzzle.correctId;
  const correctOption = puzzle.options.find((o) => o.id === puzzle.correctId);

  function handleSelect(optionId: string) {
    if (answered) return;
    duelSound.unlock();
    duelSound.play(optionId === puzzle.correctId ? 'win' : 'mistake');
    if (puzzle.dayKey) {
      const correct = optionId === puzzle.correctId;
      const nextStreak =
        saved.lastSolvedDay === puzzle.dayKey ? saved.streak : correct ? saved.streak + 1 : 0;
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            lastSolvedDay: puzzle.dayKey,
            streak: nextStreak,
            dailyChoiceId: optionId,
          } satisfies StreakState),
        );
        listeners.forEach((l) => l());
      } catch {
        // Ignore storage quota errors
      }
    } else {
      setPracticeChoiceId(optionId);
    }
  }

  async function handlePracticeNext() {
    duelSound.unlock();
    duelSound.play('opponentVerse');
    setLoadingNext(true);
    setError(null);
    try {
      const response = await fetch(`/api/daily/complete?exclude=${encodeURIComponent(puzzle.id)}`, {
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(String(response.status));
      const next = (await response.json()) as CompleteVersePuzzle;
      setPuzzle(next);
      setPracticeChoiceId(null);
    } catch {
      setError('تعذّر تحميل تحدٍّ جديد. تحقّق من الاتصال وحاول مرة أخرى.');
    } finally {
      setLoadingNext(false);
    }
  }

  const hints = [
    puzzle.poem.meterName ? `بحر ${puzzle.poem.meterName}` : null,
    puzzle.rhymeLetter ? `قافية ${puzzle.rhymeLetter}` : null,
  ].filter(Boolean);

  return (
    <div className="manuscript-frame p-3.5 sm:p-8">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium leading-none text-ink-soft">
            <span aria-hidden="true" className="size-1.5 rotate-45 bg-rubric" />
            <span>{puzzle.dayKey ? 'تحدّي اليوم' : 'وضع التدريب'}</span>
          </span>
          <h2 className="mt-0.5 font-verse text-xl font-bold leading-tight sm:text-3xl">
            أكمل البيت
          </h2>
        </div>

        {streak > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-gilt/40 bg-gilt/10 py-0.5 pe-2.5 ps-1 text-xs font-semibold text-gilt tabular-nums">
            <Glyph name="streak" className="size-5" />
            {formatStreakDays(streak)}
          </span>
        ) : null}
      </div>

      {hints.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {hints.map((hint) => (
            <li
              key={hint}
              className="rounded-full border border-line bg-paper/70 px-2.5 py-0.5 text-xs leading-5 text-ink-soft"
            >
              {hint}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-3 rounded-(--radius-control) bg-paper/75 px-3 py-3 text-center sm:p-5">
        {answered && correctOption ? (
          <Verse
            sadr={puzzle.sadr}
            ajuz={correctOption.ajuz}
            poetName={puzzle.poet?.nameAr}
            poemTitle={puzzle.poem.titleAr}
            sharePath={`/verses/${puzzle.id}`}
          />
        ) : (
          <div className="space-y-0.5">
            <p className="font-verse text-xl font-bold leading-snug text-ink sm:text-3xl">
              {puzzle.sadr}
            </p>
            <p
              aria-label="اختر العجز الصحيح"
              className="font-verse text-lg leading-snug text-rubric/80 sm:text-xl"
            >
              … … …
            </p>
          </div>
        )}
      </div>

      <div className="mt-3 grid gap-1.5" role="group" aria-label="خيارات إكمال البيت">
        {puzzle.options.map((option) => {
          const isThisCorrect = option.id === puzzle.correctId;
          const isThisSelected = option.id === selectedId;

          let stateClass =
            'border-line bg-surface/85 text-ink hover:border-rubric/60 hover:shadow-sm';
          if (answered) {
            if (isThisCorrect) {
              stateClass = 'border-success bg-success/12 text-ink font-semibold';
            } else if (isThisSelected) {
              stateClass = 'border-danger bg-danger/10 text-ink';
            } else {
              stateClass = 'border-line/60 bg-paper/50 text-ink-soft opacity-70';
            }
          }

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => handleSelect(option.id)}
              disabled={answered}
              className={`min-h-11 w-full cursor-pointer rounded-(--radius-control) border px-3 py-1.5 text-start font-verse text-base leading-snug transition-all duration-150 motion-safe:active:scale-[0.99] disabled:cursor-default sm:min-h-13 sm:px-4 sm:py-3 sm:text-xl ${stateClass}`}
            >
              <span className="flex items-center justify-between gap-3">
                <span>{option.ajuz}</span>
                {answered && isThisCorrect ? (
                  <span aria-hidden="true" className="shrink-0 text-lg font-bold text-success">
                    ✓
                  </span>
                ) : answered && isThisSelected ? (
                  <span aria-hidden="true" className="shrink-0 text-lg font-bold text-danger">
                    ✕
                  </span>
                ) : null}
              </span>
              {answered && isThisCorrect ? <span className="sr-only">الإجابة الصحيحة</span> : null}
              {answered && !isThisCorrect && isThisSelected ? (
                <span className="sr-only">إجابتك، وليست صحيحة</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {answered ? (
        <div className="mt-3 space-y-2 rounded-(--radius-control) border border-line/70 bg-paper/60 px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
            <p className={`text-sm font-semibold ${isCorrect ? 'text-success' : 'text-danger'}`}>
              {isCorrect ? 'أحسنت! إجابة صحيحة.' : 'ليست هذه؛ البيت الصحيح موضّح أعلاه.'}
            </p>
            <div className="text-sm text-ink-soft">
              {puzzle.poet ? (
                <Link
                  href={`/poets/${puzzle.poet.slug}`}
                  className="font-semibold text-ink underline-offset-4 hover:underline"
                >
                  {puzzle.poet.nameAr}
                </Link>
              ) : (
                'شاعر غير مسمّى'
              )}
              {puzzle.poem.titleAr ? (
                <>
                  {' · '}
                  <Link
                    href={`/poems/${puzzle.poem.slug}`}
                    className="underline-offset-4 hover:text-ink hover:underline"
                  >
                    «{puzzle.poem.titleAr}»
                  </Link>
                </>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <Button
              variant="secondary"
              onClick={handlePracticeNext}
              disabled={loadingNext}
              className="min-h-10"
            >
              {loadingNext ? 'جارٍ التحميل…' : 'تدرّب على بيت آخر'}
            </Button>
            <Link
              href={`/verses/${puzzle.id}`}
              className="text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline"
            >
              صفحة البيت ←
            </Link>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
