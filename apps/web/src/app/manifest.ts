import { getBrand } from '@workspace/brand';
import type { MetadataRoute } from 'next';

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
    prefer_related_applications: false,
    background_color: brand.colors.light.paper,
    theme_color: brand.colors.light.paper,
    icons: [
      { src: brand.assets.icon192, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: brand.assets.icon512, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: brand.assets.iconMaskable, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'المجلس', url: '/feed' },
      { name: 'السجال', url: '/duels' },
      { name: 'المكتبة', url: '/library' },
    ],
  };
}
