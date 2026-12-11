'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import {
  cancelDuelAction,
  setRecapSharingAction,
  confirmVerseAction,
  forfeitDuelAction,
  passTurnAction,
  reviewVerseAction,
  submitVerseTextAction,
} from '@/app/actions/duels';
import { grantRecordingConsent } from '@/app/actions/voice';
import { Avatar } from '@/components/avatar';
import { BotLevelDot } from '@/components/bot-level';
import Image from 'next/image';
import { progressToNextRank } from '@workspace/duel-engine';
import { RankBadge } from '@/components/rank-badge';
import { ShareButton } from '@/components/share-button';
import { Button, ButtonLink } from '@/components/ui/button';
import { Verse } from '@/components/verse';
import { formatInteger } from '@/lib/format';
import { RECOGNITION_SECONDS } from '@workspace/duel-engine';
import { AUDIO_RETENTION_DAYS } from '@workspace/recognition/policy';
import {
  BOT_NOTE,
  MAX_RECORDING_BYTES,
  MAX_RECORDING_SECONDS,
  MAX_VERSE_CHARS,
  MODE_LABELS,
  REASON_LABELS,
  RESULT_REASON_LABELS,
  type CurrentTurnView,
  type DuelActionResult,
  type DuelView,
} from '@/lib/duels/shared';
import { DuelHistory, VerseAudio, VerseSource } from './duel-history';
import { Recorder } from '@/components/recorder';
import { ThumbDock } from '@/components/thumb-dock';
import { TASMEE_MODEL_MB } from '@/lib/tasmee/config';
import { useDictation, type Dictation, type DictationChoice } from '@/lib/tasmee/use-dictation';
import { useHydrated } from '@/lib/use-hydrated';
import { useDuel, useRemaining } from './use-duel';
import { useDuelSounds } from './use-duel-sounds';
import { DuelSoundToggle } from '@/components/duel-sound-toggle';
import { duelSound } from '@/lib/duels/duel-sound';

type Run = (action: () => Promise<DuelActionResult | void>) => void;

/** On-device speech-to-text for the player's recordings (see `useDictation`). */
interface Listening {
  dictation: Dictation;
  /** A recording is being turned into text. */
  transcribing: boolean;
  setTranscribing: (value: boolean) => void;
}

const ARABIC_WORD = /[\u0600-\u06FF]{2,}/gu;
/** Fewer words than half a verse is noise the recogniser made up (a cough, a tone), not a verse. */
const MIN_HEARD_WORDS = 3;

/**
 * Send the text heard in a recording, with as few taps as possible. A verse the library
 * knows for sure is sent on to the opponent at once (they still review it); a likely match is
 * replaced by the library's voweled text and waits for the player's one tap; anything else
 * waits for the player to check it.
 */
async function sendHeard(duelId: string, turn: number, text: string): Promise<DuelActionResult> {
  const result = await submitVerseTextAction(duelId, turn, text);
  if (!result.ok) return result;
  const verse = result.view.turn?.number === turn ? result.view.turn.pending : null;
  if (!verse) return result;
  if (verse.recognition === 'likely' && verse.corpus) {
    const library = [verse.corpus.sadr, verse.corpus.ajuz].filter(Boolean).join('\n');
    return submitVerseTextAction(duelId, turn, library);
  }
  if (verse.recognition === 'verified' && !verse.problem) {
    const sent = await confirmVerseAction(duelId, turn);
    // Sending can fail (the clock ran out, say); the checked verse then stays on screen.
    return sent.ok ? sent : { ...sent, view: sent.view ?? result.view };
  }
  return result;
}

function looksLikeVerse(text: string): boolean {
  return (text.match(ARABIC_WORD)?.length ?? 0) >= MIN_HEARD_WORDS;
}

export function DuelRoom({ initial, inviteUrl }: { initial: DuelView; inviteUrl: string | null }) {
  const { view, accept, offset, connected } = useDuel(initial);
  useDuelSounds(view, offset);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Lives with the room, not the turn: a transcription outlives the recording panel, and the
  // on-device model loads once per duel.
  const dictation = useDictation();
  const [transcribing, setTranscribing] = useState(false);
  const listening: Listening = { dictation, transcribing, setTranscribing };

  const run: Run = (action) => {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (!result) return;
      if (result.view) accept(result.view);
      if (!result.ok) setMessage(result.message);
    });
  };
  const onResult = (result: DuelActionResult) => {
    if (result.view) accept(result.view);
    setMessage(result.ok ? null : result.message);
  };
  const bot = view.players.find((player) => player?.kind === 'library_bot') ?? null;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-3 pb-24 sm:px-6 sm:py-10">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm text-ink-soft">
          <Link href="/duels" className="underline underline-offset-4">
            السجال
          </Link>{' '}
          · {MODE_LABELS[view.mode]}
          {view.rules.letter ? ` — حرف ${view.rules.letter}` : ''} ·{' '}
          {formatInteger(view.rules.turnSeconds)} ثانية لكل بيت
        </p>
        <DuelSoundToggle className="-mt-2" />
      </div>
      {bot ? (
        <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-soft">
          <BotLevelDot level={bot.botLevel} />
          {bot.name}: {BOT_NOTE}
        </p>
      ) : null}

      <TurnBar view={view} offset={offset} />

      {!connected && (view.status === 'active' || view.status === 'lobby') ? (
        <p role="status" className="mt-4 text-sm text-ink-soft">
          انقطع الاتصال بالسجال. نعيد المحاولة…
        </p>
      ) : null}

      <div className="mt-4">
        {view.status === 'lobby' ? (
          <LobbyPanel view={view} inviteUrl={inviteUrl} run={run} pending={pending} />
        ) : view.status === 'active' && view.turn ? (
          <ActiveTurn
            view={view}
            turn={view.turn}
            run={run}
            pending={pending}
            onResult={onResult}
            listening={listening}
          />
        ) : view.status === 'cancelled' ? (
          <Panel>
            <p className="font-medium">أُلغيت هذه الدعوة.</p>
            <ButtonLink href="/duels" variant="secondary" className="mt-4">
              إلى السجال
            </ButtonLink>
          </Panel>
        ) : (
          <ResultPanel view={view} run={run} pending={pending} />
        )}
      </div>

      {message ? (
        <p role="alert" className="mt-4 text-sm font-medium text-danger">
          {message}
        </p>
      ) : null}

      <OpponentVerseToast view={view} />

      <DuelHistory view={view} />

      {view.status === 'active' ? <ForfeitButton view={view} run={run} pending={pending} /> : null}
    </div>
  );
}

function Panel({ children, tone }: { children: React.ReactNode; tone?: 'turn' }) {
  return (
    <section
      className={`rounded-(--radius-sheet) border bg-surface p-4 sm:p-5 ${
        tone === 'turn' ? 'border-ink' : 'border-line'
      }`}
    >
      {children}
    </section>
  );
}

/**
 * Who is playing, the score, and the clock, in one bar that stays in view
 * while the player records or types. The clock is the required letter inside
 * a ring that runs down with the time, shifting from green through gold to
 * red; a line along the bar's edge runs down with it.
 */
function TurnBar({ view, offset }: { view: DuelView; offset: number }) {
  const turn = view.status === 'active' ? view.turn : null;
  const acting = turn ? (turn.phase === 'reviewing' ? 1 - turn.seat : turn.seat) : null;
  return (
    <div
      className={`${turn ? 'turn-bar sticky top-[4.5rem] z-30 mb-9 mt-12' : 'relative mt-3'} rounded-(--radius-sheet) border border-line bg-surface/95 backdrop-blur-md`}
    >
      <div
        className="grid grid-cols-[minmax(0,1fr)_7.5rem_minmax(0,1fr)] items-center gap-3 px-3 pt-2.5 pb-3 sm:px-4"
        aria-label="النتيجة"
      >
        <PlayerScore view={view} seat={view.viewerSeat} acting={acting} />
        {turn ? (
          <TurnClock turn={turn} view={view} offset={offset} />
        ) : (
          <span aria-hidden="true" className="h-10 w-px bg-line" />
        )}
        <PlayerScore view={view} seat={(1 - view.viewerSeat) as 0 | 1} acting={acting} />
      </div>
    </div>
  );
}

function PlayerScore({
  view,
  seat,
  acting,
}: {
  view: DuelView;
  seat: 0 | 1;
  acting: number | null;
}) {
  const player = view.players[seat];
  const mine = seat === view.viewerSeat;
  const end = mine ? '' : 'justify-end';
  return (
    <div data-testid={mine ? 'my-score' : 'their-score'} className="min-w-0">
      <p
        className={`flex items-center gap-1.5 text-sm ${end} ${
          acting === seat ? 'font-semibold text-ink' : 'text-ink-soft'
        }`}
      >
        {player?.kind === 'library_bot' ? (
          <BotLevelDot level={player.botLevel} />
        ) : player ? (
          <Avatar
            displayName={player.name}
            avatarUrl={player.avatarUrl}
            sizeClass="size-6 text-xs"
          />
        ) : null}
        <span className="truncate">{mine ? 'أنت' : (player?.name ?? 'بانتظار صديقك')}</span>
      </p>
      <p className={`flex items-center gap-2 ${end}`}>
        <span className="font-verse text-2xl leading-tight font-bold tabular-nums">
          {formatInteger(player?.score ?? 0)}
        </span>
        <span
          className="flex gap-1"
          aria-label={`الأخطاء: ${formatInteger(player?.strikes ?? 0)} من ${formatInteger(view.rules.strikesToLose)}`}
        >
          {Array.from({ length: view.rules.strikesToLose }, (_, index) => (
            <span
              key={index}
              aria-hidden="true"
              className={`size-2 rounded-full border ${
                index < (player?.strikes ?? 0) ? 'border-danger bg-danger' : 'border-line'
              }`}
            />
          ))}
        </span>
      </p>
    </div>
  );
}

function LobbyPanel({
  view,
  inviteUrl,
  run,
  pending,
}: {
  view: DuelView;
  inviteUrl: string | null;
  run: Run;
  pending: boolean;
}) {
  if (!view.isCreator || !view.inviteCode) {
    return (
      <Panel>
        <p>بانتظار بدء السجال…</p>
      </Panel>
    );
  }
  const path = `/duels/join/${view.inviteCode}`;
  return (
    <Panel>
      <h2 className="font-verse text-2xl font-bold">ادعُ صديقك</h2>
      <p className="mt-2 text-ink-soft">
        أرسل إليه هذا الرابط. يبدأ السجال حين ينضم، وتصلك الأبيات هنا أولًا بأول.
      </p>
      <p
        className="mt-4 rounded-(--radius-control) border border-line bg-paper px-3 py-2 text-sm break-all"
        dir="ltr"
        data-testid="invite-link"
      >
        {inviteUrl ?? path}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <ShareButton title="دعوة إلى سجال" text="ساجلني بالشعر" path={path} />
        <Button
          variant="quiet"
          disabled={pending}
          onClick={() =>
            run(() =>
              cancelDuelAction(view.id).then((result) => {
                if (result) return { ok: false as const, message: result.message };
              }),
            )
          }
        >
          ألغِ الدعوة
        </Button>
      </div>
    </Panel>
  );
}

/** Seconds the current phase lasted when it began (for the dial's full circle). */
function phaseSeconds(turn: CurrentTurnView, view: DuelView): number {
  if (turn.phase === 'reciting') return view.rules.turnSeconds;
  if (turn.phase === 'recognizing') return RECOGNITION_SECONDS;
  return view.rules.reviewSeconds;
}

/** Green with time to spare, gold at half time, red as it runs out. */
function clockColor(fraction: number): string {
  if (fraction >= 0.5) {
    const green = Math.round((fraction - 0.5) * 200);
    return `color-mix(in oklab, var(--color-success) ${green}%, var(--color-gilt))`;
  }
  const gold = Math.round(fraction * 200);
  return `color-mix(in oklab, var(--color-gilt) ${gold}%, var(--color-danger))`;
}

function TurnClock({
  turn,
  view,
  offset,
}: {
  turn: CurrentTurnView;
  view: DuelView;
  offset: number;
}) {
  const total = phaseSeconds(turn, view) * 1000;
  // The server's clock and the browser's differ: until hydrated, show a full
  // clock, so both render the same markup.
  const hydrated = useHydrated();
  const live = useRemaining(turn.deadline, offset) ?? 0;
  const remaining = hydrated ? live : total;
  const seconds = Math.max(0, Math.ceil(remaining / 1000));
  const fraction = Math.max(0, Math.min(1, remaining / total));
  const color = clockColor(fraction);
  const urgent = seconds <= 10;
  const mm = Math.floor(seconds / 60);
  const ss = seconds % 60;
  const digital = `${formatInteger(mm)}:${ss < 10 ? '٠' : ''}${formatInteger(ss)}`;
  // The watch art is 720x737; its dial is centred at (361, 392) with a radius of 190. The run-down
  // arc rides the gilt bezel just outside the dial.
  const arcRadius = 203;
  const circumference = 2 * Math.PI * arcRadius;

  return (
    <>
      <div className="relative h-12">
        {/* The antique watch floats over the bar: its crown above, its dial hanging below. */}
        <div
          className={`absolute left-1/2 -top-10 z-10 w-32 -translate-x-1/2 sm:w-36 ${
            urgent
              ? 'animate-[clock-urgent_1s_ease-in-out_infinite] motion-reduce:animate-none'
              : ''
          }`}
          style={{ aspectRatio: '720 / 737' }}
          data-testid="turn-clock"
        >
          <Image
            src="/brand/duel/clock.webp"
            alt=""
            width={720}
            height={737}
            sizes="144px"
            priority
            className="absolute inset-0 size-full drop-shadow-[0_8px_10px_rgb(0_0_0/0.3)]"
          />
          <svg viewBox="0 0 720 737" className="absolute inset-0 size-full" aria-hidden="true">
            <g transform="rotate(-90 361 392)">
              <circle
                cx="361"
                cy="392"
                r={arcRadius}
                fill="none"
                strokeWidth="13"
                stroke="rgb(60 40 10 / 0.28)"
              />
              <circle
                cx="361"
                cy="392"
                r={arcRadius}
                fill="none"
                strokeWidth="13"
                strokeLinecap="round"
                stroke={color}
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - fraction)}
                className="transition-[stroke-dashoffset,stroke] duration-300 ease-linear motion-reduce:transition-none"
              />
            </g>
          </svg>
          <span
            aria-hidden="true"
            className="absolute inset-x-0 flex flex-col items-center justify-center gap-0.5 leading-none"
            style={{ top: '30%', height: '48%' }}
          >
            <span
              className={`font-verse font-bold text-[#4a2a14] ${
                turn.requiredLetter ? 'text-3xl sm:text-4xl' : 'text-xl'
              }`}
            >
              {turn.requiredLetter ?? 'حرّ'}
            </span>
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums sm:text-sm ${
                urgent ? 'bg-rubric text-paper' : 'bg-[#2b1d10] text-[#f3dfa8]'
              }`}
              dir="ltr"
              data-testid="countdown"
              aria-label={`الوقت المتبقي ${formatInteger(seconds)} ثانية`}
            >
              {seconds > 0 ? digital : '٠:٠٠'}
            </span>
          </span>
        </div>
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
      >
        <span className="absolute inset-x-0 bottom-0 h-2 bg-line/60" />
        <span
          className="absolute start-0 bottom-0 h-2 transition-[width,background-color] duration-300 ease-linear motion-reduce:transition-none"
          style={{ width: `${fraction * 100}%`, backgroundColor: color }}
        />
      </span>
    </>
  );
}

function ActiveTurn({
  view,
  turn,
  run,
  pending,
  onResult,
  listening,
}: {
  view: DuelView;
  turn: CurrentTurnView;
  run: Run;
  pending: boolean;
  onResult: (result: DuelActionResult) => void;
  listening: Listening;
}) {
  const mine = turn.seat === view.viewerSeat;
  const opponentName = view.players[(1 - view.viewerSeat) as 0 | 1]?.name ?? 'خصمك';

  let status: string;
  if (turn.phase === 'reviewing') {
    status = mine ? `يراجع ${opponentName} بيتك.` : `راجِع بيت ${opponentName}.`;
  } else if (mine) {
    status =
      turn.phase === 'reciting'
        ? 'دورك: أنشِد بيتًا.'
        : turn.phase === 'recognizing'
          ? 'نتعرّف على إنشادك…'
          : 'راجِع نص بيتك قبل إرساله.';
  } else {
    status =
      turn.phase === 'confirming'
        ? `${opponentName} يراجع نص بيته.`
        : `دور ${opponentName}: ينشد الآن.`;
  }

  return (
    <Panel tone={mine || turn.phase === 'reviewing' ? 'turn' : undefined}>
      <p role="status" className="font-medium" data-testid="turn-status">
        {status}
      </p>
      <p className="mt-0.5 text-sm text-ink-soft">
        <span data-testid="required-letter">
          {turn.requiredLetter ? (
            <>
              يبدأ البيت بحرف{' '}
              <span className="font-verse text-lg font-bold text-rubric">
                {turn.requiredLetter}
              </span>
            </>
          ) : (
            'البيت الأول حرّ: ابدأ بما شئت.'
          )}
        </span>
        {' · '}الدور {formatInteger(turn.number)} من {formatInteger(view.rules.maxTurns)}
      </p>

      {mine && turn.phase === 'reciting' ? (
        <RecitePanel
          view={view}
          turn={turn}
          run={run}
          pending={pending}
          onResult={onResult}
          listening={listening}
        />
      ) : null}
      {mine && turn.phase === 'confirming' ? (
        <ConfirmPanel
          key={`${turn.number}:${turn.pending?.sadr ?? ''}:${turn.pending?.ajuz ?? ''}`}
          view={view}
          turn={turn}
          run={run}
          pending={pending}
          transcribing={listening.transcribing}
        />
      ) : null}
      {turn.phase === 'reviewing' && turn.pending ? (
        <ReviewPanel view={view} turn={turn} mine={mine} run={run} pending={pending} />
      ) : null}
    </Panel>
  );
}

function ConsentPanel({ mock, onGranted }: { mock: boolean; onGranted: () => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-4 rounded-(--radius-control) border border-line bg-paper p-4">
      <h3 className="font-medium">قبل أن تسجّل صوتك</h3>
      <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-ink-soft">
        <li>نحفظ التسجيل في مساحة خاصة. لا يسمعه إلا أنت وخصمك في هذا السجال.</li>
        <li>
          {mock
            ? 'لا نرسل صوتك إلى خدمة خارجية. يحوّل جهازك أو متصفحك إلقاءك إلى نص، فلا تحتاج إلى الكتابة.'
            : 'يُرسل التسجيل إلى خدمة التعرّف على الكلام لتحويله إلى نص فقط.'}
        </li>
        <li>
          نحذفه تلقائيًا بعد {formatInteger(AUDIO_RETENTION_DAYS)} يومًا. ويمكنك حذف تسجيلاتك أو سحب
          موافقتك متى شئت من{' '}
          <Link href="/settings#settings-voice" className="underline underline-offset-4">
            الإعدادات
          </Link>
          .
        </li>
        <li>لا نستعمل صوتك لتقييم الخدمة أو تحسينها إلا بموافقة أخرى منفصلة.</li>
      </ul>
      <Button
        className="mt-4"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await grantRecordingConsent();
            if (result.ok) onGranted();
            else setError(result.message ?? 'تعذّر حفظ موافقتك.');
          })
        }
      >
        أوافق، لنسجّل
      </Button>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function VerseTextForm({
  label,
  hint,
  initialText,
  submitLabel,
  onSubmit,
  pending,
}: {
  label: string;
  hint: string;
  initialText: string;
  submitLabel: string;
  onSubmit: (text: string) => void;
  pending: boolean;
}) {
  // Parents remount the form (via `key`) to replace its text.
  const [text, setText] = useState(initialText);
  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(text);
      }}
    >
      <label className="block space-y-1.5">
        <span className="block text-sm font-medium">{label}</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={2}
          maxLength={MAX_VERSE_CHARS}
          dir="rtl"
          className="block w-full rounded-(--radius-control) border border-line bg-surface px-4 py-2.5 font-verse text-xl leading-loose hover:border-ink-soft focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-gilt/45 focus-visible:outline-none"
        />
        <span className="block text-sm text-ink-soft">{hint}</span>
      </label>
      <Button type="submit" variant="secondary" disabled={pending || text.trim().length === 0}>
        {submitLabel}
      </Button>
    </form>
  );
}

const INPUT_MODE_KEY = 'duel.inputMode';
const INPUT_MODE_EVENT = 'duel-input-mode';

function subscribeInputMode(onChange: () => void) {
  window.addEventListener(INPUT_MODE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(INPUT_MODE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function readInputMode(): 'record' | 'type' {
  try {
    return window.localStorage.getItem(INPUT_MODE_KEY) === 'type' ? 'type' : 'record';
  } catch {
    return 'record';
  }
}

/**
 * Asked once per device: turn recordings into text in the browser, on the device, or not at
 * all. Compact chips, so the record button stays near the top on a phone.
 */
function DictationPicker({ dictation }: { dictation: Dictation }) {
  const { support, choose } = dictation;
  const options: { id: DictationChoice; label: string }[] = [];
  if (support.browser) options.push({ id: 'browser', label: 'في المتصفح' });
  if (support.offline) options.push({ id: 'offline', label: 'على جهازك' });
  options.push({ id: 'off', label: 'لا، سأكتب' });
  const hints = [
    support.browser ? 'في المتصفح: فوري، وقد يرسل متصفحك الصوت إلى خدمة الكلام عنده.' : null,
    support.offline
      ? `على جهازك: تنزيل نحو ${formatInteger(TASMEE_MODEL_MB)} ميغابايت مرة واحدة، وخاص تمامًا.`
      : null,
  ].filter(Boolean);
  return (
    <fieldset className="space-y-1.5" data-testid="dictation-setting">
      <legend className="text-sm font-medium">حوّل إلقاءك إلى نص تلقائيًا؟</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => choose(option.id)}
            className="min-h-10 rounded-full border border-line bg-surface px-3.5 text-sm font-medium transition-colors hover:border-accent"
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="text-xs leading-relaxed text-ink-soft">{hints.join(' ')}</p>
    </fieldset>
  );
}

/** One line for the chosen engine (or the model download), with a way to change it. */
function DictationStatus({ dictation }: { dictation: Dictation }) {
  const { choice, choose, modelStatus, progress, prepare } = dictation;
  let state: React.ReactNode;
  if (choice === 'off') state = null;
  else if (choice === 'browser') state = 'نحوّل إلقاءك إلى نص في متصفحك.';
  else if (modelStatus === 'ready') state = 'نحوّل إلقاءك إلى نص على جهازك.';
  else if (modelStatus === 'error')
    state = (
      <>
        تعذّر تحميل نموذج التعرّف.{' '}
        <button type="button" onClick={prepare} className="underline underline-offset-4">
          أعد المحاولة
        </button>
      </>
    );
  else state = `نحمّل نموذج التعرّف على جهازك… ${formatInteger(Math.round(progress * 100))}٪`;
  return (
    <span data-testid="dictation-setting">
      {state}{' '}
      <button type="button" onClick={() => choose(null)} className="underline underline-offset-4">
        {choice === 'off' ? 'حوّله إلى نص تلقائيًا' : 'غيّر'}
      </button>
    </span>
  );
}

function RecitePanel({
  view,
  turn,
  run,
  pending,
  onResult,
  listening,
}: {
  view: DuelView;
  turn: CurrentTurnView;
  run: Run;
  pending: boolean;
  onResult: (result: DuelActionResult) => void;
  listening: Listening;
}) {
  const { dictation, setTranscribing } = listening;
  // The text of the clip about to be sent, while the speech provider is the mock (it hears
  // nothing). It goes in as the player's own correction, so the opponent still reviews it.
  const heard = useRef<Promise<string> | null>(null);
  // Consent given in this room, until the server says it is no longer there
  // (withdrawn in Settings, or the terms or speech provider changed).
  const [grantedHere, setGrantedHere] = useState(false);
  const consented = view.canRecord || grantedHere;
  const onRecorded = (result: DuelActionResult) => {
    if (!result.ok && result.code === 'consent_required') setGrantedHere(false);
    onResult(result);
    const text = heard.current;
    heard.current = null;
    if (!result.ok || !view.mockRecognizer || !text) return;
    setTranscribing(true);
    void text.then((value) => {
      setTranscribing(false);
      if (looksLikeVerse(value)) run(() => sendHeard(view.id, turn.number, value));
    });
  };
  // The reader's preferred way to answer, kept on this device: «record» (the default) or «type».
  const defaultMode = useSyncExternalStore(subscribeInputMode, readInputMode, () => 'record');
  const [typingChoice, setTypingChoice] = useState<boolean | null>(null);
  const typing = typingChoice ?? defaultMode === 'type';
  const setTyping = (update: (value: boolean) => boolean) => setTypingChoice(update(typing));
  const currentMode = typing ? 'type' : 'record';
  function changeDefault(makeDefault: boolean) {
    setTypingChoice(typing);
    const next = makeDefault ? currentMode : 'record';
    try {
      if (next === 'type') window.localStorage.setItem(INPUT_MODE_KEY, 'type');
      else window.localStorage.removeItem(INPUT_MODE_KEY);
    } catch {
      // Storage can be blocked; the choice then lasts until the page is closed.
    }
    window.dispatchEvent(new Event(INPUT_MODE_EVENT));
  }
  const canDictate = dictation.support.browser || dictation.support.offline;
  const dictating = dictation.choice === 'browser' || dictation.choice === 'offline';
  return (
    <div className="mt-3 space-y-3">
      {/* Until the player picks how to turn speech into text, the picker below says it all. */}
      {view.mockRecognizer && consented && !(canDictate && dictation.choice === null) ? (
        <p className="text-sm text-ink-soft" data-testid="mock-notice">
          {dictating ? (
            <>
              <DictationStatus dictation={dictation} /> راجِع النص قبل إرساله؛ يُعرض على خصمك ليقبله
              أو يعترض.
            </>
          ) : (
            <>
              {canDictate
                ? 'التحويل إلى نص متوقف: نحفظ تسجيلك ليسمعه خصمك، واكتب نصه بعد التسجيل.'
                : 'متصفحك لا يحوّل الكلام إلى نص: نحفظ تسجيلك ليسمعه خصمك، واكتب نصه بعد التسجيل.'}
              {canDictate && dictation.choice === 'off' ? (
                <>
                  {' '}
                  <DictationStatus dictation={dictation} />
                </>
              ) : null}
            </>
          )}
        </p>
      ) : null}
      {view.mockRecognizer && consented && canDictate && dictation.choice === null ? (
        <DictationPicker dictation={dictation} />
      ) : null}
      {consented ? (
        <Recorder<DuelActionResult>
          hold
          endpoint={`/api/duels/${view.id}/recitation`}
          fields={{ turn: String(turn.number) }}
          maxSeconds={MAX_RECORDING_SECONDS}
          maxBytes={MAX_RECORDING_BYTES}
          onResult={onRecorded}
          beforeStart={() => duelSound.whenIdle(130)}
          onActiveChange={(active, recorded) => {
            duelSound.setMicActive(active);
            if (!active && recorded) duelSound.play('micStop');
            if (active) dictation.begin();
            else dictation.end();
          }}
          onClip={(clip) => {
            heard.current = dictation.active ? dictation.transcribe(clip) : null;
          }}
        />
      ) : (
        <ConsentPanel mock={view.mockRecognizer} onGranted={() => setGrantedHere(true)} />
      )}
      <div className="flex flex-wrap gap-3">
        <Button variant="quiet" onClick={() => setTyping((value) => !value)} aria-expanded={typing}>
          {typing ? 'أخفِ الكتابة' : 'اكتب البيت بدلًا من التسجيل'}
        </Button>
        <Button
          variant="quiet"
          disabled={pending}
          onClick={() => run(() => passTurnAction(view.id, turn.number))}
        >
          تخطَّ الدور (يُحتسب خطأ)
        </Button>
      </div>
      {/* Recording is the default already: the switch only matters once typing is in play. */}
      {typing || defaultMode === 'type' ? (
        <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink-soft">
          <input
            type="checkbox"
            checked={defaultMode === currentMode}
            onChange={(event) => changeDefault(event.target.checked)}
            className="size-5 shrink-0 cursor-pointer accent-ink"
          />
          <span>
            {typing ? 'اجعل الكتابة هي الوضع الافتراضي' : 'اجعل التسجيل هو الوضع الافتراضي'}
          </span>
        </label>
      ) : null}
      {typing ? (
        <VerseTextForm
          label="البيت مكتوبًا"
          hint="افصل الشطرين بـ *** أو بسطر جديد. يظهر لخصمك أنه مكتوب، ويُعرض عليه ليقبله أو يعترض."
          initialText=""
          submitLabel="تحقّق من النص"
          pending={pending}
          onSubmit={(text) => run(() => submitVerseTextAction(view.id, turn.number, text))}
        />
      ) : null}
    </div>
  );
}

function ConfirmPanel({
  view,
  turn,
  run,
  pending,
  transcribing,
}: {
  view: DuelView;
  turn: CurrentTurnView;
  run: Run;
  pending: boolean;
  transcribing: boolean;
}) {
  const verse = turn.pending;
  const text = verse ? [verse.sadr, verse.ajuz].filter(Boolean).join(' *** ') : '';
  const empty = !verse || text.trim() === '';
  const corpusText = verse?.corpus
    ? [verse.corpus.sadr, verse.corpus.ajuz].filter(Boolean).join(' *** ')
    : null;
  // Remounted (via `key`) whenever the server's text changes.
  const [draft, setDraft] = useState(text);

  return (
    <div className="mt-3 space-y-3">
      {verse ? <VerseAudio verse={verse} label="تسجيلك" preload="metadata" /> : null}
      {empty && transcribing ? (
        <p role="status" className="text-sm" data-testid="transcribing">
          نحوّل تسجيلك إلى نص…
        </p>
      ) : empty ? (
        <p className="text-sm">
          {view.mockRecognizer
            ? 'وصل تسجيلك. اكتب نص البيت الذي أنشدته لنتحقق منه.'
            : 'لم نتعرّف على كلام في التسجيل. اكتب نص البيت الذي أنشدته.'}
        </p>
      ) : (
        <div className="space-y-2" data-testid="pending-verse">
          <Verse sadr={verse!.sadr} ajuz={verse!.ajuz} />
          <VerseSource verse={verse!} />
          {verse!.problem ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {REASON_LABELS[verse!.problem]}. إن أرسلته هكذا يُحتسب عليك خطأ.
            </p>
          ) : verse!.recognition !== 'verified' ? (
            <p className="text-sm text-ink-soft">
              لم نوثّقه في المكتبة. صحّح النص إن أخطأنا السماع، أو أرسله ليقبله خصمك أو يعترض عليه.
            </p>
          ) : verse!.source === 'typed' || verse!.source === 'corrected' ? (
            <p className="text-sm text-ink-soft" data-testid="typed-review-notice">
              النص بيت موثّق في المكتبة، لكنك كتبته بنفسك، فيُعرض على خصمك ليقبله أو يعترض عليه.
            </p>
          ) : null}
        </div>
      )}
      {corpusText && verse?.recognition === 'likely' ? (
        <Button variant="secondary" onClick={() => setDraft(corpusText)}>
          استعمل نص المكتبة
        </Button>
      ) : null}
      <VerseTextForm
        key={draft}
        label={empty ? 'نص البيت' : 'صحّح النص'}
        hint="افصل الشطرين بـ *** أو بسطر جديد."
        initialText={draft}
        submitLabel="تحقّق من النص"
        pending={pending}
        onSubmit={(value) => run(() => submitVerseTextAction(view.id, turn.number, value))}
      />
      <ThumbDock>
        <div className="flex flex-wrap gap-3">
          <Button
            disabled={pending || empty}
            onClick={() => run(() => confirmVerseAction(view.id, turn.number))}
            className="min-h-12 flex-1 sm:flex-none"
          >
            {verse?.problem ? 'أرسله رغم ذلك' : 'أرسله إلى خصمك'}
          </Button>
          <Button
            variant="quiet"
            disabled={pending}
            onClick={() => run(() => passTurnAction(view.id, turn.number))}
            className="min-h-12"
          >
            تخطَّ الدور
          </Button>
        </div>
      </ThumbDock>
    </div>
  );
}

function ReviewPanel({
  view,
  turn,
  mine,
  run,
  pending,
}: {
  view: DuelView;
  turn: CurrentTurnView;
  mine: boolean;
  run: Run;
  pending: boolean;
}) {
  const verse = turn.pending!;
  return (
    <div className="mt-4 space-y-4" data-testid="review-panel">
      <Verse sadr={verse.sadr} ajuz={verse.ajuz} />
      <VerseSource verse={verse} />
      <VerseAudio verse={verse} label="تسجيل البيت" />
      {mine ? (
        <p className="text-sm text-ink-soft">إن لم يراجعه قبل انتهاء الوقت يُقبل تلقائيًا.</p>
      ) : (
        <>
          <p className="text-sm text-ink-soft">
            {verse.recognition === 'verified'
              ? 'النص بيت موثّق في المكتبة، لكن خصمك كتبه بنفسه ولم يُسمع من إنشاده، فالحكم لك: استمع إلى التسجيل إن وُجد. القبول يمنحه نقطتين ويكمل السلسلة من آخر حرف فيه.'
              : 'لم نوثّق هذا البيت في المكتبة، فالحكم لك. القبول يمنحه نقطة ويكمل السلسلة من آخر حرف فيه.'}{' '}
            الاعتراض يُسقط البيت دون أن يُحتسب على صاحبه خطأ، ويبقى الحرف كما كان. إن لم تراجعه قبل
            انتهاء الوقت يُقبل.
          </p>
          <ThumbDock>
            <div className="flex gap-3">
              <Button
                disabled={pending}
                onClick={() => run(() => reviewVerseAction(view.id, turn.number, true))}
                className="min-h-12 flex-1 sm:flex-none"
              >
                اقبله
              </Button>
              <Button
                variant="danger"
                disabled={pending}
                onClick={() => run(() => reviewVerseAction(view.id, turn.number, false))}
                className="min-h-12 flex-1 sm:flex-none"
              >
                اعترض
              </Button>
            </div>
          </ThumbDock>
        </>
      )}
    </div>
  );
}

function ResultPanel({ view, run, pending }: { view: DuelView; run: Run; pending: boolean }) {
  const result = view.result;
  const prog = view.progression;
  let headline = 'انتهى السجال';
  if (result) {
    if (result.winner === null) headline = 'تعادل';
    else headline = result.winner === view.viewerSeat ? 'فزت' : 'خسرت';
  }
  const rankInfo = prog ? progressToNextRank(prog.ratingAfter) : null;

  return (
    <Panel>
      <h2 className="font-verse text-3xl font-bold" data-testid="duel-result">
        {headline}
      </h2>
      {result ? <p className="mt-1 text-ink-soft">{RESULT_REASON_LABELS[result.reason]}</p> : null}

      {prog && rankInfo ? (
        <div
          className="mt-5 space-y-3 rounded-(--radius-control) border border-line/80 bg-paper/70 p-4"
          data-testid="duel-progression"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <RankBadge rating={prog.ratingAfter} showRating />
              {prog.seasonNameAr ? (
                <span className="text-xs text-ink-soft">{prog.seasonNameAr}</span>
              ) : null}
            </div>
            <span className="text-xs font-medium text-gilt tabular-nums">
              +{formatInteger(prog.xpEarned)} XP
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
            <div>
              <span className="block text-xs text-ink-soft">التصنيف</span>
              <span className="font-semibold tabular-nums">
                {view.isRanked
                  ? prog.ratingDelta > 0
                    ? `+${formatInteger(prog.ratingDelta)}`
                    : prog.ratingDelta < 0
                      ? formatInteger(prog.ratingDelta)
                      : 'دون تغيير'
                  : 'سجال ودّي'}
              </span>
            </div>
            <div>
              <span className="block text-xs text-ink-soft">سلسلة الفوز</span>
              <span className="font-semibold tabular-nums">
                {formatInteger(prog.currentStreak)}
              </span>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <span className="block text-xs text-ink-soft">مجموع الخبرة</span>
              <span className="font-semibold tabular-nums">{formatInteger(prog.totalXp)}</span>
            </div>
          </div>

          {rankInfo.next ? (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs text-ink-soft">
                <span>نحو رتبة {rankInfo.next.nameAr}</span>
                <span className="tabular-nums">
                  متبقي {formatInteger(rankInfo.pointsToNext)} نقطة
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-line/60">
                <div
                  className="h-full rounded-full bg-gilt transition-all duration-300"
                  style={{ width: `${rankInfo.progressPct}%` }}
                />
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap gap-3">
        <ButtonLink href="/duels">سجال جديد</ButtonLink>
      </div>
      {view.recap ? (
        <RecapSharing view={view} recap={view.recap} run={run} pending={pending} />
      ) : null}
    </Panel>
  );
}

/**
 * Publishing the recap needs every human player's agreement; recordings are
 * included per player, and only with public sharing allowed.
 */
function RecapSharing({
  view,
  recap,
  run,
  pending,
}: {
  view: DuelView;
  recap: NonNullable<DuelView['recap']>;
  run: Run;
  pending: boolean;
}) {
  const [includeAudio, setIncludeAudio] = useState(recap.mine.includeAudio);
  const path = `/duels/${view.id}/recap`;
  const againstBot = view.players.some((player) => player?.kind === 'library_bot');
  return (
    <section
      aria-labelledby="recap-sharing"
      className="mt-6 space-y-3 border-t border-line pt-5"
      data-testid="recap-sharing"
    >
      <h3 id="recap-sharing" className="font-medium">
        ملخص السجال
      </h3>
      <p className="text-sm text-ink-soft" data-testid="recap-status">
        {recap.isPublic
          ? 'الملخص منشور: يراه كل من معه الرابط.'
          : recap.mine.consented
            ? 'وافقت على النشر. ينتظر موافقة خصمك.'
            : againstBot
              ? 'الملخص خاص بك. انشره ليراه كل من معه الرابط.'
              : recap.opponentConsented
                ? 'وافق خصمك على نشر الملخص. لا يُنشر إلا بموافقتك.'
                : 'الملخص خاص بكما. لا يُنشر إلا إذا وافق كل منكما.'}
      </p>
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={includeAudio}
          disabled={pending || !recap.sharesRecordings}
          onChange={(event) => setIncludeAudio(event.target.checked)}
          className="mt-1.5"
        />
        <span>
          أدرج تسجيلاتي في الملخص المنشور
          <span className="block text-ink-soft">
            {recap.sharesRecordings
              ? `يسمعها كل من يرى الملخص، ما دمت موافقًا على مشاركة تسجيلاتك. تُحذف تسجيلات السجال بعد ${formatInteger(AUDIO_RETENTION_DAYS)} يومًا.`
              : 'يتطلب موافقتك على مشاركة تسجيلاتك المنشورة (تُعطى عند نشر إلقاء). دونها يُنشر النص وحده.'}
          </span>
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        {recap.mine.consented ? (
          <>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => run(() => setRecapSharingAction(view.id, true, includeAudio))}
            >
              احفظ الاختيار
            </Button>
            <Button
              variant="quiet"
              disabled={pending}
              onClick={() => run(() => setRecapSharingAction(view.id, false, false))}
            >
              أوقف النشر
            </Button>
          </>
        ) : (
          <Button
            disabled={pending}
            onClick={() => run(() => setRecapSharingAction(view.id, true, includeAudio))}
          >
            وافق على نشر الملخص
          </Button>
        )}
        <Link href={path} className="text-sm underline underline-offset-4">
          {recap.isPublic ? 'افتح الملخص' : 'عاين الملخص'}
        </Link>
        {recap.isPublic ? (
          <ShareButton title="ملخص سجال" text="ملخص سجال شعري" path={path} />
        ) : null}
      </div>
    </section>
  );
}

function ForfeitButton({ view, run, pending }: { view: DuelView; run: Run; pending: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 6000);
    return () => clearTimeout(timer);
  }, [armed]);
  return (
    <div className="mt-8 border-t border-line pt-4">
      {armed ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm">ينتهي السجال بخسارتك. متأكد؟</span>
          <Button
            variant="danger"
            disabled={pending}
            onClick={() => run(() => forfeitDuelAction(view.id))}
          >
            نعم، انسحب
          </Button>
          <Button variant="quiet" onClick={() => setArmed(false)}>
            تراجع
          </Button>
        </div>
      ) : (
        <Button variant="quiet" onClick={() => setArmed(true)}>
          انسحب من السجال
        </Button>
      )}
    </div>
  );
}

/** A brief toast with the verse the opponent has just submitted (3 seconds). */
function OpponentVerseToast({ view }: { view: DuelView }) {
  const [seen, setSeen] = useState(view.history.length);
  const [toast, setToast] = useState<{ id: number; name: string; text: string } | null>(null);
  if (view.history.length !== seen) {
    setSeen(view.history.length);
    const latest = view.history[0];
    if (view.history.length > seen && latest && latest.seat !== view.viewerSeat && latest.verse) {
      const verse = latest.verse;
      setToast({
        id: view.history.length,
        name: view.players[latest.seat]?.name ?? 'خصمك',
        text: [verse.sadr, verse.ajuz].filter(Boolean).join(' … '),
      });
    }
  }
  const id = toast?.id;
  useEffect(() => {
    if (!id) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [id]);
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="opponent-verse-toast"
      className="fixed inset-x-4 bottom-28 z-50 mx-auto max-w-md rounded-(--radius-sheet) border border-line bg-ink px-4 py-3 text-center text-paper shadow-xl motion-safe:animate-[toast-in_0.25s_ease-out] sm:bottom-8"
    >
      <button
        type="button"
        onClick={() => setToast(null)}
        aria-label="إغلاق"
        className="absolute start-1 top-1 inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-paper/80 hover:bg-paper/15 hover:text-paper"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4">
          <path
            d="m4 4 8 8m0-8-8 8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </button>
      <p className="px-8 text-xs opacity-75">{toast.name} أنشد:</p>
      <p className="mt-1 px-6 font-verse text-lg leading-relaxed">{toast.text}</p>
    </div>
  );
}
