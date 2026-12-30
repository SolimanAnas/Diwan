# Voice and السجال

Milestone 4: turn-based, voice-first poetry duels. This page covers the rules,
how a turn travels through the system, what happens to recordings, and how to
evaluate and switch on a real speech provider.

## What players can do

- **Start a duel** at `/duels`:
  - **against a friend**, through a private invite link (`/duels/join/<code>`);
  - **against a virtual opponent** (_خصم افتراضي_, practice), at one of three
    levels: **النديم** (easy, green), **المُساجِل** (medium, amber) and
    **الجهبذ** (hard, red). It only recites verified corpus verses and is
    always labelled _خصم آلي يجيب من أبيات المكتبة_. The names are titles, not
    poets, and not an AI persona. Names and blurbs live in one constant
    (`apps/web/src/lib/duels/shared.ts → BOT_PROFILES`); the level is stored
    on the participant (`duel_participants.bot_level`, migration 0007).
    - النديم passes 20% of its turns on purpose and prefers verses whose last
      letter many verses start with (an easy reply for the player);
    - المُساجِل picks at random among the verses that fit;
    - الجهبذ never lapses and prefers verses ending on letters few verses start
      with (`apps/web/src/lib/duels/bot.ts`).
      Duels saved before levels existed show as المُساجِل.
- **Choose the rules:**
  - **بآخر حرف** (`last_letter`): each verse starts with the last letter the
    opponent's verse ended on, as pronounced (غشينا → ن, تعرفي → ف). A final
    weak letter counts only when it belongs to the word. The first verse is
    free. The UI says «آخر حرف» and «القافية» rather than the technical
    «الرويّ».
  - **بحرف واحد** (`same_letter`): every verse starts with one chosen letter.
  - Time to recite: 45, 60 or 90 seconds. Strikes that lose: 1, 2 or 3.
- **Recite** with the microphone (up to 20 seconds; listen back, re-record,
  then send), or **type** the verse instead (labelled _كتابةً_ for the
  opponent).
- **Correct the transcript**, send an unidentified verse to the opponent, or
  pass.
- **Review** the opponent's unidentified verse: accept or challenge, after
  listening to the recording.
- **Forfeit** (two-step confirmation).
- **Follow the duel live** on both phones; the room updates without reloading.
- **Manage recordings** in Settings → الصوت: consent status, withdraw consent,
  delete all recordings.

## Rules (engine `sijal-2`)

The rules live in `packages/duel-engine`: a pure, deterministic state machine
with no I/O. Same state + same command → same result. It is tested on its own
(`pnpm --filter @workspace/duel-engine test`).

A turn has up to four phases:

| Phase         | Who acts | Ends when                                                                                                                                  |
| ------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `reciting`    | reciter  | a verse is submitted (typed, or a recording arrives), the reciter passes, or time runs out (**strike**)                                    |
| `recognizing` | server   | recognition returns. The recitation clock is stopped; after 20 s without an answer the turn moves to `confirming` with an empty transcript |
| `confirming`  | reciter  | the reciter corrects the text, sends it on, or passes. On timeout the text is sent as it stands (or the turn times out if it is empty)     |
| `reviewing`   | opponent | the opponent accepts or challenges. On timeout the verse is **accepted**                                                                   |

Verdicts and points:

| Verdict               | When                                                                                                                                                             | Points | Strike | Next letter     |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -----: | :----: | --------------- |
| `valid`               | a verified corpus verse that follows the rules, and either heard unedited by recognition (or recited by the bot), or typed/corrected and then accepted on review |      2 |   —    | from this verse |
| `accepted_unverified` | not identified as a verified corpus verse; accepted on review (by the opponent, the review clock, or the bot)                                                    |      1 |   —    | from this verse |
| `disputed`            | sent for review and challenged by the opponent                                                                                                                   |      0 | **no** | unchanged       |
| `invalid`             | the reciter **confirmed** a verse that starts with the wrong letter, or repeats one                                                                              |      0 |  yes   | unchanged       |
| `passed`              | the reciter passed                                                                                                                                               |      0 |  yes   | unchanged       |
| `timed_out`           | the reciting time ran out                                                                                                                                        |      0 |  yes   | unchanged       |

The duel ends when a player reaches the strike limit (the other wins), after
30 turns (higher score wins; equal scores draw), or on a forfeit.

Fairness rules, as approved:

- **Recognition confidence never costs a strike.** Anything not identified
  with certainty, and any recorded verse that seems to break a rule, goes back
  to the reciter first (`confirming`), with the transcript and the problem
  shown. Only the reciter's own confirmation, a pass, or running out of
  reciting time leads to a strike.
- **Provider latency never costs a turn.** Once a recording arrives in time,
  the clock stops while it is recognised.
- **Typed text is always reviewed.** Only an unedited transcript of the
  recording, identified as a verified corpus verse, counts without review.
  Anything the player typed — the typed fallback, or a correction of the
  transcript — goes to the opponent, even when the library verifies the text.
  The opponent sees «النص موثّق · مكتوب» (or «نصّ صحّحه المنشد»), can listen
  to the recording if there is one, and accepts or challenges. Accepted, it
  scores as a verified verse (2); challenged, it is disputed.
- **A challenge is free for the reciter.** A disputed verse scores nothing but
  costs no strike, and the chain letter stays where it was.
- **The library bot never challenges.** Against the bot, verses that need
  review are accepted after confirmation (recorded as reviewed by the bot).
- Timeouts are applied one phase at a time, starting the next phase from the
  moment of resolution. A server pause therefore never cascades into several
  timeouts.
- A 2-second grace period absorbs network delay at every deadline.

Letters:

- First and last letters are compared by class: every alef and hamza form
  counts as ا, ى counts as ي, ة as ه (`packages/arabic → letterClass`).
- The "last letter" of an identified verse is its **رويّ** as recorded in the
  corpus. For unidentified text it is derived from the last word
  (`finalLetter`): it ignores an alef of elongation or tanween (غلابا → ب,
  غشينا → ن); it drops a final ي or و that is a suffix or an elongation
  (تعرفي → ف, حياتي → ت, قالوا → ل) and keeps one that is part of the word
  (القاضي، شافيا، حارثيّ → ي; أبو → و); final ى reads as ا.
- Repeats are detected by the corpus verse id and by the normalised صدر, so the
  same verse cannot come back with different spelling.

## How a recited turn flows

```
browser: MediaRecorder (Opus/WebM, MP4 on Safari) → listen back → send
  POST /api/duels/:id/recitation  (multipart: audio, turn, durationMs)
    ├─ checks: same origin, signed in, participant, current turn, consent,
    │          ≤ 1.5 MB, ≤ 22 s, container sniffed from bytes (WebM/Ogg/MP4)
    ├─ store privately (AUDIO_STORAGE_DIR) + audio_assets row (delete after 30 days)
    ├─ engine: received → phase "recognizing" (clock stopped)       [locked tx]
    ├─ speech provider → transcripts (source asr, provider, is_mock, raw)
    ├─ corpus retrieval + matcher → recognition_results
    └─ engine: submit → valid | confirming; the library bot answers  [locked tx]
  ← the viewer's duel view (JSON)

the other player: GET /api/duels/:id/stream (Server-Sent Events)
  ← "snapshot" whenever the duel's event counter changes
```

Every command (submit, confirm, review, pass, forfeit) runs in one
transaction that locks the duel row:

1. resolve anything that has expired (`advance`),
2. apply the command (`apply`),
3. let the library bot take its turn,
4. write the state snapshot, the event log (`duel_events`, gap-free `seq`),
   scores, and turn rows (`duel_turns`).

`duels.state` is the engine snapshot; `duel_events` is the append-only log;
`duel_turns` is a queryable record of each turn with its recording,
transcript, recognition and verdict.

### Live updates and timers

- `/api/duels/:id/stream` checks the duel's event counter once a second and
  sends the viewer's whole view when it changes. Views are small, so there is
  no event replay: a reconnecting client simply receives the current view.
- Expired phases are resolved by whichever comes first: a player's next
  command, an open stream noticing `duels.deadline_at` has passed, or someone
  opening the duel page. A duel nobody is watching stays as it was until
  someone returns; its result is settled then.
- Clients only display a countdown, corrected by the server clock sent with
  each view.

This is simpler than the `LISTEN/NOTIFY` design first planned (see
`docs/architecture.md`) and works unchanged across several app instances. The
cost is one small query per open stream per second; switch to `LISTEN/NOTIFY`
when that becomes measurable.

## Recordings and privacy

- **Consent first.** Nothing is recorded before the player accepts the
  recording terms (`consents`, kind `audio_recording`). The terms say who can
  hear the recording, whether audio leaves our servers, how long it is kept,
  and how to delete it. The consent version is the terms version
  (`AUDIO_TERMS_VERSION` in `apps/web/src/lib/voice.ts`) **plus who processes
  the audio**, e.g. `2026-12-1/mock` or
  `2026-12-1/openai-compatible@api.example.com`. Switching speech provider, or
  its host, therefore asks everyone again automatically; bump
  `AUDIO_TERMS_VERSION` when the wording changes.
- **Withdrawing consent** stops new recordings at once: the server refuses
  uploads, and the room shows the consent panel again (also mid-duel).
  Existing recordings stay until they expire or the player deletes them; the
  opponent of a past duel can still play them until then.
- **Private storage.** Files live under `AUDIO_STORAGE_DIR` (mode `0600`) and
  are only streamed by `/api/audio/:id`. That route checks that the viewer
  owns the recording or played in the duel it belongs to, and sends
  `Cache-Control: private, no-store` (it supports byte ranges for Safari).
- **Retention.** Each recording has `delete_after` = 30 days. Run
  `pnpm audio:purge` daily (cron, or your host's scheduler). It deletes the
  files and marks the rows deleted; transcripts and results stay.
- **Player controls.** Settings → الصوت: withdraw consent (no new
  recordings), or delete every recording now. Deletion removes the files and
  marks the rows deleted; a recording deleted while it is being transcribed
  stays deleted. Turn text, transcripts and results remain.
- **Evaluation needs separate consent** (`audio_evaluation`). Duel recordings
  are never used to evaluate or improve recognition without it.

### Storage across restarts and redeploys (checked)

Storage today is the server's own disk (`LocalDiskStorage`). Checked against
the production build (`next start`):

| Situation                                               | Result                                                                                                                                        |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Process restart, same `AUDIO_STORAGE_DIR`               | Recordings play as before.                                                                                                                    |
| Redeploy onto a fresh filesystem (no persistent volume) | Every earlier recording is gone: `/api/audio/:id` answers 404 and the room says «التسجيل غير متاح». Rows, transcripts and results are intact. |
| `AUDIO_STORAGE_DIR` unusable (missing, not a directory) | `/api/health` answers 503 `audio_storage`, so a deploy check fails before players do.                                                         |
| More than one app instance                              | Each instance only sees its own files: playback fails at random. Not supported.                                                               |

`/api/health` reports `audioStorage.durableAndShared: false`, and the
production server logs a warning at start.

**Production requirement before public launch: durable shared storage.**
Recordings must live in storage that survives redeploys and is shared by
every instance — S3-compatible object storage (for example Cloudflare R2 or
AWS S3) with a private bucket, server-side encryption, and a lifecycle rule
as a backstop for retention. It plugs in behind the `AudioStorage` interface
(`packages/recognition/src/storage.ts`: `put`, `get`, `delete`, `check`,
`durableAndShared`). Until then, local disk is a development limitation: if
it is used for a private beta, mount `AUDIO_STORAGE_DIR` on a persistent
volume, run a single instance, and back the volume up.

## Speech recognition

`packages/recognition` defines the provider interface (`SpeechRecognizer`:
audio in, text out; it decides nothing about verses or rules).

| `SPEECH_PROVIDER`   | What it is                                                                                                                                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mock` (default)    | **Development mock. It hears nothing**: every clip returns an empty transcript, stored with `is_mock = true`. The room says so, and the player types what they recited. The whole pipeline still runs.    |
| `openai-compatible` | Adapter for any service with the common `POST {base}/audio/transcriptions` interface (hosted APIs and self-hosted Whisper-family servers). Needs `SPEECH_API_BASE_URL`, `SPEECH_API_KEY`, `SPEECH_MODEL`. |

**No real provider has been chosen.** The HTTP adapter is tested against a
local stub only, not against a live service. Misconfiguration fails loudly;
it never falls back to the mock.

### Speech-to-text in the player's browser (while the provider is the mock)

So that duels still understand speech without a provider, the room offers to
turn the recording into text on the player's side (`useDictation` in
`apps/web/src/lib/tasmee/use-dictation.ts`). The player chooses once per
device, and can change it from the room:

- **في المتصفح**: the browser's own recogniser listens while the recorder
  runs. Instant, no download; in Chrome the audio goes to Google's speech
  service, and the choice says so.
- **على جهازك**: the poem page's on-device FastConformer model (about 131 MB,
  downloaded once, then cached) transcribes the finished clip. Fully private.
- **لا، سأكتب**: as before, the player types.

The text is sent through `submitVerseTextAction`, exactly as if the player had
typed the correction: the server matches it against the library and labels it
`corrected`, so **the opponent still reviews it** (`countsWithoutReview` only
trusts server-side speech). A client transcript is never treated as verified
speech, because the client can send any text. Fewer than three Arabic words is
treated as noise (the model invents a word or two from a cough or a tone), and
the player types instead. When a real provider is configured, its server-side
transcript is used and the browser does not transcribe.

### Evaluating a provider

1. Collect recordings **with `audio_evaluation` consent**: people reciting
   corpus verses, plus some verses that are not in the corpus.
2. Write a manifest next to the files:

   ```json
   {
     "name": "pilot-2027-01",
     "consent": "audio_evaluation consent, policy 2026-12-1, signed forms on file",
     "items": [
       {
         "id": "r001",
         "audio": "r001.webm",
         "reference": "قفا نبك من ذكرى حبيب ومنزل",
         "verseId": "<corpus verse uuid>",
         "speaker": "s01"
       },
       { "id": "r002", "audio": "r002.webm", "reference": "بيت من نظمي", "verseId": null }
     ]
   }
   ```

3. Run the same pipeline players use, once per provider:

   ```bash
   SPEECH_PROVIDER=openai-compatible SPEECH_API_BASE_URL=… SPEECH_API_KEY=… SPEECH_MODEL=… \
     pnpm eval:asr --manifest data/pilot/manifest.json --out pilot-provider-a.json
   ```

The report gives:

- **CER and WER**, after normalisation, so diacritics and hamza spelling
  don't count;
- **top-1 and top-5 identification** of corpus verses;
- the **no-match rate**;
- the **false-"verified" rate**: a verse labelled verified as the wrong
  verse. This is the costliest error;
- **p50 and p95 latency**.

Compare providers on the same manifest, and add cost per minute from their
price lists. Then switch the provider on (players are asked for consent again
automatically) and check the consent text in
`apps/web/src/app/duels/[id]/duel-room.tsx` still describes the processing.

### Adding another provider

Implement `SpeechRecognizer` in `packages/recognition/src/providers/`,
register it in `registry.ts`, add tests against a local stub, and evaluate it
as above.

## How «verified» is protected

What can make a duel verse «موثّق», and what cannot:

- **Only the server decides.** Clients send audio or text, never a
  recognition result. Every transcript, typed verse and correction goes
  through the same matcher on the server (`apps/web/src/lib/duels/recite.ts` →
  `suggestAttribution`).
- **A verified corpus record is required.** The matcher only says _verified_
  for a strong, unambiguous match to a poem that is editorially verified. The
  exact text of an unreviewed record is at best _مرجّح_ (tested).
- **Identification of the text is not verification of the recitation.** A
  verse whose text was typed or corrected is labelled «النص موثّق» with its
  source («مكتوب» or «نصّ صحّحه المنشد»), never plain «موثّق», and it always
  goes to the opponent (engine rule `countsWithoutReview`, tested).
- **Turn rows record how a verse counted.** `duel_turns.text_source` (speech,
  corrected, typed, library) and `review_outcome` (accepted, challenged,
  expired, library_bot) are stored with every resolved turn.
  `duel_turns.verse_id` is set only for a valid turn whose text is a verified
  corpus verse. Two database checks back this up: a corpus verse can only be
  attached to a valid turn, and a valid turn of typed or corrected text must
  have been reviewed (tested).
- **Corrections are kept as corrections.** A typed correction is stored as a
  `user_correction` transcript pointing at what the provider heard; mock
  transcripts are flagged `is_mock`.

## Sharing duels publicly

Finished duels can be shared as public recaps, with each player's consent;
see `docs/recitations-and-recaps.md`.

## Known limitations

- **With the mock, every human turn needs review** (every voice turn ends in
  a typed transcript), so against a friend the opponent decides every verse.
  This is by design until real recognition is evaluated.
- **Reciting only the صدر** of a corpus verse can still be identified (the
  matcher accepts a strong hemistich match).
- **The library bot** answers at once, from the 165 verified seed verses. In
  a simulation of 15-turn practice duels (the player's verses ending on
  letters in the proportions of the corpus's own rhymes), it passes in about
  1% of its turns, down from 53% with the original 70 verses. It still passes,
  and takes a strike, on letters no unused verse starts with (e.g. ث، ذ، ز، ض،
  ظ; ن and د have only three verses each).
- **No public matchmaking or spectators yet.**
- **No scheduled sweeper:** abandoned duels are settled when someone next
  opens them.
- Recordings are stored on local disk: **durable shared storage is required
  before public launch** (see _Storage across restarts and redeploys_).
- Recordings are not trimmed for silence before upload.

## Competitive progression

- **Pure engine (`packages/duel-engine/src/progression.ts`)**: computes ELO deltas, 6 rank tiers (`مبتدئ` through `أسطورة الديوان`), provisional `K = 40` for the first 10 ranked duels (`K = 24` thereafter), 24-hour repeat-opponent decay (`1.0 / 0.5 / 0.25 / 0`), and participation XP.
- **Fairness rules**: only completed human ranked duels (`is_ranked = true` with at least 1 completed turn) affect competitive rating; library-bot duels, casual friend duels, and 0-turn forfeits award XP only.
- **Lifetime vs. seasonal separation**: lifetime career stats live in `player_duel_stats`, while seasonal standings live in `season_standings` linked to `duel_seasons`.
- **Friends' ladder**: a ranked duel started with a friend (`duels.ladder = 'friends'`) moves only `player_duel_stats.friend_*`, never the matchmaking rating, the season or the `ranked_10` and rating achievements, because two friends could trade wins.
- **Idempotent settlement**: `settleFinishedDuel` (`apps/web/src/lib/duels/settlement.ts`) claims `duels.settled_at` atomically inside the same transaction used by normal duel completion and `sweepExpiredDuels`, and records unlocked `player_achievements`.
- **Ranked matchmaking (`apps/web/src/lib/duels/matchmaking.ts`)**: persistent `duel_queue` table with `GET/POST/DELETE /api/duels/queue`, `FOR UPDATE SKIP LOCKED` atomic opponent matching across `last_letter` and `same_letter`, `±150` to `±400` expanding rating window over 30 seconds, 90s timeout, 25s stale-heartbeat cleanup, and block/self-match protection.
- **Career, leaderboard & badges**: `RankBadge` renders each tier from `/brand/rank-badges.png` (`apps/web/src/components/rank-badge.tsx`); `/u/[handle]?tab=duels` shows Duel Career stats, achievements, and last 10 duels; `/duels/leaderboard` shows seasonal, all-time and friends' rankings.
- **Operations & scheduling**:
  - **Expired duel sweep**: schedule `POST /api/duels/sweep` (with `Authorization: Bearer <CRON_SECRET>`) or `pnpm duels:sweep` every 1–5 minutes to settle abandoned/timed-out duels. Stale `duel_queue` entries (`last_heartbeat_at` older than 25s or past `expires_at`) are cleaned inline on every queue `enqueue` and `poll` transaction.
  - **Season rollover**: run `pnpm duels:season-rollover` manually (or on a 6–8 week maintenance window after a DB backup) to close the active season, activate the next themed season, and soft-reset `season_standings` toward `1000` while preserving `player_duel_stats`.
- **Full roadmap**: see [`docs/competitive-duels-plan.md`](./competitive-duels-plan.md) for the complete phased competitive progression plan.
