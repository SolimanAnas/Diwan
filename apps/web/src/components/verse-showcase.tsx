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
        className="motion-safe:animate-[verse-in_420ms_ease-out]"
        aria-live="polite"
      >
        <Link
          href={`/verses/${verse.id}`}
          className="block rounded-lg transition-opacity duration-150 hover:opacity-90"
          aria-label="افتح صفحة البيت"
        >
          <Verse
            sadr={verse.sadr}
            ajuz={verse.ajuz}
            className="verse-hero"
            poetName={poet?.nameAr}
            poemTitle={poem.titleAr}
            sharePath={`/verses/${verse.id}`}
          />
        </Link>
        <figcaption className="mx-auto mt-10 max-w-xl space-y-1 border-t border-line pt-6 text-center">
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
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-(--radius-control) border border-line bg-surface/85 px-5 text-base font-medium text-ink backdrop-blur-sm transition-all duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:-translate-y-0.5 hover:border-ink-soft hover:shadow-sm motion-safe:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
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
