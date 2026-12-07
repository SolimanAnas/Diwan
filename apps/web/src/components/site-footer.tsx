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
      <div className="mx-auto max-w-5xl space-y-1.5 px-4 py-3 text-xs text-ink-soft sm:px-6 sm:py-4 sm:text-sm">
        <nav aria-label="روابط الموقع" className="flex flex-wrap gap-x-4 gap-y-1">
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
            حقوق النشر
          </Link>
          <a href={`mailto:${SUPPORT_EMAIL}`} className={linkClass}>
            تواصل معنا
          </a>
          <InstallApp variant="inline" />
        </nav>
        <p>© {new Date().getFullYear()} ديوان</p>
      </div>
    </footer>
  );
}
