import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { MATUN } from '@/content/matun';
import { poetryTopics, topicPath } from '@/content/poetry-topics';
import { getPublishedSlugs } from '@/lib/library-cache';
import { publicUrl } from '@/lib/seo';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Build and CI can run before the database has been migrated.
  await connection();
  const { poems, poets } = await getPublishedSlugs();
  const paths = [
    '/',
    '/library',
    '/poets',
    '/matun',
    '/daily',
    '/duels',
    '/duel-helper',
    '/feed',
    '/app',
    '/about',
    '/about/trust',
    ...poetryTopics.map(({ slug }) => topicPath(slug)),
    ...MATUN.map(({ slug }) => `/matun/${slug}`),
    ...poems.map((slug) => `/poems/${slug}`),
    ...poets.map((slug) => `/poets/${slug}`),
  ];
  return paths.map((path) => ({ url: publicUrl(path) }));
}
