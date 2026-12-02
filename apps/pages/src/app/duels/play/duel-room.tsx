'use client';

import { ruleProblem, type DuelState, type RecitedVerse } from '@workspace/duel-engine';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button, buttonClass } from '@/components/button';
import { TextAreaField } from '@/components/field';
import { WithQuery } from '@/components/query-page';
import { LibraryGate } from '@/components/use-library';
import { Verse } from '@/components/verse';
import { botTurn, command, settle, tick } from '@/lib/client/duel';
import {
  BOT_PROFILES,
  MODE_LABELS,
  REASON_LABELS,
  RECOGNITION_LABELS,
  RESULT_REASON_LABELS,
  VERDICT_LABELS,
} from '@/lib/client/duel-meta';
import { poemOf, poetOf, reciteText, type ClientLibrary } from '@/lib/client/library';
import { updateState, useLocalState, type StoredDuel } from '@/lib/client/store';
import { formatInteger } from '@/lib/format';

const BOT_DELAY_MS = 1100;

function mutate(id: string, change: (duel: StoredDuel) => StoredDuel) {
  updateState((state) => {
    const duel = state.duels[id];
    if (!duel) return state;
    const next = { ...state, duels: { ...state.duels, [id]: change(duel) } };
    return settle(next, id);
  });
}

export function DuelRoomLoader() {
  return (
    <WithQuery name="id">
      {(id) => <LibraryGate>{(library) => <DuelRoom id={id} library={library} />}</LibraryGate>}
    </WithQuery>
  );
}

function DuelRoom({ id, library }: { id: string | null; library: ClientLibrary }) {
  const state = useLocalState();
  const duel = id ? state.duels[id] : undefined;
  const [now, setNow] = useState(() => Date.now());
  const [text, setText] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const botTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const turn = duel?.state.turn ?? null;
  const active = duel?.state.status === 'active';

  // The clock, and the clock running out.
  useEffect(() => {
    if (!id || !active) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      mutate(id, (current) => tick(current, new Date()));
    }, 1000);
    return () => clearInterval(timer);
  }, [id, active]);

  // The opponent answers a moment after its turn begins (and after a reload mid-turn).
  const botToMove = Boolean(active && turn && turn.seat === 1 && turn.phase === 'reciting');
  const turnNumber = turn?.number;
  useEffect(() => {
    if (!id || !botToMove) return;
    botTimer.current = setTimeout(
      () => mutate(id, (current) => botTurn(library, current)),
      BOT_DELAY_MS,
    );
    return () => {
      if (botTimer.current) clearTimeout(botTimer.current);
    };
  }, [id, botToMove, turnNumber, library]);

  // Starting a new turn of ours clears the box.
  useEffect(() => {
    if (turn?.seat === 0 && turn.phase === 'reciting') setText('');
    if (turn?.phase === 'confirming' && turn.pending) setText(joinText(turn.pending));
    setMessage(null);
  }, [turn?.number, turn?.phase, turn?.seat, turn?.pending]);

  if (!id || !duel) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <p className="text-lg">لم نجد هذا السجال على هذا الجهاز.</p>
        <Link href="/duels/" className="mt-4 inline-block underline underline-offset-4">
          إلى السجال
        </Link>
      </div>
    );
  }

  const bot = BOT_PROFILES[duel.botLevel];
  const players = duel.state.players;
  const mine = turn?.seat === 0;
  const remaining = turn ? Math.max(0, Math.ceil((Date.parse(turn.deadline) - now) / 1000)) : 0;

  function run(change: (current: StoredDuel) => { duel: StoredDuel; error: string | null }) {
    mutate(id!, (current) => {
      const result = change(current);
      if (result.error) setMessage(errorText(result.error));
      return result.duel;
    });
  }

  function submit() {
    const verse = reciteText(library, text, 'typed');
    if (!verse.firstLetter) return setMessage('اكتب بيتًا بالعربية.');
    run((current) => command(current, { type: 'submit', seat: 0, verse, at: new Date() }));
  }

  function sendPending() {
    const pending = turn?.pending;
    if (!pending) return;
    const changed = text.trim() !== joinText(pending).trim();
    run((current) => {
      let next = current;
      if (changed) {
        const verse = reciteText(library, text, 'corrected');
        if (!verse.firstLetter) return { duel: current, error: 'empty_verse' };
        const result = command(next, { type: 'submit', seat: 0, verse, at: new Date() });
        if (result.error) return result;
        next = result.duel;
        if (next.state.turn?.phase !== 'confirming') return { duel: next, error: null };
      }
      return command(next, { type: 'confirm', seat: 0, at: new Date() });
    });
  }

  const problem =
    turn?.phase === 'confirming' && turn.pending ? ruleProblem(duel.state, turn.pending) : null;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 pb-8 pt-3 sm:px-6 sm:pb-12 sm:pt-12">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/duels/" className="text-sm text-ink-soft underline-offset-4 hover:underline">
            ← السجال
          </Link>
          <h1 className="mt-1 font-verse text-3xl font-bold">أنت و{bot.name}</h1>
          <p className="text-sm text-ink-soft">
            {MODE_LABELS[duel.rules.mode]}
            {duel.rules.letter ? ` · الحرف ${duel.rules.letter}` : ''}
          </p>
        </div>
        <dl className="flex gap-6 text-center">
          {players.map((player, index) => (
            <div key={player.seat}>
              <dt className="text-sm text-ink-soft">{index === 0 ? 'أنت' : bot.name}</dt>
              <dd className="font-verse text-3xl font-bold tabular-nums">
                {formatInteger(player.score)}
              </dd>
              <dd className="text-xs text-ink-soft" aria-label="المحاولات المتبقية">
                {'♥'.repeat(Math.max(0, duel.rules.strikesToLose - player.strikes))}
                <span className="opacity-30">
                  {'♥'.repeat(Math.min(player.strikes, duel.rules.strikesToLose))}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </header>

      {active && turn ? (
        <section className="manuscript-frame space-y-5 p-6" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-medium">
              {mine ? 'دورك' : `دور ${bot.name}…`}
              <span className="ms-3 text-sm text-ink-soft">الدور {formatInteger(turn.number)}</span>
            </p>
            <p
              className={`font-mono text-lg tabular-nums ${remaining <= 10 ? 'text-danger' : 'text-ink-soft'}`}
            >
              <span dir="ltr" className="inline-block">
                {formatInteger(Math.floor(remaining / 60))}:
                {formatInteger(Math.floor((remaining % 60) / 10))}
                {formatInteger(remaining % 10)}
              </span>
            </p>
          </div>
          <div
            className="turn-clock"
            data-low={remaining <= 10 ? '' : undefined}
            role="progressbar"
            aria-label="الوقت المتبقي"
            aria-valuemin={0}
            aria-valuemax={duel.rules.turnSeconds}
            aria-valuenow={remaining}
          >
            <span
              style={{ width: `${Math.min(100, (remaining / duel.rules.turnSeconds) * 100)}%` }}
            />
          </div>
          <div className="text-center">
            <p className="mb-3 text-sm text-ink-soft">ابدأ بيتك بحرف</p>
            <div
              key={turn.number}
              className="letter-medallion"
              data-fresh=""
              data-any={turn.requiredLetter ? undefined : ''}
              aria-label={turn.requiredLetter ? `الحرف ${turn.requiredLetter}` : 'أي حرف'}
            >
              {turn.requiredLetter ?? 'أي حرف'}
            </div>
          </div>

          {mine && turn.phase === 'reciting' ? (
            <div className="space-y-4">
              <TextAreaField
                label="بيتك"
                hint="اكتب البيت كاملًا، وافصل بين الشطرين بنجمة * أو سطر جديد."
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="font-verse text-xl"
                rows={3}
                maxLength={420}
              />
              <div className="dock flex flex-wrap gap-3">
                <Button
                  onClick={submit}
                  disabled={!text.trim()}
                  className="min-h-12 flex-1 sm:flex-none"
                >
                  أنشد
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => run((c) => command(c, { type: 'pass', seat: 0, at: new Date() }))}
                >
                  تخطَّ الدور
                </Button>
              </div>
            </div>
          ) : null}

          {mine && turn.phase === 'confirming' && turn.pending ? (
            <div className="space-y-4">
              <p className="text-sm">
                <span className="font-medium">{RECOGNITION_LABELS[turn.pending.recognition]}</span>
                {problem ? (
                  <span className="ms-2 text-danger">· {REASON_LABELS[problem]}</span>
                ) : null}
              </p>
              <TextAreaField
                label="راجع بيتك، وصحّحه إن شئت"
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="font-verse text-xl"
                rows={3}
                maxLength={420}
              />
              <div className="dock flex flex-wrap gap-3">
                <Button
                  onClick={sendPending}
                  disabled={!text.trim()}
                  className="min-h-12 flex-1 sm:flex-none"
                >
                  أرسل
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => run((c) => command(c, { type: 'pass', seat: 0, at: new Date() }))}
                >
                  تخطَّ الدور
                </Button>
              </div>
            </div>
          ) : null}

          {!mine ? <p className="text-center text-ink-soft">{bot.name} يفكّر في بيت…</p> : null}
          {message ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {message}
            </p>
          ) : null}
          <div className="flex justify-end">
            <Button
              variant="quiet"
              className="text-sm text-ink-soft"
              onClick={() => run((c) => command(c, { type: 'forfeit', seat: 0, at: new Date() }))}
            >
              انسحب
            </Button>
          </div>
        </section>
      ) : null}

      {duel.state.status === 'finished' && duel.state.result ? (
        <section className="manuscript-frame space-y-3 p-6 text-center" aria-live="polite">
          <h2 className="font-verse text-3xl font-bold">
            {duel.state.result.winner === 0
              ? 'فزت بالسجال'
              : duel.state.result.winner === 1
                ? `فاز ${bot.name}`
                : 'تعادل'}
          </h2>
          <p className="text-ink-soft">{RESULT_REASON_LABELS[duel.state.result.reason]}</p>
          {duel.progression ? (
            <p className="text-sm">
              كسبت <strong>{formatInteger(duel.progression.xpEarned)}</strong> نقطة خبرة.
            </p>
          ) : null}
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link href="/duels/" className={buttonClass('primary')}>
              سجال جديد
            </Link>
          </div>
        </section>
      ) : null}

      <History state={duel.state} library={library} botName={bot.name} />
    </div>
  );
}

function joinText(verse: RecitedVerse): string {
  return verse.ajuz ? `${verse.sadr}\n${verse.ajuz}` : verse.sadr;
}

function errorText(code: string): string {
  switch (code) {
    case 'empty_verse':
      return 'اكتب بيتًا بالعربية أولًا.';
    case 'not_your_turn':
    case 'wrong_phase':
      return 'تغيّر الدور. حاول من جديد.';
    default:
      return 'تعذّر تنفيذ ذلك.';
  }
}

function History({
  state,
  library,
  botName,
}: {
  state: DuelState;
  library: ClientLibrary;
  botName: string;
}) {
  if (state.history.length === 0) return null;
  const turns = [...state.history].reverse();
  return (
    <section aria-labelledby="history" className="space-y-3">
      <h2 id="history" className="font-verse text-2xl font-bold">
        الأدوار
      </h2>
      <ol className="space-y-3">
        {turns.map((record) => {
          const found = record.verse?.verseId ? library.byId.get(record.verse.verseId) : null;
          const poet = found ? poetOf(library, found) : null;
          return (
            <li
              key={record.number}
              className="rounded-(--radius-sheet) border border-line bg-surface p-4"
            >
              <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-ink-soft">
                <span>
                  {record.seat === 0 ? 'أنت' : botName}
                  {record.requiredLetter ? ` · حرف ${record.requiredLetter}` : ''}
                </span>
                <span
                  className={
                    record.verdict === 'valid' || record.verdict === 'accepted_unverified'
                      ? 'text-success'
                      : 'text-danger'
                  }
                >
                  {VERDICT_LABELS[record.verdict]}
                  {record.reason ? ` · ${REASON_LABELS[record.reason]}` : ''}
                  {record.points ? ` · +${record.points}` : ''}
                </span>
              </p>
              {record.verse && record.verse.sadr ? (
                <div className="mt-2">
                  <Verse
                    sadr={record.verse.sadr}
                    ajuz={record.verse.ajuz}
                    className="verse-compact"
                  />
                  {found ? (
                    <Link
                      href={`/poems/${poemOf(library, found).slug}/#v${found.position}`}
                      className="mt-1 inline-block text-sm text-ink-soft underline-offset-4 hover:underline"
                    >
                      {poet?.name ?? 'مجهول القائل'} — {poemOf(library, found).title}
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
