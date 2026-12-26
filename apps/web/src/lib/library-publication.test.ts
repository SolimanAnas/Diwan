import { getLibrary } from '@workspace/db/library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WITHDRAWN_TAG } from './library-tags';
import { parseLibraryQuery } from './library-params';

const state = vi.hoisted(() => ({
  getDb: vi.fn(),
  entries: new Map<string, { value: unknown; tags: string[] }>(),
  read: vi.fn(),
}));

vi.mock('./db', () => ({ getDb: state.getDb }));
vi.mock('next/cache', () => ({
  unstable_cache:
    (load: () => Promise<unknown>, keys: string[], options: { tags?: string[] } = {}) =>
    async () => {
      const key = JSON.stringify(keys);
      const cached = state.entries.get(key);
      if (cached) return structuredClone(cached.value);
      const value = await load();
      state.entries.set(key, { value: structuredClone(value), tags: options.tags ?? [] });
      return value;
    },
}));

const poems = getLibrary().poems;
const poem = poems.find((entry) => entry.slug === 'mutanabbi-ala-qadr')!;
const verse = poem.verses[0]!;
const rows = poems.map(({ id }) => ({ id }));
const day = 86_400_000;

function invalidate() {
  for (const [key, entry] of state.entries) {
    if (entry.tags.includes(WITHDRAWN_TAG)) state.entries.delete(key);
  }
}

function unavailable() {
  state.read.mockRejectedValue(new Error('database unavailable'));
}

async function coldStart() {
  vi.resetModules();
  return {
    library: await import('./library'),
    publication: await import('./published-library'),
  };
}

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production');
  state.entries.clear();
  state.read.mockReset().mockResolvedValue(rows);
  state.getDb.mockReset().mockImplementation(() => ({
    select: () => ({
      from: () => ({
        where: () => ({ orderBy: state.read }),
      }),
    }),
  }));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('publication snapshot safety (no database)', () => {
  it('fails closed on a cold cache miss, including poem, verse, search and sitemap reads', async () => {
    unavailable();
    const { library, publication } = await coldStart();
    const unavailableError = publication.LibraryPublicationUnavailable;
    await expect(library.getPoemPage(poem.slug)).rejects.toBeInstanceOf(unavailableError);
    await expect(library.getVersePage(verse.id)).rejects.toBeInstanceOf(unavailableError);
    await expect(library.searchVerses(parseLibraryQuery({ q: 'المتنبي' }))).rejects.toBeInstanceOf(
      unavailableError,
    );
    await expect(library.getPublishedSlugs()).rejects.toBeInstanceOf(unavailableError);
    expect(state.read).toHaveBeenCalledTimes(1);
    expect(state.entries.size).toBe(0);
  });

  it('returns retryable 503 responses for saved IDs and random verses during a cold outage', async () => {
    unavailable();
    await coldStart();
    const { POST } = await import('../app/api/library/saved/resolve/route');
    const { GET } = await import('../app/api/verses/random/route');
    const { NextRequest } = await import('next/server');
    const saved = await POST(
      new Request('https://example.test/api/library/saved/resolve', {
        method: 'POST',
        body: JSON.stringify({ poemIds: [poem.id], verseIds: [verse.id] }),
      }),
    );
    const random = await GET(new NextRequest('https://example.test/api/verses/random'));
    for (const response of [saved, random]) {
      expect(response.status).toBe(503);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(await response.json()).toEqual({ error: 'library_unavailable' });
    }
  });

  it('continues serving confirmed published text after a cold start without database reads', async () => {
    state.read.mockResolvedValue(rows.filter(({ id }) => id !== poem.id));
    let { publication } = await coldStart();
    const first = await publication.getPublishedLibrary();
    expect(first.poemBySlug.has(poem.slug)).toBe(false);
    expect(first.verseById.has(verse.id)).toBe(false);
    state.read.mockClear();
    unavailable();
    ({ publication } = await coldStart());
    const next = await publication.getPublishedLibrary();
    expect(next.poems.length).toBe(first.poems.length);
    expect(next.poemBySlug.has(poem.slug)).toBe(false);
    expect(next.verseById.has(verse.id)).toBe(false);
    expect(state.read).not.toHaveBeenCalled();
  });

  it('never falls back to an older warm index after a refresh fails', async () => {
    const { publication } = await coldStart();
    expect((await publication.getPublishedLibrary()).poemBySlug.has(poem.slug)).toBe(true);
    invalidate();
    unavailable();
    await expect(publication.getPublishedLibrary()).rejects.toBeInstanceOf(
      publication.LibraryPublicationUnavailable,
    );
    await expect(publication.getPublishedLibrary()).rejects.toBeInstanceOf(
      publication.LibraryPublicationUnavailable,
    );
    expect(state.read).toHaveBeenCalledTimes(2);
  });

  it('a cold server rejects an expired snapshot even when the cache returns stale data', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let { publication } = await coldStart();
    await publication.getPublishedLibrary();
    vi.setSystemTime(Date.now() + day);
    unavailable();
    ({ publication } = await coldStart());
    await expect(publication.getPublishedLibrary()).rejects.toBeInstanceOf(
      publication.LibraryPublicationUnavailable,
    );
  });

  it('trusts a successful empty snapshot, not an error, and recovers after the retry interval', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    unavailable();
    const { publication } = await coldStart();
    await expect(publication.getPublishedLibrary()).rejects.toBeInstanceOf(
      publication.LibraryPublicationUnavailable,
    );
    state.read.mockResolvedValue([]);
    vi.setSystemTime(Date.now() + 60_001);
    expect((await publication.getPublishedLibrary()).poems).toEqual([]);
    invalidate();
    state.read.mockResolvedValue(rows);
    expect((await publication.getPublishedLibrary()).poemBySlug.has(poem.slug)).toBe(true);
  });

  it('omits deleted, rejected or unpublished IDs from every bundled index', async () => {
    state.read.mockResolvedValue(rows.filter(({ id }) => id !== poem.id));
    const { publication } = await coldStart();
    const index = await publication.getPublishedLibrary();
    expect(index.poemBySlug.has(poem.slug)).toBe(false);
    expect(index.poemById.has(poem.id)).toBe(false);
    expect(index.verseById.has(verse.id)).toBe(false);
    expect(index.verses.some((entry) => entry.poem.id === poem.id)).toBe(false);
    expect(index.poems.length).toBe(poems.length - 1);
  });
});
