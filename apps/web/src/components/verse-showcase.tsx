'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { ATTRIBUTION_LABELS } from '@/lib/labels';
import type { FeaturedVerse } from '@/lib/library';
import { ProvenancePanel } from './provenance-panel';
import { UiIcon } from './ui-icon';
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
    <section aria-labelledby="verse-heading" className="space-y-6">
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
        <figcaption className="mx-auto mt-6 max-w-xl text-center">
          <Image
            src="/brand/separator.webp"
            alt=""
            width={640}
            height={48}
            className="mx-auto mb-5 h-auto w-full max-w-md sm:mb-6"
          />
          <div className="relative flex items-center justify-center px-11">
            <p className="font-verse text-2xl font-bold leading-snug">
              {poet ? (
                <Link href={`/poets/${poet.slug}`} className="hover:underline underline-offset-8">
                  {poet.nameAr}
                </Link>
              ) : (
                ATTRIBUTION_LABELS.unknown
              )}
            </p>
            <button
              type="button"
              onClick={showAnother}
              disabled={loading}
              aria-label="بيت آخر"
              title="بيت آخر"
              className="absolute right-0 top-1/2 inline-flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-(--radius-control) border border-line bg-surface/80 text-ink-soft backdrop-blur-sm transition-all duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:border-ink-soft hover:text-ink hover:shadow-xs motion-safe:active:scale-[0.94] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <UiIcon
                name="refresh"
                size="sm"
                className={loading ? 'motion-safe:animate-spin' : ''}
              />
            </button>
          </div>
          {poem.titleAr ? (
            <p className="mt-1.5 text-ink-soft">
              من{' '}
              <Link
                href={`/poems/${poem.slug}`}
                className="hover:text-ink hover:underline underline-offset-4"
              >
                «{poem.titleAr}»
              </Link>
            </p>
          ) : null}
        </figcaption>
      </figure>

      <div className="mx-auto max-w-2xl space-y-3">
        <ProvenancePanel
          poet={poet}
          poem={poem}
          rhymeLetter={verse.rhymeLetter}
          provenance={verse.provenance}
          summary="عن هذا البيت ومصدره"
        />
        {error ? (
          <p role="alert" className="text-center text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
