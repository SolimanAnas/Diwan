/*
 * Service worker: makes the app installable and readable offline.
 *
 * It caches files that never change once built (hashed Next.js assets, fonts,
 * brand icons), one offline page, the optional archive reader's worker and
 * SQLite runtime, and the PUBLIC reading pages the person has visited
 * (library, poems, poets, verses, daily): network first, the stored copy when
 * offline. Personal pages (feed, profile, duels, settings...), API responses
 * and recordings always come from the network and are never stored. The page
 * cache is emptied on sign-out (see lib/offline-pages.ts). Offline, the personal
 * pages /feed and /duels are answered by the offline page, which reads the
 * on-device snapshots the pages saved (lib/offline-snapshots.ts).
 */
const VERSION = 'v10';
const STATIC_CACHE = `static-${VERSION}`;
const PAGE_CACHE = 'pages-v1';
// The archive reader's worker and SQLite runtime: kept across releases (the archive itself
// lives in the browser's own storage), so an installed archive keeps opening offline.
const RUNTIME_CACHE = 'runtime-v1';
// Profile pictures seen so far (newest kept), also across releases.
const AVATAR_CACHE = 'avatars-v1';
const MAX_AVATARS = 150;
const MAX_PAGES = 80;
const PUBLIC_PAGE =
  /^\/(?:$|library$|daily$|about\/|privacy$|terms$|poems\/[^/]+$|poets\/[^/]+$|verses\/[^/]+$)/u;
const OFFLINE_URL = '/offline';
const PRECACHE = [OFFLINE_URL, '/favicon.ico', '/brand/icon-192.png'];
// Reading pages stored on install, so the app opens offline from the very first launch
// (the home page is the installed app's start URL). A failure here never blocks install.
const WARM_PAGES = ['/', '/library'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() =>
        Promise.all(
          WARM_PAGES.map((path) =>
            fetch(path)
              .then((response) =>
                response.ok && !response.redirected ? storePage(path, response) : undefined,
              )
              .catch(() => undefined),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => ![STATIC_CACHE, PAGE_CACHE, RUNTIME_CACHE, AVATAR_CACHE].includes(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function storePage(path, response) {
  const cache = await caches.open(PAGE_CACHE);
  await cache.put(path, response);
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_PAGES))) await cache.delete(old);
}

async function storeAvatar(cache, request, response) {
  await cache.put(request, response);
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_AVATARS))) await cache.delete(old);
}

/** Files whose URL changes whenever their content does: safe to serve from cache. */
function isImmutable(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/brand/') ||
    url.pathname.startsWith('/_next/image')
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Profile pictures: each URL carries a version that changes with the photo, so a
  // stored copy never goes stale. Kept so the photos still show offline.
  if (url.pathname.startsWith('/api/avatars/') && url.searchParams.has('v')) {
    event.respondWith(
      caches.open(AVATAR_CACHE).then((cache) =>
        cache.match(request).then(
          (cached) =>
            cached ??
            fetch(request).then((response) => {
              if (response.ok) event.waitUntil(storeAvatar(cache, request, response.clone()));
              return response;
            }),
        ),
      ),
    );
    return;
  }
  // Recordings stream with Range requests and are private: never touch them.
  if (url.pathname.startsWith('/api/') || request.headers.has('range')) return;

  if (request.mode === 'navigate') {
    // Pages: the network first. Public reading pages are kept for offline use;
    // offline, the stored copy, else the offline page.
    const keep = PUBLIC_PAGE.test(url.pathname) && !url.search;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (keep && response.ok && !response.redirected) {
            const copy = response.clone();
            event.waitUntil(storePage(url.pathname, copy));
          }
          return response;
        })
        .catch(async () => {
          if (keep) {
            const stored = await caches.open(PAGE_CACHE).then((c) => c.match(url.pathname));
            if (stored) return stored;
          }
          return caches.match(OFFLINE_URL).then((cached) => cached ?? Response.error());
        }),
    );
    return;
  }

  // The optional offline archive's worker and SQLite runtime keep one URL across
  // releases: take the network copy when there is one, the stored copy offline.
  if (url.pathname === '/diwan-sqlite-worker.js' || url.pathname.startsWith('/sqlite/')) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then((cache) =>
        fetch(request)
          .then((response) => {
            if (response.ok) cache.put(request, response.clone());
            return response;
          })
          .catch(() => cache.match(request).then((cached) => cached ?? Response.error())),
      ),
    );
    return;
  }

  if (isImmutable(url)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then((cache) =>
        cache.match(request).then(
          (cached) =>
            cached ??
            fetch(request).then((response) => {
              if (response.ok) cache.put(request, response.clone());
              return response;
            }),
        ),
      ),
    );
  }
});
