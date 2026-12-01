'use client';

import Link from 'next/link';
import { useState } from 'react';
import { VerifiedSeal } from '@/components/trust-marks';
import { Verse } from '@/components/verse';
import { formatInteger } from '@/lib/format';
import {
  REASON_LABELS,
  SOURCE_LABELS,
  identificationLabel,
  verdictLabel,
  type DuelView,
  type VerseView,
} from '@/lib/duels/shared';

/**
 * How a verse was identified, and where its text came from, as two separate
 * facts: «النص موثّق · مكتوب» never reads as a verified recitation.
 */
export function VerseSource({ verse }: { verse: VerseView }) {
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
  const [failed, setFailed] = useState(false);
  if (verse.audioUrl && !failed) {
    return (
      <audio
        controls
        preload={preload}
        src={verse.audioUrl}
        className="w-full"
        aria-label={label}
        onError={() => setFailed(true)}
        // The element may fail before React hydrates and attaches onError.
        ref={(element) => {
          if (element?.error) setFailed(true);
        }}
      />
    );
  }
  if (failed) return <p className="text-sm text-ink-soft">التسجيل غير متاح.</p>;
  return verse.audioDeleted ? <p className="text-sm text-ink-soft">حُذف التسجيل.</p> : null;
}

export function DuelHistory({ view }: { view: DuelView }) {
  if (view.history.length === 0) return null;
  const nameOf = (seat: number) =>
    seat === view.viewerSeat ? 'أنت' : (view.players[seat as 0 | 1]?.name ?? 'خصمك');

  return (
    <section aria-labelledby="duel-history" className="mt-10">
      <h2 id="duel-history" className="font-verse text-2xl font-bold">
        الأبيات
      </h2>
      <ol className="mt-4 space-y-4">
        {view.history.map((turn) => {
          const counted = turn.verdict === 'valid' || turn.verdict === 'accepted_unverified';
          return (
            <li
              key={turn.number}
              data-testid="duel-turn"
              className="rounded-(--radius-sheet) border border-line bg-surface p-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">
                  {formatInteger(turn.number)}. {nameOf(turn.seat)}
                  {turn.requiredLetter ? (
                    <span className="text-ink-soft">
                      {' '}
                      · بحرف{' '}
                      <span className="font-verse text-base text-rubric">
                        {turn.requiredLetter}
                      </span>
                    </span>
                  ) : null}
                </span>
                <span
                  className={counted ? 'font-semibold text-success' : 'font-semibold text-danger'}
                >
                  {verdictLabel(turn)}
                  {turn.points > 0 ? ` (+${formatInteger(turn.points)})` : ''}
                </span>
              </div>
              {turn.reason ? (
                <p className="mt-1 text-sm text-danger">{REASON_LABELS[turn.reason]}</p>
              ) : null}
              {turn.verse && (turn.verse.sadr || turn.verse.ajuz) ? (
                <div className="mt-3 space-y-2">
                  <Verse sadr={turn.verse.sadr} ajuz={turn.verse.ajuz} />
                  <VerseSource verse={turn.verse} />
                  <VerseAudio
                    verse={turn.verse}
                    label={`تسجيل البيت ${formatInteger(turn.number)}`}
                  />
                </div>
              ) : turn.verse && (turn.verse.audioUrl || turn.verse.audioDeleted) ? (
                // A recording with no text (e.g. the turn ran out before it was typed).
                <div className="mt-3">
                  <VerseAudio
                    verse={turn.verse}
                    label={`تسجيل الدور ${formatInteger(turn.number)}`}
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
