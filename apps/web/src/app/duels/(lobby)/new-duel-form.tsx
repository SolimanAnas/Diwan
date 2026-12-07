'use client';

import { useActionState, useState } from 'react';
import { createDuelAction, type NewDuelState } from '@/app/actions/duels';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/field';
import { unlockDuelSound } from '@/lib/duels/duel-sound-unlock';
import { submitKeepingInput } from '@/lib/forms';
import { BotLevelDot } from '@/components/bot-level';
import { RadioCard } from '@/components/radio-card';
import {
  BOT_LEVELS,
  BOT_PROFILES,
  DUEL_LETTERS,
  MODE_LABELS,
  STRIKE_OPTIONS,
  TURN_SECONDS_OPTIONS,
  type DuelMode,
} from '@/lib/duels/shared';
import { formatInteger } from '@/lib/format';

const chip =
  'flex min-h-11 cursor-pointer items-center justify-center rounded-(--radius-control) ' +
  'border-[1.5px] border-line bg-surface px-1 text-sm has-[:checked]:border-ink has-[:checked]:bg-selected has-[:checked]:font-semibold ' +
  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus';

const MODE_SHORT: Record<DuelMode, string> = {
  last_letter: 'يبدأ كل بيت بآخر حرف نطق به خصمك.',
  same_letter: 'تبدأ الأبيات كلها بحرف تختاره الآن.',
};

export type DuelOpponent = 'friend' | 'library';

export function NewDuelForm({
  opponent,
  onOpponentChange,
}: {
  opponent: DuelOpponent;
  onOpponentChange: (value: DuelOpponent) => void;
}) {
  const [state, action, pending] = useActionState<NewDuelState, FormData>(createDuelAction, {});
  const [mode, setMode] = useState<DuelMode>('last_letter');

  return (
    <form
      onSubmit={(event) => {
        unlockDuelSound();
        submitKeepingInput(action)(event);
      }}
      className="space-y-5"
      noValidate
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium">الخصم</legend>
        <div className="grid gap-2">
          <RadioCard
            name="opponent"
            value="friend"
            checked={opponent === 'friend'}
            onChange={() => onOpponentChange('friend')}
            title="صديق"
          >
            ننشئ رابط دعوة خاصًّا، ويبدأ السجال حين ينضم.
          </RadioCard>
          <RadioCard
            name="opponent"
            value="library"
            checked={opponent === 'library'}
            onChange={() => onOpponentChange('library')}
            title="خصم افتراضي"
          >
            خصم آلي يجيبك بأبيات موثّقة من المكتبة فقط.
          </RadioCard>
        </div>
      </fieldset>

      {opponent === 'friend' ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">نوع السجال</legend>
          <div className="grid gap-2">
            <RadioCard name="isRanked" value="0" defaultChecked title="سجال ودّي">
              نقاط خبرة فقط، دون تأثير على التصنيف.
            </RadioCard>
            <RadioCard name="isRanked" value="1" title="سجال مُصنّف">
              يحتسب في التصنيف التنافسي (ELO) والموسم.
            </RadioCard>
          </div>
        </fieldset>
      ) : null}

      {opponent === 'library' ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">اختر خصمك</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {BOT_LEVELS.map((level) => (
              <RadioCard
                key={level}
                name="botLevel"
                value={level}
                defaultChecked={level === 'medium'}
                title={
                  <>
                    <BotLevelDot level={level} />
                    <span className="font-verse text-xl leading-tight">
                      {BOT_PROFILES[level].name}
                    </span>
                  </>
                }
              >
                {BOT_PROFILES[level].blurb}
              </RadioCard>
            ))}
          </div>
        </fieldset>
      ) : null}

      <fieldset>
        <legend className="mb-2 text-sm font-medium">قاعدة الحرف</legend>
        <div className="grid gap-2">
          {(Object.keys(MODE_LABELS) as DuelMode[]).map((value) => (
            <RadioCard
              key={value}
              name="mode"
              value={value}
              checked={mode === value}
              onChange={() => setMode(value)}
              title={MODE_LABELS[value]}
            >
              {MODE_SHORT[value]}
            </RadioCard>
          ))}
        </div>
        {mode === 'last_letter' ? (
          <p className="mt-2.5 rounded-(--radius-control) bg-paper px-3 py-2 text-xs leading-relaxed text-ink-soft">
            مثال: «غشينا» تنتهي بالنون، و«تعرفي» بالفاء — حرف العلة في آخر البيت لا يُحسب إلا إذا كان
            من أصل الكلمة.
          </p>
        ) : null}
      </fieldset>

      {mode === 'same_letter' ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">الحرف</legend>
          <div className="grid grid-cols-7 gap-2">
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

      <div className="space-y-6">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">وقت الإنشاد في كل دور</legend>
          <div className="grid grid-cols-3 gap-2.5">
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
          <div className="grid grid-cols-3 gap-2.5">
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
      <Button id="duel-start" type="submit" disabled={pending} className="min-h-12 w-full">
        {pending ? 'ننشئ السجال…' : 'ابدأ السجال'}
      </Button>
    </form>
  );
}
