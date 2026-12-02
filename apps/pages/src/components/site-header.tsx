'use client';

import Link from 'next/link';
import { BrandMark } from './brand-mark';
import { HeaderNav, MobileTabBar } from './site-nav';
import { buttonClass } from './button';
import { useLocalState } from '@/lib/client/store';

export function SiteHeader({ name }: { name: string }) {
  const { profile } = useLocalState();
  const account = profile
    ? { href: '/settings/', label: 'ملفّي' }
    : { href: '/sign-in/', label: 'الدخول' };

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line/80 bg-paper/80 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-5 sm:gap-6">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2.5 rounded-md text-ink transition-opacity duration-150 hover:opacity-85"
              aria-label={`${name} — الصفحة الرئيسية`}
            >
              <BrandMark className="size-7" />
              <span className="font-verse text-2xl font-bold leading-none">{name}</span>
            </Link>
            <nav aria-label="الأقسام">
              <HeaderNav />
            </nav>
          </div>
          <nav aria-label="الحساب" className="flex shrink-0 items-center gap-2">
            {profile ? (
              <Link
                href={`/u/?handle=${profile.handle}`}
                className={buttonClass('secondary', 'min-h-11 px-4 text-sm')}
              >
                {profile.displayName}
              </Link>
            ) : (
              <Link href="/sign-in/" className={buttonClass('secondary', 'min-h-11 px-4 text-sm')}>
                الدخول
              </Link>
            )}
          </nav>
        </div>
      </header>
      <MobileTabBar account={account} />
    </>
  );
}
