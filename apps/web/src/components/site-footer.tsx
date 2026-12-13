'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SUPPORT_EMAIL } from '@/lib/site-info';
import { InstallApp } from './install-app';

const linkClass = 'underline-offset-4 hover:text-ink hover:underline';

/**
 * One compact footer for the whole site: the pages a visitor or a reviewer looks
 * for (about, method, privacy, terms, rights, contact) and the copyright line.
 * On phones the bottom tab bar is the navigation.
 * Sign-in stays focused on its one task and shows no footer at all.
 */
export function SiteFooter() {
  const pathname = usePathname();
  if (pathname === '/sign-in') return null;

  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-xs text-ink-soft sm:px-6 sm:text-sm">
        <nav aria-label="روابط الموقع" className="flex flex-wrap gap-x-3.5 gap-y-1">
          <Link href="/about" className={linkClass}>
            عن ديوان
          </Link>
          <Link href="/about/trust" className={linkClass}>
            منهج التوثيق
          </Link>
          <Link href="/privacy" className={linkClass}>
            الخصوصية
          </Link>
          <Link href="/terms" className={linkClass}>
            الشروط
          </Link>
          <Link href="/about/takedown" className={linkClass}>
            الحقوق
          </Link>
          <a href={`mailto:${SUPPORT_EMAIL}`} className={linkClass}>
            تواصل
          </a>
          <Link href="/app" className={linkClass}>
            تطبيق ديوان
          </Link>
          {pathname !== '/app' ? <InstallApp variant="inline" /> : null}
        </nav>
        <p>© {new Date().getFullYear()}</p>
      </div>
    </footer>
  );
}
