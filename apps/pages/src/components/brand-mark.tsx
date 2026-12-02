/**
 * The product mark: two calligraphic hemistichs parted by a rubric diamond
 * above an open diwan. Name-independent, so it survives a rename.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <path d="M3.8 11.6H11.5L10.4 14H2.7Z" fill="currentColor" />
      <path d="M21.6 11.6H29.3L28.2 14H20.5Z" fill="currentColor" />
      <rect
        x="13.7"
        y="10.5"
        width="4.6"
        height="4.6"
        rx="0.45"
        transform="rotate(45 16 12.8)"
        fill="var(--color-rubric)"
      />
      <path
        d="M4.5 19.2L16 23.6L27.5 19.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.72"
      />
    </svg>
  );
}
