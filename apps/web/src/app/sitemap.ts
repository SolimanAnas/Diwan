import { schema } from '@workspace/db';
import { asc, eq } from 'drizzle-orm';
import type { MetadataRoute } from 'next';
import { unstable_cache } from 'next/cache';
import { connection } from 'next/server';
import { MATUN } from '@/content/matun';
import { poetryTopics, topicPath } from '@/content/poetry-topics';
import { getDb } from '@/lib/db';
import { visiblePoem } from '@/lib/library';
import { publicUrl } from '@/lib/seo';

const { poems, poets } = schema;

// One small query for the whole published collection. Avoid a database read per crawler.
const publishedPaths = unstable_cache(
  async () => {
    const rows = await getDb()
      .select({ poem: poems.slug, poet: poets.slug })
      .from(poems)
      .leftJoin(poets, eq(poets.id, poems.poetId))
      .where(visiblePoem)
      .orderBy(asc(poems.slug));

    const paths = new Set<string>();
    for (const { poem, poet } of rows) {
      paths.add(`/poems/${poem}`);
      if (poet) paths.add(`/poets/${poet}`);
    }
    return [...paths];
  },
  ['published-library-paths'],
  { revalidate: 3600 },
);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Build and CI can run before the database has been migrated.
  await connection();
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
    ...(await publishedPaths()),
  ];
  return paths.map((path) => ({ url: publicUrl(path) }));
}
