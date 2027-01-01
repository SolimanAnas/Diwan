import { createDatabase, type DatabaseHandle, schema } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything, seedAll } from '@workspace/db/seed';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Library from './library';
import { WITHDRAWN_TAG } from './library-tags';

const baseUrl = process.env.TEST_DATABASE_URL;

const spies = vi.hoisted(() => ({
  getDb: vi.fn(),
  entries: new Map<string, { body: string; tags: string[] }>(),
}));

vi.mock('./db', () => ({ getDb: spies.getDb }));
// The data cache as Next.js documents it: results are stored as JSON, a loader that throws is not.
vi.mock('next/cache', () => ({
  unstable_cache:
    (load: () => Promise<unknown>, keys: string[], options: { tags?: string[] } = {}) =>
    async () => {
      const key = JSON.stringify(keys);
      const hit = spies.entries.get(key);
      if (hit) return JSON.parse(hit.body) as unknown;
      const value = await load();
      spies.entries.set(key, { body: JSON.stringify(value), tags: options.tags ?? [] });
      return value;
    },
}));

function expire(tag: string) {
  for (const [key, entry] of spies.entries) if (entry.tags.includes(tag)) spies.entries.delete(key);
}

describe.skipIf(!baseUrl)('the published library and the database (integration)', () => {
  const slug = 'mutanabbi-ala-qadr';
  let handle: DatabaseHandle;
  let library: typeof Library;

  const setPublished = (isPublished: boolean) =>
    handle.db.update(schema.poems).set({ isPublished }).where(eq(schema.poems.slug, slug));

  beforeAll(async () => {
    handle = createDatabase(baseUrl!, { max: 4 });
    await dropEverything(handle.db);
    await runMigrations(baseUrl!);
    await seedAll(handle.db);
  }, 180_000);

  afterAll(async () => {
    vi.unstubAllEnvs();
    await handle?.close();
  });

  // A new server each time: nothing in memory. Only production uses the data cache.
  const startServer = async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');
    library = await import('./library');
  };

  beforeEach(async () => {
    spies.entries.clear();
    spies.getDb.mockReset().mockImplementation(() => handle.db);
    await startServer();
  });

  const visit = async () => {
    const poem = (await library.getPoemPage(slug))!;
    await library.getVersePage(poem.verses[0]!.id);
    await library.getPoetPage(poem.poet!.slug);
    await library.getRecordingCount(slug);
    await library.listPoets();
    await library.getLibraryFacets();
    const { parseLibraryQuery } = await import('./library-params');
    const found = await library.searchVerses(parseLibraryQuery({ q: 'قفا نبك' }));
    expect(found.total).toBeGreaterThan(0);
    return poem;
  };

  it('reads the database for the first visit only, whichever server answers', async () => {
    await visit();
    expect(spies.getDb).toHaveBeenCalled();
    spies.getDb.mockClear();
    await startServer();
    await visit();
    expect(spies.getDb).not.toHaveBeenCalled();
  });

  it('opens every page on a cold server with a confirmed shared snapshot during an outage', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await library.getPublishedSlugs();
    await startServer();
    spies.getDb.mockClear().mockImplementation(() => {
      throw new Error('quota exceeded');
    });
    await visit();
    // Publication is confirmed; only the optional engagement read attempts the database.
    expect(spies.getDb).toHaveBeenCalledTimes(1);
    expect(await library.getRecordingCount(slug)).toBeNull();
    expect(spies.entries.size).toBe(1);
    error.mockRestore();
  });

  it('hides a poem unpublished in the database after a refresh, and shows it again', async () => {
    const poem = await visit();
    const verseId = poem.verses[0]!.id;
    try {
      await setPublished(false);
      expect(await library.getPoemPage(slug)).not.toBeNull();
      expire(WITHDRAWN_TAG);
      expect(await library.getPoemPage(slug)).toBeNull();
      expect(await library.getVersePage(verseId)).toBeNull();
      expect((await library.getPublishedSlugs()).poems).not.toContain(slug);
    } finally {
      await setPublished(true);
    }
    expire(WITHDRAWN_TAG);
    expect(await library.getPoemPage(slug)).not.toBeNull();
  });

  it('counts what readers save, by the ids the database holds', async () => {
    const poem = await visit();
    const scoreOf = async () =>
      (await library.getPoetPage('al-mutanabbi'))!.poems.find((entry) => entry.slug === slug)!
        .popularityScore;
    const before = await scoreOf();
    await handle.db
      .insert(schema.users)
      .values({ id: 'library-reader', name: 'قارئ', email: 'library-reader@example.com' });
    await handle.db
      .insert(schema.savedItems)
      .values({ userId: 'library-reader', verseId: poem.verses[0]!.id });
    spies.entries.clear();
    expect(await scoreOf()).toBe(before + 1000);
  });
});
