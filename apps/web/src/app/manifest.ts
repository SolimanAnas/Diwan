import { getBrand } from '@workspace/brand';
import type { MetadataRoute } from 'next';
import { ANDROID_PACKAGE, GOOGLE_PLAY_URL, SITE_ORIGIN } from '@/lib/site-info';

export default function manifest(): MetadataRoute.Manifest {
  const brand = getBrand();
  return {
    id: '/',
    name: brand.name,
    short_name: brand.name,
    description: brand.description,
    lang: 'ar',
    dir: 'rtl',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    categories: ['books', 'education', 'social'],
    related_applications: [
      { platform: 'play', id: ANDROID_PACKAGE, url: GOOGLE_PLAY_URL },
      { platform: 'webapp', url: `${SITE_ORIGIN}/manifest.webmanifest`, id: `${SITE_ORIGIN}/` },
    ],
    prefer_related_applications: false,
    background_color: brand.themes.warm.paper,
    theme_color: brand.themes.warm.paper,
    icons: [
      { src: brand.assets.icon192, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: brand.assets.icon512, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: brand.assets.iconMaskable, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    screenshots: [
      {
        src: '/brand/store/shot-daily.png',
        sizes: '780x1688',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'الورد اليومي: بيت موثّق كل يوم',
      },
      {
        src: '/brand/store/shot-library.png',
        sizes: '780x1688',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'المكتبة: قصائد وشعراء',
      },
      {
        src: '/brand/store/shot-poem.png',
        sizes: '780x1688',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'قارئ القصيدة',
      },
      {
        src: '/brand/store/shot-majlis.png',
        sizes: '780x1688',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'المجلس: أبيات وخواطر القرّاء',
      },
      {
        src: '/brand/store/shot-duels.png',
        sizes: '780x1688',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'السجال: مستواك ونقاطك',
      },
      {
        src: '/brand/store/shot-profile.png',
        sizes: '780x1688',
        type: 'image/png',
        form_factor: 'narrow',
        label: 'ملفي: منشوراتك وتسجيلاتك',
      },
    ],
    shortcuts: [
      {
        name: 'المجلس',
        url: '/feed',
        icons: [
          { src: '/brand/diwan-majlis.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      },
      {
        name: 'السجال',
        url: '/duels',
        icons: [
          { src: '/brand/diwan-sijal.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      },
      {
        name: 'المكتبة',
        url: '/library',
        icons: [
          { src: '/brand/diwan-library.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      },
    ],
  };
}
