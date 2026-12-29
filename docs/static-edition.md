# The static edition (GitHub Pages)

`apps/pages` is the app ported to run entirely in the browser, with no server and
no database, so it can be hosted on GitHub Pages
(https://solimananas.github.io/Diwan/) and installed on a phone.

| Area                          | In the static edition                                                                                     | Full app (`apps/web`)                             |
| ----------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Library, poets, poems, search | Same corpus files, built to static pages                                                                  | Same                                              |
| Sign in                       | The browser is the session: a name and handle kept in `localStorage`                                      | Email code / Google                               |
| المجلس                        | Sample posts to read; your own posts, replies, likes, saves, follows stay in this browser                 | Real posts shared with everyone                   |
| السجال                        | Against the virtual opponent only, with typed verses; same rules engine (`packages/duel-engine`), XP only | People, voice, ranked rating, leaderboard, recaps |
| الورد اليومي                  | Verse of the day and «أكمل البيت», with a day streak                                                      | Same                                              |
| مكتبتي                        | Saved verses, poems, poets and posts, on this device                                                      | Synced to the account                             |

The full app is unchanged. Accounts, real posts, duels between people, voice and
moderation exist only there; the static edition says so where it matters
(`FullAppNote`) and links to it when `NEXT_PUBLIC_FULL_APP_URL` is set.

All local data lives under one `localStorage` key (`diwan.local.v1`). It is
private to the device, never sent anywhere, and erased from Settings.

## How it is built

- Pages are generated at build time from the corpus files
  (`packages/db/seed/corpus/*.json`), the same files the database is seeded
  from, with the same validation. Only published poems in the public domain
  or licensed, and not rejected, are included.
- It uses the web app's stylesheet (`apps/web/src/app/globals.css`) and brand
  icons as they are, so both look the same.
- Search runs in the browser over `library-data.json` (every curated verse), ignoring
  diacritics, hamza forms and tatweel.
- `library-data.json` carries every verse with its first and last letter. The
  browser uses it for «أكمل البيت», the verse of the day, matching a typed
  verse to the library (`packages/matching`, as in the full app) and the
  virtual opponent's answers.
- Pages for things made in the browser (a post, a duel, a profile) are single
  static pages that read an id from the query string (`/posts/?id=…`).

Takedowns recorded in the full app's database do not reach this edition. To
remove a poem here, set `"publish": false` in its corpus file.

## Installable and offline

- Manifest scoped to `/Diwan/`; the same icons as the full app.
- `scripts/service-worker.mjs` writes `out/sw.js` after the build. On install
  it stores the core (home, library, search index, scripts, styles, fonts,
  about 2 MB), so the app opens and search works offline. Poem and poet pages
  are stored as they are opened. A page never opened shows an offline notice.
- The shell cache is named after a hash of the file list and sizes. On
  activation the worker only retires older Diwan shell caches, leaving the
  offline archive runtime and other apps’ caches on the same origin alone.

## Commands

```sh
pnpm --filter pages build     # → apps/pages/out (base path /Diwan)
pnpm --filter pages preview   # serves out/ at http://localhost:3200/Diwan/
pnpm --filter pages dev       # development server (no service worker)
```

## Full Offline SQLite Archive (1M+ Verses)

- PostgreSQL remains the authoritative master database. `pnpm --filter @workspace/db export:sqlite` exports all eligible (`is_published = true`, `rights_status IN ('public_domain', 'licensed')`, `verification_status <> 'rejected'`) poets, poems, and verses into a read-only SQLite database (`diwan.db`) with `verses_fts` (FTS5) and compresses it to `diwan-<version>.db.gz` alongside `diwan-manifest.json` (with SHA-256 checksums) in `packages/db/dist-sqlite/` (git-ignored).
- `pnpm --filter @workspace/db benchmark:sqlite` benchmarks Arabic search (normalization, diacritics, hamza variants, prefix, and phrase queries) against PostgreSQL.
- `apps/pages` keeps its initial GitHub Pages deployment lightweight (~3 MB with the curated 3,345-verse seed) and **never** includes `diwan.db` / `diwan.db.gz` in the Git repo or GitHub Pages artifact.
- Users can opt in from `/library/` or `/settings/` to download the versioned gzip named by the manifest (hosted in the Cloudflare R2 bucket `diwan-archive` at `https://pub-a51d15bcf2be4351a5bade718cc2cdd0.r2.dev`, configurable via `NEXT_PUBLIC_SQLITE_BASE_URL`; GitHub Releases cannot serve it because its download redirect has no CORS headers — see `docs/sqlite-pwa-audit-and-handoff.md` §5 for the CORS policy and how to publish a new version), verify SHA-256, decompress via `DecompressionStream('gzip')` into browser OPFS (`@sqlite.org/sqlite-wasm` `opfs-sahpool` in a Dedicated Worker), and browse/search all 1M+ verses offline at `/archive/` while preserving all existing local user data (`diwan.local.v1`).
- Browsers without OPFS support (or private browsing) fall back seamlessly to the curated 3,345-verse seed.

`PAGES_BASE_PATH` sets the path it is served under (`/Diwan` by default; empty
for a domain root). `NEXT_PUBLIC_FULL_APP_URL`, when set, adds links to the
full app.

## Deploying

`.github/workflows/pages.yml` builds and publishes it on every push to `main`
that touches the edition, the corpus or the shared styles, and on demand
(Actions → Static edition → Run workflow).

One-time setting: in the repository's Settings → Pages, set **Source** to
**GitHub Actions** (it currently serves the README from the branch).
