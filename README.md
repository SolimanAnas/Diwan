# Arabic poetry social platform

A literary gathering (مجلس) for Arabic poetry: read verified poetry, publish and
answer in verse, and duel by voice in السجال الشعري. Arabic-first, RTL,
mobile-first, built as a web app (PWA).

> **Working name.** The product name, tagline, colours and icons live in
> [`packages/brand`](packages/brand/src/config.ts). Override them per deployment
> with `NEXT_PUBLIC_BRAND_*` variables. Nothing else hard-codes the name.

**Status: Milestone 1 (foundation) is complete.** The next milestone is the
library. See [`docs/product-brief.md`](docs/product-brief.md).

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
- **Database schema v1** for identity, corpus, social, audio, duels and
  moderation, with trust rules enforced as constraints.
- **A cited public-domain seed** of 8 verses, loaded through a validated,
  rights-aware import pipeline.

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

| Command                                        | What it does                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------ |
| `pnpm dev`                                     | Run the web app in development.                                          |
| `pnpm build` / `pnpm start`                    | Production build and server.                                             |
| `pnpm lint` / `pnpm typecheck` / `pnpm format` | Code quality.                                                            |
| `pnpm test`                                    | Unit tests, plus database integration tests (need `TEST_DATABASE_URL`).  |
| `pnpm test:e2e`                                | Playwright on phone and desktop profiles against a fresh test database.  |
| `pnpm db:up` / `pnpm db:down`                  | Start or stop Postgres and Mailpit (Docker Compose).                     |
| `pnpm db:generate`                             | Generate a migration after changing `packages/db/src/schema`.            |
| `pnpm db:migrate` / `pnpm db:seed`             | Apply migrations, or import reference data and the corpus.               |
| `pnpm db:reset`                                | Drop, migrate and seed the **local** database (refuses non-local hosts). |

## Repository layout

```
apps/web            Next.js app (pages, server actions, API routes, e2e tests)
packages/arabic     Arabic text utilities (no dependencies)
packages/brand      Brand configuration and colour tokens
packages/db         Schema, migrations, client, corpus import, seed data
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

## Known limitations (Milestone 1)

- The library, feed, voice and duels are not built yet; only their schema
  exists. The interface shows nothing for them: no placeholder buttons.
- Sign in with Apple is not configured. Better Auth supports it, so adding it
  needs an Apple developer account, not a redesign.
- The seed is deliberately tiny (8 verses). Print-edition citations and meter
  patterns come in the editorial pass (Milestone 2).
- There is no offline support or service worker yet. The web app manifest and
  icons are in place for installation.
- Display numerals default to Arabic-Indic. This is a brand setting, not yet a
  per-reader preference.
