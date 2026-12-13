import type { MetadataRoute } from 'next';
import { publicUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: publicUrl('/sitemap.xml'),
  };
}
