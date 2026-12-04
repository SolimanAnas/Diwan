import { getBrand } from '@workspace/brand';
import Image from 'next/image';
import Link from 'next/link';
import { getViewer } from '@/lib/viewer';
import { AccountMenu } from './account-menu';
import { HeaderNav, MobileTabBar } from './site-nav';
import { buttonClass } from './ui/button';

export async function SiteHeader() {
  const brand = getBrand();
  const viewer = await getViewer();
  const account = viewer?.profile
    ? { href: `/u/${viewer.profile.handle}`, label: 'ملفّي' }
    : viewer
      ? { href: '/onboarding', label: 'ملفّي' }
      : { href: '/sign-in', label: 'الدخول' };

  return (
    <>
      <header className="site-header sticky top-0 z-20 border-b border-line/80 bg-paper/80 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6">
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
            {viewer?.profile ? (
              <AccountMenu
                displayName={viewer.profile.displayName}
                handle={viewer.profile.handle}
                canModerate={viewer.user.role !== 'user'}
              />
            ) : viewer ? (
              <Link
                href="/onboarding"
                className={buttonClass('secondary', 'min-h-11 px-4 text-sm')}
              >
                أكمل ملفك
              </Link>
            ) : (
              <Link href="/sign-in" className={buttonClass('secondary', 'min-h-11 px-4 text-sm')}>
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
