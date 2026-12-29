import { getLibrary } from '@workspace/db/library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WITHDRAWN_TAG } from './library-tags';
import { parseLibraryQuery } from './library-params';

const state = vi.hoisted(() => ({
  getDb: vi.fn(),
  entries: new Map<string, { value: unknown; tags: string[] }>(),
  read: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock('./db', () => ({ getDb: state.getDb }));
vi.mock('./env', () => ({ serverEnv: () => ({ CRON_SECRET: 'test-secret' }) }));
// The data cache keeps answering with an old entry while it refreshes it; expiring a tag drops it.
vi.mock('next/cache', () => ({
  revalidateTag: state.revalidateTag,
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
  state.revalidateTag.mockReset().mockImplementation(invalidate);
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
  it('shows no text without a confirmed list, including poem, verse, search and sitemap reads', async () => {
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

  it('fails closed on a running server after invalidation when the database is unavailable', async () => {
    state.read.mockResolvedValue(rows.filter(({ id }) => id !== poem.id));
    const { publication } = await coldStart();
    await publication.getPublishedLibrary();
    invalidate();
    unavailable();
    for (let visit = 0; visit < 2; visit += 1) {
      await expect(publication.getPublishedLibrary()).rejects.toBeInstanceOf(
        publication.LibraryPublicationUnavailable,
      );
    }
    // The second visit does not wait for the database again.
    expect(state.read).toHaveBeenCalledTimes(2);
  });

  it('never serves expired publication permission, on either warm or cold instances', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let { publication } = await coldStart();
    const started = Date.now();
    expect((await publication.getPublishedLibrary()).poemBySlug.has(poem.slug)).toBe(true);
    unavailable();
    vi.setSystemTime(started + day - 1);
    expect((await publication.getPublishedLibrary()).poemBySlug.has(poem.slug)).toBe(true);
    vi.setSystemTime(started + day);
    await expect(publication.getPublishedLibrary()).rejects.toBeInstanceOf(
      publication.LibraryPublicationUnavailable,
    );
    ({ publication } = await coldStart());
    await expect(publication.getPublishedLibrary()).rejects.toBeInstanceOf(
      publication.LibraryPublicationUnavailable,
    );
    vi.setSystemTime(started + 8 * day);
    await expect(publication.getPublishedLibrary()).rejects.toBeInstanceOf(
      publication.LibraryPublicationUnavailable,
    );
    state.read.mockResolvedValue(rows.filter(({ id }) => id !== poem.id));
    vi.setSystemTime(started + 8 * day + 60_001);
    const restored = await publication.getPublishedLibrary();
    expect(restored.poemBySlug.has(poem.slug)).toBe(false);
    expect(restored.verseById.has(verse.id)).toBe(false);
  });

  it('confirms an old list again before using it, so a quiet day neither fails nor shows a withdrawn poem', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    let { publication } = await coldStart();
    expect((await publication.getPublishedLibrary()).poemBySlug.has(poem.slug)).toBe(true);
    vi.setSystemTime(Date.now() + day);
    state.read.mockClear().mockResolvedValue(rows.filter(({ id }) => id !== poem.id));
    ({ publication } = await coldStart());
    const first = await publication.getPublishedLibrary();
    expect(first.poems.length).toBe(poems.length - 1);
    expect(first.poemBySlug.has(poem.slug)).toBe(false);
    // The cache can still be stale until Next's background revalidation completes. A second
    // request must confirm again rather than reusing a process-local authorization.
    expect((await publication.getPublishedLibrary()).poemBySlug.has(poem.slug)).toBe(false);
    expect(state.read).toHaveBeenCalledTimes(2);
  });

  it('refreshes only when the database answers, so a refresh in an outage cannot close the library', async () => {
    const { publication } = await coldStart();
    await publication.getPublishedLibrary();
    const { POST } = await import('../app/api/library/refresh/route');
    const refresh = () =>
      POST(
        new Request('https://example.test/api/library/refresh', {
          method: 'POST',
          headers: { authorization: 'Bearer test-secret' },
        }),
      );
    unavailable();
    const refused = await refresh();
    expect(refused.status).toBe(503);
    expect(await refused.json()).toEqual({ error: 'database_unavailable' });
    expect(state.revalidateTag).not.toHaveBeenCalled();
    expect((await publication.getPublishedLibrary()).poemBySlug.has(poem.slug)).toBe(true);

    state.read.mockResolvedValue(rows.filter(({ id }) => id !== poem.id));
    expect((await refresh()).status).toBe(200);
    expect(state.revalidateTag).toHaveBeenCalledWith(WITHDRAWN_TAG, { expire: 0 });
    expect((await publication.getPublishedLibrary()).poemBySlug.has(poem.slug)).toBe(false);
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
