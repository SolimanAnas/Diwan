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

/** «موثّق» (gilt seal) or the review state, followed by the attribution grade. */
export function TrustMarks({
  provenance,
  className = '',
}: {
  provenance: Pick<Provenance, 'verificationStatus' | 'attributionConfidence'>;
  className?: string;
}) {
  const verified = provenance.verificationStatus === 'verified';
  return (
    <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-sm ${className}`}>
      {verified ? (
        <span className="inline-flex items-center gap-1.5 font-semibold text-gilt">
          <VerifiedSeal />
          {VERIFICATION_LABELS.verified}
        </span>
      ) : (
        <span className="text-ink-soft">{VERIFICATION_LABELS[provenance.verificationStatus]}</span>
      )}
      <span
        className={
          provenance.attributionConfidence === 'established'
            ? 'text-ink-soft'
            : 'font-medium text-ink'
        }
      >
        {ATTRIBUTION_LABELS[provenance.attributionConfidence]}
      </span>
    </p>
  );
}
