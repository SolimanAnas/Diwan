'use client';

import { useActionState, useState } from 'react';
import { createDuelAction, type NewDuelState } from '@/app/actions/duels';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/field';
import { submitKeepingInput } from '@/lib/forms';
import { BotLevelDot } from '@/components/bot-level';
import {
  BOT_LEVELS,
  BOT_PROFILES,
  DUEL_LETTERS,
  MODE_DESCRIPTIONS,
  MODE_LABELS,
  STRIKE_OPTIONS,
  TURN_SECONDS_OPTIONS,
  type DuelMode,
} from '@/lib/duels/shared';
import { formatInteger } from '@/lib/format';

const choice =
  'flex cursor-pointer gap-3 rounded-(--radius-control) border border-line bg-surface p-3 ' +
  'has-[:checked]:border-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus';

const levelCard =
  'flex cursor-pointer flex-col gap-1 rounded-(--radius-control) border border-line bg-surface p-3 ' +
  'has-[:checked]:border-ink has-[:checked]:shadow-[inset_0_0_0_1px_var(--color-ink)] ' +
  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus';

const chip =
  'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-(--radius-control) ' +
  'border border-line bg-surface px-3 has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-paper ' +
  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus';

export function NewDuelForm() {
  const [state, action, pending] = useActionState<NewDuelState, FormData>(createDuelAction, {});
  const [mode, setMode] = useState<DuelMode>('last_letter');
  const [opponent, setOpponent] = useState<'friend' | 'library'>('friend');

  return (
    <form onSubmit={submitKeepingInput(action)} className="space-y-6" noValidate>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">الخصم</legend>
        <label className={choice}>
          <input
            type="radio"
            name="opponent"
            value="friend"
            checked={opponent === 'friend'}
            onChange={() => setOpponent('friend')}
            className="mt-1.5"
          />
          <span>
            <span className="block font-medium">صديق</span>
            <span className="block text-sm text-ink-soft">
              ننشئ رابط دعوة خاصًّا ترسله إليه، ويبدأ السجال حين ينضم.
            </span>
          </span>
        </label>
        <label className={choice}>
          <input
            type="radio"
            name="opponent"
            value="library"
            checked={opponent === 'library'}
            onChange={() => setOpponent('library')}
            className="mt-1.5"
          />
          <span>
            <span className="block font-medium">خصم افتراضي</span>
            <span className="block text-sm text-ink-soft">
              خصم آلي يجيبك بأبيات موثّقة من المكتبة فقط. ليس شاعرًا ولا ذكاءً يتقمّص شاعرًا.
            </span>
          </span>
        </label>
      </fieldset>

      {opponent === 'friend' ? (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium">نوع السجال</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={levelCard}>
              <span className="flex items-center gap-2">
                <input type="radio" name="isRanked" value="0" defaultChecked />
                <span className="font-medium">سجال ودّي</span>
              </span>
              <span className="text-xs text-ink-soft">نقاط خبرة فقط، دون تأثير على التصنيف.</span>
            </label>
            <label className={levelCard}>
              <span className="flex items-center gap-2">
                <input type="radio" name="isRanked" value="1" />
                <span className="font-medium">سجال مُصنّف</span>
              </span>
              <span className="text-xs text-ink-soft">
                يحتسب في التصنيف التنافسي (ELO) والموسم.
              </span>
            </label>
          </div>
        </fieldset>
      ) : null}

      {opponent === 'library' ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">اختر خصمك</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {BOT_LEVELS.map((level) => (
              <label key={level} className={levelCard}>
                <span className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="botLevel"
                    value={level}
                    defaultChecked={level === 'medium'}
                    className="sr-only"
                  />
                  <BotLevelDot level={level} />
                  <span className="font-verse text-xl leading-tight">
                    {BOT_PROFILES[level].name}
                  </span>
                </span>
                <span className="text-sm text-ink-soft">{BOT_PROFILES[level].blurb}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">النوع</legend>
        {(Object.keys(MODE_LABELS) as DuelMode[]).map((value) => (
          <label key={value} className={choice}>
            <input
              type="radio"
              name="mode"
              value={value}
              checked={mode === value}
              onChange={() => setMode(value)}
              className="mt-1.5"
            />
            <span>
              <span className="block font-medium">{MODE_LABELS[value]}</span>
              <span className="block text-sm text-ink-soft">{MODE_DESCRIPTIONS[value]}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {mode === 'same_letter' ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">الحرف</legend>
          <div className="flex flex-wrap gap-2">
            {DUEL_LETTERS.map((letter, index) => (
              <label key={letter} className={`${chip} font-verse text-xl`}>
                <input
                  type="radio"
                  name="letter"
                  value={letter}
                  defaultChecked={index === 0}
                  className="sr-only"
                />
                {letter}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="grid gap-6 sm:grid-cols-2">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">وقت الإنشاد في كل دور</legend>
          <div className="flex gap-2">
            {TURN_SECONDS_OPTIONS.map((seconds) => (
              <label key={seconds} className={chip}>
                <input
                  type="radio"
                  name="turnSeconds"
                  value={seconds}
                  defaultChecked={seconds === 60}
                  className="sr-only"
                />
                {formatInteger(seconds)} ث
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">يخسر من يُخطئ</legend>
          <div className="flex gap-2">
            {STRIKE_OPTIONS.map((strikes) => (
              <label key={strikes} className={chip}>
                <input
                  type="radio"
                  name="strikesToLose"
                  value={strikes}
                  defaultChecked={strikes === 3}
                  className="sr-only"
                />
                {strikes === 1 ? 'مرة' : strikes === 2 ? 'مرتين' : `${formatInteger(strikes)} مرات`}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <Button type="submit" disabled={pending}>
        {pending ? 'ننشئ السجال…' : 'ابدأ السجال'}
      </Button>
    </form>
  );
}
