'use client';

import {
  DEFAULT_RULES,
  advance,
  apply,
  ruleProblem,
  startDuel,
  type Command,
  type DuelState,
  type RecitedVerse,
} from '@workspace/duel-engine';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BotLevelDot } from '@/components/bot-level';
import { DuelFavoriteButton } from '@/components/duel-favorite-button';
import { DuelSoundToggle } from '@/components/duel-sound-toggle';
import { uploadRecording } from '@/components/recorder';
import { ShareButton } from '@/components/share-button';
import { Button, ButtonLink } from '@/components/ui/button';
import { Verse } from '@/components/verse';
import {
  fetchGuestBotReply,
  fetchGuestCheck,
  GUEST_RECORDING_CONSENT_HEADER,
  GUEST_RECORDING_CONSENT_VERSION,
  type GuestCheck,
  type GuestLibraryRef,
  type GuestResult,
} from '@/lib/duels/guest-shared';
import { libraryTextChoice } from '@/lib/duels/library-text';
import {
  BOT_NOTE,
  MAX_VERSE_CHARS,
  MODE_LABELS,
  REASON_LABELS,
  VERDICT_LABELS,
  botProfile,
  type BotLevel,
  type VersePreview,
  type VersePreviewResult,
} from '@/lib/duels/shared';
import { formatInteger } from '@/lib/format';
import { useDictation } from '@/lib/tasmee/use-dictation';
import { AnswerVerse, latestCountedVerse } from '../[id]/answer-verse';
import { RecitePanel } from '../[id]/duel-room';
import { TurnBar, type TurnBarView } from '../[id]/turn-bar';
import { useDuelSounds, type DuelSoundView } from '../[id]/use-duel-sounds';
import type { TurnSend } from '../[id]/voice-turn';
import { summarizeTrial, type LostAttempts } from './guest-summary';
import { NewDuelForm, type PracticeSetup } from './new-duel-form';

const ZWJ = '\u200D';
const COUNTED = new Set(['valid', 'accepted_unverified']);
/** The bot answers after at least this long, so its verse does not land on top of yours. */
const BOT_PAUSE_MS = 700;

/** A duel against the bot without an account: the same rules and turn, played in the browser. */
export function GuestDuel({
  continueHref,
  mockRecognizer,
}: {
  continueHref: string;
  /** The browser or device handles dictation instead of Diwan's server. */
  mockRecognizer: boolean;
}) {
  const [match, setMatch] = useState<{ id: number; setup: PracticeSetup; game: DuelState } | null>(
    null,
  );

  function start(setup: PracticeSetup) {
    const rules = {
      ...DEFAULT_RULES,
      mode: setup.mode,
      letter: setup.letter,
      turnSeconds: setup.turnSeconds,
      strikesToLose: setup.strikesToLose,
    };
    const game = startDuel({
      rules,
      players: ['human', 'library_bot'],
      firstSeat: 0,
      at: new Date(),
    }).state;
    setMatch((current) => ({ id: (current?.id ?? 0) + 1, setup, game }));
  }

  if (!match) {
    return (
      <section className="manuscript-frame space-y-4 p-4 sm:p-6" aria-label="سجال دون حساب">
        <h2 className="font-brand text-xl font-bold">ساجِل بالشعر: آخر حرف يصير أول حرف</h2>
        <RuleExample />
        <NewDuelForm opponent="library" onOpponentChange={() => {}} onPractice={start} />
        <p className="text-center text-xs leading-relaxed text-ink-soft">
          تلعب الآن دون حساب. سجّل دخولك لتُحتسب نقاط الخبرة والتصنيف، ولتساجل أصدقاءك.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ButtonLink href={continueHref} variant="secondary">
            سجّل الدخول والعب مجانًا
          </ButtonLink>
          <ButtonLink href="/saved?tab=duel" variant="quiet">
            أبيات السجال المحفوظة
          </ButtonLink>
        </div>
      </section>
    );
  }

  return (
    <GuestRoom
      key={match.id}
      initial={match.game}
      setup={match.setup}
      mockRecognizer={mockRecognizer}
      continueHref={continueHref}
      onRematch={() => start(match.setup)}
      onNewSetup={() => setMatch(null)}
    />
  );
}

/** The last-letter rule shown on a real pair of verses before the duel starts. */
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

/** What the library check found about a text, as a signed-in duel shows it before sending. */
function previewOf(game: DuelState, { verse, library }: GuestCheck): VersePreview {
  return {
    sadr: verse.sadr,
    ajuz: verse.ajuz,
    recognition: verse.recognition,
    library: library
      ? {
          sadr: library.sadr,
          ajuz: library.ajuz,
          poetName: library.poetName,
          poemTitle: library.poemTitle,
          verseId: library.verseId,
        }
      : null,
    canUseLibraryText: Boolean(libraryTextChoice(game, verse, library)),
    problem: verse.firstLetter ? ruleProblem(game, verse) : null,
  };
}

function GuestRoom({
  initial,
  setup,
  mockRecognizer,
  continueHref,
  onRematch,
  onNewSetup,
}: {
  initial: DuelState;
  setup: PracticeSetup;
  mockRecognizer: boolean;
  continueHref: string;
  onRematch: () => void;
  onNewSetup: () => void;
}) {
  const [game, setGame] = useState(initial);
  const [pending, setPending] = useState(false);
  const [recordingConsent, setRecordingConsent] = useState(false);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [botRetry, setBotRetry] = useState(0);
  const [refs, setRefs] = useState<ReadonlyMap<string, GuestLibraryRef>>(new Map());
  const dictation = useDictation();
  const latest = useRef(game);
  // Library checks by text, so «أرسل» reuses the check the player has just seen.
  const checks = useRef(new Map<string, GuestCheck>());
  useEffect(() => {
    latest.current = game;
  });

  const level: BotLevel = setup.botLevel;
  const botName = botProfile(level).name;
  const turn = game.turn;
  const number = turn?.number;
  const active = game.status === 'active';
  const mine = turn?.seat === 0;
  const botReciting = active && turn?.seat === 1 && turn.phase === 'reciting';

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      setGame((current) => advance(current, new Date()).state);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active]);

  // The bot's turn: the same choice from the whole library as in a signed-in duel.
  useEffect(() => {
    if (!botReciting || number == null) return;
    let cancelled = false;
    const startedAt = Date.now();
    const current = latest.current;
    void fetchGuestBotReply({
      requiredLetter: current.turn?.requiredLetter ?? null,
      usedKeys: current.usedKeys,
      level,
    }).then(async (result) => {
      const wait = BOT_PAUSE_MS - (Date.now() - startedAt);
      if (wait > 0) await new Promise((resolve) => window.setTimeout(resolve, wait));
      if (cancelled) return;
      if (!result.ok) {
        setMessage(`تعذّر أن يجيب ${botName}: ${result.message}`);
        return;
      }
      const { verse, ref } = result.reply;
      const verseId = verse?.verseId;
      if (verseId && ref) setRefs((known) => new Map(known).set(verseId, ref));
      setGame((state) => {
        if (state.turn?.number !== number || state.turn.seat !== 1) return state;
        const at = new Date();
        const command: Command = verse
          ? { type: 'submit', seat: 1, verse, at }
          : { type: 'pass', seat: 1, at };
        const applied = apply(state, command);
        return applied.ok ? applied.state : state;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [botReciting, number, level, botName, botRetry]);

  /** Apply a command to the current game; null (with a message) when the engine refuses it. */
  function run(command: Command): DuelState | null {
    const result = apply(latest.current, command);
    if (!result.ok) {
      setMessage('انتهى وقت هذا الدور أو تعذّر تنفيذ الطلب.');
      return null;
    }
    latest.current = result.state;
    setGame(result.state);
    setMessage(null);
    return result.state;
  }

  async function checkText(text: string): Promise<GuestResult<{ check: GuestCheck }>> {
    const key = text.trim();
    const known = checks.current.get(key);
    if (known) return { ok: true, check: known };
    const result = await fetchGuestCheck(key);
    if (result.ok) checks.current.set(key, result.check);
    return result;
  }

  async function checkVerse(text: string): Promise<VersePreviewResult> {
    const result = await checkText(text);
    if (!result.ok) return result;
    return { ok: true, preview: previewOf(latest.current, result.check) };
  }

  /** Submit a checked verse; confirm it at once unless it breaks a rule the player has not seen. */
  function submitChecked(check: GuestCheck, libraryVerseId: string | null, seen?: string | null) {
    const state = latest.current;
    const turnNumber = state.turn?.number;
    let verse: RecitedVerse = check.verse;
    if (libraryVerseId && check.library?.verseId === libraryVerseId) {
      verse = libraryTextChoice(state, verse, check.library) ?? verse;
    }
    const library = check.library;
    const verseId = verse.verseId;
    if (verseId && verse.recognition === 'verified' && library?.verified) {
      setRefs((known) => new Map(known).set(verseId, library));
    }
    const submitted = run({ type: 'submit', seat: 0, verse, at: new Date() });
    const now = submitted?.turn;
    if (!submitted || now?.number !== turnNumber || now?.phase !== 'confirming' || !now.pending) {
      return;
    }
    const problem = ruleProblem(submitted, now.pending);
    if (problem && problem !== seen) return;
    run({ type: 'confirm', seat: 0, at: new Date() });
  }

  function send({ clip, text, libraryVerseId, seenProblem }: TurnSend) {
    setPending(true);
    setMessage(null);
    void (async () => {
      try {
        if (text) {
          const result = await checkText(text);
          if (!result.ok) return setMessage(result.message);
          submitChecked(result.check, libraryVerseId, seenProblem);
          return;
        }
        if (!clip || mockRecognizer || !recordingConsent) return;
        // A real speech provider: the recording is turned into text, then judged here.
        let result: GuestResult<{ text: string; check: GuestCheck | null }>;
        try {
          result = await uploadRecording(
            '/api/duels/guest/recitation',
            clip,
            {},
            {
              [GUEST_RECORDING_CONSENT_HEADER]: GUEST_RECORDING_CONSENT_VERSION,
            },
          );
        } catch {
          return setMessage('تعذّر الإرسال. تحقق من الاتصال وأعد المحاولة.');
        }
        if (!result.ok) return setMessage(result.message);
        if (!result.check) {
          return setMessage('لم نتعرّف على كلام في التسجيل. سجّله مرة أخرى، أو اكتب نصه.');
        }
        submitChecked(
          { ...result.check, verse: { ...result.check.verse, source: 'speech' } },
          null,
        );
      } finally {
        setPending(false);
      }
    })();
  }

  async function correct(text: string) {
    setPending(true);
    const result = await checkText(text);
    setPending(false);
    if (!result.ok) return setMessage(result.message);
    setEditing(false);
    submitChecked(result.check, null);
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
        botLevel: level,
        name: botName,
        avatarUrl: null,
        score: game.players[1].score,
        strikes: game.players[1].strikes,
      },
    ],
    turn,
  };
  // The same sound cues as a signed-in duel.
  const sounds: DuelSoundView = useMemo(
    () => ({
      id: 'guest',
      status: game.status,
      viewerSeat: 0,
      result: game.result,
      history: [...game.history].reverse(),
      players: game.players,
      turn: game.turn,
    }),
    [game],
  );
  useDuelSounds(sounds, 0);

  const pendingVerse = turn?.pending;
  const problem = pendingVerse ? ruleProblem(game, pendingVerse) : null;
  const latestTurn = game.history.at(-1);
  const answering =
    game.rules.mode === 'last_letter' && turn?.requiredLetter
      ? latestCountedVerse([...game.history].reverse())
      : null;
  const answeringId = answering?.verse?.verseId;
  return (
    <div data-testid="guest-duel">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm text-ink-soft">
          سجال دون حساب · {MODE_LABELS[game.rules.mode]}
          {game.rules.letter ? ` — حرف ${game.rules.letter}` : ''} ·{' '}
          {formatInteger(game.rules.turnSeconds)} ثانية لكل بيت
        </p>
        <DuelSoundToggle className="-mt-2" />
      </div>
      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-soft">
        <BotLevelDot level={level} />
        {botName}: {BOT_NOTE}
      </p>

      <TurnBar view={bar} offset={0} />

      <section
        className={`mt-4 rounded-(--radius-sheet) border bg-surface p-4 sm:p-5 ${
          active && mine ? 'border-ink' : 'border-line'
        }`}
        aria-label="دورك في السجال"
      >
        {active && turn ? (
          <div className="space-y-3">
            <div>
              <p role="status" className="font-medium" data-testid="turn-status">
                {mine
                  ? turn.phase === 'confirming'
                    ? 'راجِع نص بيتك قبل إرساله.'
                    : 'دورك: أنشِد بيتًا.'
                  : `دور ${botName}: ينشد الآن.`}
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
                {' · '}الدور {formatInteger(turn.number)} من {formatInteger(game.rules.maxTurns)}
              </p>
            </div>
            {latestTurn && !latestTurn.verse ? (
              <p className="text-sm text-ink-soft">
                {latestTurn.verdict === 'timed_out'
                  ? 'انتهى وقت الدور السابق.'
                  : latestTurn.seat === 1
                    ? `تخطّى ${botName} دوره.`
                    : 'تخطّيت الدور السابق.'}
              </p>
            ) : null}
            {mine && answering?.verse && turn.requiredLetter ? (
              <AnswerVerse
                sadr={answering.verse.sadr}
                ajuz={answering.verse.ajuz}
                letter={turn.requiredLetter}
                label={
                  answering.seat === 1 ? `أجِب على بيت ${botName}` : 'أكمل من آخر بيت في السلسلة'
                }
                footer={answeringId ? (refs.get(answeringId)?.poetName ?? null) : null}
              />
            ) : null}
            {mine && turn.phase === 'reciting' ? (
              <RecitePanel
                key={turn.number}
                guest
                againstBot
                mockRecognizer={mockRecognizer}
                canRecord={recordingConsent}
                onGuestConsent={setRecordingConsent}
                checkVerse={checkVerse}
                send={send}
                onPass={() => run({ type: 'pass', seat: 0, at: new Date() })}
                pending={pending}
                dictation={dictation}
              />
            ) : null}
            {mine && pendingVerse && turn.phase === 'confirming' ? (
              editing ? (
                <CorrectionForm
                  key={`${turn.number}:${pendingVerse.sadr}`}
                  initialText={[pendingVerse.sadr, pendingVerse.ajuz].filter(Boolean).join('\n')}
                  pending={pending}
                  onSubmit={(text) => void correct(text)}
                />
              ) : (
                <div className="space-y-3" data-testid="pending-verse">
                  <Verse
                    sadr={pendingVerse.sadr}
                    ajuz={pendingVerse.ajuz}
                    className="verse-compact"
                  />
                  {problem ? (
                    <p role="alert" className="text-sm font-medium text-danger">
                      {REASON_LABELS[problem]}. إن أرسلته هكذا يُحتسب عليك خطأ.
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-3">
                    <Button
                      onClick={() => setEditing(true)}
                      className="min-h-12 flex-1 sm:flex-none"
                    >
                      عدّل البيت
                    </Button>
                    <Button
                      variant={problem ? 'danger' : 'secondary'}
                      onClick={() => run({ type: 'confirm', seat: 0, at: new Date() })}
                      className="min-h-12 flex-1 sm:flex-none"
                    >
                      {problem ? 'أرسله رغم ذلك · تخسر محاولة' : 'أرسل البيت'}
                    </Button>
                  </div>
                  <button
                    type="button"
                    onClick={() => run({ type: 'pass', seat: 0, at: new Date() })}
                    className="min-h-10 text-sm text-ink-soft underline underline-offset-4"
                  >
                    تخطَّ الدور (يُحتسب خطأ)
                  </button>
                </div>
              )
            ) : null}
          </div>
        ) : (
          <MatchResult
            game={game}
            botName={botName}
            continueHref={continueHref}
            onRematch={onRematch}
            onNewSetup={onNewSetup}
          />
        )}
        {message ? (
          <div role="alert" className="mt-3 space-y-2 text-sm text-danger">
            <p>{message}</p>
            {botReciting ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setMessage(null);
                  setBotRetry((count) => count + 1);
                }}
              >
                أعد المحاولة
              </Button>
            ) : null}
          </div>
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
              const ref = verse?.verseId ? refs.get(verse.verseId) : undefined;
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
                          : `دور ${botName}`}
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
                  {verse && ref ? (
                    <div className="flex items-center gap-2 text-sm">
                      <Link
                        href={`/poems/${encodeURIComponent(ref.poemSlug)}`}
                        className="min-w-0 underline underline-offset-4"
                      >
                        {ref.poetName ? `${ref.poetName} · ` : ''}
                        {ref.poemTitle ?? 'القصيدة'}
                      </Link>
                      <DuelFavoriteButton
                        verse={{
                          poemSlug: ref.poemSlug,
                          poemTitle: ref.poemTitle,
                          poetName: ref.poetName,
                          sadr: verse.sadr,
                          ajuz: verse.ajuz,
                        }}
                      />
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

/** The verse text on the confirm screen, corrected and checked again. */
function CorrectionForm({
  initialText,
  pending,
  onSubmit,
}: {
  initialText: string;
  pending: boolean;
  onSubmit: (text: string) => void;
}) {
  const [text, setText] = useState(initialText);
  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) onSubmit(text);
      }}
    >
      <label className="block space-y-1.5">
        <span className="block text-sm font-medium">نص البيت</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={2}
          maxLength={MAX_VERSE_CHARS}
          dir="rtl"
          placeholder="الصدر، ثم العجز في سطر جديد"
          className="block w-full rounded-(--radius-control) border border-line bg-surface px-4 py-2.5 font-verse text-xl leading-loose hover:border-ink-soft focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-gilt/45 focus-visible:outline-none"
        />
      </label>
      <Button type="submit" disabled={pending || !text.trim()} className="min-h-12">
        {pending ? 'نبحث عنه في المكتبة…' : 'تحقّق من النص'}
      </Button>
    </form>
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

/** «نفدت محاولاتك الثلاث» and the like, for the number of strikes that lose (one to three). */
function attemptsRanOut(strikes: number, owner: 'you' | 'bot'): string {
  const you = owner === 'you';
  if (strikes === 1) return you ? 'نفدت محاولتك الوحيدة' : 'نفدت محاولته الوحيدة';
  if (strikes === 2) return you ? 'نفدت محاولتاك' : 'نفدت محاولتاه';
  return you ? 'محاولاتك الثلاث نفدت' : 'محاولاته الثلاث نفدت';
}

/** The duel's end: who won and why, a few figures, and what to do next. */
function MatchResult({
  game,
  botName,
  continueHref,
  onRematch,
  onNewSetup,
}: {
  game: DuelState;
  botName: string;
  continueHref: string;
  onRematch: () => void;
  onNewSetup: () => void;
}) {
  const result = game.result;
  const summary = summarizeTrial(game.history, 0);
  const lost = lostSentence(summary.lost);
  const mine = game.players[0].score;
  const theirs = game.players[1].score;
  const strikes = game.rules.strikesToLose;
  const reason =
    result?.reason === 'strikes'
      ? result.winner === 1
        ? `فاز ${botName} لأن ${attemptsRanOut(strikes, 'you')}.`
        : `فزت لأن ${attemptsRanOut(strikes, 'bot')}.`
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
        <div className="flex flex-wrap gap-2">
          <Button onClick={onRematch} className="min-h-12 flex-1">
            سجال جديد
          </Button>
          <Button variant="secondary" onClick={onNewSetup} className="min-h-12 flex-1">
            غيّر الخصم والقواعد
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ShareButton
            title="نتيجة سجال شعري"
            text={`ساجلتُ ${botName} في ديوان: ${formatInteger(mine)} مقابل ${formatInteger(theirs)}. جرّب أنت.`}
            path="/duels"
          />
          <ButtonLink href="/saved?tab=duel" variant="quiet">
            أبيات السجال المحفوظة
          </ButtonLink>
        </div>
        <p className="text-sm text-ink-soft">
          لا يُحفظ هذا السجال ولا تُحتسب نقاطه.{' '}
          <Link href={continueHref} className="underline underline-offset-4">
            سجّل الدخول
          </Link>{' '}
          لتُحتسب نقاط الخبرة والتصنيف، ولتتحدّى أصدقاءك.
        </p>
      </div>
    </div>
  );
}
