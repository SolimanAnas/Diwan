import { createDatabase, type DatabaseHandle, schema } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything, seedAll } from '@workspace/db/seed';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Library from './library';
import type * as LibraryCache from './library-cache';

const baseUrl = process.env.TEST_DATABASE_URL;

const spies = vi.hoisted(() => ({
  getDb: vi.fn(),
  entries: new Map<string, { body: string; tags: string[] }>(),
}));

vi.mock('./db', () => ({ getDb: spies.getDb }));
// The data cache as Next.js documents it: results are stored as JSON, a loader that throws is not.
vi.mock('next/cache', () => ({
  unstable_cache:
    (
      load: (...args: unknown[]) => Promise<unknown>,
      keys: string[],
      options: { tags?: string[] } = {},
    ) =>
    async (...args: unknown[]) => {
      const key = JSON.stringify([keys, args]);
      const hit = spies.entries.get(key);
      if (hit) return JSON.parse(hit.body) as unknown;
      const value = await load(...args);
      spies.entries.set(key, {
        body: JSON.stringify(value),
        tags: options.tags ?? [],
      });
      return value;
    },
}));

function refreshLibrary() {
  for (const [key, entry] of spies.entries) {
    if (entry.tags.includes('library')) spies.entries.delete(key);
  }
}

describe.skipIf(!baseUrl)('cached library (integration)', () => {
  const slug = 'mutanabbi-ala-qadr';
  let handle: DatabaseHandle;
  let live: typeof Library;
  let cached: typeof LibraryCache;

  const editPoem = (values: Partial<typeof schema.poems.$inferInsert>) =>
    handle.db.update(schema.poems).set(values).where(eq(schema.poems.slug, slug));

  beforeAll(async () => {
    handle = createDatabase(baseUrl!, { max: 4 });
    await dropEverything(handle.db);
    await runMigrations(baseUrl!);
    await seedAll(handle.db);
    // Only production caches; the module decides when it loads.
    vi.stubEnv('NODE_ENV', 'production');
    live = await import('./library');
    cached = await import('./library-cache');
  }, 180_000);

  afterAll(async () => {
    vi.unstubAllEnvs();
    await handle?.close();
  });

  beforeEach(() => {
    spies.entries.clear();
    spies.getDb.mockReset().mockImplementation(() => handle.db);
  });

  it('serves the same poem, poet and verse pages as the database', async () => {
    const poem = await live.getPoemPage(slug);
    expect(poem).not.toBeNull();
    const poetSlug = poem!.poet!.slug;
    // Twice: the first answer comes from the loader, the second from the stored copy.
    for (let visit = 0; visit < 2; visit += 1) {
      expect(await cached.getCachedPoem(slug)).toEqual(poem);
      expect(await cached.getCachedPoet(poetSlug)).toEqual(await live.getPoetPage(poetSlug));
      for (const verse of [poem!.verses[0]!, poem!.verses[1]!, poem!.verses.at(-1)!]) {
        expect(await cached.getCachedVerse(verse.id)).toEqual(await live.getVersePage(verse.id));
      }
    }
  });

  it('asks the database nothing on later visits', async () => {
    const poem = await cached.getCachedPoem(slug);
    const verseId = poem!.verses[0]!.id;
    const visit = async () => {
      await cached.getCachedPoem(slug);
      await cached.getCachedVerse(verseId);
      await cached.getCachedPoet(poem!.poet!.slug);
      await cached.cachedPoetProfile(poem!.poet!.slug);
      await cached.cachedPoets();
      await cached.cachedPoetBios();
      await cached.cachedLibraryStats();
      await cached.cachedLibraryFacets();
      await cached.getPublishedSlugs();
      await cached.getRecordingCount(slug);
    };
    await visit();
    spies.getDb.mockClear();
    await visit();
    // An unknown poem or poet is answered from the list of what is published.
    expect(await cached.getCachedPoem('no-such-poem')).toBeNull();
    expect(await cached.getCachedPoet('no-such-poet')).toBeNull();
    expect(spies.getDb).not.toHaveBeenCalled();
  });

  it('gives the home page a published hero verse other than the one on screen', async () => {
    const first = await cached.getHeroVerse();
    expect(first?.ajuz).toBeTruthy();
    expect(first?.provenance.verificationStatus).toBe('verified');
    expect((await cached.getHeroVerse(first!.id))?.id).not.toBe(first!.id);
  });

  it('shows an edit after a refresh, on the poem and on its verses', async () => {
    const before = await cached.getCachedPoem(slug);
    const verseId = before!.verses[0]!.id;
    try {
      await editPoem({ titleAr: 'عنوان مصحح' });
      expect((await cached.getCachedPoem(slug))?.titleAr).toBe(before!.titleAr);
      refreshLibrary();
      expect((await cached.getCachedPoem(slug))?.titleAr).toBe('عنوان مصحح');
      expect((await cached.getCachedVerse(verseId))?.poem.titleAr).toBe('عنوان مصحح');
    } finally {
      await editPoem({ titleAr: before!.titleAr });
    }
  });

  it('withdraws an unpublished poem and its verses after a refresh', async () => {
    const poem = await cached.getCachedPoem(slug);
    const verseId = poem!.verses[0]!.id;
    expect(await cached.getCachedVerse(verseId)).not.toBeNull();
    try {
      await editPoem({ isPublished: false });
      refreshLibrary();
      expect(await cached.getCachedPoem(slug)).toBeNull();
      expect(await cached.getCachedVerse(verseId)).toBeNull();
      expect((await cached.getPublishedSlugs()).poems).not.toContain(slug);
    } finally {
      await editPoem({ isPublished: true });
    }
  });

  it('keeps every other entry when a refresh finds nothing changed', async () => {
    await cached.getCachedPoem(slug);
    refreshLibrary();
    await cached.getPublishedSlugs();
    spies.getDb.mockClear();
    expect(await cached.getCachedPoem(slug)).not.toBeNull();
    expect(spies.getDb).not.toHaveBeenCalled();
  });

  it('serves cached pages through an outage and never stores a failure', async () => {
    const other = 'mutanabbi-idha-ghamarta';
    await cached.getCachedPoem(slug);
    spies.getDb.mockImplementation(() => {
      throw new Error('quota exceeded');
    });
    expect(await cached.getCachedPoem(slug)).not.toBeNull();
    await expect(cached.getCachedPoem(other)).rejects.toThrow('quota exceeded');
    await expect(cached.cachedPoetBios()).rejects.toThrow('quota exceeded');

    spies.getDb.mockImplementation(() => handle.db);
    expect(await cached.getCachedPoem(other)).not.toBeNull();
    expect((await cached.cachedPoetBios()).length).toBeGreaterThan(0);
  });

  it('caches browsing by filter but not typed searches', async () => {
    const { parseLibraryQuery } = await import('./library-params');
    const byMeter = parseLibraryQuery({ meter: 'mutaqarib' });
    expect(await cached.findVerses(byMeter)).toEqual(await live.searchVerses(byMeter));
    const typed = parseLibraryQuery({ q: 'قفا نبك' });
    await cached.findVerses(typed);
    spies.getDb.mockClear();
    await cached.findVerses(byMeter);
    expect(spies.getDb).not.toHaveBeenCalled();
    const entryCount = spies.entries.size;
    for (let i = 0; i < 10; i += 1) {
      expect(await cached.findVerses(parseLibraryQuery({ poet: `unknown-${i}` }))).toEqual({
        hits: [],
        total: 0,
        totalCapped: false,
        hasMore: false,
      });
    }
    expect(spies.entries.size).toBe(entryCount);
    expect(spies.getDb).not.toHaveBeenCalled();
    await cached.findVerses(typed);
    expect(spies.getDb).toHaveBeenCalled();
  });
});
