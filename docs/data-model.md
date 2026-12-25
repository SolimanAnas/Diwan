# Data model (schema v1)

Source of truth: `packages/db/src/schema/*.ts`. Migrations: `packages/db/migrations`.
Column names are snake_case in Postgres and camelCase in TypeScript.

Milestone 1 created every table so that the trust rules were fixed early;
each milestone since has refined the tables it builds on. All of them are in
use as of Milestone 4 (voice duels).

## Identity

| Table                                                           | Purpose                                                                                                 |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `users`, `sessions`, `accounts`, `verifications`, `rate_limits` | Better Auth. `users.role` (user, moderator, admin) is server-controlled.                                |
| `profiles`                                                      | Public literary identity: `handle` (`^[a-z0-9_]{3,20}$`, unique), `display_name` (1–50), `bio` (≤ 280). |
| `profile_favorite_poets`, `profile_interests`                   | Favourite poets, and interests (themes).                                                                |
| `follows`, `blocks`                                             | Social graph. Self-follow and self-block are rejected.                                                  |
| `consents`                                                      | Versioned, revocable consent: `audio_recording`, `audio_public_sharing`, `audio_evaluation`.            |

## Corpus

```
eras ─┐            meters ─┐        themes ─┐
      ▼                    ▼                ▼
    poets ──< poems >── sources       poem_themes
                │
                └──< verses ──< verse_variants (روايات, each with its own source)
```

- `sources` record kind, title, URL, `revision` (for example a wiki oldid),
  licence, and the source's own `rights_status`.
- `poems` record:
  - `rights_status`;
  - `attribution_confidence`: established ثابت, attributed منسوب, disputed
    مختلف فيه, unknown مجهول;
  - `verification_status` and `verified_at`;
  - `text_origin`: copied from the source, or our own editorial
    transcription;
  - `is_published`.
- `poems.slug` is the stable URL identifier (`/poems/<slug>`).
  `poems.rhyme_letter` and `verses.rhyme_letter` are stored as written; a
  hamza رويّ stays «ء».
- Verse ids are kept stable by the importer across re-imports.
- `verses` keep the canonical `sadr` and `ajuz` exactly as entered, plus derived
  `sadr_norm`, `ajuz_norm`, `text_norm`, `phonetic_key`, `first_letter`, and
  `rhyme_letter`.
- The curated library is served from its files (`packages/db/seed/corpus/*.json`), with the
  ids recorded in `packages/db/seed/library-ids.json`; the database holds the same rows because
  posts, saved items and duels point at them. See "The library ships with the site" in
  `architecture.md`.
- The optional 1M+ classical archive (`scrapper/scrapper_2/poets` via
  `pnpm --filter @workspace/db import:scrapper2`, stored under
  `sources.import_key = 'scrapper2-classical-archive'`) can be imported into PostgreSQL to export the
  offline edition. The site's own pages do not read it from there.

Constraints that encode the trust policy:

- A published poem must be `public_domain` or `licensed`.
- `verified` requires `verified_at`.
- A poem without a poet must have `unknown` attribution.
- A poet biography requires a source.

## Social

| Table            | Purpose                                                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `posts`          | `kind`: verse, poem, original, thought, recitation. `attribution` label: verified, likely, unverified, original. Replies are posts with `reply_to_id`. |
| `post_reactions` | Likes (`reaction_kind`, extensible).                                                                                                                   |
| `saved_items`    | Exactly one target: a post or a corpus verse.                                                                                                          |

Constraints on posts:

- `poetry_lines` holds the author's poetry as structured lines (`[{ sadr,
ajuz }]`, 1–60 lines), so a verse never has to be parsed back out of free
  text. `body` is prose: a thought, or a caption.
- `match_score` and `matcher_version` record how the label was decided.
- «موثّق» and «مرجّح» carry a corpus link; «غير موثّق» and «نص أصلي» do not
  (`posts_corpus_link_matches_label`).
- Own writing (original, thought) is always labelled original. The original
  label is only allowed on own writing or a recitation of it.
- Verse and original posts need poetry; a thought needs prose; a recitation
  needs audio.
- `verse_id` and `poem_id` are `ON DELETE RESTRICT`. Removing a quoted verse is
  an editorial decision, never a silent relabel.
- Replies have `reply_to_id` and `thread_root_id`.
- Deletion is soft (`deleted_at`). Moderation sets `moderation_state` to
  hidden or removed.

## Audio and recognition

| Table                 | Purpose                                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `audio_assets`        | Private by default. Linked to the consent it was recorded under. `delete_after` drives retention.                |
| `transcripts`         | ASR output or a user correction (`corrects_id`). Raw provider output kept. `is_mock` marks the development mock. |
| `recognition_results` | Decision (verified, likely, no_match, failed), confidence, ranked candidates, matcher version.                   |

## Duels

| Table                 | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `duels`               | Mode, house rules (JSON), visibility, invite code (required when private), `is_ranked`, `season_id`, `settled_at`, status, engine version, latest snapshot, `last_event_seq`, `deadline_at` (when the current phase expires; indexed for active duels).                                                                                                                                                                                                                                                         |
| `duel_participants`   | Seats; human or `library_bot` (a bot never has a user); strikes, score, result, `rating_before`, `rating_after`, `rating_delta`, `xp_earned`; `recap_consent_at` (agreed to publish the recap; public only when every human has) and `recap_include_audio`.                                                                                                                                                                                                                                                     |
| `duel_turns`          | One row per turn: required letter, audio, latest transcript and recognition, final text, `text_source` (speech, corrected, typed, library), `review_outcome` (accepted, challenged, expired, library_bot), verdict (including `disputed` and `accepted_unverified`), deadline. `verse_id` is set only for a valid turn whose text is a verified corpus verse; checks enforce that, and that a valid turn of typed or corrected text was reviewed. A `pending` row exists while a recording is being recognised. |
| `duel_events`         | Append-only log keyed by `(duel_id, seq)`, gap-free: every engine event with its actor. Used for audits, disputes, and recaps.                                                                                                                                                                                                                                                                                                                                                                                  |
| `duel_seasons`        | Competitive seasons (`slug`, `name_ar`, `status` in `upcoming` / `active` / `ended`, `starts_at`, `ends_at`).                                                                                                                                                                                                                                                                                                                                                                                                   |
| `player_duel_stats`   | Lifetime competitive stats per user: `rating`, `peak_rating`, `ranked_played`, `xp`, `wins`, `losses`, `draws`, `current_streak`, `best_streak`.                                                                                                                                                                                                                                                                                                                                                                |
| `season_standings`    | Per-season leaderboard standings keyed by `(season_id, user_id)` with seasonal `rating`, `peak_rating`, `ranked_played`, `xp`, `wins`, `losses`, `draws`.                                                                                                                                                                                                                                                                                                                                                       |
| `duel_queue`          | Persistent ranked matchmaking queue keyed by `user_id` (`mode`, `rating`, `status` in `waiting` / `matched` / `cancelled` / `expired`, `duel_id`, `joined_at`, `last_heartbeat_at`, `expires_at`).                                                                                                                                                                                                                                                                                                              |
| `player_achievements` | Unlocked competitive achievements per user (`user_id`, `achievement_key`, optional `season_id`, `unlocked_at`), unique on `(user_id, achievement_key)`.                                                                                                                                                                                                                                                                                                                                                         |

`duels.state` holds the engine snapshot (`packages/duel-engine → DuelState`).
Commands lock the duel row, so the snapshot, the log, scores and turn rows
always change together.

## Trust and safety

| Table                | Purpose                                                                                                                                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reports`            | Target type and id (survives deletion of the target); reason (`wrong_attribution`, `wrong_text`, `wrong_metadata`, `copyright`, …); suggested correction; https reference link; status; resolution note. |
| `moderation_actions` | Who did what to which target, and why.                                                                                                                                                                   |
| `takedown_requests`  | Copyright claims; claimants need no account. A good-faith statement is required.                                                                                                                         |
| `audit_events`       | Append-only security and trust log.                                                                                                                                                                      |
