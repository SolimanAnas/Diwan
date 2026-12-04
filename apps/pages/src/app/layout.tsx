import '@fontsource/amiri/400.css';
import '@fontsource/amiri/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/tajawal/800.css';
import './globals.css';
import { brandCssVariables, getBrand } from '@workspace/brand';
import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { InstallApp } from '@/components/install-app';
import { SiteHeader } from '@/components/site-header';
import { themeScript } from '@/components/theme-script';
import { ServiceWorker } from '@/components/service-worker';
import { FULL_APP_URL, withBase } from '@/lib/paths';

const brand = getBrand();

export const metadata: Metadata = {
  title: { default: brand.name, template: `%s – ${brand.name}` },
  description: `${brand.description} نسخة تعمل دون خادم ودون اتصال.`,
  applicationName: brand.name,
  icons: {
    icon: [
      { url: withBase('/favicon.ico'), sizes: 'any' },
      { url: withBase(brand.assets.icon192), type: 'image/png', sizes: '192x192' },
    ],
    apple: withBase(brand.assets.appleTouchIcon),
  },
  appleWebApp: { capable: true, title: brand.name, statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: brand.colors.light.paper },
    { media: '(prefers-color-scheme: dark)', color: brand.colors.dark.paper },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <style dangerouslySetInnerHTML={{ __html: brandCssVariables(brand) }} />
      </head>
      <body className="min-h-dvh" suppressHydrationWarning>
        <ServiceWorker />
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-ink"
        >
          تخطَّ إلى المحتوى
        </a>
        <div className="flex min-h-dvh flex-col pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:pb-0">
          <SiteHeader name={brand.name} />
          <main id="content" className="flex-1">
            {children}
          </main>
          <footer className="border-t border-line">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-6 text-sm text-ink-soft sm:px-6">
              <p>{brand.name}: النسخة المحلية</p>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <InstallApp variant="inline" />
                <Link href="/about/" className="underline-offset-4 hover:text-ink hover:underline">
                  كيف نوثّق الشعر
                </Link>
                {FULL_APP_URL ? (
                  <a
                    href={FULL_APP_URL}
                    className="underline-offset-4 hover:text-ink hover:underline"
                  >
                    التطبيق الكامل
                  </a>
                ) : null}
              </div>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
