import Link from 'next/link';
import type { ReactNode } from 'react';
import { Avatar } from './avatar';

const iconProps = {
  viewBox: '0 0 24 24',
  'aria-hidden': true,
  className: 'size-5 shrink-0',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

interface Shortcut {
  href: string;
  label: string;
  tint: string;
  icon: ReactNode;
}

const SHORTCUTS: Shortcut[] = [
  {
    href: '/compose?kind=verse',
    label: 'بيت',
    tint: 'text-action',
    icon: (
      <svg {...iconProps}>
        <path d="M4 8h16M4 16h16" />
        <path d="M12 11.5l.8.8-.8.8-.8-.8z" fill="currentColor" />
      </svg>
    ),
  },
  {
    href: '/compose?kind=thought',
    label: 'خاطرة',
    tint: 'text-gilt',
    icon: (
      <svg {...iconProps}>
        <path d="M5 19.5c1.5-4.5 4.8-10.5 14-15-1 4.5-4.6 10.4-11.6 12.3" />
        <path d="M5 19.5l3.4-2.7" />
      </svg>
    ),
  },
  {
    href: '/compose?kind=original',
    label: 'من نظمك',
    tint: 'text-rubric',
    icon: (
      <svg {...iconProps}>
        <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
        <path d="M13.5 6.5l4 4" />
      </svg>
    ),
  },
  {
    href: '/compose/poll',
    label: 'استطلاع',
    tint: 'text-success',
    icon: (
      <svg {...iconProps}>
        <path d="M5 20V11M12 20V4M19 20v-6" />
      </svg>
    ),
  },
];

/**
 * The top of the مجلس feed for a signed-in reader: their picture beside an inviting
 * «what's on your mind» field that opens the composer, and one-tap shortcuts for each
 * kind of post, as the big social apps do.
 */
export function FeedComposerPrompt({
  displayName,
  avatarUrl,
  group,
}: {
  displayName: string;
  avatarUrl: string | null;
  /** Publish into this group: the links carry it, and polls (which cannot) are left out. */
  group?: { id: string; name: string };
}) {
  const firstName = displayName.trim().split(/\s+/u)[0] ?? displayName;
  const composeHref = group ? `/compose?group=${group.id}` : '/compose';
  const shortcuts = group
    ? SHORTCUTS.filter((shortcut) => shortcut.href.startsWith('/compose?')).map((shortcut) => ({
        ...shortcut,
        href: `${shortcut.href}&group=${group.id}`,
      }))
    : SHORTCUTS;
  return (
    <section
      aria-label={group ? `انشر في «${group.name}»` : 'انشر في المجلس'}
      className="rounded-3xl border border-line/80 bg-surface p-3 shadow-[0_8px_24px_-16px_rgb(80_55_10/0.35)] sm:p-4"
    >
      <div className="flex items-center gap-3">
        <Avatar displayName={displayName} avatarUrl={avatarUrl} sizeClass="size-11 text-xl" />
        <Link
          href={composeHref}
          className="flex min-h-11 min-w-0 flex-1 items-center rounded-full border border-line bg-paper/70 px-4 text-start text-ink-soft transition-colors duration-150 hover:border-ink-soft hover:bg-paper hover:text-ink"
        >
          <span className="truncate">
            {group ? (
              <>
                شارك أهل المجموعة بيتًا أو خاطرة يا <bdi>{firstName}</bdi>…
              </>
            ) : (
              <>
                ماذا يجول في خاطرك يا <bdi>{firstName}</bdi>؟
              </>
            )}
          </span>
        </Link>
      </div>
      <ul
        className={`mt-3 grid gap-1 border-t border-line/60 pt-2 ${
          shortcuts.length === 3 ? 'grid-cols-3' : 'grid-cols-4'
        }`}
      >
        {shortcuts.map((shortcut) => (
          <li key={shortcut.href}>
            <Link
              href={shortcut.href}
              className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-center text-sm text-ink-soft transition-colors duration-150 hover:bg-paper hover:text-ink sm:flex-row sm:gap-2"
            >
              <span className={shortcut.tint}>{shortcut.icon}</span>
              <span className="wrap-anywhere">{shortcut.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
