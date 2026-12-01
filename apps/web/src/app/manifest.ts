import { getBrand } from '@workspace/brand';
import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  const brand = getBrand();
  return {
    name: brand.name,
    short_name: brand.name,
    description: brand.description,
    lang: 'ar',
    dir: 'rtl',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: brand.colors.light.paper,
    theme_color: brand.colors.light.paper,
    icons: [
      { src: brand.assets.icon192, sizes: '192x192', type: 'image/png' },
      { src: brand.assets.icon512, sizes: '512x512', type: 'image/png' },
      { src: brand.assets.iconMaskable, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
