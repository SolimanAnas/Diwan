'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  isActive: (path: string) => boolean;
  isAccount?: boolean;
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

const LIBRARY_PATHS = ['/library', '/poets', '/poems', '/verses'];

function items(account: { href: string; label: string }): NavItem[] {
  return [
    {
      href: '/',
      label: 'الرئيسية',
      isActive: (path) => path === '/',
      icon: (
        <svg {...iconProps}>
          <path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-5h-6v5H5a1 1 0 0 1-1-1z" />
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
          <path d="M4 6.5h11M4 11h16M4 15.5h9" />
          <path d="M17 15.5l2 2 3-3.5" />
        </svg>
      ),
    },
    {
      href: '/duels',
      label: 'السجال',
      isActive: (path) => path.startsWith('/duels'),
      icon: (
        <svg {...iconProps}>
          <path d="M8 18a4 4 0 0 1-4-4V7l4-2 4 2v7a4 4 0 0 1-4 4z" />
          <path d="M16 19a4 4 0 0 0 4-4V8l-4-2-1.5.75" />
          <path d="M8 9.5v4" />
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
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5 20c1.2-3.6 3.8-5.5 7-5.5s5.8 1.9 7 5.5" />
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
export function MobileTabBar({
  account,
  accountPending = false,
}: {
  account: { href: string; label: string };
  accountPending?: boolean;
}) {
  const path = usePathname();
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
        <ul className="grid grid-cols-5">
          {items(account).map((item) => {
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
                  className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 text-[0.8125rem] transition-all duration-150 motion-safe:active:scale-95 ${
                    active ? 'font-semibold text-ink' : 'text-ink-soft hover:text-ink'
                  }`}
                >
                  <span
                    className={`grid place-items-center rounded-full px-3 py-0.5 transition-colors duration-150 ${
                      active ? 'bg-selected text-ink' : ''
                    }`}
                  >
                    {item.icon}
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
