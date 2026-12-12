'use client';

import Link from 'next/link';
import { DuelFavoriteButton } from '@/components/duel-favorite-button';
import { AudioPlayer } from '@/components/audio-player';
import { VerifiedSeal } from '@/components/trust-marks';
import { Verse } from '@/components/verse';
import { formatInteger } from '@/lib/format';
import {
  REASON_LABELS,
  SOURCE_LABELS,
  identificationLabel,
  verdictLabel,
  type DuelView,
  type TurnView,
  type VerseView,
} from '@/lib/duels/shared';

/**
 * How a verse was identified, and where its text came from, as two separate
 * facts: «النص موثّق · مكتوب» never reads as a verified recitation.
 */
export function VerseSource({
  verse,
  allowSave = false,
}: {
  verse: VerseView;
  allowSave?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" data-testid="verse-source">
      {verse.recognition === 'verified' ? (
        <span className="inline-flex items-center gap-1.5 font-semibold text-gilt">
          <VerifiedSeal />
          {identificationLabel(verse)}
        </span>
      ) : (
        <span className="font-medium">{identificationLabel(verse)}</span>
      )}
      {verse.corpus ? (
        <Link
          href={`/verses/${verse.corpus.verseId}`}
          className="text-ink-soft underline underline-offset-4"
        >
          {verse.recognition === 'likely' ? 'لعلّه: ' : ''}
          {verse.corpus.poetName ?? 'مجهول القائل'}
          {verse.corpus.poemTitle ? ` — ${verse.corpus.poemTitle}` : ''}
        </Link>
      ) : null}
      <span className="text-ink-soft">{SOURCE_LABELS[verse.source]}</span>
      {allowSave && verse.recognition === 'verified' && verse.corpus ? (
        <DuelFavoriteButton verse={verse.corpus} />
      ) : null}
    </div>
  );
}

/**
 * Playback of a private recording. If the file is gone (deleted, expired, or
 * lost when storage was not persistent), say so instead of a dead player.
 */
export function VerseAudio({
  verse,
  label,
  preload = 'none',
}: {
  verse: VerseView;
  label: string;
  preload?: 'none' | 'metadata';
}) {
  if (verse.audioUrl) return <AudioPlayer src={verse.audioUrl} label={label} preload={preload} />;
  return verse.audioDeleted ? <p className="text-sm text-ink-soft">حُذف التسجيل.</p> : null;
}

/** The latest turns stay open; older ones fold away to keep the page short. */
const OPEN_TURNS = 2;

export function DuelHistory({ view }: { view: DuelView }) {
  if (view.history.length === 0) return null;
  const nameOf = (seat: number) =>
    seat === view.viewerSeat ? 'أنت' : (view.players[seat as 0 | 1]?.name ?? 'خصمك');
  const latest = view.history.slice(0, OPEN_TURNS);
  const older = view.history.slice(OPEN_TURNS);

  return (
    <section aria-labelledby="duel-history" className="mt-8">
      <h2 id="duel-history" className="font-verse text-xl font-bold">
        الأبيات
      </h2>
      <ol className="mt-3 space-y-3">
        {latest.map((turn) => (
          <TurnItem key={turn.number} turn={turn} name={nameOf(turn.seat)} />
        ))}
      </ol>
      {older.length > 0 ? (
        <details className="group mt-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-(--radius-control) border border-line px-3 text-sm font-medium hover:border-ink-soft [&::-webkit-details-marker]:hidden">
            <span
              aria-hidden="true"
              className="text-ink-soft transition-transform group-open:-rotate-90 motion-reduce:transition-none"
            >
              ‹
            </span>
            الأبيات السابقة ({formatInteger(older.length)})
          </summary>
          <ol className="mt-3 space-y-3">
            {older.map((turn) => (
              <TurnItem key={turn.number} turn={turn} name={nameOf(turn.seat)} />
            ))}
          </ol>
        </details>
      ) : null}
    </section>
  );
}

function TurnItem({ turn, name }: { turn: TurnView; name: string }) {
  const counted = turn.verdict === 'valid' || turn.verdict === 'accepted_unverified';
  return (
    <li
      data-testid="duel-turn"
      className="rounded-(--radius-sheet) border border-line bg-surface p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">
          {formatInteger(turn.number)}. {name}
          {turn.requiredLetter ? (
            <span className="text-ink-soft">
              {' '}
              · بحرف <span className="font-verse text-base text-rubric">{turn.requiredLetter}</span>
            </span>
          ) : null}
        </span>
        <span className={counted ? 'font-semibold text-success' : 'font-semibold text-danger'}>
          {verdictLabel(turn)}
          {turn.points > 0 ? ` (+${formatInteger(turn.points)})` : ''}
        </span>
      </div>
      {turn.reason ? (
        <p className="mt-1 text-sm text-danger">{REASON_LABELS[turn.reason]}</p>
      ) : null}
      {turn.verse && (turn.verse.sadr || turn.verse.ajuz) ? (
        <div className="mt-2 space-y-2">
          <Verse sadr={turn.verse.sadr} ajuz={turn.verse.ajuz} className="verse-compact" />
          <VerseSource verse={turn.verse} allowSave />
          <VerseAudio verse={turn.verse} label={`تسجيل البيت ${formatInteger(turn.number)}`} />
        </div>
      ) : turn.verse && (turn.verse.audioUrl || turn.verse.audioDeleted) ? (
        // A recording with no text (e.g. the turn ran out before it was typed).
        <div className="mt-2">
          <VerseAudio verse={turn.verse} label={`تسجيل الدور ${formatInteger(turn.number)}`} />
        </div>
      ) : null}
    </li>
  );
}
