'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import {
  ATTRIBUTION_LABELS,
  RIGHTS_LABELS,
  type TEXT_ORIGIN_LABELS,
  VERIFICATION_LABELS,
} from '@/lib/labels';
import { withBase } from '@/lib/paths';
import { useHydrated } from '@/lib/use-hydrated';
import { UiIcon } from './ui-icon';
import { Verse } from './verse';

export interface ShowcaseVerse {
  verseId: string;
  sadr: string;
  ajuz: string | null;
  position: number;
  poemSlug: string;
  poemTitle: string | null;
  meterName: string | null;
  rhymeLetter: string | null;
  poetName: string | null;
  poetSlug: string | null;
  eraName: string | null;
  sourceName: string;
  sourceLocator: string | null;
  verificationStatus: keyof typeof VERIFICATION_LABELS;
  textOrigin: keyof typeof TEXT_ORIGIN_LABELS;
  rightsStatus: keyof typeof RIGHTS_LABELS;
}

function dayIndex(length: number): number {
  const daysSinceEpoch = Math.floor(Date.now() / 86_400_000);
  return daysSinceEpoch % length;
}

/** The home page verse, its attribution, and the evidence behind it. */
export function VerseShowcase({ verses }: { verses: ShowcaseVerse[] }) {
  const hydrated = useHydrated();
  const [picked, setPicked] = useState<number | null>(null);

  if (verses.length === 0) return null;
  const index = picked !== null ? picked % verses.length : hydrated ? dayIndex(verses.length) : 0;
  const verse = verses[index]!;

  function showAnother() {
    if (verses.length <= 1) return;
    let next = Math.floor(Math.random() * verses.length);
    if (next === index) next = (index + 1) % verses.length;
    setPicked(next);
  }

  return (
    <section aria-labelledby="verse-heading" className="space-y-6">
      <h2 id="verse-heading" className="sr-only">
        بيت من الديوان
      </h2>

      <figure
        key={verse.verseId}
        className="motion-safe:animate-[verse-in_420ms_ease-out]"
        aria-live="polite"
      >
        <Link
          href={`/poems/${verse.poemSlug}/#v${verse.position}`}
          className="block rounded-lg transition-opacity duration-150 hover:opacity-90"
          aria-label="افتح القصيدة عند هذا البيت"
        >
          <Verse
            verseId={verse.verseId}
            sadr={verse.sadr}
            ajuz={verse.ajuz}
            className="verse-hero"
            poetName={verse.poetName}
            poemTitle={verse.poemTitle}
            sharePath={`/poems/${verse.poemSlug}/#v${verse.position}`}
          />
        </Link>
        <figcaption className="mx-auto mt-6 max-w-xl text-center">
          <Image
            src={withBase('/brand/separator.webp')}
            alt=""
            width={640}
            height={48}
            className="mx-auto mb-5 h-auto w-full max-w-md sm:mb-6"
          />
          <div className="relative flex items-center justify-center px-11">
            <p className="font-verse text-2xl font-bold leading-snug">
              {verse.poetName && verse.poetSlug ? (
                <Link
                  href={`/poets/${verse.poetSlug}/`}
                  className="underline-offset-8 hover:underline"
                >
                  {verse.poetName}
                </Link>
              ) : (
                ATTRIBUTION_LABELS.unknown
              )}
            </p>
            <button
              type="button"
              onClick={showAnother}
              disabled={verses.length <= 1}
              aria-label="بيت آخر"
              title="بيت آخر"
              className="absolute right-0 top-1/2 inline-flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-(--radius-control) border border-line bg-surface/80 text-ink-soft backdrop-blur-sm transition-all duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:border-ink-soft hover:text-ink hover:shadow-xs motion-safe:active:scale-[0.94] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <UiIcon name="refresh" size="sm" />
            </button>
          </div>
          {verse.poemTitle ? (
            <p className="mt-1.5 text-ink-soft">
              من{' '}
              <Link
                href={`/poems/${verse.poemSlug}/#v${verse.position}`}
                className="underline-offset-4 hover:text-ink hover:underline"
              >
                «{verse.poemTitle}»
              </Link>
            </p>
          ) : null}
        </figcaption>
      </figure>

      <div className="mx-auto max-w-2xl space-y-3">
        <details className="w-full rounded-(--radius-control) border border-line bg-surface/85 px-4 py-3 text-sm backdrop-blur-sm">
          <summary className="cursor-pointer font-medium text-ink">عن هذا البيت ومصدره</summary>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 border-t border-line/70 pt-3 sm:grid-cols-2">
            {verse.eraName ? (
              <div>
                <dt className="text-ink-soft">العصر</dt>
                <dd className="font-medium text-ink">{verse.eraName}</dd>
              </div>
            ) : null}
            {verse.meterName ? (
              <div>
                <dt className="text-ink-soft">البحر</dt>
                <dd className="font-medium text-ink">{verse.meterName}</dd>
              </div>
            ) : null}
            {verse.rhymeLetter ? (
              <div>
                <dt className="text-ink-soft">القافية</dt>
                <dd className="font-medium text-ink">{verse.rhymeLetter}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-ink-soft">التحقق</dt>
              <dd className="font-medium text-ink">
                {VERIFICATION_LABELS[verse.verificationStatus]}
              </dd>
            </div>
            <div>
              <dt className="text-ink-soft">المصدر</dt>
              <dd className="font-medium text-ink">
                {verse.sourceName}
                {verse.sourceLocator ? ` — ${verse.sourceLocator}` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-ink-soft">الحقوق</dt>
              <dd className="font-medium text-ink">{RIGHTS_LABELS[verse.rightsStatus]}</dd>
            </div>
          </dl>
        </details>
      </div>
    </section>
  );
}
