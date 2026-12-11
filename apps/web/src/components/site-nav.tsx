'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { notificationsLabel, UnreadCount } from './notification-center';

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  isActive: (path: string) => boolean;
  isAccount?: boolean;
  /** Unread count shown on the tab (notifications). */
  badge?: number;
  ariaLabel?: string;
}

const iconProps = {
  viewBox: '0 0 24 24',
  'aria-hidden': true,
  className: 'size-6',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const LIBRARY_PATHS = ['/library', '/poets', '/poems', '/verses', '/matun'];

function items(account: { href: string; label: string }): NavItem[] {
  return [
    {
      href: '/',
      label: 'الرئيسية',
      isActive: (path) => path === '/' || path.startsWith('/daily'),
      icon: (
        <svg {...iconProps}>
          <path d="M3.5 10.5L12 4l8.5 6.5" />
          <path d="M5.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.5" />
          <path d="M9.5 20.5v-5.2a2.5 2.5 0 0 1 5 0v5.2" />
        </svg>
      ),
    },
    {
      href: '/feed',
      label: 'المجلس',
      isActive: (path) =>
        ['/feed', '/posts', '/compose', '/saved'].some((prefix) => path.startsWith(prefix)),
      icon: (
        <svg {...iconProps}>
          <path d="M16 14.5H9.5L5.5 18v-3.5H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2z" />
          <path d="M18 9h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-.5V21l-3-2H11a2 2 0 0 1-2-2v-.5" />
        </svg>
      ),
    },
    {
      href: '/duels',
      label: 'السجال',
      isActive: (path) => path.startsWith('/duels'),
      icon: (
        <svg {...iconProps}>
          <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
          <path d="M13 19l6-6" />
          <path d="M16 16l4 4" />
          <path d="M19 21l2-2" />
          <path d="M12 9L18 3h3v3l-6 6" />
          <path d="M9 12l-2.5 2.5" />
          <path d="M12 15l-2.5 2.5" />
          <path d="M5 13l6 6" />
          <path d="M8 16l-4 4" />
          <path d="M3 19l2 2" />
        </svg>
      ),
    },
    {
      href: '/library',
      label: 'المكتبة',
      isActive: (path) => LIBRARY_PATHS.some((prefix) => path.startsWith(prefix)),
      icon: (
        <svg {...iconProps}>
          <path d="M5 4h4v16H5zM10 4h4v16h-4zM15.5 4.5l3.6 1-3.8 14.5-3.6-1" />
        </svg>
      ),
    },
    {
      href: account.href,
      label: account.label,
      isAccount: true,
      isActive: (path) =>
        ['/u/', '/settings', '/sign-in', '/onboarding', '/moderation'].some((prefix) =>
          path.startsWith(prefix),
        ),
      icon: (
        <svg {...iconProps}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="9.5" r="2.75" />
          <path d="M7 18.6a5.5 5.5 0 0 1 10 0" />
        </svg>
      ),
    },
  ];
}

/** Text links in the header (wider screens). The account lives in the header menu. */
export function HeaderNav() {
  const path = usePathname();
  return (
    <ul className="hidden items-center gap-1 sm:flex">
      {items({ href: '/', label: '' })
        .slice(0, 4)
        .map((item) => {
          const active = item.isActive(path);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-10 items-center rounded-lg px-3 text-base transition-colors duration-150 ${
                  active
                    ? 'bg-surface font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)]'
                    : 'text-ink-soft hover:bg-surface/60 hover:text-ink'
                }`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
    </ul>
  );
}

/** Bottom tab bar on phones, within thumb reach. */
const BELL_ICON = (
  <svg {...iconProps}>
    <path d="M6 9.5a6 6 0 0 1 12 0c0 4.5 1.6 6 2.2 6.6H3.8C4.4 15.5 6 14 6 9.5Z" />
    <path d="M10 19.5a2.2 2.2 0 0 0 4 0" />
  </svg>
);

/** Bottom tab bar on phones, within thumb reach. Signed-in readers get a notifications tab. */
export function MobileTabBar({
  account,
  accountPending = false,
  unreadNotifications = null,
}: {
  account: { href: string; label: string };
  accountPending?: boolean;
  /** Unread notifications; null hides the tab (guests, accounts without a profile). */
  unreadNotifications?: number | null;
}) {
  const path = usePathname();
  const tabs = items(account);
  if (unreadNotifications !== null) {
    tabs.splice(tabs.length - 1, 0, {
      href: '/notifications',
      label: 'الإشعارات',
      ariaLabel: notificationsLabel(unreadNotifications),
      badge: unreadNotifications,
      isActive: (p) => p.startsWith('/notifications'),
      icon: BELL_ICON,
    });
  }
  return (
    <>
      {/* A soft fade under the floating dock so cards never meet its rounded edge. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-24 bg-gradient-to-t from-paper via-paper/70 to-transparent sm:hidden"
      />
      <nav
        aria-label="التنقل الرئيسي"
        className="fixed inset-x-3 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-30 overflow-hidden rounded-[1.75rem] border border-line/80 bg-paper/90 shadow-[0_12px_32px_-12px_color-mix(in_srgb,var(--color-ink)_40%,transparent)] backdrop-blur-2xl backdrop-saturate-150 sm:hidden"
      >
        <ul className={`grid ${tabs.length > 5 ? 'grid-cols-6' : 'grid-cols-5'}`}>
          {tabs.map((item) => {
            if (item.isAccount && accountPending) {
              return (
                <li key="account-pending">
                  <span
                    aria-hidden="true"
                    className="flex min-h-16 flex-col items-center justify-center gap-1"
                  >
                    <span className="h-7 w-10 animate-pulse rounded-full bg-line/50" />
                    <span className="h-1.5 w-8 animate-pulse rounded-full bg-line/40" />
                  </span>
                </li>
              );
            }
            const active = item.isActive(path);
            return (
              <li key={item.label}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  aria-label={item.ariaLabel}
                  data-testid={item.badge !== undefined ? 'notifications-tab' : undefined}
                  className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 transition-all duration-150 motion-safe:active:scale-95 ${
                    tabs.length > 5 ? 'text-[0.75rem]' : 'text-[0.8125rem]'
                  } ${active ? 'font-semibold text-ink' : 'text-ink-soft hover:text-ink'}`}
                >
                  <span
                    className={`relative grid place-items-center rounded-full px-3 py-0.5 transition-colors duration-150 ${
                      active ? 'bg-selected text-ink' : ''
                    }`}
                  >
                    {item.icon}
                    {item.badge ? (
                      <UnreadCount unread={item.badge} className="absolute -top-1 end-0.5" />
                    ) : null}
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
