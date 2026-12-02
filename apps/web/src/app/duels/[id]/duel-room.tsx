'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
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
import { ShareButton } from '@/components/share-button';
import { Button, ButtonLink } from '@/components/ui/button';
import { Verse } from '@/components/verse';
import { formatInteger } from '@/lib/format';
import { RECOGNITION_SECONDS } from '@workspace/duel-engine';
import { AUDIO_RETENTION_DAYS } from '@workspace/recognition/policy';
import {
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
import { useHydrated } from '@/lib/use-hydrated';
import { useDuel, useRemaining } from './use-duel';

type Run = (action: () => Promise<DuelActionResult | void>) => void;

export function DuelRoom({ initial, inviteUrl }: { initial: DuelView; inviteUrl: string | null }) {
  const { view, accept, offset, connected } = useDuel(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <p className="text-sm text-ink-soft">
        <Link href="/duels" className="underline underline-offset-4">
          السجال
        </Link>{' '}
        · {MODE_LABELS[view.mode]}
        {view.rules.letter ? ` — حرف ${view.rules.letter}` : ''} ·{' '}
        {formatInteger(view.rules.turnSeconds)} ثانية لكل بيت
      </p>

      <Scoreboard view={view} />

      {!connected && (view.status === 'active' || view.status === 'lobby') ? (
        <p role="status" className="mt-4 text-sm text-ink-soft">
          انقطع الاتصال بالسجال. نعيد المحاولة…
        </p>
      ) : null}

      <div className="mt-6">
        {view.status === 'lobby' ? (
          <LobbyPanel view={view} inviteUrl={inviteUrl} run={run} pending={pending} />
        ) : view.status === 'active' && view.turn ? (
          <ActiveTurn
            view={view}
            turn={view.turn}
            offset={offset}
            run={run}
            pending={pending}
            onResult={onResult}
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

      <DuelHistory view={view} />

      {view.status === 'active' ? <ForfeitButton view={view} run={run} pending={pending} /> : null}
    </div>
  );
}

function Panel({ children, tone }: { children: React.ReactNode; tone?: 'turn' }) {
  return (
    <section
      className={`rounded-(--radius-sheet) border bg-surface p-5 ${
        tone === 'turn' ? 'border-ink' : 'border-line'
      }`}
    >
      {children}
    </section>
  );
}

function Scoreboard({ view }: { view: DuelView }) {
  const acting =
    view.status === 'active' && view.turn
      ? view.turn.phase === 'reviewing'
        ? 1 - view.turn.seat
        : view.turn.seat
      : null;
  return (
    <div className="mt-4 grid grid-cols-2 gap-3" aria-label="النتيجة">
      {[view.viewerSeat, 1 - view.viewerSeat].map((seat) => {
        const player = view.players[seat as 0 | 1];
        const mine = seat === view.viewerSeat;
        return (
          <div
            key={seat}
            data-testid={mine ? 'my-score' : 'their-score'}
            className={`rounded-(--radius-sheet) border p-4 ${
              acting === seat ? 'border-ink bg-surface' : 'border-line'
            }`}
          >
            <p className="truncate text-sm text-ink-soft">
              {mine ? 'أنت' : (player?.name ?? 'بانتظار صديقك')}
              {player?.kind === 'library_bot' ? (
                <span className="block text-xs">خصم آلي بأبيات المكتبة</span>
              ) : null}
            </p>
            <p className="mt-1 font-verse text-3xl font-bold tabular-nums">
              {formatInteger(player?.score ?? 0)}
            </p>
            <p
              className="mt-1 flex gap-1"
              aria-label={`الأخطاء: ${formatInteger(player?.strikes ?? 0)} من ${formatInteger(view.rules.strikesToLose)}`}
            >
              {Array.from({ length: view.rules.strikesToLose }, (_, index) => (
                <span
                  key={index}
                  aria-hidden="true"
                  className={`size-2.5 rounded-full border ${
                    index < (player?.strikes ?? 0) ? 'border-danger bg-danger' : 'border-line'
                  }`}
                />
              ))}
            </p>
          </div>
        );
      })}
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

/**
 * The heart of a duel turn: the letter the verse must begin with, inside a
 * ring that runs down with the clock. The ring turns rubric in the last ten
 * seconds. A free first turn shows «حرّ».
 */
function LetterDial({
  turn,
  view,
  offset,
}: {
  turn: CurrentTurnView;
  view: DuelView;
  offset: number;
}) {
  const total = phaseSeconds(turn, view) * 1000;
  // The server's clock and the browser's differ: until hydrated, show the
  // full ring, so both render the same markup.
  const hydrated = useHydrated();
  const live = useRemaining(turn.deadline, offset) ?? 0;
  const remaining = hydrated ? live : total;
  const seconds = Math.ceil(remaining / 1000);
  const fraction = Math.max(0, Math.min(1, remaining / total));
  const urgent = seconds <= 10;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative size-36 sm:size-40">
        <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r={radius} fill="none" strokeWidth="3" className="stroke-line" />
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - fraction)}
            className={`transition-[stroke-dashoffset] duration-300 ease-linear ${
              urgent ? 'stroke-rubric' : 'stroke-gilt'
            }`}
            style={{ transform: 'scaleY(-1)', transformOrigin: 'center' }}
          />
        </svg>
        <span
          aria-hidden="true"
          className={`absolute inset-0 grid place-items-center font-verse font-bold text-rubric ${
            turn.requiredLetter ? 'text-7xl leading-none' : 'text-3xl'
          }`}
        >
          {turn.requiredLetter ?? 'حرّ'}
        </span>
      </div>
      <p className="mt-3 text-lg" data-testid="required-letter">
        {turn.requiredLetter ? (
          <>
            يبدأ البيت بحرف{' '}
            <span className="font-verse text-xl font-bold text-rubric">{turn.requiredLetter}</span>
          </>
        ) : (
          'البيت الأول حرّ: ابدأ بما شئت.'
        )}
      </p>
      <p className="mt-1 text-sm text-ink-soft">
        <span
          className={`tabular-nums ${urgent ? 'font-semibold text-rubric' : ''}`}
          aria-label={`الوقت المتبقي ${formatInteger(Math.max(0, seconds))} ثانية`}
          data-testid="countdown"
        >
          {seconds > 0 ? `${formatInteger(seconds)} ثانية` : 'انتهى الوقت'}
        </span>
        {' · '}الدور {formatInteger(turn.number)} من {formatInteger(view.rules.maxTurns)}
      </p>
    </div>
  );
}

function ActiveTurn({
  view,
  turn,
  offset,
  run,
  pending,
  onResult,
}: {
  view: DuelView;
  turn: CurrentTurnView;
  offset: number;
  run: Run;
  pending: boolean;
  onResult: (result: DuelActionResult) => void;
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
      <LetterDial turn={turn} view={view} offset={offset} />
      <p
        role="status"
        className="mt-5 border-t border-line pt-4 text-center font-medium"
        data-testid="turn-status"
      >
        {status}
      </p>

      {mine && turn.phase === 'reciting' ? (
        <RecitePanel view={view} turn={turn} run={run} pending={pending} onResult={onResult} />
      ) : null}
      {mine && turn.phase === 'confirming' ? (
        <ConfirmPanel
          key={`${turn.number}:${turn.pending?.sadr ?? ''}:${turn.pending?.ajuz ?? ''}`}
          view={view}
          turn={turn}
          run={run}
          pending={pending}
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
            ? 'التعرّف على الكلام الآن في وضع تجريبي: لا يُرسل صوتك إلى أي جهة خارجية، وستكتب نص البيت بنفسك بعد التسجيل.'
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
      className="mt-4 space-y-3"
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
          rows={3}
          maxLength={MAX_VERSE_CHARS}
          dir="rtl"
          className="block w-full rounded-(--radius-control) border border-line bg-surface px-4 py-2.5 font-verse text-xl leading-loose hover:border-ink-soft focus-visible:border-focus"
        />
        <span className="block text-sm text-ink-soft">{hint}</span>
      </label>
      <Button type="submit" variant="secondary" disabled={pending || text.trim().length === 0}>
        {submitLabel}
      </Button>
    </form>
  );
}

function RecitePanel({
  view,
  turn,
  run,
  pending,
  onResult,
}: {
  view: DuelView;
  turn: CurrentTurnView;
  run: Run;
  pending: boolean;
  onResult: (result: DuelActionResult) => void;
}) {
  // Consent given in this room, until the server says it is no longer there
  // (withdrawn in Settings, or the terms or speech provider changed).
  const [grantedHere, setGrantedHere] = useState(false);
  const consented = view.canRecord || grantedHere;
  const onRecorded = (result: DuelActionResult) => {
    if (!result.ok && result.code === 'consent_required') setGrantedHere(false);
    onResult(result);
  };
  const [typing, setTyping] = useState(false);
  return (
    <div className="mt-4 space-y-4">
      {view.mockRecognizer && consented ? (
        <p className="text-sm text-ink-soft" data-testid="mock-notice">
          التعرّف على الكلام في وضع تجريبي: نحفظ تسجيلك ليسمعه خصمك، لكننا لا نحوّله إلى نص. ستكتب نص
          البيت بعد التسجيل لنتحقق منه.
        </p>
      ) : null}
      {consented ? (
        <Recorder<DuelActionResult>
          endpoint={`/api/duels/${view.id}/recitation`}
          fields={{ turn: String(turn.number) }}
          maxSeconds={MAX_RECORDING_SECONDS}
          maxBytes={MAX_RECORDING_BYTES}
          onResult={onRecorded}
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
}: {
  view: DuelView;
  turn: CurrentTurnView;
  run: Run;
  pending: boolean;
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
    <div className="mt-4 space-y-4">
      {verse ? <VerseAudio verse={verse} label="تسجيلك" preload="metadata" /> : null}
      {empty ? (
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
      <div className="flex flex-wrap gap-3 border-t border-line pt-4">
        <Button
          disabled={pending || empty}
          onClick={() => run(() => confirmVerseAction(view.id, turn.number))}
        >
          {verse?.problem ? 'أرسله رغم ذلك' : 'أرسله إلى خصمك'}
        </Button>
        <Button
          variant="quiet"
          disabled={pending}
          onClick={() => run(() => passTurnAction(view.id, turn.number))}
        >
          تخطَّ الدور (يُحتسب خطأ)
        </Button>
      </div>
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
              ? 'النص بيت موثّق في المكتبة، لكن خصمك كتبه بنفسه ولم يُسمع من إنشاده، فالحكم لك: استمع إلى التسجيل إن وُجد. القبول يمنحه نقطتين ويكمل السلسلة من رويّه.'
              : 'لم نوثّق هذا البيت في المكتبة، فالحكم لك. القبول يمنحه نقطة ويكمل السلسلة من آخر حرف فيه.'}{' '}
            الاعتراض يُسقط البيت دون أن يُحتسب على صاحبه خطأ، ويبقى الحرف كما كان. إن لم تراجعه قبل
            انتهاء الوقت يُقبل.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              disabled={pending}
              onClick={() => run(() => reviewVerseAction(view.id, turn.number, true))}
            >
              اقبله
            </Button>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() => run(() => reviewVerseAction(view.id, turn.number, false))}
            >
              اعترض
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function ResultPanel({ view, run, pending }: { view: DuelView; run: Run; pending: boolean }) {
  const result = view.result;
  let headline = 'انتهى السجال';
  if (result) {
    if (result.winner === null) headline = 'تعادل';
    else headline = result.winner === view.viewerSeat ? 'فزت' : 'خسرت';
  }
  return (
    <Panel>
      <h2 className="font-verse text-3xl font-bold" data-testid="duel-result">
        {headline}
      </h2>
      {result ? <p className="mt-1 text-ink-soft">{RESULT_REASON_LABELS[result.reason]}</p> : null}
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
    <div className="mt-10 border-t border-line pt-6">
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
