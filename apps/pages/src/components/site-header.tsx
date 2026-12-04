'use client';

import Image from 'next/image';
import { withBase } from '@/lib/paths';
import Link from 'next/link';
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
      <header className="site-header sticky top-0 z-20 border-b border-line/80 bg-paper/80 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-5 sm:gap-6">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2.5 rounded-md text-ink transition-opacity duration-150 hover:opacity-85"
              aria-label={`${name} — الصفحة الرئيسية`}
            >
              <Image
                src={withBase('/brand/icon-192.png')}
                alt=""
                width={192}
                height={192}
                priority
                className="size-9 rounded-[0.6rem]"
              />
              <span className="font-brand text-2xl font-extrabold leading-none">{name}</span>
            </Link>
            <nav aria-label="الأقسام">
              <HeaderNav />
            </nav>
          </div>
          <nav aria-label="الحساب" className="flex shrink-0 items-center gap-2">
            {profile ? (
              <Link
                href={`/u/?handle=${profile.handle}`}
                className={buttonClass(
                  'secondary',
                  'size-11 shrink-0 rounded-full p-0 text-sm sm:h-auto sm:w-auto sm:rounded-(--radius-control) sm:px-4',
                )}
              >
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-rubric/12 font-verse text-lg font-bold text-rubric sm:hidden"
                >
                  {[...profile.displayName][0]}
                </span>
                <span className="sr-only sm:not-sr-only">{profile.displayName}</span>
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
