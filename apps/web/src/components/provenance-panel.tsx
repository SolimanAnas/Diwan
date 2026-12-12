import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatDate, formatHijriGregorian } from '@/lib/format';
import {
  ATTRIBUTION_LABELS,
  RIGHTS_LABELS,
  TEXT_ORIGIN_LABELS,
  VERIFICATION_LABELS,
} from '@/lib/labels';
import type { PoetRef, Provenance } from '@/lib/library';

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[min(5.75rem,42%)_minmax(0,1fr)] gap-x-3 py-2.5 sm:grid-cols-[min(9rem,42%)_minmax(0,1fr)] sm:gap-x-4">
      <dt className="wrap-anywhere text-ink-soft">{term}</dt>
      <dd className="min-w-0 wrap-anywhere text-ink">{children}</dd>
    </div>
  );
}

interface ProvenancePanelProps {
  poet: PoetRef | null;
  poem: { slug: string; titleAr: string | null; meterName: string | null };
  rhymeLetter: string | null;
  provenance: Provenance;
  /** Link the poem title to its page (off on the poem page itself). */
  linkPoem?: boolean;
  /** Extra content at the bottom, e.g. the report button. */
  footer?: ReactNode;
  summary?: string;
  /** Inside an already framed card: render as a divided section instead of a second card. */
  embedded?: boolean;
}

/**
 * Everything we know about where a text comes from and how far it is trusted.
 * A native <details> element, so it works without JavaScript.
 */
export function ProvenancePanel({
  poet,
  poem,
  rhymeLetter,
  provenance,
  linkPoem = true,
  footer,
  embedded = false,
  summary = 'عن هذا النص ومصدره',
}: ProvenancePanelProps) {
  const verified = provenance.verificationStatus === 'verified';
  const poetYears = poet ? formatHijriGregorian(poet.deathYearAh, poet.deathYearCe) : null;
  const linkClass = 'underline decoration-line underline-offset-4 hover:decoration-ink';
  const inset = embedded ? 'px-1' : 'px-5';

  return (
    <details
      className={
        embedded
          ? 'group border-t border-line/70 pt-2'
          : 'group rounded-(--radius-sheet) border border-line/85 bg-surface/80 backdrop-blur-md transition-colors duration-200 hover:border-ink-soft/60'
      }
    >
      <summary
        className={`flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-(--radius-sheet) ${inset} text-base font-medium [&::-webkit-details-marker]:hidden`}
      >
        {summary}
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
      <dl className={`divide-y divide-line border-t border-line ${inset} pb-2 text-sm`}>
        <Row term="الشاعر">
          {poet ? (
            <>
              <Link href={`/poets/${poet.slug}`} className={linkClass}>
                {poet.fullNameAr ?? poet.nameAr}
              </Link>
              {poet.eraName || poetYears ? (
                <span className="text-ink-soft">
                  {' '}
                  ({[poet.eraName, poetYears ? `ت ${poetYears}` : null].filter(Boolean).join('، ')})
                </span>
              ) : null}
            </>
          ) : (
            ATTRIBUTION_LABELS.unknown
          )}
        </Row>
        {poem.titleAr ? (
          <Row term="القصيدة">
            {linkPoem ? (
              <Link href={`/poems/${poem.slug}`} className={linkClass}>
                {poem.titleAr}
              </Link>
            ) : (
              poem.titleAr
            )}
          </Row>
        ) : null}
        {poem.meterName ? <Row term="البحر">{poem.meterName}</Row> : null}
        {rhymeLetter ? (
          <Row term="القافية">
            <span className="font-verse text-lg text-rubric">{rhymeLetter}</span>
          </Row>
        ) : null}
        <Row term="النسبة">{ATTRIBUTION_LABELS[provenance.attributionConfidence]}</Row>
        <Row term="التوثيق">
          {verified && provenance.verifiedAt
            ? `راجعنا اللفظ والنسبة على المرجع في ${formatDate(new Date(provenance.verifiedAt))}.`
            : VERIFICATION_LABELS[provenance.verificationStatus]}
        </Row>
        <Row term="المرجع">
          {provenance.source.url ? (
            <a
              href={provenance.source.url}
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              {provenance.source.title}
            </a>
          ) : (
            provenance.source.title
          )}
          {provenance.source.license ? (
            <span className="block text-ink-soft">ترخيص المرجع: {provenance.source.license}</span>
          ) : null}
        </Row>
        <Row term="النص">
          {TEXT_ORIGIN_LABELS[provenance.textOrigin]}
          {provenance.textOrigin === 'editorial_transcription' ? '، والتشكيل من عملهم.' : '.'}
        </Row>
        <Row term="الحقوق">{RIGHTS_LABELS[provenance.rightsStatus]}</Row>
      </dl>
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-t border-line ${inset} py-3 text-sm`}
      >
        <Link href="/about/trust" className={`text-ink ${linkClass}`}>
          ما معنى هذه العلامات
        </Link>
        {footer}
      </div>
    </details>
  );
}
