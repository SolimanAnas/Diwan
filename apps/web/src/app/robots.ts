import type { MetadataRoute } from 'next';
import { publicUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Sign-in links and library searches come in endless variations, each rendered on request.
      // The question mark matters: /library and the topic pages below it stay open.
      disallow: ['/api/', '/sign-in', '/library?'],
    },
    sitemap: publicUrl('/sitemap.xml'),
  };
}
