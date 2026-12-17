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
import { BotLevelDot } from '@/components/bot-level';
import { DuelFavoriteButton } from '@/components/duel-favorite-button';
import { Button, ButtonLink } from '@/components/ui/button';
import { Verse } from '@/components/verse';
import {
  guestAnswer,
  guestCorpusVerse,
  guestRecitation,
  GUEST_RULES,
} from '@/lib/duels/guest-practice';
import { ShareButton } from '@/components/share-button';
import {
  BOT_NOTE,
  botProfile,
  MODE_LABELS,
  REASON_LABELS,
  VERDICT_LABELS,
} from '@/lib/duels/shared';
import { formatInteger } from '@/lib/format';
import { AnswerVerse, latestCountedVerse } from '../[id]/answer-verse';
import { TurnBar, type TurnBarView } from '../[id]/turn-bar';
import { summarizeTrial, type LostAttempts } from './guest-summary';

const COMPLETED = 'diwan:guest-duel-completed:v1';
const EXAMPLE_VERSE = 'قفا نبك من ذكرى حبيب ومنزل * بسقط اللوى بين الدخول فحومل';
/** The trial's opponent plays at the middle level, under that level's name. */
const BOT_LEVEL = 'medium';
const BOT_NAME = botProfile(BOT_LEVEL).name;
const ZWJ = '\u200D';
const COUNTED = new Set(['valid', 'accepted_unverified']);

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
          {completed ? 'أكملت تجربتك المجانية' : 'ساجِل بالشعر: آخر حرف يصير أول حرف'}
        </h2>
        {completed ? (
          <p className="text-sm leading-relaxed text-ink-soft">
            سجّل دخولك لتواصل السجال مجانًا، مع خصم افتراضي أو مع أصدقائك.
          </p>
        ) : (
          <>
            <RuleExample />
            <ul className="flex flex-wrap gap-2 text-sm" aria-label="قواعد التجربة">
              <li className="rounded-full bg-paper px-3 py-1">
                {formatInteger(GUEST_RULES.maxTurns)} دورًا
              </li>
              <li className="rounded-full bg-paper px-3 py-1">
                {formatInteger(GUEST_RULES.turnSeconds)} ثانية للبيت
              </li>
              <li className="rounded-full bg-paper px-3 py-1">
                {formatInteger(GUEST_RULES.strikesToLose)} محاولات
              </li>
            </ul>
          </>
        )}
        <div className="space-y-2">
          {completed ? null : (
            <>
              <Button
                disabled={completed === null}
                className="min-h-12 w-full"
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
                ابدأ سجالًا تجريبيًا
              </Button>
              <p className="text-center text-xs text-ink-soft">
                دون حساب ولا ميكروفون، ضد {BOT_NAME}.
              </p>
            </>
          )}
          <ButtonLink
            href={continueHref}
            variant={completed ? 'primary' : 'secondary'}
            className="w-full"
          >
            سجّل الدخول والعب مجانًا
          </ButtonLink>
        </div>
        <ButtonLink href="/saved?tab=duel" variant="quiet">
          أبيات السجال المحفوظة
        </ButtonLink>
      </section>
    );
  }

  return <GuestRoom game={game} setGame={setGame} continueHref={continueHref} />;
}

/** The last-letter rule shown on a real pair of verses before the trial starts. */
function RuleExample() {
  const mark = 'rounded-sm bg-danger/15 text-danger';
  return (
    <figure
      className="rounded-(--radius-control) border border-line bg-paper px-3 py-2.5"
      aria-label="مثال على السجال بآخر حرف"
    >
      <p className="text-xs text-ink-soft">خصمك ينشد:</p>
      <p className="font-verse text-xl leading-loose">
        …بَيْنَ الدَّخولِ فَحَوْمَ{ZWJ}
        <mark className={mark}>{ZWJ}لِ</mark>
      </p>
      <p className="text-sm font-medium text-gilt">
        <span aria-hidden="true">↓ </span>تبدأ أنت بحرف «ل»
      </p>
      <p className="font-verse text-xl leading-loose">
        <mark className={mark}>لَ{ZWJ}</mark>
        {ZWJ}مّا رَأَيْتُ القَوْمَ أَقْبَلَ جَمْعُهُمْ…
      </p>
    </figure>
  );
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
  const turn = game.turn;
  const number = turn?.number;
  const active = game.status === 'active';
  const mine = turn?.seat === 0;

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
      setGame((current) => (current ? advance(current, new Date()).state : current));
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

  // The same score bar and clock as a signed-in duel, built from the local game.
  const bar: TurnBarView = {
    status: game.status,
    viewerSeat: 0,
    rules: game.rules,
    players: [
      {
        kind: 'human',
        botLevel: null,
        name: 'أنت',
        avatarUrl: null,
        score: game.players[0].score,
        strikes: game.players[0].strikes,
      },
      {
        kind: 'library_bot',
        botLevel: BOT_LEVEL,
        name: BOT_NAME,
        avatarUrl: null,
        score: game.players[1].score,
        strikes: game.players[1].strikes,
      },
    ],
    turn,
  };

  const pending = turn?.pending;
  const problem = pending ? ruleProblem(game, pending) : null;
  const latest = game.history.at(-1);
  const answering = turn?.requiredLetter ? latestCountedVerse([...game.history].reverse()) : null;
  const writing = mine && (turn?.phase === 'reciting' || (turn?.phase === 'confirming' && editing));
  return (
    <div data-testid="guest-duel">
      <p className="text-sm text-ink-soft">
        سجال تجريبي · {MODE_LABELS[game.rules.mode]} · {formatInteger(game.rules.turnSeconds)} ثانية
        لكل بيت
      </p>
      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-soft">
        <BotLevelDot level={BOT_LEVEL} />
        {BOT_NAME}: {BOT_NOTE}
      </p>

      <TurnBar view={bar} offset={0} />

      <section
        className={`mt-4 rounded-(--radius-sheet) border bg-surface p-4 sm:p-5 ${
          active && mine ? 'border-ink' : 'border-line'
        }`}
        aria-label="السجال التجريبي"
      >
        {active && turn ? (
          <div className="space-y-3">
            <div>
              <p role="status" className="font-medium" data-testid="turn-status">
                {mine
                  ? turn.phase === 'confirming' && !editing
                    ? 'راجِع نص بيتك قبل إرساله.'
                    : 'دورك: اكتب بيتًا.'
                  : `دور ${BOT_NAME}: يختار بيته…`}
              </p>
              <p className="mt-0.5 text-sm text-ink-soft">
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
                {' · '}الدور {formatInteger(turn.number)} من {formatInteger(game.rules.maxTurns)}
              </p>
            </div>
            {latest && !latest.verse ? (
              <p className="text-sm text-ink-soft">
                {latest.verdict === 'timed_out'
                  ? 'انتهى وقت الدور السابق.'
                  : latest.seat === 1
                    ? `تخطّى ${BOT_NAME} دوره.`
                    : 'تخطّيت الدور السابق.'}
              </p>
            ) : null}
            {mine && answering?.verse && turn.requiredLetter ? (
              <AnswerVerse
                sadr={answering.verse.sadr}
                ajuz={answering.verse.ajuz}
                letter={turn.requiredLetter}
                label={
                  answering.seat === 1 ? `أجِب على بيت ${BOT_NAME}` : 'أكمل من آخر بيت في السلسلة'
                }
              />
            ) : null}
            {writing ? (
              <form
                key={turn.number}
                className="space-y-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  submit();
                }}
              >
                <label htmlFor="guest-duel-verse" className="block text-sm font-medium">
                  {turn.requiredLetter ? `بيتك يبدأ بحرف «${turn.requiredLetter}»` : 'اكتب بيتك'}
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
                <Button type="submit" disabled={!draft.trim()} className="w-full sm:w-auto">
                  تحقّق من البيت
                </Button>
              </form>
            ) : null}
            {mine && pending && turn.phase === 'confirming' && !editing ? (
              <div className="space-y-3" data-testid="guest-pending-verse">
                <Verse sadr={pending.sadr} ajuz={pending.ajuz} className="verse-compact" />
                {problem ? (
                  <p role="alert" className="text-sm font-medium text-danger">
                    {REASON_LABELS[problem]}. إن أرسلته هكذا يُحتسب عليك خطأ.
                  </p>
                ) : (
                  <p className="text-sm text-ink-soft">
                    {pending.recognition === 'verified'
                      ? 'البيت موثّق في المكتبة.'
                      : 'لم نجده في مختارات التجربة. يمكنك إرساله دون توثيق.'}
                  </p>
                )}
                {problem ? (
                  <div className="flex flex-wrap gap-3">
                    <Button
                      onClick={() => setEditing(true)}
                      className="min-h-12 flex-1 sm:flex-none"
                    >
                      عدّل البيت
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => run({ type: 'confirm', seat: 0, at: new Date() })}
                      className="min-h-12 flex-1 sm:flex-none"
                    >
                      أرسله رغم ذلك · تخسر محاولة
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    <Button
                      onClick={() => run({ type: 'confirm', seat: 0, at: new Date() })}
                      className="min-h-12 flex-1 sm:flex-none"
                    >
                      أرسل البيت
                    </Button>
                    <Button variant="quiet" onClick={() => setEditing(true)} className="min-h-12">
                      صحّح النص
                    </Button>
                  </div>
                )}
              </div>
            ) : null}
            {mine ? (
              <Button
                variant="quiet"
                onClick={() => run({ type: 'pass', seat: 0, at: new Date() })}
              >
                تخطَّ الدور (يُحتسب خطأ)
              </Button>
            ) : null}
          </div>
        ) : (
          <TrialResult game={game} continueHref={continueHref} />
        )}
        {error ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </section>
      {game.history.length > 0 ? (
        <section aria-label="أبيات السجال" className="mt-6">
          {active ? null : (
            <>
              <h2 className="font-verse text-xl font-bold">أبيات مرّت بك في هذا السجال</h2>
              <p className="mt-0.5 text-sm text-ink-soft">
                احفظ ما أعجبك لتستعمله في سجالك القادم.
              </p>
            </>
          )}
          <ol className="mt-3 space-y-2">
            {[...game.history].reverse().map(({ verse, number, seat, points, reason, verdict }) => {
              const counted = COUNTED.has(verdict);
              const favorite = verse ? guestCorpusVerse(verse.verseId) : null;
              const failure = reason
                ? REASON_LABELS[reason]
                : verdict === 'passed'
                  ? seat === 0
                    ? 'تخطّيت الدور'
                    : 'تخطّى الدور'
                  : VERDICT_LABELS[verdict];
              return (
                <li
                  key={number}
                  data-testid="guest-turn"
                  className={`rounded-lg border bg-surface p-3 ${
                    counted ? 'border-line' : 'border-danger/40'
                  }`}
                >
                  <p className="text-sm">
                    <span className="text-ink-soft">
                      {verse
                        ? seat === 0
                          ? 'بيتك'
                          : 'بيت خصمك'
                        : seat === 0
                          ? 'دورك'
                          : `دور ${BOT_NAME}`}
                    </span>
                    {' · '}
                    {counted ? (
                      <span className="font-semibold text-success">
                        {points ? `+${formatInteger(points)}` : 'مقبول'}
                      </span>
                    ) : (
                      <span className="font-semibold text-danger">
                        {failure} · {seat === 0 ? 'خسرت محاولة' : 'خسر محاولة'}
                      </span>
                    )}
                  </p>
                  {verse ? (
                    <Verse sadr={verse.sadr} ajuz={verse.ajuz} className="verse-compact" />
                  ) : null}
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

function times(count: number): string {
  if (count === 1) return 'مرّة';
  if (count === 2) return 'مرّتين';
  return `${formatInteger(count)} ${count <= 10 ? 'مرّات' : 'مرّة'}`;
}

/** Where the player's attempts went, as one sentence; null when none were lost. */
function lostSentence(lost: LostAttempts): string | null {
  const parts = [
    lost.wrongLetter ? `بدأت بحرف خاطئ ${times(lost.wrongLetter)}` : null,
    lost.repeated ? `كرّرت بيتًا سبق إنشاده ${times(lost.repeated)}` : null,
    lost.passed ? `تخطّيت الدور ${times(lost.passed)}` : null,
    lost.timedOut ? `انتهى وقتك ${times(lost.timedOut)}` : null,
  ].filter((part): part is string => part !== null);
  return parts.length ? `${parts.join('، و')}.` : null;
}

/** The trial's end: who won and why, a few figures, and what to do next. */
function TrialResult({ game, continueHref }: { game: DuelState; continueHref: string }) {
  const result = game.result;
  const summary = summarizeTrial(game.history, 0);
  const lost = lostSentence(summary.lost);
  const mine = game.players[0].score;
  const theirs = game.players[1].score;
  const reason =
    result?.reason === 'strikes'
      ? result.winner === 1
        ? `فاز ${BOT_NAME} لأن محاولاتك الثلاث نفدت.`
        : `فزت لأن محاولات ${BOT_NAME} الثلاث نفدت.`
      : result?.winner === null
        ? 'اكتملت الأدوار وتساويتما في النقاط.'
        : `اكتملت الأدوار، والفوز لصاحب النقاط الأعلى: ${formatInteger(mine)} مقابل ${formatInteger(theirs)}.`;
  const stats = [
    { label: 'بيت مقبول', value: formatInteger(summary.accepted) },
    { label: 'أطول سلسلة', value: formatInteger(summary.longestChain) },
    {
      label: 'متوسط ردّك',
      value: summary.averageSeconds == null ? '—' : `${formatInteger(summary.averageSeconds)} ث`,
    },
  ];

  return (
    <div className="space-y-4" data-testid="guest-result">
      <div>
        <p role="status" className="font-verse text-2xl font-bold">
          {result?.winner === 0
            ? 'فزت بالسجال!'
            : result?.winner === 1
              ? 'فاز خصمك هذه المرّة'
              : 'انتهى السجال بالتعادل'}
        </p>
        <p
          className={`mt-1 text-sm font-medium ${
            result?.winner === 1 ? 'text-danger' : 'text-ink-soft'
          }`}
        >
          {reason}
        </p>
      </div>
      <dl className="grid grid-cols-3 gap-2 border-y border-line py-3 text-center">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col-reverse">
            <dt className="text-xs text-ink-soft">{stat.label}</dt>
            <dd className="font-verse text-2xl font-bold tabular-nums">{stat.value}</dd>
          </div>
        ))}
      </dl>
      {lost ? (
        <div className="rounded-(--radius-control) bg-paper px-3 py-2.5">
          <p className="font-medium">أين ذهبت المحاولات؟</p>
          <p className="mt-0.5 text-sm leading-relaxed text-ink-soft">{lost}</p>
        </div>
      ) : null}
      <div className="space-y-2">
        <ButtonLink href={continueHref} className="min-h-12 w-full">
          سجّل الدخول والعب مجانًا
        </ButtonLink>
        <div className="flex flex-wrap items-center gap-2">
          <ShareButton
            title="نتيجة سجال شعري"
            text={`ساجلتُ ${BOT_NAME} في ديوان: ${formatInteger(mine)} مقابل ${formatInteger(theirs)}. جرّب أنت.`}
            path="/duels"
          />
          <ButtonLink href="/saved?tab=duel" variant="quiet">
            أبيات السجال المحفوظة
          </ButtonLink>
        </div>
        <p className="text-sm text-ink-soft">
          مع الحساب: سجالات بلا حدّ، ومنافسة مصنّفة، وتحدّي الأصدقاء.
        </p>
      </div>
    </div>
  );
}
