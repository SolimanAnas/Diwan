'use client';

import { useActionState, useState } from 'react';
import { createDuelAction, type NewDuelState } from '@/app/actions/duels';
import { BotLevelDot } from '@/components/bot-level';
import { DuelChoice } from '@/components/duel-choice';
import type { DuelIconName } from '@/components/duel-icon';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/field';
import { unlockDuelSound } from '@/lib/duels/duel-sound-unlock';
import {
  BOT_LEVELS,
  BOT_PROFILES,
  DEFAULT_INVITE_TTL_MINUTES,
  DUEL_LETTERS,
  INVITE_TTL_MINUTES,
  MODE_LABELS,
  STRIKE_OPTIONS,
  TURN_SECONDS_OPTIONS,
  type BotLevel,
  type DuelMode,
} from '@/lib/duels/shared';
import { formatInteger } from '@/lib/format';
import { submitKeepingInput } from '@/lib/forms';

const chip =
  'flex min-h-10 cursor-pointer items-center justify-center rounded-(--radius-control) ' +
  'border-[1.5px] border-line bg-surface px-1 text-sm transition-colors has-[:checked]:border-ink has-[:checked]:bg-selected has-[:checked]:font-semibold ' +
  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus';

const MODE_SHORT: Record<DuelMode, string> = {
  last_letter: 'يبدأ كل بيت بآخر حرف نطق به خصمك.',
  same_letter: 'تبدأ الأبيات كلها بحرف تختاره الآن.',
};

const MODE_ICON: Record<DuelMode, DuelIconName> = {
  last_letter: 'last-letter',
  same_letter: 'same-letter',
};

function strikesLabel(strikes: number): string {
  if (strikes === 1) return 'خطأ واحد';
  if (strikes === 2) return 'خطآن';
  return `${formatInteger(strikes)} أخطاء`;
}

export type DuelOpponent = 'friend' | 'library';

const INVITE_TTL_LABELS: Record<number, string> = {
  60: 'ساعة',
  360: '٦ ساعات',
  1440: 'يوم',
  4320: '٣ أيام',
};

/** A duel sent to one reader, who has until the chosen time to answer. */
export interface DuelChallenge {
  handle: string;
  displayName: string;
}

/** A duel against the bot played in the browser, without an account. */
export interface PracticeSetup {
  botLevel: BotLevel;
  mode: DuelMode;
  letter: string | null;
  turnSeconds: number;
  strikesToLose: number;
}

function practiceSetup(form: FormData): PracticeSetup {
  const level = String(form.get('botLevel'));
  const mode = form.get('mode') === 'same_letter' ? 'same_letter' : 'last_letter';
  const letter = String(form.get('letter') ?? '');
  const seconds = Number(form.get('turnSeconds'));
  const strikes = Number(form.get('strikesToLose'));
  return {
    botLevel: (BOT_LEVELS as readonly string[]).includes(level) ? (level as BotLevel) : 'medium',
    mode,
    letter:
      mode === 'same_letter' && (DUEL_LETTERS as readonly string[]).includes(letter)
        ? letter
        : mode === 'same_letter'
          ? DUEL_LETTERS[0]
          : null,
    turnSeconds: (TURN_SECONDS_OPTIONS as readonly number[]).includes(seconds) ? seconds : 60,
    strikesToLose: (STRIKE_OPTIONS as readonly number[]).includes(strikes) ? strikes : 3,
  };
}

export function NewDuelForm({
  opponent,
  onOpponentChange,
  challenge,
  onPractice,
}: {
  opponent: DuelOpponent;
  onOpponentChange: (value: DuelOpponent) => void;
  /** Send the duel to this reader instead of making a link. */
  challenge?: DuelChallenge;
  /** Play against the bot in the browser instead of creating the duel on the server. */
  onPractice?: (setup: PracticeSetup) => void;
}) {
  const [state, action, pending] = useActionState<NewDuelState, FormData>(createDuelAction, {});
  const [mode, setMode] = useState<DuelMode>('last_letter');
  const [turnSeconds, setTurnSeconds] = useState<number>(60);
  const [strikesToLose, setStrikesToLose] = useState<number>(3);

  return (
    <form
      onSubmit={(event) => {
        unlockDuelSound();
        if (onPractice) {
          event.preventDefault();
          onPractice(practiceSetup(new FormData(event.currentTarget)));
          return;
        }
        submitKeepingInput(action)(event);
      }}
      className="space-y-3"
      noValidate
    >
      {challenge ? (
        <>
          <input type="hidden" name="opponent" value="friend" />
          <input type="hidden" name="inviteeHandle" value={challenge.handle} />
        </>
      ) : null}
      <fieldset hidden={Boolean(challenge || onPractice)}>
        <legend className="mb-1.5 text-sm font-medium">الخصم</legend>
        <div className="grid grid-cols-2 gap-2">
          <DuelChoice
            icon="friend"
            name="opponent"
            value="friend"
            checked={opponent === 'friend'}
            onChange={() => onOpponentChange('friend')}
            title="صديق"
          >
            ننشئ رابط دعوة خاصًّا، ويبدأ السجال حين ينضم.
          </DuelChoice>
          <DuelChoice
            icon="bot-opponent"
            name="opponent"
            value="library"
            checked={opponent === 'library'}
            onChange={() => onOpponentChange('library')}
            title="خصم افتراضي"
          >
            خصم آلي يجيبك بأبيات موثّقة من المكتبة فقط.
          </DuelChoice>
        </div>
      </fieldset>

      {opponent === 'friend' ? (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">نوع السجال</legend>
          <div className="grid grid-cols-2 gap-2">
            <DuelChoice
              icon="friendly-duel"
              name="isRanked"
              value="0"
              defaultChecked
              title="سجال ودّي"
            >
              نقاط خبرة فقط، دون أي تصنيف.
            </DuelChoice>
            <DuelChoice icon="ranked-duel" name="isRanked" value="1" title="سجال مُصنّف">
              يحتسب في تصنيف الأصدقاء، المستقل عن المنافسة المُصنّفة.
            </DuelChoice>
          </div>
        </fieldset>
      ) : null}

      {opponent === 'library' ? (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">اختر خصمك</legend>
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {BOT_LEVELS.map((level) => (
              <DuelChoice
                icon={
                  level === 'easy' ? 'ai-opponent' : level === 'hard' ? 'jahbadh' : 'bot-opponent'
                }
                key={level}
                name="botLevel"
                value={level}
                defaultChecked={level === 'medium'}
                title={
                  <span className="inline-flex items-center justify-center gap-0.5 text-[clamp(0.875rem,4.1vw,1.25rem)] leading-tight whitespace-nowrap">
                    <BotLevelDot level={level} />
                    <span data-testid="duel-bot-name">{BOT_PROFILES[level].name}</span>
                  </span>
                }
              >
                {BOT_PROFILES[level].blurb}
              </DuelChoice>
            ))}
          </div>
        </fieldset>
      ) : null}

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">قاعدة الحرف</legend>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(MODE_LABELS) as DuelMode[]).map((value) => (
            <DuelChoice
              icon={MODE_ICON[value]}
              key={value}
              name="mode"
              value={value}
              checked={mode === value}
              onChange={() => setMode(value)}
              title={MODE_LABELS[value]}
            >
              {MODE_SHORT[value]}
            </DuelChoice>
          ))}
        </div>
        {mode === 'last_letter' ? (
          <p className="mt-2 rounded-(--radius-control) border border-line/60 bg-paper/75 px-3 py-2 text-xs leading-relaxed text-ink-soft">
            مثال: «غشينا» تنتهي بالنون، و«تعرفي» بالفاء — حرف العلة في آخر البيت لا يُحسب إلا إذا كان
            من أصل الكلمة.
          </p>
        ) : null}
      </fieldset>

      {mode === 'same_letter' ? (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">الحرف</legend>
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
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

      {challenge ? (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">مهلة الردّ على التحدي</legend>
          <div className="grid grid-cols-4 gap-2">
            {INVITE_TTL_MINUTES.map((minutes) => (
              <label key={minutes} className={chip}>
                <input
                  type="radio"
                  name="inviteTtl"
                  value={minutes}
                  defaultChecked={minutes === DEFAULT_INVITE_TTL_MINUTES}
                  className="sr-only"
                />
                {INVITE_TTL_LABELS[minutes]}
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-ink-soft">
            إن لم يقبل {challenge.displayName} خلالها، يُغلق التحدي وحده.
          </p>
        </fieldset>
      ) : null}

      <details className="group rounded-(--radius-control) border border-line bg-paper/60 [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3.5 text-sm wrap-anywhere">
          <span className="font-medium text-ink">إعدادات الدور والأخطاء</span>
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-soft tabular-nums">
            <span>
              {formatInteger(turnSeconds)} ث · {strikesLabel(strikesToLose)}
            </span>
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="size-4 transition-transform duration-200 group-open:rotate-180"
            >
              <path
                d="M3.5 6l4.5 4.5L12.5 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </span>
        </summary>
        <div className="space-y-4 border-t border-line/70 px-3.5 pt-3 pb-3.5">
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-ink-soft">
              وقت الإنشاد في كل دور
            </legend>
            <div className="grid grid-cols-4 gap-2">
              {TURN_SECONDS_OPTIONS.map((seconds) => (
                <label key={seconds} className={chip}>
                  <input
                    type="radio"
                    name="turnSeconds"
                    value={seconds}
                    checked={turnSeconds === seconds}
                    onChange={() => setTurnSeconds(seconds)}
                    className="sr-only"
                  />
                  {formatInteger(seconds)} ث
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-ink-soft">يخسر من يُخطئ</legend>
            <div className="grid grid-cols-3 gap-2">
              {STRIKE_OPTIONS.map((strikes) => (
                <label key={strikes} className={chip}>
                  <input
                    type="radio"
                    name="strikesToLose"
                    value={strikes}
                    checked={strikesToLose === strikes}
                    onChange={() => setStrikesToLose(strikes)}
                    className="sr-only"
                  />
                  {strikes === 1
                    ? 'مرة'
                    : strikes === 2
                      ? 'مرتين'
                      : `${formatInteger(strikes)} مرات`}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </details>

      {state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <Button id="duel-start" type="submit" disabled={pending} className="min-h-12 w-full">
        {pending
          ? challenge
            ? 'نرسل التحدي…'
            : 'ننشئ السجال…'
          : challenge
            ? 'أرسل التحدي'
            : 'ابدأ السجال'}
      </Button>
    </form>
  );
}
