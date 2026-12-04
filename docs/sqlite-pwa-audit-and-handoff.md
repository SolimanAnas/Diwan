# Diwan — PostgreSQL, Curated PWA & Offline SQLite Handoff Report

**Date:** 2026-12-03  
**Purpose:** Technical status, exact measurements, implemented optimizations, and remaining release blockers for future agents working on Diwan (`apps/web`, `apps/pages`, and `packages/db`).

---

## 1. Corpus & Database Architecture

PostgreSQL remains the authoritative master database (`apps/web`). The static PWA (`apps/pages`) ships a lightweight curated seed by default and supports an optional client-side OPFS SQLite archive for full offline access.

| Layer                                 | Poets |  Poems |    Verses | Exact Measured Size                                                | Source / Location                                                            |
| ------------------------------------- | ----: | -----: | --------: | ------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| **PostgreSQL (`poetry`)**             |   518 | 84,244 | 1,041,365 | `955,366,423` B (`911 MB` total; `900 MB` corpus tables + indexes) | `packages/db/seed/corpus/*.json` + `scrapper/scrapper_2/poets` (git-ignored) |
| **Curated PWA (`apps/pages`)**        |    68 |    106 |     3,345 | `499,383` B (`487.68 KB` raw / `157,986` B gzip)                   | `apps/pages/out/library-data.json`                                           |
| **Exported SQLite (`diwan.db`)**      |   518 | 84,244 | 1,041,365 | `642,334,720` B (`612.58 MB`)                                      | `packages/db/dist-sqlite/diwan.db` (git-ignored)                             |
| **Compressed SQLite (`diwan.db.gz`)** |   518 | 84,244 | 1,041,365 | `217,013,269` B (`206.96 MB`)                                      | `packages/db/dist-sqlite/diwan.db.gz` (git-ignored)                          |

> **Note on `pg_stat_user_tables` vs `COUNT(*)`:** Earlier estimates of `519` poets and `1,041,097` verses came from `pg_stat_user_tables.n_live_tup` (Postgres's approximate autovacuum stat). Exact `SELECT COUNT(*)` confirms 100% parity (`518` poets, `84,244` poems, `1,041,365` verses) across PostgreSQL and `diwan.db`, with `0` duplicate positions, `0` orphans, and `0` ineligible records.

---

## 2. Curated PWA Storage Optimizations (Completed)

| Metric (`apps/pages/out`)        |                                     Before |                                      After | Delta                                     |
| -------------------------------- | -----------------------------------------: | -----------------------------------------: | ----------------------------------------- |
| **Initial SW install precache**  |      `6,752,982` B (`6.44 MB`, `78` files) |      `4,707,720` B (`4.49 MB`, `73` files) | **`-2,045,262` B (`-1.95 MB`, `-30.3%`)** |
| **Corpus JSON size**             |         `960,570` B (`0.92 MB`, `2` files) |          `499,383` B (`0.48 MB`, `1` file) | **`-461,187` B (`-450.38 KB`, `-48.0%`)** |
| **Total `apps/pages/out` build** | `38,026,468` B (`36.26 MB`, `1,228` files) | `37,568,640` B (`35.83 MB`, `1,227` files) | **`-457,828` B (`-447.10 KB`)**           |

- **Removed `search-index.json`**: `apps/pages/src/components/search.tsx` now reuses `loadLibrary()` (`library-data.json`) for curated search; `apps/pages/src/app/search-index.json/route.ts` was deleted.
- **Lazy SQLite runtime caching**: `apps/pages/scripts/service-worker.mjs` excludes `diwan-sqlite-worker.js` and `sqlite/` (`index.mjs`, `sqlite3.wasm`, `sqlite3-opfs-async-proxy.js`) from install-time precache; they are cached lazily at runtime when fetched.
- **Pre-rendered poem/poet HTML + `.txt` RSC sidecars** (`106` poem HTMLs = `9.75 MB`, `68` poet HTMLs = `2.11 MB`, `955` `.txt` files = `17.40 MB`) remain excluded from install precache.

---

## 3. SQLite Export & Arabic FTS5 Search Behavior

- **Exporter**: `packages/db/src/scripts/export-sqlite.ts` (`pnpm --filter @workspace/db export:sqlite`) uses Node's built-in `node:sqlite`, filters strictly to `is_published = true`, `verification_status <> 'rejected'`, and `rights_status IN ('public_domain', 'licensed')`, and builds `verses_fts(text_norm)` (`fts5`, `tokenize='unicode61 remove_diacritics 0'`).
- **Latest exported manifest (`20261203-1041365`)**:
  - `diwan.db` SHA-256: `6dc668a50bf76a0bb74e3e5be05fbcd53e2fe3d726d8aa04dd4cff11bfb0f14a`
  - `diwan.db.gz` SHA-256: `13443b9270f25635f2915b3a07a3ad0686d49cd456dfad0cb1943348e1033ea4`
- **Search benchmark (`COUNT(*)` parity & latency)**:
  - Cross-hemistich exact phrase (`حبيب ومنزل بسقط اللوى`): PG `1` (`32.26 ms`) vs SQLite FTS5 `1` (`0.22 ms`) — exact match.
  - Multi-word phrase (`على قدر اهل العزم`): PG `6` (`17.67 ms`) vs SQLite FTS5 `6` (`1.02 ms`) — exact match.
  - With/without diacritics (`قِفَا نَبْكِ` / `قفا نبك`): PG `49` (`81.04 ms` / `3.05 ms`) vs SQLite FTS5 `48` (`0.34 ms` / `0.11 ms`).
  - Rare word (`حومل`): PG `55` (`5.18 ms`) vs SQLite FTS5 `20` (`0.11 ms`).
  - **Why counts differ on single/prefixed Arabic words**: PostgreSQL uses `LIKE '%norm%'` (matches inside attached prefixes like `فحومل` / `ومنزل`), whereas FTS5 `unicode61` tokenizes on word boundaries (`"token"*`).
  - **Multi-word queries are now phrase matches (fixed 2026-12-03)**: `buildFtsMatch()` in `apps/pages/public/diwan-sqlite-worker.js` used to emit `"a"* "b"* "c"*` (all tokens, any order/position). It now emits a single FTS5 phrase with a prefix on the last token (`"a b c"*`), escaping `"` as `""`. The benchmark (`packages/db/src/scripts/benchmark-sqlite.ts`) already used a phrase query (`"a b c"`), so the counts above are phrase counts — but the shipped worker did not match them until this fix. The only remaining difference is the worker's trailing `*` (prefix on the last word), which can return slightly more rows than the benchmark.
  - **Search modes (2026-12-04)**: the library search box has a «مطابقة الكلمات تمامًا» (exact words) checkbox, kept in the URL as `exact=1`.
    - **Default**: the first word is also matched with attached Arabic prefixes. `buildFtsMatch()` ORs 23 forms (`ARABIC_PREFIXES`: `و ف ب ل ك`, their pairs, `ال`, `وال فال بال كال`, `لل`, …), each as a phrase with a trailing `*`, so `حومل` also finds `فحومل`/`وحومل` and suffixed forms. Only the first word of a phrase is expanded, because FTS5 phrases cannot contain `OR`.
    - **Exact**: a plain FTS5 phrase with no prefix expansion and no trailing `*` (`"a b c"`), i.e. whole words only. The curated fallback (`library-data.json`) uses a space-delimited whole-word check in this mode.
    - Measured on the full archive (app normalization): `حومل` 55 / exact 20; `منزل` 3,410 / 1,107; `العزم` 1,101 / 736; `قفا نبك` 49 / 47; `علي قدر اهل العزم` 6 / 6. Default mode finds every word-start match that PostgreSQL `LIKE` finds (`LIKE`'s extras are the term inside unrelated longer words, e.g. 147 for `سيف`), in 1–35 ms, with no change to the DB or the R2 file.
    - Rejected: an FTS5 `trigram` index (same recall, but the download grows from 217 MB to 292 MB, or 323 MB alongside the current index, and it cannot search words under 3 letters).

---

## 4. Browser SQLite Worker & OPFS Files

- `apps/pages/src/lib/sqlite/config.ts`: `NEXT_PUBLIC_SQLITE_BASE_URL` (defaults to the Cloudflare R2 bucket `diwan-archive`: `https://pub-a51d15bcf2be4351a5bade718cc2cdd0.r2.dev`; also set explicitly in `.github/workflows/pages.yml`).
- `apps/pages/public/diwan-sqlite-worker.js`: Dedicated Worker using `@sqlite.org/sqlite-wasm` (`opfs-sahpool` VFS — no `COOP`/`COEP` headers required), HTTP `Range` resumable download, streaming JS `StreamingSha256` over the downloaded `.gz` only, `DecompressionStream('gzip')` into chunked `poolUtil.importDb()`, and versioned `active.json` activation.
- `apps/pages/src/lib/sqlite/client.ts`: typed RPC client + OPFS/Worker/DecompressionStream capability detection.
- `apps/pages/src/components/sqlite-archive-card.tsx` & `apps/pages/src/app/archive/`: download/update/remove UI (in `/library/` and `/settings/`) and offline reader preserving `diwan.local.v1` user data.

---

## 5. Outstanding Release Blockers (Fix Before Publishing Release)

1. ~~**GitHub Releases CORS `302` Blocker**~~ — **Resolved 2026-12-04 (hosted on Cloudflare R2)**:
   - GitHub Releases could not be used: `https://github.com/<owner>/<repo>/releases/latest/download/...` returns `302 Found` without `Access-Control-Allow-Origin`, so browsers on GitHub Pages block the `fetch()`.
   - The archive now lives in the R2 bucket **`diwan-archive`** (Western Europe, Standard class) on the owner's Cloudflare account, served from the public development URL **`https://pub-a51d15bcf2be4351a5bade718cc2cdd0.r2.dev`**. Uploaded objects: `diwan-manifest.json` (`application/json`, `Cache-Control: no-cache`) and `diwan.db.gz` (`application/gzip`, `Cache-Control: public, max-age=31536000, immutable`).
   - **CORS policy**: origins `https://solimananas.github.io`, `http://localhost:3000`, `http://localhost:3001`; methods `GET`, `HEAD`; allowed header `Range`; exposed `Content-Length`, `Content-Range`, `Accept-Ranges`, `ETag`; max age `86400`.
   - **Verified with `curl` using `Origin: https://solimananas.github.io`**: manifest `200` with ACAO; `HEAD diwan.db.gz` `200`, `Content-Length: 217013269`, `Accept-Ranges: bytes`; `Range: bytes=217000000-` → `206 Partial Content` with `Content-Range`; preflight `204` allowing `range`; other origins get no ACAO. The full download's SHA-256 matches the manifest (`13443b92…33ea4`).
   - **Publishing a new archive version**: `wrangler login`, then `wrangler r2 object put diwan-archive/<file> --file <file> --remote` for both files (run in `packages/db/dist-sqlite/`). Because `diwan.db.gz` is cached as `immutable`, **give each new version a new file name** (for example `diwan-<version>.db.gz`) and set `compressedFile` in the manifest to it — the client already downloads `manifest.compressedFile` — or browsers may reuse the old file. Upload the archive first, then the manifest.
   - **Production note**: Cloudflare describes `r2.dev` URLs as rate-limited and not recommended for production. Connecting a custom domain to the bucket (and updating `NEXT_PUBLIC_SQLITE_BASE_URL` and the CORS origins) is recommended before heavy traffic.
2. ~~**Update Storage Quota Underestimation**~~ — **Resolved 2026-12-03**:
   - The check in `handleInstall()` (`apps/pages/public/diwan-sqlite-worker.js`) now runs after the resume offset is known and requires `(compressedBytes − existing .gz.part bytes) + uncompressedBytes + 32 MB` of free space (`quota − usage`). The old DB and any partial `.gz.part` are already counted in `navigator.storage.estimate().usage` and stay on disk until the new DB is activated, so this covers the peak of an update (old DB `642 MB` + `.gz.part` `217 MB` + new DB `642 MB` ≈ `1.53 GB` total footprint) without double-counting, and no longer over-requires space when resuming.
3. **Cross-Browser Manual QA Needed**:
   - Manual verification on Chrome, Edge, Firefox, and Safari 16.4+ for private browsing fallback, insufficient quota errors, interrupted/resumed downloads (`HTTP 206`), DB replacement, and DB removal against a live CORS-enabled host.

### Known gaps (not blockers, need a decision)

- ~~**Arabic attached-prefix recall**~~ — **Resolved 2026-12-04** with query-side prefix expansion plus an exact-words option (see §3, _Search modes_).
- ~~**Integrity-check cost on mobile**~~ — **Resolved 2026-12-04**: the worker's pure-JS SHA-256 runs at ~33 MB/s on a desktop (native: 0.13 s for 217 MB), so hashing `.gz` + DB (~860 MB) took ~26 s on desktop and an estimated 1.5–2 min on mid-range phones. The DB hash was removed: the `.gz` SHA-256, gzip's own CRC32/length check during decompression, and the `meta` version-row check already cover integrity. The manifest still carries `sha256` for the DB, for tooling.
- ~~**Filter-only query latency**~~ — **Measured 2026-12-04, no change needed**: counting 126,709 verses with rhyme `ل` (with joins) takes 108 ms; one 25-row page with rhyme + era filters takes 1.5 ms.
- **Repo hygiene**: `apps/pages/public/diwan-sqlite-worker.js` is untracked and **must be committed**. `desktop.ini` and `icons/icon_high_quality.ico` are Windows folder-icon files and should not be committed (consider ignoring `desktop.ini`). `apps/pages/public/sqlite/sqlite3-opfs-async-proxy.js` is not needed by the `opfs-sahpool` VFS and could be dropped from the `prepare.mjs` copy list.
- **Formatting**: `diwan-sqlite-worker.js` was reformatted with Prettier on 2026-12-04 and now passes `prettier --check`.

---

## 6. Key Commands & Verification Status

Latest verified status (`eslint.config.mjs` ignores `apps/pages/public/sqlite/**`):

- `pnpm lint` (`eslint . --max-warnings=0`): **passed**
- `pnpm --filter pages typecheck`: **passed**
- `pnpm --filter pages build`: **passed** (`194` pages, `sw.js: 73 files`)
- `pnpm --filter @workspace/db test`: **4/4 files, 32/32 tests passed** (`test/sqlite-export.test.ts` included)
- `pnpm --filter @workspace/db export:sqlite`: exports `packages/db/dist-sqlite/{diwan.db, diwan.db.gz, diwan-manifest.json}`
- `pnpm --filter @workspace/db benchmark:sqlite`: benchmarks PG vs SQLite FTS5
