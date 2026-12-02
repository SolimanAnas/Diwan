# The static edition (GitHub Pages)

`apps/pages` is the library as plain static files: the home page with a verse
of the day, the library with search, every poet and poem with its provenance,
and an about page. It needs no server and no database, so it can be hosted on
GitHub Pages (https://solimananas.github.io/Diwan/) to try the reading side of
the product on a phone.

It is separate from the full app (`apps/web`), which is unchanged: feed,
recitations, duels, accounts and moderation need the server and exist only
there.

## How it is built

- Pages are generated at build time from the corpus files
  (`packages/db/seed/corpus/*.json`), the same files the database is seeded
  from, with the same validation. Only published poems in the public domain
  or licensed, and not rejected, are included.
- It uses the web app's stylesheet (`apps/web/src/app/globals.css`) and brand
  icons as they are, so both look the same.
- Search runs in the browser over `search-index.json` (every verse), ignoring
  diacritics, hamza forms and tatweel.

Takedowns recorded in the full app's database do not reach this edition. To
remove a poem here, set `"publish": false` in its corpus file.

## Installable and offline

- Manifest scoped to `/Diwan/`; the same icons as the full app.
- `scripts/service-worker.mjs` writes `out/sw.js` after the build. On install
  it stores the core (home, library, search index, scripts, styles, fonts,
  about 2 MB), so the app opens and search works offline. Poem and poet pages
  are stored as they are opened. A page never opened shows an offline notice.
- The cache is named after a hash of the files, so each deployment replaces
  it.

## Commands

```sh
pnpm --filter pages build     # → apps/pages/out (base path /Diwan)
pnpm --filter pages preview   # serves out/ at http://localhost:3200/Diwan/
pnpm --filter pages dev       # development server (no service worker)
```

`PAGES_BASE_PATH` sets the path it is served under (`/Diwan` by default; empty
for a domain root). `NEXT_PUBLIC_FULL_APP_URL`, when set, adds links to the
full app.

## Deploying

`.github/workflows/pages.yml` builds and publishes it on every push to `main`
that touches the edition, the corpus or the shared styles, and on demand
(Actions → Static edition → Run workflow).

One-time setting: in the repository's Settings → Pages, set **Source** to
**GitHub Actions** (it currently serves the README from the branch).
