import { getBrand } from '@workspace/brand';
import type { Metadata } from 'next';
import { SITE_ORIGIN } from './site-info';

const brand = getBrand();

export function publicUrl(path: string) {
  return new URL(path, SITE_ORIGIN).href;
}

/** Only call this for public content. A canonical on the root layout would leak to every page. */
export function publicMetadata({
  path,
  title,
  description,
  type = 'website',
}: {
  path: string;
  title: string;
  description: string;
  type?: 'website' | 'article';
}): Metadata {
  const url = publicUrl(path);
  const fullTitle =
    path === '/'
      ? `${brand.name} | ${title}`
      : title.includes(brand.name)
        ? title
        : `${title} – ${brand.name}`;
  // Nested metadata replaces the layout's Open Graph object, including its image.
  const images = [
    {
      url: publicUrl('/opengraph-image.jpg'),
      width: 1200,
      height: 630,
      alt: `${brand.name} | الشعر العربي بين يديك`,
      type: 'image/jpeg',
    },
  ];
  return {
    title: { absolute: fullTitle },
    description,
    alternates: { canonical: url },
    openGraph: {
      type,
      url,
      title: fullTitle,
      description,
      siteName: brand.name,
      locale: 'ar_AR',
      images,
    },
    twitter: { images, card: 'summary_large_image', title: fullTitle, description },
  };
}
