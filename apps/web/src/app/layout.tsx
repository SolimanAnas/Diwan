import '@fontsource/amiri/400.css';
import '@fontsource/amiri/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/800.css';
import './globals.css';
import { brandThemeCss, getBrand } from '@workspace/brand';
import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import { ServiceWorker } from '@/components/service-worker';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { themeScript } from '@/components/theme-script';
import { SITE_ORIGIN } from '@/lib/site-info';

const brand = getBrand();

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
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
    // Warm is the default; the theme script updates this when another theme is chosen.
    { color: brand.themes.warm.paper },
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
        <style dangerouslySetInnerHTML={{ __html: brandThemeCss(brand) }} />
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
          <div className="flex min-h-dvh flex-col pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:pb-0">
            <SiteHeader />
            <main id="content" className="flex-1">
              {children}
            </main>
            <SiteFooter />
          </div>
        </Providers>
      </body>
    </html>
  );
}
