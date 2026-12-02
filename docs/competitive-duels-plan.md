# Diwan Duels: Competitive Progression Plan

## Vision

Turn Diwan's poetry duels (`السجال`) into a competitive literary league:

**Core loop:** Challenge → Recite → Win/Lose → Earn points → Rank up → Unlock badge → Challenge stronger poets.

- **Rating** measures skill and drives ranked matchmaking and leaderboards.
- **XP** measures participation and dedication across ranked, casual, bot, and daily play.
- **Badges** are the visible symbol of achievement beside player names.

## Competitive Rules & Fairness

1. **Human ranked duels only affect rating** (`duels.is_ranked = true` with human opponents and at least 1 completed turn).
2. **Bot duels and casual friend duels award XP only** and never alter competitive rating or `ranked_played`.
3. **ELO calculation**:
   - Provisional `K = 40` for a player's first 10 ranked duels, then `K = 24`.
   - Initial rating `1000`, minimum floor `100`.
4. **Anti-farming decay**: repeated ranked matches against the same opponent within 24 hours scale rating delta by `1.0` (0–1 prior), `0.5` (2 prior), `0.25` (3 prior), and `0` (4+ prior).
5. **Fair abandonment**: 0-turn forfeits result in `0` rating change; forfeits/timeouts after at least 1 completed turn settle as a standard loss.
6. **Lifetime vs. seasonal separation**: lifetime records live in `player_duel_stats`, while seasonal ratings and standings live in `season_standings` linked to `duel_seasons`.
7. **Deterministic authority**: `packages/duel-engine` decides all outcomes; AI/ASR models never independently decide a ranked winner.

## Rank Ladder

| Rank (Arabic)  | English Title    | Rating      |
| -------------- | ---------------- | ----------- |
| مبتدئ          | Novice           | 0–799       |
| راوية          | Narrator         | 800–999     |
| شاعر           | Poet             | 1,000–1,199 |
| فارس القافية   | Knight of Rhyme  | 1,200–1,399 |
| أمير الشعر     | Prince of Poetry | 1,400–1,599 |
| أسطورة الديوان | Diwan Legend     | 1,600+      |

## Phased Implementation Plan

### Phase 1 — Foundation & Transactional Settlement ✓

- Pure progression engine in `packages/duel-engine/src/progression.ts` (ELO, rank ladder, progress to next rank, anti-farming decay, XP).
- Schema & migration (`packages/db/migrations/0008_competitive_progression.sql`): `duel_seasons`, `player_duel_stats`, `season_standings`, `duels.is_ranked` / `season_id` / `settled_at`, and `duel_participants` progression snapshots.
- Idempotent settlement (`settleFinishedDuel` in `apps/web/src/lib/duels/settlement.ts`) shared by normal duel completion and `sweepExpiredDuels`.
- Ranked/casual toggle on friend invites (`new-duel-form.tsx`), `RankBadge` component, and post-duel progression summary in `duel-room.tsx`.

### Phase 2 — Ranked Matchmaking Queue ✓

- Persistent `duel_queue` table (`packages/db/migrations/0009_matchmaking_queue.sql`) with atomic `FOR UPDATE SKIP LOCKED` opponent matching (`apps/web/src/lib/duels/matchmaking.ts`).
- Supports `last_letter` and `same_letter`, initial rating band `±150` expanding linearly to `±400` over 30s, self-match/block protection, cancellation, 90s timeout, 25s stale-heartbeat cleanup, and reconnect recovery via `GET/POST/DELETE /api/duels/queue`.
- Transparent 6-tier rank badge sprite sheet (`/brand/rank-badges.png`) wired into `apps/web/src/components/rank-badge.tsx`, `RankedQueueCard` (`apps/web/src/app/duels/(lobby)/ranked-queue-card.tsx`), and post-duel results.

### Phase 3 — Duel Career Profile ✓

- Dedicated Duel Career tab on `/u/[handle]?tab=duels` (`apps/web/src/lib/duels/career.ts`, `apps/web/src/app/u/[handle]/page.tsx`) showing current rank & rating (`RankBadge`), peak rating, W/L/D, win rate, best streak, favorite mode, total XP, unlocked achievements, and last 10 duels with rating deltas and privacy-respecting recap links.

### Phase 4 — Seasons, Leaderboard & Achievements ✓

- Seasonal & All-Time leaderboard page (`/duels/leaderboard`, linked from `/duels`) with 6–8 week themed seasons (e.g. `موسم المعلّقات`, `موسم المتنبي`, `موسم القافية الذهبية`).
- Season rollover job (`pnpm duels:season-rollover` / `rolloverSeason` in `apps/web/src/lib/duels/settlement.ts`) that ends the active season, activates the next themed season, soft-resets seasonal ratings toward `1000` (`50%` carryover), and preserves lifetime `player_duel_stats`.
- Event-driven achievements (`packages/db/migrations/0010_achievements.sql`, `apps/web/src/lib/duels/achievements.ts`) unlocked automatically during duel settlement.

## Operations & Scheduling

1. **Expired duel sweeps**:
   - Configure `CRON_SECRET` in production and call `POST /api/duels/sweep` with `Authorization: Bearer <CRON_SECRET>` every 1–5 minutes (or run `pnpm duels:sweep` via a cron/worker).
   - Both normal completion and `sweepExpiredDuels` execute `settleFinishedDuel` inside a locked transaction, so duplicate sweeps are safe and idempotent.
2. **Matchmaking queue cleanup**:
   - `cleanupStaleQueueEntries` runs automatically inside every `enqueueRankedMatch` and `pollRankedQueue` transaction, expiring entries past `expires_at` (90s) or with a stale `last_heartbeat_at` (>25s). No separate queue-cleanup cron is required.
3. **Season rollover**:
   - Run `pnpm duels:season-rollover` manually or via a scheduled 6–8 week maintenance job (after taking a database backup). `rolloverSeason` locks the active season row with `FOR UPDATE`, ends it, creates the next themed active season, and carries over `50%` of each player's seasonal rating delta from `1000`.
