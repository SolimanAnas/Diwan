# Security audit

Audit of the five gaps that most often ship in AI-built web apps, run against
the code in this repository, with the fixes that followed. Everything below is
taken from files in the repo; anything the code could not settle is marked
**cannot verify**.

## What the project is

| Question                            | Finding                                                                                                                                                                                                                                                                            |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language and framework              | TypeScript, pnpm monorepo. `apps/web`: Next.js 16.5.3 (App Router), React 19.3.1. `apps/pages`: static edition (`output: 'export'`).                                                                                                                                               |
| Code on a trusted side              | `apps/web` only: 17 route handlers in `apps/web/src/app/api/**` and server actions in `app/actions/*.ts`, `onboarding/actions.ts`, `settings/actions.ts`. `apps/pages` has none: everything in it ships to the browser.                                                            |
| Where data lives                    | `apps/web`: PostgreSQL 16 via Drizzle (`packages/db`). Recordings on local disk or a private S3/R2 bucket; images and avatars as bytea in Postgres. `apps/pages`: browser `localStorage` plus a public read-only SQLite archive on R2.                                             |
| How a user is identified            | `apps/web`: Better Auth 1.7.29, email code and optional Google, database sessions, role stored on the user row (`apps/web/src/lib/auth.ts`). `apps/pages`: not present ("the browser is the account").                                                                             |
| Deploy and where env vars come from | `apps/web`: no deploy config in the repo; `docs/architecture.md` recommends a long-lived container. Env vars come from the root `.env` (`scripts/next-with-env.mjs`) and are validated in `apps/web/src/lib/env.ts`. `apps/pages`: GitHub Actions (`.github/workflows/pages.yml`). |

## Findings

### 1. Secrets: fine

- Every secret is read on the server only. `env.ts` imports `server-only`.
- Only `NEXT_PUBLIC_*` names reach the browser: brand text, base path, SQLite
  archive URL, Tasmee model URL, full-app URL. None is a credential.
- `.env`, `.env.*` and `.neon` are ignored (`.gitignore`).
- Full git history was searched for connection strings, cloud and API keys and
  private keys. Only `poetry:poetry@localhost` and throwaway test secrets
  were found. The removed local control-panel files (commits `3badb63`,
  `5a583c8`) read credentials from the ignored `.env.neon` and held none.
- Gap fixed: `CRON_SECRET` was read from `process.env` and undocumented.

### 2. Values the client sends

Re-derived on the server: post attribution (matcher), library verse and poem
ids, `imageId` and `audioAssetId` (must be the caller's and unattached),
`role` (`input: false`), duel rules (whitelisted), moderation
intent (role-checked).

Taken as sent:

- The ranked flag on a duel between friends. It only moves the friends' rating (see
  [Ranked duels between friends](#ranked-duels-between-friends)).
- `durationMs` on recordings. It was optional, which skipped the length check.
  **Fixed**: now required. The byte cap is still the hard bound, because the
  reported length is client-supplied.
- Image `width` and `height`: no longer taken from the client. The server measures them
  when it re-encodes the picture (see [Second review](#second-review-2026-12-30)).

### 3. Who may make the request

- No single choke point (no middleware or proxy). Every handler and action
  calls `getViewer()` itself; all handlers that write were checked and scope
  writes to the session user.
- No endpoint takes a user id from the request to decide whose data to return.
  `/api/avatars/[userId]` is public by design.
- Duel reads return nothing unless the viewer is a participant. Audio access
  is checked on every request (`audio-access.ts`).
- Gap fixed: `POST`/`DELETE /api/duels/queue` and `POST /api/library/saved`
  lacked the same-origin check used by the other write routes.

### 4. What the data layer enforces

Postgres has no row-level security (no policies in `packages/db/migrations`).
All safety is in application code, and every query read was scoped to the
session user. The browser cannot reach the database: no database key ships to
the client. **Cannot verify**: whether production connects with a
least-privilege role; that needs the hosted database's role setup.

### 5. What stops repetition

Limited before this audit: posts 20/hour, follows 200/day, reports 10/hour,
duels 20/hour, recordings 6/minute, pending images 12, sign-in codes 3 per IP
per minute, code verification 10 per IP per minute and 5 attempts per code.

Gaps fixed:

- Sign-in codes were limited per IP only, so many addresses could flood one
  inbox.
- Anonymous takedown requests were limited per claimant email, which the
  sender chooses.
- Speech recognition had no daily cap.
- Duel streams (one database query per second each) had no per-user cap.

## Changes made

| Commit title                                                          | What changed                                                                                                                                                                                 |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Require same-origin requests on ranked queue and saved library writes | `isSameOrigin` added to `api/duels/queue` (POST, DELETE) and `api/library/saved` (POST).                                                                                                     |
| Validate CRON_SECRET with the server env and document it              | `CRON_SECRET` added to `env.ts` and `.env.example`; `api/duels/sweep` reads it through `serverEnv()`. No minimum length, so an existing shorter secret keeps working.                        |
| Cap anonymous takedown requests per hour across all senders           | `TAKEDOWNS_PER_HOUR = 30` in `takedown-rules.ts`, checked in `actions/takedowns.ts`.                                                                                                         |
| Limit sign-in codes per email address per hour                        | Better Auth before-hook in `auth.ts` counts requests per email in the `rate_limits` table; 429 past `AUTH_CODE_REQUESTS_PER_EMAIL_PER_HOUR` (default 5). Arabic message in the sign-in form. |
| Cap recordings per user per day                                       | `RECORDINGS_PER_DAY = 150` next to the per-minute limit in `recordings.ts`; integration test in `sharing.integration.test.ts`.                                                               |
| Cap concurrent duel streams per user                                  | At most 4 open streams per user in `api/duels/[id]/stream/route.ts`; 429 beyond that. Counted per server process.                                                                            |
| Require a recording length on every upload                            | `recording-upload.ts` refuses uploads with a missing or non-positive `durationMs`.                                                                                                           |

## Configuration added

| Variable                                | Default | Meaning                                                                                            |
| --------------------------------------- | ------- | -------------------------------------------------------------------------------------------------- |
| `AUTH_CODE_REQUESTS_PER_EMAIL_PER_HOUR` | 5       | Sign-in codes sent to one email address per hour, from any IP (1–100).                             |
| `CRON_SECRET`                           | unset   | Bearer token for `POST /api/duels/sweep` and `POST /api/library/refresh`; both are off when unset. |

The end-to-end config raises the per-email limit to 100 because test accounts
sign in repeatedly.

## Still open

- **Client IP source for auth limits (host-dependent).** The per-IP sign-in
  limits trust whatever IP header Better Auth reads (`X-Forwarded-For`). The
  previews deploy to Vercel, whose edge overwrites that header, so it holds
  there; on any other host a client could spoof it. If the production host
  differs, set `advanced.ipAddress.ipAddressHeaders` in `auth.ts` to the
  header that platform controls. App-level per-visitor limits use
  `lib/client-ip.ts`, which only trusts Vercel's header.
- **Public reads have no per-IP limit:** library search, `/api/library/saved/resolve`,
  `/api/daily/complete`, `/api/verses/random`, `/api/library/curated`. This
  belongs at the hosting platform or a reverse proxy.
- **Stream cap is per process.** Exact for the single container the
  architecture doc describes; a multi-instance deploy would need a shared
  counter.
- **No row-level security.** Consider it, with a least-privilege database
  role, if the app moves beyond a single trusted server.
- **Recording length** is still client-reported; the byte caps
  (`POST_RECORDING_LIMITS`, `MAX_RECORDING_BYTES`) are the real bound.

## Phase 2

Second pass over what Phase 1 did not cover: injection, redirects, uploads,
response headers, the service worker, moderation, dependencies.

| Area                                 | Result                                                                                                                                                                                                                     |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open redirect (`next` after sign-in) | **Gap, fixed.** `safeNextPath` accepted `/<TAB>/evil.com`; a browser reads that as `//evil.com`. A signed-in user opening `/sign-in?next=…` was redirected server-side to it. Now refused (see below).                     |
| XSS                                  | One `dangerouslySetInnerHTML` (brand theme CSS). Its values are validated as `#rrggbb` hex, so it cannot carry markup. Post text is rendered as React elements; the rich-text formatter parses to a tree and has no links. |
| SQL injection                        | All queries use Drizzle or tagged `sql` templates (values are parameters). `sql.raw` appears only with fixed column names in `audio-access.ts`. Search patterns are bound parameters.                                      |
| Uploads                              | Images and recordings are sniffed from their bytes and must match the declared type; stored images and avatars are served with their sniffed type and `nosniff`. Private images and recordings answer `private, no-store`. |
| Moderation                           | Reports and takedowns require a non-`user` role on the server, a note to close, and write an audit event in the same transaction.                                                                                          |
| Service worker                       | Never touches `/api/*` or range requests; only public reading pages without a query string are kept offline; the page cache is emptied on sign-out.                                                                        |
| Dependencies (`pnpm audit --prod`)   | One moderate: `esbuild` ≤ 0.24.2 (GHSA-67mh-4wv8-2f99) through `better-auth > drizzle-kit`. It affects a development server only; the build does not ship it. Clears when `drizzle-kit` moves to esbuild ≥ 0.25.           |

A differential review of the Phase 1 changes
(`docs/differential-review-2026-12-10.md`, run with the pinned Trail of Bits skill) found four
more gaps. Three are fixed and one is only partly mitigated, all with tests:

- **Per-email code limit bypassed.** Three other email-OTP endpoints (password reset, email
  change) send the same code mail and were not covered. The seven endpoints the app never calls
  are now off (`disabledPaths`); a test fails if an upgrade adds an unaccounted-for one.
- **Alias bypass.** The limit keys on a provider-aware mailbox (`+tag` dropped only where the provider is known to ignore it, Gmail dots dropped); other domains are left alone.
- **Cron secret** is compared in constant time.
- **Takedown flood cap** could lock a real claimant out. **Partly mitigated, not fixed:** the
  message gives the support address and, on Vercel only, a per-visitor cap (5 an hour, by trusted
  IP) stops one source filling the global cap. A source with six or more IPs still can.

Fixed in this phase: `safeNextPath` moved to `src/lib/safe-next.ts` (re-exported
from `viewer.ts`). It now refuses any control character or backslash and proves
by parsing that the value stays on the site. `safe-next.test.ts` covers the tab,
line-break and backslash cases, and `e2e/open-redirect.spec.ts` proves in a
browser that hostile `next` values never leave the origin.

New open items:

- **`/api/health` is public** and reports whether recording storage is durable.
  Low risk; restrict it to the platform's health checker if the host allows.
- **Takedown global cap** can still be filled by many IPs (see above).
- **Untested:** the in-process duel-stream cap, and the takedown action's
  per-visitor branch (it needs request headers).

## Phase 3: cross-check against an earlier project's audit

Every security-relevant finding class from a previous PWA audit was checked against this
repository.

| Finding class                                 | Diwan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reflected XSS (URL parameter into HTML)       | **Fine.** No `innerHTML`, `insertAdjacentHTML`, `document.write`, `eval` or `new Function` in tracked app code. The only `dangerouslySetInnerHTML` are the theme CSS (hex-validated) and, in `apps/pages`, a constant theme script.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Third-party avatar URL into HTML              | **Fine.** Avatars are rendered by React as attributes, never as markup.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Scripts from a CDN without integrity          | **Gap, fixed.** `public/asr/tasmee-worker.js` imported `onnxruntime-web@1.24.2` from `cdn.jsdelivr.net` with no check on the bytes, so a compromised CDN file would have run in a worker on this origin. It is now an exact dependency of `apps/web` (integrity hash in `pnpm-lock.yaml`); `scripts/sync-ort.mjs` copies the bundle and its `.wasm` to `public/asr/ort/` (git-ignored) on `dev` and `build`, and the worker imports `./ort/…`. Verified in headless Chromium: ONNX Runtime served from this origin, the 131 MB model downloaded and one inference ran, no other off-site request. Residual: the model file itself (R2) is not hash-checked; it is data parsed inside the WASM sandbox, not code. |
| No CSP                                        | **Partly mitigated** (Second review). `apps/web` enforces a small policy and trials a fuller one. `apps/pages` (GitHub Pages) can only use a `<meta>` CSP and cannot send `frame-ancestors` or `X-Frame-Options`; it has none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Rate-limit storage in memory                  | **Fine.** Better Auth and the app limits use Postgres.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Client-side-only admin checks, hidden unlocks | **Fine.** Moderation and roles are enforced on the server; `/moderation` is a 404 for everyone else; roles are only granted with `pnpm db:role`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Secrets in the repository                     | **Fine.** No API keys, private keys or non-local database credentials in tracked files; `.env` is git-ignored. The R2 URLs in `pages.yml` and `tasmee/config.ts` are public buckets by design.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| CI token without least privilege              | **Gap, fixed.** `ci.yml` had no `permissions:` block, so `GITHUB_TOKEN` got the repository default. It now sets `contents: read` (`pages.yml` already declared its own).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Internal files published with the site        | **Fine.** `apps/web` serves only `public/` and routes; `apps/pages` publishes only its build output, never `docs/`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Service worker caching private data / growth  | **Fine** (Phase 2). Pages cache is capped at 80 entries, old static caches are deleted on activate, `/api/*` is never cached and the page cache is emptied on sign-out.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Production console logging                    | **Fine.** No `console.log`/`console.debug` in shipped app code or `public/*.js` (lint allows only `info`/`warn`/`error`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Zoom disabled (`user-scalable=no`)            | **Fine.** Not set.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| In-app account deletion                       | **Gap (privacy/store, not a vulnerability).** `/about/account-deletion` asks people to email a request; there is no self-service deletion, although the database cascades and recordings can already be deleted in Settings. App stores accept a web request link; self-service would be better.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Manifest `id`                                 | **Fine for now.** No `id` is set, so it defaults to `start_url` (`/`), which matches the root deployment. Set it explicitly before shipping an app-store wrapper.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## Deleting a private group

**Fixed.** Deleting a private group cleared the group from its posts, which left them, their
replies and their pictures readable by anyone (recordings too, where the author allows public
sharing). `deleteGroup` now deletes a private group's posts and every reply to them in the same
transaction, and the settings page says so. Publishing a reply locks its thread
(`lockReplyTarget` in `group-access.ts`), so one sent during the deletion cannot be left behind.
An open group's posts still stay in the majlis. Tests: `private-groups.integration.test.ts` and
`e2e/groups.spec.ts`.

- **Not repaired:** posts of private groups deleted before this fix. Their link to the group is
  gone, so they cannot be told apart from ordinary posts.

## Opening a private group

**Fixed.** Opening a private group used to publish everything written in it. Now the founder
announces it, every member is notified, and it can be opened no sooner than 24 hours later
(`announceOpening`, `completeOpening` in `groups.ts`; the settings form alone cannot do it).
Posts written before it opens are stamped `members_only_until`: they and their replies stay with
their authors and the members who had joined by then, and cannot be quoted or reposted. They are
deleted, not published, if they are taken out of the group or the group is deleted. The list of
members does become public, and the notice says so on the group's page.

- **Not repaired:** groups opened before this change. Their earlier posts are already public.

## Ranked duels between friends

**Fixed.** The browser chose whether a duel between friends was ranked, so two accounts could
raise their matchmaking rating by trading wins. Those duels now have a rating and leaderboard of
their own (`duels.ladder`, `player_duel_stats.friend_*`) and never move the matchmaking rating,
the season or its achievements. Friends can still trade wins on their own ladder, and still earn
experience points.

- **Not repaired:** ratings earned from friends before this change stay as they are.

## Second review (2026-12-30)

An independent review and a second static report were checked against the code. Each fix below has
a test that fails without it, unless marked otherwise.

| Finding                                                                           | Status and fix                                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Next.js older than the December 2026 security release                             | **Fixed.** 16.5.3. Nodemailer is 11.4.1; remote `smtp://` servers must offer STARTTLS unless `?requireTLS=false` is set.                                                                                                             |
| Limits could be passed with parallel requests (50 posts at once against 20)       | **Fixed.** Posts, polls, reports, follows, recordings, duels and takedowns count in one atomic statement (`action-limits.ts`). Pending pictures are counted under a lock (`pending-images.ts`), and ones left for a day are deleted. |
| Banned readers could reply in a group                                             | **Fixed.** `bannedFromThread` in `group-access.ts`.                                                                                                                                                                                  |
| Duel turns ran library searches, and stored corrections, before checking the turn | **Fixed.** The turn is checked first.                                                                                                                                                                                                |
| Pictures were stored as sent: GPS and camera details, false sizes, pixel bombs    | **Fixed.** Decoded and re-encoded on the server (`image-upload.ts`): metadata dropped, first frame only, at most 4096 pixels a side.                                                                                                 |
| Body limits trusted `Content-Length`                                              | **Fixed.** Bytes are counted while reading (`request-body.ts`).                                                                                                                                                                      |
| Guest speech recognition had no limit off Vercel                                  | **Fixed.** Visitors share one allowance where no address can be trusted.                                                                                                                                                             |
| Raw database errors in two routes; storage probed on every health check           | **Fixed.** Fixed error codes; the probe is kept for a minute.                                                                                                                                                                        |
| No Content-Security-Policy                                                        | **Partly mitigated.** Enforced: `object-src`, `base-uri`, `form-action`, `frame-ancestors`. The fuller policy (`content-security-policy.ts`) is report-only. It allows inline scripts, because saved pages cannot carry a nonce.     |
| Pages workflow gave publishing rights to the build                                | **Fixed** (configuration, no test). Rights are on the deploy job only, checkouts keep no token, and actions are pinned to commits. Dependabot and a weekly `pnpm audit` were added.                                                  |
| Archive download could exceed its announced size                                  | **Fixed.** The manifest is checked and the download and unpacking stop at the announced size. The checksum still comes from the same bucket as the file, so it shows corruption, not who published it.                               |
| Readers' pictures piled up in the offline cache                                   | **Fixed** (no test). Their own cache of 200, emptied on sign-out.                                                                                                                                                                    |
| Static edition's worker version followed file sizes only                          | **Fixed.** It follows file contents.                                                                                                                                                                                                 |
| Local database, mail and preview servers listened on the whole network            | **Fixed** (configuration, no test).                                                                                                                                                                                                  |

Still open:

- **Fuller content policy:** the browser tests pass with it enforced, on Chromium only. Google
  sign-in, Safari and Firefox were not tried. There is no collector for its reports.
- **Pictures uploaded before this fix** keep any metadata they had.
- **The static edition shares `solimananas.github.io`** with the account's other Pages sites, so
  they share browser storage. A domain of its own would separate them.
- **A wrong-code flood can block one address from signing in** for a while. Accepted: the limits
  that cause it also stop code guessing.

### Unpublished image cleanup

Unattached images expire after 24 hours. Uploads retire at most 24 at a time; locked images
are skipped. Publishing and editing recheck ownership, attachment and expiry under row locks
before changing a post. Missing drafts return an explicit re-upload error. A per-reader limit
of 60 post-image upload attempts per hour applies before decoding, including invalid uploads.

## Re-running the checks

```bash
pnpm format:check && pnpm lint && pnpm typecheck
pnpm bootstrap          # Postgres + Mailpit
pnpm test               # includes the recording-limit and sign-in-code-limit integration tests
pnpm test:e2e
```
