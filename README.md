# Diwan · ديوان

**An Arabic-first poetry library and literary gathering.** Read verses with their sources, share poetry and recitations in المجلس, and challenge a friend or the library bot in السجال.

[Open Diwan](https://diwanlibrary.com/) · [Browse the library](https://diwanlibrary.com/library) · [Try the static edition](https://solimananas.github.io/Diwan/) · [Architecture](docs/architecture.md)

## Diwan on mobile

To test Diwan on Android, [join the testing group on Telegram](https://t.me/Diwan_Testing), then [install Diwan from Google Play](https://play.google.com/store/apps/details?id=com.diwanlibrary.twa).

|                                                                                                         Home · الرئيسية                                                                                                          |                                                                                                       Library · المكتبة                                                                                                        |                                                                                                         Majlis · المجلس                                                                                                          |                                                                                                        Duels · السجال                                                                                                        |
| :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| <img src="https://raw.githubusercontent.com/SolimanAnas/Diwan/fdc036a7650705327dee5053b8dabe529805b67c/docs/screenshots/home.jpg" alt="Diwan home with an Arabic verse, its source, and the daily poetry challenge" width="190"> | <img src="https://raw.githubusercontent.com/SolimanAnas/Diwan/fdc036a7650705327dee5053b8dabe529805b67c/docs/screenshots/library.jpg" alt="Arabic poetry library with search, browsing filters, and poet listings" width="190"> | <img src="https://raw.githubusercontent.com/SolimanAnas/Diwan/fdc036a7650705327dee5053b8dabe529805b67c/docs/screenshots/majlis.jpg" alt="Majlis community feed showing an attributed quote and a sample discussion" width="190"> | <img src="https://raw.githubusercontent.com/SolimanAnas/Diwan/fdc036a7650705327dee5053b8dabe529805b67c/docs/screenshots/duels.jpg" alt="Duel lobby showing ranking, optional voice setup, and opponent choices" width="190"> |

_Screenshots from a local demo. Accounts, activity, and displayed corpus counts are demo data, not production figures._

## Library on desktop

[![Live Diwan library with Arabic search and browsing controls](docs/screenshots/library-desktop.jpg)](https://diwanlibrary.com/library)

## What you can do

- **Read and discover.** Browse by poet, era, meter, or rhyme. Search Arabic text without typing diacritics. Verse pages retain the original wording, صدر and عجز, and source information where available.
- **Take the library offline.** The curated online selection is separate from the downloadable archive of **over one million verses**. Install the archive when browser storage supports it. Inclusion in either collection does not itself mean a text is verified.
- **Join the majlis.** Post poetry, thoughts, or recitations; join groups; follow readers; and save items to مكتبتي. Attribution labels distinguish verified text, uncertain matches, and original work.
- **Play السجال.** Practice against the library bot, invite a friend, or enter ranked matchmaking. Play by typing or use the optional on-device voice model. Typed input remains available without a microphone or model download.
- **Make Diwan your own.** Use the Arabic right-to-left interface in Warm, Light, Dark, or system appearance, and adjust the reading size without changing the text.

## Run locally

**Requirements:** Node.js 22 (22.12+), pnpm 10, and Docker with Compose.

```sh
pnpm install
cp .env.example .env
# Set BETTER_AUTH_SECRET in .env to a fresh value, for example:
# openssl rand -base64 32
pnpm bootstrap
pnpm dev
```

Open [the local app](http://localhost:3000). Local email sign-in codes are delivered to [Mailpit](http://localhost:8025). To populate the local majlis with fictional readers and sample posts, run `pnpm db:seed-demo`.

| Command                                              | What it does                                                              |
| :--------------------------------------------------- | :------------------------------------------------------------------------ |
| `pnpm format:check` · `pnpm lint` · `pnpm typecheck` | Check formatting, lint, and types.                                        |
| `pnpm test` · `pnpm test:e2e`                        | Run unit/integration tests and Playwright's phone and desktop projects.   |
| `pnpm build` · `pnpm start`                          | Build and serve the full web app.                                         |
| `pnpm --filter pages build`                          | Build the static GitHub Pages edition.                                    |
| `pnpm db:migrate` · `pnpm db:seed`                   | Apply database migrations and load reference data and the tracked corpus. |

Playwright resets, migrates, and seeds its **test database**. Keep `TEST_DATABASE_URL` separate from any production database. Runtime variables, including email, optional OAuth, audio storage, and the archive/model locations, are documented in [`.env.example`](.env.example).

## How it fits together

| Area                                                                  | Where to look                                                                                                                  |
| :-------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- |
| Full Next.js app: library, accounts, majlis, and duels                | [`apps/web`](apps/web)                                                                                                         |
| Static edition: browsing and offline reading without a server account | [`apps/pages`](apps/pages), [static edition guide](docs/static-edition.md)                                                     |
| PostgreSQL, Drizzle, migrations, and rights-aware import/export       | [`packages/db`](packages/db), [data model](docs/data-model.md)                                                                 |
| Browser SQLite/WASM archive and device checks                         | [`packages/archive-client`](packages/archive-client), [archive testing](docs/archive-device-testing.md)                        |
| Arabic normalization, verse matching, and duel rules                  | [`packages/arabic`](packages/arabic), [`packages/matching`](packages/matching), [`packages/duel-engine`](packages/duel-engine) |
| Brand tokens, audio, and speech-provider adapters                     | [`packages/brand`](packages/brand), [`packages/recognition`](packages/recognition)                                             |

Start with the [architecture guide](docs/architecture.md) or the [corpus and rights policy](docs/corpus-and-rights.md). For deployment and moderation, see the [known limitations](docs/known-limitations.md), [security review](docs/security-audit.md), and [voice and duel guide](docs/voice-and-duels.md). The static edition does not sync your account or community activity with the full app.
