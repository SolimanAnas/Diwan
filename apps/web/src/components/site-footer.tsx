'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { InstallApp } from './install-app';

const linkClass = 'underline-offset-4 hover:text-ink hover:underline';

/**
 * One compact footer for the whole site: the attribution promise in a line, then
 * only what the nav does not reach (how texts are verified, installing, takedown).
 * On phones the bottom tab bar is the navigation.
 * Sign-in stays focused on its one task and shows no footer at all.
 */
export function SiteFooter() {
  const pathname = usePathname();
  if (pathname === '/sign-in') return null;

  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-4 py-4 text-sm text-ink-soft sm:px-6 sm:py-5">
        <p className="text-pretty">
          كل بيت منسوب إلى قائله ومرجعه، وما لم نتحقق منه نقول ذلك صراحة.
        </p>
        <div className="flex flex-wrap gap-x-5 gap-y-1.5">
          <Link href="/library" className={`hidden sm:inline ${linkClass}`}>
            المكتبة
          </Link>
          <Link href="/about/trust" className={linkClass}>
            كيف نوثّق الشعر
          </Link>
          <InstallApp variant="inline" />
          <Link href="/about/takedown" className={linkClass}>
            طلب إزالة نص محمي
          </Link>
        </div>
      </div>
    </footer>
  );
}
