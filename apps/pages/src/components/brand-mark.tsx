/**
 * The product mark: two hemistichs with a rubric diamond in the gutter — the
 * shape of a verse. Name-independent, so it survives a rename.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect x="2" y="14.25" width="10.5" height="3.5" rx="1.75" fill="currentColor" />
      <rect x="19.5" y="14.25" width="10.5" height="3.5" rx="1.75" fill="currentColor" />
      <rect
        x="13.6"
        y="13.6"
        width="4.8"
        height="4.8"
        transform="rotate(45 16 16)"
        fill="var(--color-rubric)"
      />
    </svg>
  );
}
