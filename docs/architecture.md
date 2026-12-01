# Architecture

Status: Milestones 1 (foundation), 2 (library) and 3 (social) are implemented. Later
milestones are described here so that today's decisions make sense; they are
plans, not code.

## Stack

| Layer    | Choice                                                                                                        | Why                                                                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Client   | **Next.js 16 (App Router) + React 19 + TypeScript**, as a mobile-first PWA                                    | Server-rendered poetry, poet, profile, and recap pages can be shared and indexed. Browser recording works on iOS Safari and Android. One codebase. |
| Styling  | **Tailwind CSS v4** with logical properties (`ps-`, `me-`, `start-`), design tokens from `packages/brand`     | RTL is correct by construction; colours and name are swappable in config.                                                                          |
| Fonts    | Self-hosted **Amiri** (verse, headings) and **IBM Plex Sans Arabic** (interface), both OFL, via `@fontsource` | No runtime font requests; Amiri is a Naskh revival suited to diacritised verse.                                                                    |
| Database | **PostgreSQL 16 + Drizzle ORM**, `pg_trgm` for Arabic search                                                  | One store for relational data and search at MVP scale; SQL migrations in git.                                                                      |
| Auth     | **Better Auth** (library, data in our Postgres): email one-time code + Google                                 | No vendor lock-in. Sessions can authorise SSE streams later. Apple is a configuration addition, not a redesign.                                    |
| Mail     | SMTP via Nodemailer; **Mailpit** locally                                                                      | Any provider works; local mail is visible at http://localhost:8025.                                                                                |
| Tests    | Vitest (unit, integration against real Postgres), Playwright (phone and desktop)                              | The behaviour that matters (normalisation, trust constraints, RTL flows) is tested at the right level.                                             |
| Monorepo | pnpm workspaces; internal packages ship TypeScript source (no build step)                                     | Simple; Next.js transpiles workspace packages.                                                                                                     |

### Packages

```
apps/web          Next.js app: pages, server actions, route handlers
packages/arabic   Arabic text: normalisation, letter rules, verse splitting (no dependencies)
packages/brand    Product name, tagline, colour tokens, assets
packages/db       Drizzle schema, migrations, client, corpus import and seed
```

`packages/matching` scores verse matches (word alignment plus phonetic
alignment) and makes conservative decisions; see _Attribution of posts_.

Planned, each created when its milestone starts (no speculative packages):
`packages/duel-engine` (pure rules, M5), `packages/recognition` (ASR adapters
and evaluation harness, M4; it reuses `packages/matching`).

## Request flow (today)

```
Browser (PWA)
  │  HTTPS: pages (server-rendered), server actions, /api/*
  ▼
apps/web (Node.js, Next.js)
  ├─ /api/auth/*          Better Auth (email codes, Google, sessions, rate limits)
  ├─ /api/verses/random   random verified verse with provenance
  ├─ /api/health          readiness (database reachable)
  └─ server actions       onboarding, profile updates (validated with Zod)
  ▼
PostgreSQL ── users, sessions, profiles, corpus, (social, audio, duels, moderation: schema ready)
SMTP ───────── sign-in codes
```

## Real-time transport for السجال (decision)

**Decision: no separate WebSocket service for the MVP.** Use HTTP commands
(server actions or route handlers) plus **Server-Sent Events**, with
**PostgreSQL as the source of truth** and `LISTEN/NOTIFY` for fan-out.

Why this fits:

- The approved MVP duel is turn-based: record → upload → transcribe → match →
  validate → next turn. Clients send a few commands per minute, and the server
  pushes state changes. That is exactly what SSE does well.
- **Server authority stays intact.**
  - Every command runs in a transaction that locks the duel row
    (`SELECT … FOR UPDATE`).
  - The command is passed through the pure engine, `(state, event, now) → (state, effects)`.
  - The result is appended to `duel_events` with the next `seq`, then a
    `NOTIFY` is sent after commit.
- **Reconnection is built in.** SSE reconnects automatically with
  `Last-Event-ID`. The server replays `duel_events` after that `seq`, then
  streams new events.
- **Timers stay on the server.**
  - `deadline_at` is stored on the turn.
  - Expiry is applied idempotently by whichever comes first: the next command,
    or a scheduled job at the deadline.
  - Clients only render a countdown, offset by the server clock.
- **Horizontal scaling.** Each app instance holds one `LISTEN` connection.
  Instances fan out to their own SSE clients, so no Redis and no sticky
  sessions are needed.

**What a separate WebSocket service would cost (documented, not adopted):**

- A second deployable: build, deploy, health checks, logs, alerts.
- Sticky routing, or a Redis pub/sub layer, once there is more than one
  instance.
- A separate auth handshake (short-lived tokens minted by the web app).
- Its own scaling, connection limits, and graceful-drain logic on deploy.
- Typical hosting cost: one more small always-on container (about $5–15/month at
  launch) plus Redis when scaled. More importantly, a second place for bugs in
  game integrity.

**When to revisit:**

- Live audio rooms (these will use LiveKit, which brings its own WebRTC
  transport anyway).
- High-frequency spectator reactions at a scale where SSE plus Postgres fan-out
  is measured to be insufficient.
- Interaction that needs sub-100 ms client-to-server messaging.

Hosting implication: the web app runs as a **long-lived Node.js process**
(container on Fly.io, Railway, Render, or a VM), not as short-lived serverless
functions, because SSE streams stay open.

## Recognition pipeline (Milestone 4 plan)

```
record (consent gate, client VAD trim, ≤ 20 s)
  → upload to private bucket (signed URL)
  → ASR adapter  (mock by default; real providers behind the same interface)
  → normalise    (packages/arabic: normalizeForSearch + phoneticKey)
  → retrieve     (pg_trgm on verses.text_norm and verses.phonetic_key; also each hemistich)
  → re-rank      (word alignment, coverage, order, phonetic similarity)
  → decide       verified | likely | no_match | failed, with confidence
```

Rules:

- The mock provider is **labelled as mock**: `transcripts.is_mock = true`, and
  the UI says so. It is never presented as real recognition.
- An LLM never produces an attribution. _Verified_ requires a strong match
  **and** a verified corpus record.
- Low confidence never disqualifies a player. It leads to transcript
  correction, then opponent acceptance, then `disputed` or
  `accepted_unverified`.
- Providers are compared with the evaluation harness on consented recordings:
  - character and word error rate, ignoring diacritics;
  - top-1 and top-5 verse match;
  - false-attribution rate;
  - p50 and p95 latency;
  - cost per minute.

## Search

- Canonical text is never modified. The derived columns `sadr_norm`,
  `ajuz_norm`, `text_norm`, `phonetic_key` and `first_letter` are computed by
  `packages/arabic` at import time.
- `pg_trgm` GIN indexes back partial, diacritics-insensitive and
  spelling-variant-tolerant search (`similarity`, `word_similarity`, `%`).
- **Library search (`apps/web/src/lib/library.ts`).**
  - The query is normalised with the same function as the corpus.
  - A verse matches when its `text_norm` contains the query, or when it is a
    close fuzzy match (`query <% text_norm`). It also matches when the poet's
    name or the poem's title contains the query.
  - Ranking: text containment first, then word similarity, then poet and poem
    order.
  - Filters (poet, era, meter, rhyme letter) are plain `WHERE` clauses.
  - Pagination is by offset (at most 50 pages of 20), with a window count for
    the total.
  - Only published, non-rejected poems are ever returned.
- **URLs carry the whole search** (`/library?q=&poet=&era=&meter=&rhyme=`). The
  form is a GET form, so results can be shared and the filters work without
  JavaScript.
- **Locale requirement:** `pg_trgm` only treats Arabic letters as word
  characters when the database `LC_CTYPE` is a real UTF-8 locale (for example
  `en_US.UTF-8`), not `C`.
  - Docker Compose and CI create the database this way.
  - An integration test (`show_trgm` on Arabic) guards it.
  - Check this when choosing a managed Postgres provider.

## Attribution of posts (Milestone 3)

**Retrieval** (`apps/web/src/lib/attribution.ts`): up to 12 corpus verses are
found by trigram similarity on `text_norm` and on `phonetic_key`, using both
whole-string and word similarity.

**Scoring** (`packages/matching`):

- Each candidate is compared with an order-preserving word alignment (weighted
  LCS). Each aligned word counts by its edit similarity, if that is at least
  0.7.
- The phonetic key is aligned the same way, weighted at 0.95.
- When a single line is given, it is tried as the whole verse and as each
  hemistich, with a small penalty for a partial match.

**Decision:**

| Outcome  | Conditions                                                                                                       |
| -------- | ---------------------------------------------------------------------------------------------------------------- |
| verified | score ≥ 0.9, an unambiguous best (lead ≥ 0.04 over the runner-up, or ≥ 0.985), and the corpus record is verified |
| likely   | otherwise, if any candidate scores ≥ 0.7                                                                         |
| none     | no candidate scores ≥ 0.7                                                                                        |

Thirteen tests cover the edge cases, including two poems that share a
hemistich.

**Publishing** (`publishPost`):

- The server always re-runs the match. The client only reports which
  suggested verse the reader confirmed.
- A confirmed suggestion is labelled «مرجّح», never «موثّق».
- Original poetry is refused if any line matches the corpus at the verified
  threshold.

## Development notes

- **`turbopackFileSystemCacheForDev` is off** as a precaution against an
  intermittent hot-reload loop that was not reliably reproducible.
  `pnpm dev:clean` clears the build directories if a loop appears.
- **`experimental.mcpServer` is off** in `next.config.ts`.
  - When on (the default in Next.js 16), `next dev` appends every request to
    `<distDir>/dev/logs/next-development.log`.
  - With the Turbopack root at the monorepo root, the watcher picks up those
    writes, rebuilds, and reloads open pages. Each reload logs another request,
    so the loop never ends.
- **End-to-end tests write their artifacts outside the repository**
  (`playwright.config.ts → outputDir`) for the same reason.
- **The test server uses its own build directory** (`NEXT_DIST_DIR=.next-e2e`),
  so it can run beside `pnpm dev`.

## Security and privacy

- **Authorisation on the server:**
  - Pages use `requireUser` / `requireProfile`.
  - Server actions re-check the session.
  - Next.js server actions also verify `Origin` against `Host` (CSRF).
- **Sessions:**
  - httpOnly cookies set by Better Auth, secure on HTTPS origins.
  - 30-day sessions, refreshed daily.
- **Sign-in codes:**
  - 6 digits, valid for 10 minutes, at most 5 attempts.
  - Stored **hashed**.
  - Requests rate-limited per IP: `AUTH_CODE_REQUESTS_PER_MINUTE`, default 3.
  - Limits are stored in Postgres, so they hold across instances.
  - Behind a proxy, make sure `X-Forwarded-For` is set by the proxy, so that
    users are not all counted as one IP.
- **Validation:**
  - Zod on every input.
  - Handles are restricted to `[a-z0-9_]`, so they can't be spoofed with
    lookalike characters.
  - Bidi control characters are stripped from display names.
- **Database constraints back up the app:**
  - Rights: an unknown-rights poem cannot be published.
  - Labels: own writing is always labelled original, and _verified_ needs a
    corpus link.
  - Duels: a bot participant cannot have a user.
- **Headers:**
  - `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, HSTS.
  - `Permissions-Policy` limits the microphone to this origin.
  - A strict CSP with nonces is planned once the audio pipeline lands.
- **Secrets:**
  - Environment variables only; `.env` is git-ignored and `.env.example` is
    documented.
  - Builds need no secrets: configuration is validated lazily at the first
    request.
- **Audio (planned, schema ready):**
  - Private bucket and short-lived signed URLs.
  - Versioned consent records (`consents`); a separate consent is needed to
    publish a recording.
  - `audio_assets.delete_after` drives a retention job.
  - Account deletion cascades.

## Deployment

| Component  | Recommendation                                                          | Notes                                                              |
| ---------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Web app    | Container (Fly.io, Railway, Render, or a VM)                            | Long-lived Node.js process: SSE in M5. `pnpm build && pnpm start`. |
| Database   | Managed PostgreSQL 16                                                   | Must allow `pg_trgm` and use a UTF-8 non-C locale.                 |
| Mail       | Any SMTP provider                                                       | `SMTP_URL`, `EMAIL_FROM_ADDRESS`.                                  |
| Audio (M4) | S3-compatible storage (Cloudflare R2 suggested: no egress fees)         | Private bucket.                                                    |
| Region     | Start in Frankfurt (good latency to the Gulf, Levant, and North Africa) | Revisit if data-residency rules apply in a launch market.          |
