'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/button';
import { FullAppNote } from '@/components/full-app-note';
import { createDuel, trimDuels } from '@/lib/client/duel';
import {
  BOT_LEVELS,
  BOT_NOTE,
  BOT_PROFILES,
  DUEL_LETTERS,
  MODE_DESCRIPTIONS,
  MODE_LABELS,
  STRIKE_OPTIONS,
  TURN_SECONDS_OPTIONS,
  type BotLevel,
} from '@/lib/client/duel-meta';
import { updateState, useLocalState } from '@/lib/client/store';
import { formatInteger, formatRelativeTime } from '@/lib/format';

const TONE = {
  green: 'border-success/50 bg-success/10',
  amber: 'border-gilt/50 bg-gilt/10',
  red: 'border-rubric/50 bg-rubric/10',
} as const;

export function DuelLobby() {
  const router = useRouter();
  const state = useLocalState();
  const [mode, setMode] = useState<'last_letter' | 'same_letter'>('last_letter');
  const [letter, setLetter] = useState<string>('ب');
  const [level, setLevel] = useState<BotLevel>('medium');
  const [turnSeconds, setTurnSeconds] = useState<number>(60);
  const [strikes, setStrikes] = useState<number>(3);

  const duels = Object.values(state.duels).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const active = duels.find((duel) => duel.state.status === 'active');
  const career = state.career;

  function start() {
    const duel = createDuel({
      mode,
      letter: mode === 'same_letter' ? letter : null,
      botLevel: level,
      turnSeconds,
      strikesToLose: strikes,
    });
    updateState((current) => ({
      ...current,
      duels: trimDuels({ ...current.duels, [duel.id]: duel }),
    }));
    router.push(`/duels/play/?id=${duel.id}`);
  }

  const chip = (selected: boolean) =>
    `min-h-11 rounded-full border px-4 text-sm ${
      selected
        ? 'border-rubric bg-rubric/10 font-semibold'
        : 'border-line bg-surface text-ink-soft hover:border-ink-soft'
    }`;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
      <header className="space-y-2">
        <h1 className="font-verse text-3xl font-bold sm:text-4xl">السجال الشعري</h1>
        <p className="max-w-[62ch] text-ink-soft">
          يردّ كلٌّ منكما ببيت يبدأ بالحرف المطلوب. هنا تسجل أمام خصم افتراضي يجيب من أبيات المكتبة
          الموثّقة، وتكتب أبياتك بيدك.
        </p>
      </header>

      <FullAppNote what="السجالات" />

      {active ? (
        <div className="manuscript-frame flex flex-wrap items-center justify-between gap-3 p-4">
          <p>لديك سجال جارٍ مع {BOT_PROFILES[active.botLevel].name}.</p>
          <Link
            href={`/duels/play/?id=${active.id}`}
            className="font-semibold underline underline-offset-4"
          >
            تابعه
          </Link>
        </div>
      ) : null}

      <section aria-labelledby="new-duel" className="manuscript-frame space-y-6 p-6">
        <h2 id="new-duel" className="font-verse text-2xl font-bold">
          سجال جديد
        </h2>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">الخصم</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {BOT_LEVELS.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={level === item}
                onClick={() => setLevel(item)}
                className={`rounded-(--radius-control) border p-3 text-start ${level === item ? TONE[BOT_PROFILES[item].tone] : 'border-line bg-surface hover:border-ink-soft'}`}
              >
                <span className="block font-verse text-xl font-bold">
                  {BOT_PROFILES[item].name}
                </span>
                <span className="mt-1 block text-sm text-ink-soft">{BOT_PROFILES[item].blurb}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-soft">{BOT_NOTE}</p>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">طريقة السجال</legend>
          <div className="flex flex-wrap gap-2">
            {(['last_letter', 'same_letter'] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={mode === item}
                onClick={() => setMode(item)}
                className={chip(mode === item)}
              >
                {MODE_LABELS[item]}
              </button>
            ))}
          </div>
          <p className="text-sm text-ink-soft">{MODE_DESCRIPTIONS[mode]}</p>
        </fieldset>

        {mode === 'same_letter' ? (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">الحرف</legend>
            <div className="flex flex-wrap gap-2">
              {DUEL_LETTERS.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={letter === item}
                  onClick={() => setLetter(item)}
                  className={`${chip(letter === item)} min-w-11 px-0 font-verse text-lg`}
                >
                  {item}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}

        <div className="grid gap-6 sm:grid-cols-2">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">مهلة الدور (ثانية)</legend>
            <div className="flex flex-wrap gap-2">
              {TURN_SECONDS_OPTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={turnSeconds === item}
                  onClick={() => setTurnSeconds(item)}
                  className={chip(turnSeconds === item)}
                >
                  {formatInteger(item)}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">محاولات الخسارة</legend>
            <div className="flex flex-wrap gap-2">
              {STRIKE_OPTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={strikes === item}
                  onClick={() => setStrikes(item)}
                  className={chip(strikes === item)}
                >
                  {formatInteger(item)}
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        <Button onClick={start} className="w-full sm:w-auto">
          ابدأ السجال
        </Button>
      </section>

      <section aria-labelledby="career" className="space-y-3">
        <h2 id="career" className="font-verse text-2xl font-bold">
          سجلّك
        </h2>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {[
            ['سجالات', career.played],
            ['فوز', career.wins],
            ['خسارة', career.losses],
            ['خبرة', career.xp],
            ['أفضل سلسلة فوز', career.bestStreak],
          ].map(([label, value]) => (
            <div
              key={label as string}
              className="rounded-(--radius-control) border border-line bg-surface p-3"
            >
              <dt className="text-sm text-ink-soft">{label}</dt>
              <dd className="font-verse text-2xl font-bold tabular-nums">
                {formatInteger(value as number)}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-ink-soft">
          السجال أمام الخصم الافتراضي يمنح خبرة ولا يغيّر التصنيف، كما في التطبيق الكامل. لوحة
          المتصدرين والسجالات المصنّفة مع الناس هناك.
        </p>
      </section>

      {duels.length > 0 ? (
        <section aria-labelledby="recent" className="space-y-3">
          <h2 id="recent" className="font-verse text-2xl font-bold">
            آخر السجالات
          </h2>
          <ul className="divide-y divide-line rounded-(--radius-sheet) border border-line bg-surface">
            {duels.map((duel) => {
              const result = duel.state.result;
              const label =
                duel.state.status === 'active'
                  ? 'جارٍ'
                  : result?.winner === 0
                    ? 'فزت'
                    : result?.winner === 1
                      ? 'خسرت'
                      : 'تعادل';
              return (
                <li key={duel.id}>
                  <Link
                    href={`/duels/play/?id=${duel.id}`}
                    className="flex min-h-14 items-center justify-between gap-3 px-4 hover:bg-paper"
                  >
                    <span>
                      {BOT_PROFILES[duel.botLevel].name} · {MODE_LABELS[duel.rules.mode]}
                    </span>
                    <span className="text-sm text-ink-soft">
                      {label} · {formatRelativeTime(new Date(duel.createdAt))}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
