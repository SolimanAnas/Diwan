# Installing the app (PWA)

The web app is a Progressive Web App: it can be installed on a phone's home
screen or a desktop, opens without the browser bar, and shows an offline page
when there is no connection. It is the same app and the same code, with no
separate build.

## What is in place

| Piece                                                                              | Where                                               |
| ---------------------------------------------------------------------------------- | --------------------------------------------------- |
| Web app manifest (name, RTL, colours, icons, shortcuts to المجلس، السجال، المكتبة) | `apps/web/src/app/manifest.ts`                      |
| Icons (192, 512, maskable 512, Apple touch icon, SVG)                              | `apps/web/public/brand/`, paths in `packages/brand` |
| Service worker                                                                     | `apps/web/public/sw.js`                             |
| Registration (production builds only)                                              | `apps/web/src/components/service-worker.tsx`        |
| Offline page (standalone HTML, outside the layout)                                 | `apps/web/src/app/offline/route.ts`                 |
| Install button: footer link, and Settings → التطبيق                                | `apps/web/src/components/install-app.tsx`           |

## What the service worker caches, and what it never does

- **Cached:** hashed Next.js assets (`/_next/static/…`, which include the
  fonts), brand icons, and the offline page. Their URLs change whenever their
  content does, so they are never stale.
- **Readers' pictures** (`/api/avatars/…`) are kept in their own cache, at most
  200, emptied on sign-out.
- **Never cached:** pages, other API responses, and recordings (`/api/…`, and any
  Range request). Pages always come from the network; offline, the offline
  page is shown instead. Nothing personal stays on a shared device after
  signing out.
- **Updates:** `sw.js` is served with `Cache-Control: no-cache`, a new worker
  takes over at once, and old caches are deleted. Bump `VERSION` in `sw.js`
  when the precached files change.

## Development

The worker is registered only in production builds; the dev server removes
any earlier registration, so cached assets never hide code changes. To turn
it off in production too, set `NEXT_PUBLIC_DISABLE_SERVICE_WORKER=1` at build
time.

## Installing

- **Android (Chrome, Edge, Samsung Internet):** «ثبّت التطبيق» in the footer or
  in Settings, or the browser's own install prompt.
- **iPhone and iPad (Safari):** Share → «إضافة إلى الشاشة الرئيسية». The app
  shows these steps where the button would be.
- **Desktop (Chrome, Edge):** the install button, or the icon in the address
  bar.

Installing needs HTTPS (or `localhost`). Microphone recording works in the
installed app as in the browser.

## Tests

`apps/web/e2e/pwa.spec.ts` checks the manifest, icons, the worker's headers and
the offline page; against the production build (CI) it also goes offline and
back.
