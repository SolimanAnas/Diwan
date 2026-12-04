import '@fontsource/amiri/400.css';
import '@fontsource/amiri/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import './globals.css';
import { brandCssVariables, getBrand } from '@workspace/brand';
import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import Script from 'next/script';
import type { ReactNode } from 'react';
import { InstallApp } from '@/components/install-app';
import { Providers } from '@/components/providers';
import { ServiceWorker } from '@/components/service-worker';
import { SiteHeader } from '@/components/site-header';
import { themeScript } from '@/components/theme-script';

const brand = getBrand();

export const metadata: Metadata = {
  title: { default: brand.name, template: `%s – ${brand.name}` },
  description: brand.description,
  applicationName: brand.name,
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: brand.assets.icon192, type: 'image/png', sizes: '192x192' },
    ],
    apple: brand.assets.appleTouchIcon,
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
    // The theme script sets data-theme before hydration; React must not complain about it.
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <Script id="theme-preferences" strategy="beforeInteractive">
          {themeScript}
        </Script>
        <style dangerouslySetInnerHTML={{ __html: brandCssVariables(brand) }} />
      </head>
      <body className="min-h-dvh" suppressHydrationWarning>
        <Providers>
          <ServiceWorker />
          <a
            href="#content"
            className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-ink"
          >
            تخطَّ إلى المحتوى
          </a>
          <div className="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] sm:pb-0">
            <SiteHeader />
            <main id="content" className="flex-1">
              {children}
            </main>
            <footer className="border-t border-line">
              <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-6 text-sm text-ink-soft sm:px-6">
                <p>{brand.name}</p>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  <Link
                    href="/library"
                    className="underline-offset-4 hover:text-ink hover:underline"
                  >
                    المكتبة
                  </Link>
                  <Link
                    href="/about/trust"
                    className="underline-offset-4 hover:text-ink hover:underline"
                  >
                    كيف نوثّق الشعر
                  </Link>
                  <InstallApp variant="inline" />
                  <Link
                    href="/about/takedown"
                    className="underline-offset-4 hover:text-ink hover:underline"
                  >
                    طلب إزالة نص محمي
                  </Link>
                </div>
              </div>
            </footer>
          </div>
        </Providers>
      </body>
    </html>
  );
}
