# Product brief

> Working name: **to be decided**. The product name, tagline, colours and assets
> live in `packages/brand` and can be overridden per deployment. Nothing in the
> codebase should depend on a specific brand name.

## 1. Product in one paragraph

A literary gathering (مجلس) for Arabic poetry, built for the phone. People read and
search verified poetry, publish verses and their own writing, answer one another in
verse, text, or voice, and build a recognisable literary identity from what they
carry and recite. The signature experience is **السجال الشعري**: a turn-based,
voice-first duel in which each player recites a verse, the system transcribes it,
tries to identify it in the corpus with an explicit confidence, checks it against
the rules, and hands the turn to the opponent. The library supplies knowledge and
attribution; the community and the duel are the product.

## 2. Differentiation

Existing apps give people a library to read (ديوان العرب, الديوان, قافية العرب) or a
recording to post (الشعر ديوان العرب, Addiwan). None of the reviewed store listings
(November 2026) offers a multiplayer, voice-first مساجلة with verse recognition and
honest attribution.

**Position:** a مجلس where you are known by the verses you carry, and where you prove
it live — reciting against a real person, with your verse recognised, attributed
honestly, and answered in turn.

**The verse is the shared object.** Posts, replies, duel turns, and daily items all
point at a verse — a corpus verse or a user's own — which ties library, feed, and
duel together. A profile is, in effect, the user's own ديوان.

## 3. Decisions (approved)

| Topic           | Decision                                                                                                                                                                                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Poetry scope    | **الفصحى only** for the MVP. Nabati poetry and dialect recognition come later.                                                                                                                                                                                             |
| Platform        | **Web-first, mobile-first PWA.** No native iOS/Android apps in the initial milestones.                                                                                                                                                                                     |
| Corpus          | A **small, curated, cited public-domain seed** plus an import pipeline ready for licensed expansion. No datasets or editions with non-commercial, unclear, or incompatible rights in production. Every item records **source, rights status, and attribution confidence**. |
| Market          | Arabic-first, for Arabic speakers globally. Initial adoption tests in the Gulf and other Arabic-speaking communities. Excellence in RTL, Arabic typography, and mobile use comes first.                                                                                    |
| Speech provider | A **clearly labelled mock provider** at first. Build the provider adapter and the evaluation tooling; compare real providers only once credentials and consented evaluation recordings exist. No provider is chosen on marketing claims.                                   |
| Sign-in         | **Email (one-time code) and Google.** Apple stays possible in the architecture but does not block the MVP. Phone OTP is deferred.                                                                                                                                          |

### Implementation clarifications (approved)

- The MVP duel is **voice-first and turn-based**: record a short verse → upload →
  transcribe → match → validate → pass the turn. It is **not** continuous live
  audio streaming.
- **Deferred** until the core duel is validated: LiveKit, live audio rooms,
  streaming partial transcripts, and native apps.
- The **duel engine is server-authoritative and independently testable**. Game
  rules are kept apart from network, database, and provider code.
- **Keep the architecture as simple as practical.** A separate WebSocket service
  only if it clearly improves reliability, with its operating cost documented
  first. See `docs/architecture.md` → _Real-time transport_. The current decision
  is **no separate service**: HTTP commands plus Server-Sent Events, with Postgres
  as the source of truth.
- The first duel version puts **private invite-link duels** and a reliable
  end-to-end flow first. Public matchmaking and spectators ship only if they do not
  delay the core experience.
- **Low recognition confidence never disqualifies a player automatically.**
  Transcript correction, opponent acceptance, and a fair _unverified / disputed_
  outcome are kept.
- The **practice opponent** uses real corpus verses and is labelled clearly as a
  _library-based bot_. It never presents itself as a real poet or an AI persona.

## 4. Principles

1. **Community before catalogue.** The library supports the experience.
2. **Voice is first-class.** Reciting should feel natural and central.
3. **Arabic-first.** RTL, typography, diacritics-aware search, and literary
   conventions are designed in from day one.
4. **Trust and attribution.** Never invent a poet, source, meter, or attribution.
   Verified, likely, unverified, and original content are always distinguishable.
5. **Fast and delightful** on mobile networks.
6. **Respect literature** without becoming old-fashioned or academic.
7. **Build incrementally.** Each milestone works end to end before the next begins.
   No buttons that do nothing.

## 5. MVP scope

1. **Onboarding and literary profile:** handle, display name, bio, then interests
   and favourite poets, and tabs for posts, originals, recitations, and duels.
2. **Library:** poets, poems, verse detail. Search that is diacritics-insensitive
   and variant-aware, with partial matching and filters for poet, era, meter, and
   rhyme letter. Starts from the curated seed.
3. **Feed:** publish a verse (from the library or typed, then auto-matched), an
   original poem, a thought, or a voice recitation. Reply with a verse, text, or
   voice. Like, save, follow, report. Clear labels on every item:
   **موثّق / مرجّح / غير موثّق / نص أصلي**.
4. **السجال (private invite-link duels first):**
   - Last-letter (رويّ) and same-letter modes, with a server-owned timer.
   - Each turn goes record → transcribe → match → validate, with a confidence
     state, transcript correction, and opponent accept/challenge.
   - Results and a shareable recap.
   - Practice against the library bot.
   - Public quick-match and spectators only if they don't delay the core.
5. **Daily:** بيت اليوم (verified only) and أكمل البيت.
6. **Trust and safety basics:**
   - Reporting, including wrong attribution and copyright.
   - A moderation queue and a takedown flow.
   - Rate limits.
   - Consent and retention rules for audio.

**Deferred:** live audio and scheduled مجالس, streaming transcripts, rhyme/poet/era/
theme modes, ranked play, circles, من القائل؟, تحدي القافية, weekly challenges,
collections, critique tools, achievements, DMs, Nabati and dialect ASR, automatic
meter detection, native apps.

**Out of scope:** AI personas that speak as real poets.

## 6. Milestones

| #   | Milestone                 | Outcome                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Foundation** ✓          | Runnable monorepo; RTL shell; brand configuration; design tokens; light/dark; Arabic typography and the verse component; **tested Arabic normalisation**; **initial data schema** and migrations; email-code and Google sign-in; onboarding (handle and name); profile and settings; Docker Compose; CI; setup docs.                                                                                                                        |
| 2   | **Library** ✓             | Import pipeline with rights metadata and stable verse ids; a cited seed of 70 verses (17 poems, 15 poets, 6 eras); Arabic search with poet/era/meter/rhyme filters; poet, poem and verse pages with provenance and sharing; error reports, copyright takedown requests, and a moderation queue.                                                                                                                                             |
| 3   | **Social** ✓              | Publishing verses (matched to the library: موثّق / مرجّح / غير موثّق), own poetry (famous verses refused) and thoughts; feed (following and discover); replies; likes, saves, shares, follows, blocks; literary taste on profiles; post and profile reports with hide/remove/restore in the moderation queue.                                                                                                                                  |
| 4   | **Voice duels** ✓         | The voice foundation and السجال together: consent; recorder; private storage and retention; ASR adapter (labelled mock; an OpenAI-compatible adapter ready for evaluation); evaluation harness; pure engine; HTTP + SSE transport; invite-link duels; library bot; timers; validation; correction, review and dispute; results.                                                                                                             |
| 5   | **Voice in the مجلس** ✓   | Recitation posts and voice replies in the feed (with public-sharing consent); recitations and duels on profiles; **shareable public duel recaps (in scope)**. Built: recitations and voice replies, public-sharing consent, «إلقاءات» and «سجالات» profile tabs, recaps published only with every player's consent. Still open: the provider bake-off (needs credentials and consented recordings); quick-match and spectators (not built). |
| 6   | **Daily and hardening** ✓ | بيت اليوم, أكمل البيت (`/daily`); accessibility & phone-size RTL checks (`e2e/daily.spec.ts`); duel reconnect & sweeper tests; scheduled duel sweeper (`pnpm duels:sweep` / `POST /api/duels/sweep`); S3-compatible durable shared audio storage (`S3AudioStorage`); documentation of known limitations (`docs/known-limitations.md`).                                                                                                      |

Milestones 4 and 5 were re-cut when Milestone 4 started: the approved priority
is the voice duel, so the voice foundation was built together with السجال.
Approved after review: recitation posts, voice replies and shareable public duel
recaps move to Milestone 5, and the recap stays explicitly in scope.

Approved duel decisions after Milestone 4 review:

- Typed or corrected verses always go to the opponent for review; they never
  bypass the challenge process, even when the library verifies the text.
- The scoring and challenge rules stay as proposed (verified 2, accepted
  unverified 1, a challenge costs no strike).
- Local audio storage is a development limitation; durable shared storage is
  required before public launch.

**After the MVP:** provider bake-off and selection → streaming partial transcripts →
LiveKit live rooms and مجالس → more duel modes → circles → ranked play → native
app.

## 7. Key risks

| Risk                                         | Mitigation                                                                                                                                                                                                  |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ASR quality on classical, melodic recitation | Measure first (evaluation harness). A matcher that tolerates ASR errors. Player correction and dispute. Never auto-disqualify.                                                                              |
| Corpus licensing                             | A cited public-domain seed; rights metadata on every record; licensing conversations before any large import; online transcriptions used only as verification references (see `docs/corpus-and-rights.md`). |
| Wrong attribution                            | _Verified_ requires both a strong match and a verified corpus record. Variants and منسوب are first-class.                                                                                                   |
| Empty duel lobbies                           | The library practice bot; shareable invite links; scheduled rooms later.                                                                                                                                    |
| Mobile audio quirks (iOS)                    | Early real-device testing; Playwright fake-media tests; server clock; reconnect snapshots.                                                                                                                  |
| رويّ rule ambiguity                           | Documented defaults, per-room house rules, the dispute flow.                                                                                                                                                |
| Scope creep                                  | Milestone gates.                                                                                                                                                                                            |
