'use client';

import { getBrand } from '@workspace/brand';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { useViewer } from '@/lib/use-viewer';
import { AccountMenu } from './account-menu';
import { HeaderNav, MobileTabBar } from './site-nav';
import { buttonClass } from './ui/button';
import { UiIcon } from './ui-icon';
import { formatInteger } from '@/lib/format';

function AccountSkeleton() {
  return (
    <span
      aria-hidden="true"
      className="block h-9 w-24 animate-pulse rounded-full border border-line bg-surface/70"
    />
  );
}

function NotificationBell({ unread }: { unread: number }) {
  const label = unread > 0 ? `الإشعارات: ${formatInteger(unread)} جديدة` : 'الإشعارات';
  return (
    <Link
      href="/notifications"
      aria-label={label}
      title={label}
      data-testid="notification-bell"
      className="relative grid size-9 place-items-center rounded-full transition-colors hover:bg-surface"
    >
      <UiIcon name={unread > 0 ? 'bell-dot' : 'bell'} />
      {unread > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -end-0.5 grid min-w-4.5 place-items-center rounded-full bg-accent px-1 text-[0.7rem] font-bold leading-[1.15rem] text-paper"
        >
          {unread > 9 ? '+٩' : formatInteger(unread)}
        </span>
      ) : null}
    </Link>
  );
}

export function SiteHeader() {
  const brand = getBrand();
  const { status, signedIn, viewer } = useViewer();
  const loading = status === 'loading';
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const header = headerRef.current;
      if (!header) return;
      const y = window.scrollY;
      const goingDown = y > last + 6;
      const goingUp = y < last - 6;
      if (goingDown && y > 120 && !header.contains(document.activeElement)) {
        header.dataset.hidden = 'true';
      } else if (goingUp || y <= 120) {
        header.dataset.hidden = 'false';
      }
      if (goingDown || goingUp) last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const account = viewer?.profile
    ? { href: `/u/${viewer.profile.handle}`, label: 'ملفّي' }
    : viewer
      ? { href: '/onboarding', label: 'ملفّي' }
      : // Guests too: settings carries appearance and the way in to an account.
        { href: '/settings', label: 'الحساب' };

  return (
    <>
      <header
        ref={headerRef}
        className="site-header sticky top-0 z-20 border-b border-line/80 bg-paper/80 backdrop-blur-xl backdrop-saturate-150"
      >
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-5 sm:gap-6">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2.5 rounded-md text-ink transition-opacity duration-150 hover:opacity-85"
              aria-label={`${brand.name} — الصفحة الرئيسية`}
            >
              <Image
                src="/brand/icon-192.png"
                alt=""
                width={192}
                height={192}
                priority
                className="size-9 rounded-[0.6rem]"
              />
              <span className="font-brand text-2xl font-extrabold leading-none">{brand.name}</span>
            </Link>
            <nav aria-label="الأقسام">
              <HeaderNav />
            </nav>
          </div>

          <nav aria-label="الحساب" className="flex shrink-0 items-center gap-2">
            {loading ? (
              <AccountSkeleton />
            ) : viewer?.profile ? (
              <>
                <NotificationBell unread={viewer.unreadNotifications} />
                <AccountMenu
                  displayName={viewer.profile.displayName}
                  handle={viewer.profile.handle}
                  avatarUrl={viewer.profile.avatarUrl}
                  canModerate={viewer.user.role !== 'user'}
                />
              </>
            ) : viewer ? (
              <Link href="/onboarding" className={buttonClass('secondary', 'min-h-9 px-3 text-sm')}>
                أكمل ملفك
              </Link>
            ) : signedIn ? (
              <Link href="/settings" className={buttonClass('secondary', 'min-h-9 px-3 text-sm')}>
                الحساب
              </Link>
            ) : (
              <>
                <Link
                  href="/settings"
                  aria-label="الإعدادات والمظهر"
                  title="الإعدادات والمظهر"
                  className={buttonClass('quiet', 'min-h-9 px-2.5 text-sm')}
                >
                  الإعدادات
                </Link>
                <Link href="/sign-in" className={buttonClass('secondary', 'min-h-9 px-3 text-sm')}>
                  الدخول
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <MobileTabBar account={account} accountPending={loading} />
    </>
  );
}
