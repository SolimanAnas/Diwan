# Arabic poetry social platform

A literary gathering (مجلس) for Arabic poetry: read verified poetry, publish and
answer in verse, and duel by voice in السجال الشعري. Arabic-first, RTL,
mobile-first, built as a web app (PWA).

> **Working name.** The product name, tagline, colours and icons live in
> [`packages/brand`](packages/brand/src/config.ts). Override them per deployment
> with `NEXT_PUBLIC_BRAND_*` variables. Nothing else hard-codes the name.

**Status: Milestone 3 (social) is complete.** The next milestone is voice:
recording, speech recognition and matching recited verses. See [`docs/product-brief.md`](docs/product-brief.md).

## What works today

- **RTL shell** with Arabic typography: Amiri for verse, IBM Plex Sans Arabic for
  the interface. Light and dark themes with no flash on load. A reader-chosen
  verse size. Keyboard focus, skip link, reduced motion.
- **The verse component.** صدر and عجز stack in the staggered style on narrow
  screens, and sit side by side with a rubric marker on wide ones. The layout
  responds to the reader's verse size.
- **A home page** showing a random verified verse from the seed, with its full
  provenance: poet, poem, meter, rhyme letter, reference link, rights, and how
  it was verified. «بيت آخر» fetches another.
- **Sign in** with a 6-digit email code (Mailpit catches mail locally). Google
  sign-in appears when credentials are configured.
- **Onboarding** (name and handle), a **public profile** at `/u/<handle>`, and
  **settings** (name, bio, theme, verse size, sign out).
- **[`packages/arabic`](packages/arabic)**: tested Arabic normalisation. It
  strips diacritics, folds alef, hamza, yeh and teh-marbuta variants, removes
  invisible and bidi characters, decomposes presentation forms, handles digits,
  and builds a phonetic key for matching speech-recognition output.
- **The مجلس feed** (`/feed`): «من تتابعهم» and «اكتشف».
  - Post a verse, your own poetry, or a thought.
  - Reply in verse or prose.
  - Like, save (`/saved`), share, follow, block, and report.
- **Honest attribution on every post.** A typed verse is matched against the
  library as you type (`packages/matching`):
  - An exact, unambiguous match to a verified record is published «موثّق», in
    the library's diacritised wording, with links to the poet and poem.
  - A close match is offered for you to confirm, and becomes «مرجّح» if you do.
  - Anything else is «غير موثّق», with the poet you name shown as your claim.
  - A famous verse cannot be posted as your own poetry.
- **Literary taste on profiles:** favourite poets and poetic purposes, chosen in
  settings. Profiles also have follower counts and two tabs: all posts, and
  «من نظمه».
- **The library** (`/library`):
  - Search that ignores diacritics and spelling variants, and accepts partial
    words and close misspellings.
  - Matching on poet names and poem titles too.
  - Filters for poet, era, meter and rhyme letter, which work without
    JavaScript.
  - Browsing by era, by meter, and by rhyme letter (القوافي).
- **Poet, poem and verse pages.**
  - Poems show only the verses we have checked, with their line numbers in the
    reference, and mark gaps where verses are not published.
  - Verse pages have previous/next navigation and a share button (the system
    share sheet, or copy link).
  - Every text carries a provenance panel.
- **Reporting errors** («بلّغ عن خطأ»):
  - Signed-in readers report wrong attribution, wording, details or copyright,
    with a suggested correction and a reference link.
  - Rate-limited, duplicate-aware and audited.
- **Copyright takedown requests** at `/about/takedown`, no account needed.
- **A moderation queue** at `/moderation`, now also for posts and profiles
  (hide, remove or restore a post):
  - For moderators and admins only (`pnpm db:role`); a 404 for everyone else.
  - Closing an item requires a note, which goes into the audit log.
- **Database schema** for identity, corpus, social, audio, duels and
  moderation, with trust rules enforced as constraints.
- **A cited public-domain seed:**
  - 70 verses, 17 poems and 15 poets across six eras.
  - Each poem is pinned to the reference revision it was checked against.
  - Loaded through a validated, rights-aware import pipeline that keeps verse
    ids stable across re-imports.

## Quick start

Requirements: Node.js ≥ 22.12, pnpm 10, Docker.

```bash
pnpm install
cp .env.example .env
# Set BETTER_AUTH_SECRET in .env:  openssl rand -base64 32
pnpm bootstrap    # starts Postgres + Mailpit, runs migrations, seeds the corpus
pnpm dev          # http://localhost:3000
```

To sign in, enter any email address on `/sign-in`, then read the code at
**http://localhost:8025** (Mailpit).

## Scripts

| Command                                         | What it does                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------ |
| `pnpm dev`                                      | Run the web app in development.                                          |
| `pnpm dev:clean`                                | Same, from a clean build directory (use if the dev server misbehaves).   |
| `pnpm build` / `pnpm start`                     | Production build and server.                                             |
| `pnpm lint` / `pnpm typecheck` / `pnpm format`  | Code quality.                                                            |
| `pnpm test`                                     | Unit tests, plus database integration tests (need `TEST_DATABASE_URL`).  |
| `pnpm test:e2e`                                 | Playwright on phone and desktop profiles against a fresh test database.  |
| `pnpm db:up` / `pnpm db:down`                   | Start or stop Postgres and Mailpit (Docker Compose).                     |
| `pnpm db:generate`                              | Generate a migration after changing `packages/db/src/schema`.            |
| `pnpm db:migrate` / `pnpm db:seed`              | Apply migrations, or import reference data and the corpus.               |
| `pnpm db:reset`                                 | Drop, migrate and seed the **local** database (refuses non-local hosts). |
| `pnpm db:role <email> <user\|moderator\|admin>` | Grant or revoke a role (the person must have signed in once).            |

## Repository layout

```
apps/web            Next.js app (pages, server actions, API routes, e2e tests)
packages/arabic     Arabic text utilities (no dependencies)
packages/brand      Brand configuration and colour tokens
packages/db         Schema, migrations, client, corpus import, seed data
packages/matching   Verse matching with explicit confidence (typed text now, speech later)
docs/               Product brief, architecture, data model, corpus and rights policy
infra/              Local infrastructure helpers
```

## Configuration

All variables are documented in [`.env.example`](.env.example). One `.env` at the
repository root serves every package.

| Variable                                   | Required      | Notes                                                             |
| ------------------------------------------ | ------------- | ----------------------------------------------------------------- |
| `DATABASE_URL`                             | yes           | Postgres 16 with `pg_trgm` and a UTF-8, non-C locale.             |
| `BETTER_AUTH_SECRET`                       | yes           | ≥ 32 random characters.                                           |
| `APP_URL`                                  | yes           | Public origin; used for auth callbacks.                           |
| `SMTP_URL`, `EMAIL_FROM_ADDRESS`           | in production | Without SMTP in development, codes are printed to the server log. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional      | Redirect URI: `${APP_URL}/api/auth/callback/google`.              |
| `AUTH_CODE_REQUESTS_PER_MINUTE`            | optional      | Sign-in code requests per IP per minute (default 3).              |
| `NEXT_PUBLIC_BRAND_*`                      | optional      | Name, Latin name and tagline overrides.                           |

## Documentation

- [Product brief](docs/product-brief.md): vision, approved decisions, MVP scope, milestones.
- [Architecture](docs/architecture.md): stack, the real-time decision for السجال, recognition plan, security.
- [Data model](docs/data-model.md): tables and the trust rules they enforce.
- [Corpus and rights](docs/corpus-and-rights.md): sourcing policy and import format.

## Known limitations (Milestone 3)

- **Not built yet:** voice (recitations and voice replies) and duels; only
  their schema exists. The interface shows nothing for them: no placeholder
  buttons.
- **No notifications yet:** replies, likes and follows are not announced.
- **Posts cannot be edited**, only deleted. Editing would let a post's wording
  drift away from the attribution decided at publish time.
- **Seed checks:** the seed is checked against online references (Wikisource
  and Wikipedia, at pinned revisions).
  - Still needed: checking against print editions, and adding meter patterns
    with citations. This needs an editor with access to the editions.
  - Diacritics are editorial and should get a proofreading pass.
  - Meters come from editorial scansion except where the reference states one.
- **Poet biographies** are not published. We only publish a biography that
  has a cited source.
- **Apple sign-in** is not configured. Better Auth supports it, so adding it
  needs an Apple developer account, not a redesign.
- **No offline support** or service worker yet.
- **Numerals** default to Arabic-Indic. This is a brand setting, not yet a
  per-reader preference.
- **Development note:** `experimental.mcpServer` and
  `turbopackFileSystemCacheForDev` are off in `next.config.ts`, after
  intermittent dev-server reload loops in this monorepo layout. If one ever
  appears, `pnpm dev:clean` clears it.
