import Link from 'next/link';
import type { ReactNode } from 'react';
import { UiIcon } from '@/components/ui-icon';
import type { UiIconName } from '@/components/ui-icon-map';

/*
 * The settings page as a short list of grouped rows (icon, title, one line of hint,
 * chevron). A row either opens a page (SettingsLink) or unfolds its form in place
 * (SettingsRow, a native <details>, so it works without scripting and keeps the
 * forms' own state). Long forms stay folded until asked for.
 */

const rowFace =
  'flex min-h-16 w-full cursor-pointer list-none items-center gap-3.5 px-4 py-3 text-start transition-colors duration-150 hover:bg-paper/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus [&::-webkit-details-marker]:hidden';

function Chevron({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`size-4 shrink-0 text-ink-soft transition-transform duration-200 ${className}`}
    >
      <path
        d="M10 3 5 8l5 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RowLabel({ icon, title, hint }: { icon: UiIconName; title: string; hint: string }) {
  return (
    <>
      <UiIcon name={icon} size="md" />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold leading-snug text-ink">{title}</span>
        <span className="block text-sm leading-snug text-ink-soft">{hint}</span>
      </span>
    </>
  );
}

/**
 * A titled card of rows divided by hairlines. A group whose only content is an
 * empty panel (for example the install prompt, which only some browsers offer)
 * disappears with its title.
 */
export function SettingsGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5 has-[[data-settings-panel]:empty]:hidden">
      {title ? <h2 className="px-1 font-verse text-xl font-bold">{title}</h2> : null}
      <div className="divide-y divide-line/70 overflow-hidden rounded-(--radius-sheet) border border-line bg-surface/85 shadow-[0_8px_24px_-18px_color-mix(in_srgb,var(--color-ink)_30%,transparent)]">
        {children}
      </div>
    </section>
  );
}

/** A row that unfolds its content (a form) beneath it. */
export function SettingsRow({
  defaultOpen,
  id,
  icon,
  title,
  hint,
  children,
}: {
  defaultOpen?: boolean;
  id: string;
  icon: UiIconName;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <details open={defaultOpen} id={id} className="group">
      <summary className={rowFace}>
        <RowLabel icon={icon} title={title} hint={hint} />
        <Chevron className="group-open:-rotate-90" />
      </summary>
      <div className="border-t border-line/70 bg-paper/40 px-4 py-6">{children}</div>
    </details>
  );
}

/** A row that goes to another page. */
export function SettingsLink({
  href,
  icon,
  title,
  hint,
}: {
  href: string;
  icon: UiIconName;
  title: string;
  hint: string;
}) {
  return (
    <Link href={href} className={rowFace}>
      <RowLabel icon={icon} title={title} hint={hint} />
      <Chevron />
    </Link>
  );
}

/** Content set straight in a group (no folding): a short control such as the theme. */
export function SettingsPanel({ children }: { children: ReactNode }) {
  return (
    <div data-settings-panel className="px-4 py-5 empty:hidden">
      {children}
    </div>
  );
}
