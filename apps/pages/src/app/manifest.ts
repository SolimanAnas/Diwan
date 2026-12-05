import { getBrand } from '@workspace/brand';
import type { MetadataRoute } from 'next';
import { withBase } from '@/lib/paths';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  const brand = getBrand();
  return {
    id: withBase('/'),
    name: brand.name,
    short_name: brand.name,
    description: `${brand.description} تُقرأ المكتبة دون اتصال.`,
    lang: 'ar',
    dir: 'rtl',
    start_url: withBase('/'),
    scope: withBase('/'),
    display: 'standalone',
    orientation: 'portrait',
    categories: ['books', 'education'],
    prefer_related_applications: false,
    background_color: brand.colors.light.paper,
    theme_color: brand.colors.light.paper,
    icons: [
      { src: withBase(brand.assets.icon192), sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: withBase(brand.assets.icon512), sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: withBase(brand.assets.iconMaskable),
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'المجلس',
        url: withBase('/feed/'),
        icons: [
          {
            src: withBase('/brand/diwan-majlis.png'),
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
        ],
      },
      {
        name: 'السجال',
        url: withBase('/duels/'),
        icons: [
          {
            src: withBase('/brand/diwan-sijal.png'),
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
        ],
      },
      {
        name: 'المكتبة',
        url: withBase('/library/'),
        icons: [
          {
            src: withBase('/brand/diwan-library.png'),
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
        ],
      },
    ],
  };
}
