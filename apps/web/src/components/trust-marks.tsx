import { ATTRIBUTION_LABELS, VERIFICATION_LABELS } from '@/lib/labels';
import type { Provenance } from '@/lib/library';

export function VerifiedSeal({ className = 'size-4.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={`${className} shrink-0`}>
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

/**
 * Quiet trust metadata: the gilt «موثّق» seal when verified, and the attribution
 * grade only when it is worth a reader's attention (not an established one).
 * Review state and the full provenance stay in the «عن هذه القصيدة ومصدرها» panel.
 */
export function TrustMarks({
  provenance,
  className = '',
  catalogued = false,
}: {
  provenance: Pick<Provenance, 'verificationStatus' | 'attributionConfidence'>;
  className?: string;
  catalogued?: boolean;
}) {
  const verified = provenance.verificationStatus === 'verified';
  const noteworthy = provenance.attributionConfidence !== 'established';
  if (!verified && !catalogued && !noteworthy) return null;
  return (
    <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-sm ${className}`}>
      {verified || catalogued ? (
        <span className="inline-flex items-center gap-1.5 font-semibold text-gilt">
          <VerifiedSeal />
          {verified ? VERIFICATION_LABELS.verified : 'موثّق في ديوان'}
        </span>
      ) : null}
      {noteworthy ? (
        <span className="text-ink-soft">
          {ATTRIBUTION_LABELS[provenance.attributionConfidence]}
        </span>
      ) : null}
    </p>
  );
}
