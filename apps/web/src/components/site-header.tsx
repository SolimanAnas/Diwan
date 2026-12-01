import { getBrand } from '@workspace/brand';
import Link from 'next/link';
import { getViewer } from '@/lib/viewer';
import { AccountMenu } from './account-menu';
import { BrandMark } from './brand-mark';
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
      <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2.5 rounded-md text-ink"
              aria-label={`${brand.name} — الصفحة الرئيسية`}
            >
              <BrandMark className="size-7" />
              <span className="font-verse text-2xl font-bold leading-none">{brand.name}</span>
            </Link>
            <nav aria-label="الأقسام">
              <HeaderNav />
            </nav>
          </div>

          <nav aria-label="الحساب" className="flex items-center gap-2">
            {viewer?.profile ? (
              <AccountMenu
                displayName={viewer.profile.displayName}
                handle={viewer.profile.handle}
                canModerate={viewer.user.role !== 'user'}
              />
            ) : viewer ? (
              <Link
                href="/onboarding"
                className={buttonClass('secondary', 'min-h-10 px-4 text-sm')}
              >
                أكمل ملفك
              </Link>
            ) : (
              <Link href="/sign-in" className={buttonClass('secondary', 'min-h-10 px-4 text-sm')}>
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
