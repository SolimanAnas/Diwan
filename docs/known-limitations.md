# Known Limitations

This document records the current operational and product limitations before a public production launch.

## 1. Audio Storage (Local Disk vs S3-Compatible Object Storage)

- **Current state:** `packages/recognition` supports both `LocalDiskStorage` (`AUDIO_STORAGE_DIR`, `durableAndShared: false`) and `S3AudioStorage` (`AUDIO_S3_ENDPOINT`, `AUDIO_S3_BUCKET`, `AUDIO_S3_ACCESS_KEY_ID`, `AUDIO_S3_SECRET_ACCESS_KEY`, `durableAndShared: true`).
- **Limitation:** When `AUDIO_S3_*` is not configured, recordings fall back to local disk, which `/api/health` flags as `audioStorage.durableAndShared: false`.
- **Required for multi-instance production:** Configure `AUDIO_S3_*` (AWS S3, Cloudflare R2, MinIO, etc.) so recordings survive container restarts and work across horizontal replicas.

## 2. Speech Recognition (ASR)

- **Current state:** `SPEECH_PROVIDER` defaults to the labelled `mock` provider, which returns an empty transcript and prompts the reciter to type or confirm the verse. An OpenAI-compatible adapter is implemented and can be benchmarked with `pnpm eval:asr`.
- **Limitation:** Live voice transcription accuracy on classical Arabic poetry (with _tashkeel_ and melodic recitation) has not yet undergone a full consented-audio provider bake-off.

## 3. Scheduled Maintenance Jobs

- **Retention purge:** Expired private duel audio (30-day retention) is purged by `pnpm audio:purge`, which must be scheduled externally (cron / systemd / GitHub Actions).
- **Duel sweeper:** Abandoned or disconnected active duels whose phase deadline has passed are resolved by `pnpm duels:sweep` or `POST /api/duels/sweep` (authenticated with `CRON_SECRET`), which must also be scheduled externally.
- **Season rollover:** Competitive duel seasons (`6–8` weeks) are rotated by running `pnpm duels:season-rollover` manually or on a scheduled maintenance window after a database backup.

**2026-12-12 verification:** The maintainer reported the audio and duel operations check working, including the recording and scheduled-maintenance follow-up. This is a maintainer-reported result; no independent job timestamps or storage measurements were captured in this check. The configuration requirements above still apply to new deployments.

## 4. Abuse Limits That Depend on the Host

- **Trusted client IP:** per-visitor limits in the app (currently the takedown form) only work on Vercel, where `x-vercel-forwarded-for` is set by the platform. On any other host they are skipped, because a caller can forge `X-Forwarded-For`; Better Auth's own per-IP sign-in limit has the same dependency.
- **Takedown form:** the global cap (30 an hour) can still be filled by a sender with many IPs, closing the form for an hour. Refusals point to the support address. See `docs/security-audit.md`.

## 5. Static Edition (`apps/pages`)

- **Scope:** Builds from the tracked curated JSON corpora (`packages/db/seed/corpus/*.json`, 3,345 verified verses) so the shell and search index stay light enough to store for offline use. Sign-in (a browser session), the مجلس (sample posts plus your own), duels against the virtual opponent, the daily challenge and «مكتبتي» all run locally; see `docs/static-edition.md`.
- **Limitation:** Real posts, duels with people, voice recitation, ranked rating and the full 1M+ `scrapper_2` archive (not tracked in this repository) require `apps/web` with PostgreSQL. All static-edition data is per browser and is lost when site data is cleared.
