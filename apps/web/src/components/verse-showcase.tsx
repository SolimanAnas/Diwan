'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatDate, formatHijriGregorian } from '@/lib/format';
import {
  ATTRIBUTION_LABELS,
  RIGHTS_LABELS,
  TEXT_ORIGIN_LABELS,
  VERIFICATION_LABELS,
} from '@/lib/labels';
import type { VerseWithProvenance } from '@/lib/verses';
import { Verse } from './verse';

function VerifiedSeal() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4.5 shrink-0">
      <circle cx="10" cy="10" r="8.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M6.4 10.3l2.4 2.4 4.8-5.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ProvenanceRow({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-x-4 py-2.5 sm:grid-cols-[9rem_1fr]">
      <dt className="text-ink-soft">{term}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

/** The home page verse, its attribution, and the evidence behind it. */
export function VerseShowcase({ initialVerse }: { initialVerse: VerseWithProvenance }) {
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
      setVerse((await response.json()) as VerseWithProvenance);
    } catch {
      setError('تعذّر جلب بيت آخر. تحقّق من الاتصال ثم حاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  const { poet, poem, source } = verse;
  const verified = poem.verificationStatus === 'verified';
  const poetYears = poet ? formatHijriGregorian(poet.deathYearAh, poet.deathYearCe) : null;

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
        <Verse sadr={verse.sadr} ajuz={verse.ajuz} />
        <figcaption className="mt-8 space-y-1 text-center">
          <p className="font-verse text-2xl font-bold">
            {poet?.nameAr ?? ATTRIBUTION_LABELS.unknown}
          </p>
          {poem.titleAr ? <p className="text-ink-soft">من «{poem.titleAr}»</p> : null}
          <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-2 text-sm">
            {verified ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-gilt">
                <VerifiedSeal />
                {VERIFICATION_LABELS.verified}
              </span>
            ) : (
              <span className="text-ink-soft">{VERIFICATION_LABELS[poem.verificationStatus]}</span>
            )}
            <span className="text-ink-soft">{ATTRIBUTION_LABELS[poem.attributionConfidence]}</span>
          </p>
        </figcaption>
      </figure>

      <div className="flex flex-col items-center gap-4">
        <button
          type="button"
          onClick={showAnother}
          disabled={loading}
          className="inline-flex min-h-11 items-center rounded-(--radius-control) border border-line bg-surface px-5 text-base font-medium text-ink hover:border-ink-soft disabled:opacity-60"
        >
          {loading ? 'جارٍ الاختيار…' : 'بيت آخر'}
        </button>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>

      <details className="group mx-auto max-w-2xl rounded-(--radius-sheet) border border-line bg-surface">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-(--radius-sheet) px-5 text-base font-medium [&::-webkit-details-marker]:hidden">
          عن هذا البيت ومصدره
          <svg
            viewBox="0 0 16 16"
            aria-hidden="true"
            className="size-4 transition-transform group-open:rotate-180"
          >
            <path
              d="M3.5 6l4.5 4.5L12.5 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </summary>
        <dl className="divide-y divide-line border-t border-line px-5 pb-2 text-sm">
          {poet ? (
            <ProvenanceRow term="الشاعر">
              {poet.fullNameAr ?? poet.nameAr}
              {poet.eraNameAr || poetYears ? (
                <span className="text-ink-soft">
                  {' '}
                  (
                  {[poet.eraNameAr, poetYears ? `ت ${poetYears}` : null].filter(Boolean).join('، ')}
                  )
                </span>
              ) : null}
            </ProvenanceRow>
          ) : null}
          {poem.titleAr ? <ProvenanceRow term="القصيدة">{poem.titleAr}</ProvenanceRow> : null}
          {poem.meterNameAr ? <ProvenanceRow term="البحر">{poem.meterNameAr}</ProvenanceRow> : null}
          {verse.rhymeLetter ? (
            <ProvenanceRow term="الرويّ">
              <span className="font-verse text-lg text-rubric">{verse.rhymeLetter}</span>
            </ProvenanceRow>
          ) : null}
          <ProvenanceRow term="النسبة">
            {ATTRIBUTION_LABELS[poem.attributionConfidence]}
          </ProvenanceRow>
          <ProvenanceRow term="التوثيق">
            {verified && poem.verifiedAt
              ? `راجعنا لفظ البيت ونسبته على المرجع في ${formatDate(new Date(poem.verifiedAt))}.`
              : VERIFICATION_LABELS[poem.verificationStatus]}
          </ProvenanceRow>
          <ProvenanceRow term="المرجع">
            {source.url ? (
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-line underline-offset-4 hover:decoration-ink"
              >
                {source.title}
              </a>
            ) : (
              source.title
            )}
            {source.license ? (
              <span className="block text-ink-soft">ترخيص المرجع: {source.license}</span>
            ) : null}
          </ProvenanceRow>
          <ProvenanceRow term="النص">
            {TEXT_ORIGIN_LABELS[poem.textOrigin]}
            {poem.textOrigin === 'editorial_transcription' ? '، والتشكيل من عملهم.' : '.'}
          </ProvenanceRow>
          <ProvenanceRow term="الحقوق">{RIGHTS_LABELS[poem.rightsStatus]}</ProvenanceRow>
        </dl>
        <p className="border-t border-line px-5 py-3 text-sm">
          <Link
            href="/about/trust"
            className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
          >
            ما معنى هذه العلامات، وكيف نختار المراجع
          </Link>
        </p>
      </details>
    </section>
  );
}
