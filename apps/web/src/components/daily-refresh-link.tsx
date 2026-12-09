import Link from 'next/link';

/**
 * A small round refresh button that steps to another pick. A plain link to the same page
 * with the next shift in the query string, so it needs no script and every pick can be shared.
 */
export function DailyRefreshLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-label={label}
      title={label}
      className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-surface/90 text-ink-soft transition-colors hover:border-ink-soft hover:text-ink"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-4 fill-none stroke-current"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20 12a8 8 0 1 1-2.6-5.9" />
        <path d="M20 4v5h-5" />
      </svg>
    </Link>
  );
}
