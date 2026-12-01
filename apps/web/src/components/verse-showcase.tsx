'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ATTRIBUTION_LABELS } from '@/lib/labels';
import type { FeaturedVerse } from '@/lib/library';
import { ProvenancePanel } from './provenance-panel';
import { TrustMarks } from './trust-marks';
import { Verse } from './verse';

/** The home page verse, its attribution, and the evidence behind it. */
export function VerseShowcase({ initialVerse }: { initialVerse: FeaturedVerse }) {
  const [verse, setVerse] = useState(initialVerse);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function showAnother() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/verses/random?exclude=${encodeURIComponent(verse.id)}`, {
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(String(response.status));
      setVerse((await response.json()) as FeaturedVerse);
    } catch {
      setError('تعذّر جلب بيت آخر. تحقّق من الاتصال ثم حاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  const { poet, poem } = verse;

  return (
    <section aria-labelledby="verse-heading" className="space-y-8">
      <h2 id="verse-heading" className="sr-only">
        بيت من الديوان
      </h2>

      <figure
        key={verse.id}
        className="manuscript-frame px-5 py-8 motion-safe:animate-[verse-in_420ms_ease-out] sm:px-10 sm:py-12"
        aria-live="polite"
      >
        <div
          aria-hidden="true"
          className="mb-6 flex items-center justify-center gap-3 text-xs text-gilt/70"
        >
          <span className="h-px w-10 bg-line" />
          <span className="size-1.5 rotate-45 bg-rubric/80" />
          <span className="h-px w-10 bg-line" />
        </div>
        <Link
          href={`/verses/${verse.id}`}
          className="block rounded-lg transition-opacity duration-150 hover:opacity-90"
          aria-label="افتح صفحة البيت"
        >
          <Verse sadr={verse.sadr} ajuz={verse.ajuz} />
        </Link>
        <figcaption className="mt-8 space-y-1 text-center">
          <p className="font-verse text-2xl font-bold">
            {poet ? (
              <Link href={`/poets/${poet.slug}`} className="hover:underline underline-offset-8">
                {poet.nameAr}
              </Link>
            ) : (
              ATTRIBUTION_LABELS.unknown
            )}
          </p>
          {poem.titleAr ? (
            <p className="text-ink-soft">
              من{' '}
              <Link
                href={`/poems/${poem.slug}`}
                className="hover:text-ink hover:underline underline-offset-4"
              >
                «{poem.titleAr}»
              </Link>
            </p>
          ) : null}
          <TrustMarks provenance={verse.provenance} className="justify-center pt-2" />
        </figcaption>
      </figure>

      <div className="flex flex-col items-center gap-4">
        <button
          type="button"
          onClick={showAnother}
          disabled={loading}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-(--radius-control) border border-line bg-surface px-5 text-base font-medium text-ink transition-all duration-150 hover:border-ink-soft motion-safe:active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? 'جارٍ الاختيار…' : 'بيت آخر'}
        </button>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>

      <div className="mx-auto max-w-2xl">
        <ProvenancePanel
          poet={poet}
          poem={poem}
          rhymeLetter={verse.rhymeLetter}
          provenance={verse.provenance}
          summary="عن هذا البيت ومصدره"
        />
      </div>
    </section>
  );
}
