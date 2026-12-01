# Voice and السجال

Milestone 4: turn-based, voice-first poetry duels. This page covers the rules,
how a turn travels through the system, what happens to recordings, and how to
evaluate and switch on a real speech provider.

## What players can do

- **Start a duel** at `/duels`:
  - **against a friend**, through a private invite link (`/duels/join/<code>`);
  - **against the library** (practice). The bot only recites verified corpus
    verses and is labelled _خصم آلي بأبيات المكتبة_. It is not a poet and not an
    AI persona.
- **Choose the rules:**
  - **بحرف الرويّ** (`last_letter`): each verse starts with the letter the
    previous verse ended on. The first verse is free.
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

## Rules (engine `sijal-1`)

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

| Verdict               | When                                                                                | Points | Strike | Next letter     |
| --------------------- | ----------------------------------------------------------------------------------- | -----: | :----: | --------------- |
| `valid`               | identified (_موثّق_) and follows the rules                                           |      2 |   —    | from this verse |
| `accepted_unverified` | not identified; the opponent accepted (or did not answer in time)                   |      1 |   —    | from this verse |
| `disputed`            | not identified; the opponent challenged                                             |      0 | **no** | unchanged       |
| `invalid`             | the reciter **confirmed** a verse that starts with the wrong letter, or repeats one |      0 |  yes   | unchanged       |
| `passed`              | the reciter passed                                                                  |      0 |  yes   | unchanged       |
| `timed_out`           | the reciting time ran out                                                           |      0 |  yes   | unchanged       |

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
- **A challenge is free for the reciter.** A disputed verse scores nothing but
  costs no strike, and the chain letter stays where it was.
- **The library bot never challenges.** Unidentified verses against the bot
  are accepted after confirmation.
- Timeouts are applied one phase at a time, starting the next phase from the
  moment of resolution. A server pause therefore never cascades into several
  timeouts.
- A 2-second grace period absorbs network delay at every deadline.

Letters:

- First and last letters are compared by class: every alef and hamza form
  counts as ا, ى counts as ي, ة as ه (`packages/arabic → letterClass`).
- The "last letter" of an identified verse is its **رويّ** as recorded in the
  corpus. For unidentified text it is derived from the last word
  (`finalLetter`): it ignores an alef of elongation or tanween (غلابا → ب),
  and reads final ى as ا.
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
  recording terms (`consents`, kind `audio_recording`, versioned by
  `AUDIO_POLICY_VERSION` in `apps/web/src/lib/voice.ts`). The terms say who can
  hear the recording, whether audio leaves our servers, how long it is kept,
  and how to delete it. **Bump the version** whenever any of that changes,
  for example when a real provider is switched on: everyone is asked again.
- **Private storage.** Files live under `AUDIO_STORAGE_DIR` (mode `0600`) and
  are only streamed by `/api/audio/:id`. That route checks that the viewer
  owns the recording or played in the duel it belongs to, and sends
  `Cache-Control: private, no-store` (it supports byte ranges for Safari).
- **Retention.** Each recording has `delete_after` = 30 days. Run
  `pnpm audio:purge` daily (cron, or your host's scheduler). It deletes the
  files and marks the rows deleted; transcripts and results stay.
- **Player controls.** Settings → الصوت: withdraw consent (no new
  recordings), or delete every recording now.
- **Evaluation needs separate consent** (`audio_evaluation`). Duel recordings
  are never used to evaluate or improve recognition without it.

Storage today is the server's own disk: right for one app instance. Running
several instances needs shared object storage (for example S3 or R2) behind
the `AudioStorage` interface in `packages/recognition/src/storage.ts`.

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
price lists. Then switch the provider on, bump `AUDIO_POLICY_VERSION`, and
update the consent text in `apps/web/src/app/duels/[id]/duel-room.tsx`.

### Adding another provider

Implement `SpeechRecognizer` in `packages/recognition/src/providers/`,
register it in `registry.ts`, add tests against a local stub, and evaluate it
as above.

## Known limitations

- **Typed and corrected text is trusted like recognised speech.** A typed
  corpus verse counts as identified without review. With the mock, every voice
  turn ends in a typed correction. The opponent can listen to the recording in
  the turn history, but cannot challenge an identified verse.
- **Reciting only the صدر** of a corpus verse can still be identified (the
  matcher accepts a strong hemistich match).
- The library bot answers at once, and only from the seed corpus (70 verses).
  It passes, and takes a strike, when no unused verse starts with the required
  letter.
- **No public matchmaking, spectators, or public recap pages yet.**
- **No scheduled sweeper:** abandoned duels are settled when someone next
  opens them.
- Recordings are stored on local disk (see _Recordings and privacy_).
- Recordings are not trimmed for silence before upload.
