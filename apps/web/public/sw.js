/*
 * Service worker: makes the app installable and gives it an offline page.
 *
 * Deliberately conservative. It caches only files that never change once
 * built (hashed Next.js assets, fonts, brand icons), one offline page, and the
 * optional archive reader's worker and SQLite runtime.
 * Pages, API responses and recordings always come from the network and are
 * never stored, so nothing personal stays on a shared device after sign-out.
 */
const VERSION = 'v3';
const STATIC_CACHE = `static-${VERSION}`;
const OFFLINE_URL = '/offline';
const PRECACHE = [OFFLINE_URL, '/favicon.ico', '/brand/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== STATIC_CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

/** Files whose URL changes whenever their content does: safe to serve from cache. */
function isImmutable(url) {
  return url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/brand/');
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Recordings stream with Range requests and are private: never touch them.
  if (url.pathname.startsWith('/api/') || request.headers.has('range')) return;

  if (request.mode === 'navigate') {
    // Pages: always the network. Offline, the offline page.
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(OFFLINE_URL).then((cached) => cached ?? Response.error()),
      ),
    );
    return;
  }

  // The optional offline archive's worker and SQLite runtime keep one URL across
  // releases: take the network copy when there is one, the stored copy offline.
  if (url.pathname === '/diwan-sqlite-worker.js' || url.pathname.startsWith('/sqlite/')) {
    event.respondWith(
      caches.open(STATIC_CACHE).then((cache) =>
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
