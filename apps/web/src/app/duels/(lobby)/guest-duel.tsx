'use client';

import {
  advance,
  apply,
  ruleProblem,
  startDuel,
  type Command,
  type DuelState,
} from '@workspace/duel-engine';
import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { DuelFavoriteButton } from '@/components/duel-favorite-button';
import { Button, ButtonLink } from '@/components/ui/button';
import { Verse } from '@/components/verse';
import {
  guestAnswer,
  guestCorpusVerse,
  guestRecitation,
  GUEST_RULES,
} from '@/lib/duels/guest-practice';
import { REASON_LABELS } from '@/lib/duels/shared';
import { formatInteger } from '@/lib/format';

const COMPLETED = 'diwan:guest-duel-completed:v1';
const EXAMPLE_VERSE = 'قفا نبك من ذكرى حبيب ومنزل * بسقط اللوى بين الدخول فحومل';

function trialComplete() {
  try {
    return localStorage.getItem(COMPLETED) === '1';
  } catch {
    return false;
  }
}

function subscribeToTrial(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === COMPLETED || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

export function GuestDuel({ continueHref }: { continueHref: string }) {
  const [game, setGame] = useState<DuelState | null>(null);
  const completed = useSyncExternalStore<boolean | null>(
    subscribeToTrial,
    trialComplete,
    () => null,
  );

  if (!game) {
    return (
      <section className="manuscript-frame space-y-4 p-4 sm:p-6" aria-label="تجربة السجال">
        <h2 className="font-brand text-xl font-bold">
          {completed ? 'أكملت تجربتك المجانية' : 'سجال كامل ضد خصم افتراضي'}
        </h2>
        <p className="text-sm leading-relaxed text-ink-soft">
          {completed
            ? 'سجّل دخولك لتواصل السجال مجانًا، مع خصم افتراضي أو مع أصدقائك.'
            : 'ابدأ بأي بيت، ثم أجب ببيت يبدأ بآخر حرف من بيت خصمك. لا حساب ولا ميكروفون للتجربة.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {completed ? null : (
            <Button
              disabled={completed === null}
              onClick={() =>
                setGame(
                  startDuel({
                    rules: GUEST_RULES,
                    players: ['human', 'library_bot'],
                    firstSeat: 0,
                    at: new Date(),
                  }).state,
                )
              }
            >
              جرّب سجالًا واحدًا
            </Button>
          )}
          <ButtonLink href={continueHref} variant={completed ? 'primary' : 'secondary'}>
            سجّل الدخول والعب مجانًا
          </ButtonLink>
          <ButtonLink href="/saved?tab=duel" variant="quiet">
            أبيات السجال المحفوظة
          </ButtonLink>
        </div>
      </section>
    );
  }

  return <GuestRoom game={game} setGame={setGame} continueHref={continueHref} />;
}

function GuestRoom({
  game,
  setGame,
  continueHref,
}: {
  game: DuelState;
  setGame: React.Dispatch<React.SetStateAction<DuelState | null>>;
  continueHref: string;
}) {
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const turn = game.turn;
  const number = turn?.number;
  const active = game.status === 'active';
  const mine = turn?.seat === 0;
  const remaining = turn ? Math.max(0, Math.ceil((Date.parse(turn.deadline) - now) / 1000)) : 0;

  useEffect(() => {
    if (!active) {
      try {
        localStorage.setItem(COMPLETED, '1');
      } catch {
        // Nothing to persist in browsers with storage disabled.
      }
      return;
    }
    const timer = window.setInterval(() => {
      const at = new Date();
      setNow(at.getTime());
      setGame((current) => (current ? advance(current, at).state : current));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active, setGame]);

  useEffect(() => {
    if (!active || mine || number == null) return;
    const timer = window.setTimeout(() => {
      setGame((current) => {
        if (!current || current.turn?.number !== number || current.turn.seat !== 1) return current;
        const verse = guestAnswer(current);
        const at = new Date();
        const result = apply(
          current,
          verse ? { type: 'submit', seat: 1, verse, at } : { type: 'pass', seat: 1, at },
        );
        return result.ok ? result.state : current;
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [active, mine, number, setGame]);

  function run(command: Command) {
    const result = apply(game, command);
    if (!result.ok) {
      setError('انتهى وقت هذا الدور أو تعذّر تنفيذ الطلب.');
      return;
    }
    setGame(result.state);
    if (result.state.turn?.number !== number) setDraft('');
    setError('');
    setEditing(false);
  }

  function submit() {
    const verse = guestRecitation(draft);
    if (!verse.firstLetter) {
      setError('اكتب بيتًا بالعربية.');
      return;
    }
    run({ type: 'submit', seat: 0, verse, at: new Date() });
  }

  const pending = turn?.pending;
  const problem = pending ? ruleProblem(game, pending) : null;
  const latest = game.history.at(-1);
  return (
    <div className="space-y-4" data-testid="guest-duel">
      <section className="manuscript-frame space-y-4 p-4 sm:p-6" aria-label="السجال التجريبي">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-brand text-xl font-bold">سجال تجريبي</h2>
          <span className="text-sm text-ink-soft">
            أنت {formatInteger(game.players[0].score)} · الخصم{' '}
            {formatInteger(game.players[1].score)}
          </span>
        </div>
        {active && turn ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span role="status">
                {mine
                  ? turn.requiredLetter
                    ? `دورك: ابدأ بحرف «${turn.requiredLetter}»`
                    : 'دورك: ابدأ بأي حرف'
                  : 'خصمك يستعد للردّ…'}
              </span>
              <span role="timer" className="tabular-nums">
                الوقت: {formatInteger(remaining)} ث
              </span>
            </div>
            <p className="text-xs text-ink-soft">
              الدور {formatInteger(turn.number)} من {formatInteger(GUEST_RULES.maxTurns)} ·
              المحاولات المتبقية:{' '}
              {formatInteger(GUEST_RULES.strikesToLose - game.players[0].strikes)}
            </p>
            {latest && !latest.verse ? (
              <p className="text-sm text-ink-soft">
                {latest.verdict === 'timed_out'
                  ? 'انتهى وقت الدور السابق.'
                  : latest.seat === 1
                    ? 'تخطّى خصمك دوره.'
                    : 'تخطّيت الدور السابق.'}
              </p>
            ) : null}
            {mine && (turn.phase === 'reciting' || (turn.phase === 'confirming' && editing)) ? (
              <form
                key={turn.number}
                className="space-y-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  submit();
                }}
              >
                <label htmlFor="guest-duel-verse" className="block text-sm font-medium">
                  اكتب بيتك
                </label>
                <textarea
                  id="guest-duel-verse"
                  aria-describedby="guest-verse-hint"
                  rows={3}
                  maxLength={420}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  className="w-full rounded-lg border border-line bg-paper p-3 font-verse text-xl"
                />
                <p id="guest-verse-hint" className="text-xs text-ink-soft">
                  افصل بين الشطرين بنجمة * أو بسطر جديد.
                </p>
                {turn.number === 1 ? (
                  <button
                    type="button"
                    className="block min-h-9 text-sm underline underline-offset-4"
                    onClick={() => setDraft(EXAMPLE_VERSE)}
                  >
                    استعمل بيتًا للبدء
                  </button>
                ) : null}
                <Button type="submit" disabled={!draft.trim()}>
                  تحقّق من البيت
                </Button>
              </form>
            ) : null}
            {mine && pending && turn.phase === 'confirming' && !editing ? (
              <div className="space-y-2">
                <Verse sadr={pending.sadr} ajuz={pending.ajuz} className="verse-compact" />
                {problem ? (
                  <p role="alert" className="text-sm text-danger">
                    {REASON_LABELS[problem]}. إن أرسلته يُحتسب عليك خطأ.
                  </p>
                ) : (
                  <p className="text-sm text-ink-soft">
                    {pending.recognition === 'verified'
                      ? 'البيت موثّق في المكتبة.'
                      : 'لم نجده في مختارات التجربة. يمكنك إرساله دون توثيق.'}
                  </p>
                )}
                <Button onClick={() => run({ type: 'confirm', seat: 0, at: new Date() })}>
                  أرسل البيت
                </Button>
                <Button variant="quiet" onClick={() => setEditing(true)}>
                  صحّح النص
                </Button>
              </div>
            ) : null}
            {mine ? (
              <Button
                variant="quiet"
                onClick={() => run({ type: 'pass', seat: 0, at: new Date() })}
              >
                تخطَّ الدور
              </Button>
            ) : null}
          </>
        ) : (
          <div className="space-y-3">
            <p role="status" className="font-verse text-2xl font-bold">
              {game.result?.winner === 0
                ? 'فزت بالسجال!'
                : game.result?.winner === 1
                  ? 'فاز خصمك هذه المرّة'
                  : 'انتهى السجال بالتعادل'}
            </p>
            <p className="text-sm text-ink-soft">سجّل دخولك لتلعب المزيد مجانًا.</p>
            <div className="flex flex-wrap gap-2">
              <ButtonLink href={continueHref}>سجّل الدخول والعب مجانًا</ButtonLink>
              <ButtonLink href="/saved?tab=duel" variant="quiet">
                أبيات السجال المحفوظة
              </ButtonLink>
            </div>
          </div>
        )}
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </section>
      {game.history.some((entry) => entry.verse) ? (
        <section aria-label="أبيات السجال">
          <ol className="space-y-2">
            {[...game.history].reverse().map(({ verse, number, seat, points, reason }) => {
              if (!verse) return null;
              const favorite = guestCorpusVerse(verse.verseId);
              return (
                <li key={number} className="rounded-lg border border-line bg-surface p-3">
                  <p className="text-sm text-ink-soft">
                    {seat === 0 ? 'بيتك' : 'بيت خصمك'} ·{' '}
                    {points
                      ? `+${formatInteger(points)}`
                      : reason
                        ? REASON_LABELS[reason]
                        : 'دون نقاط'}
                  </p>
                  <Verse sadr={verse.sadr} ajuz={verse.ajuz} className="verse-compact" />
                  {favorite ? (
                    <div className="flex items-center gap-2 text-sm">
                      <Link
                        href={`/poems/${encodeURIComponent(favorite.poemSlug)}`}
                        className="min-w-0 underline underline-offset-4"
                      >
                        {favorite.poetName} · {favorite.poemTitle}
                      </Link>
                      <DuelFavoriteButton verse={favorite} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
