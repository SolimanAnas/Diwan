# Differential security review: Phase 1 security changes

Method: Trail of Bits `differential-review` skill, pinned in
`.claude/skills/differential-review/UPSTREAM.md`. Everything ran locally (git, grep, file
reads, the project's own tests); no source code left the machine.

## Executive summary

| Severity | Count | Items                                                                          |
| -------- | ----- | ------------------------------------------------------------------------------ |
| High     | 0     |                                                                                |
| Medium   | 2     | F1 per-email code limit bypassed by other endpoints; F2 alias bypass           |
| Low      | 2     | F3 timing-comparable cron secret; F4 takedown cap can lock out a real claimant |

**Overall risk:** MEDIUM before the fixes, LOW after. **Recommendation:** CONDITIONAL on this
branch (all four findings are fixed and tested here). No security regression of a _previously
fixed_ bug was found: none of the removed lines came from a security commit.

Key metrics: 21 files and 265 added / 32 removed lines in `3b953a5..HEAD`; 10 files rated HIGH
risk, every diff hunk read; 2 HIGH-risk changes still without a direct test (the code-counting
hook and the stream cap, see Test coverage).

## What changed (scope)

Range `3b953a5..HEAD` (PR #18, "Security Check Phase 1", 8 commits) plus the uncommitted
`safeNextPath` change from Phase 2. Strategy: FOCUSED (about 260 source files; HIGH-risk diffs
read in full, one hop of callers). Rated HIGH (diffs read in full, plus the surrounding code for the stream route and the auth hook): `lib/auth.ts`, `lib/recordings.ts`,
`lib/recording-upload.ts`, `app/api/duels/[id]/stream/route.ts`, `.../queue/route.ts`,
`.../sweep/route.ts`, `app/api/library/saved/route.ts`, `app/actions/takedowns.ts`, `lib/env.ts`,
`lib/viewer.ts`. Everything else was UI.

Git history of the removed lines: the only security-relevant removals are the inline
`process.env.CRON_SECRET` read and the optional-`durationMs` branch, both replaced by stricter
code. Neither was added by a security fix.

## Findings

### 🟠 F1 (medium): the per-email sign-in-code limit is bypassed through other endpoints

**Files:** `apps/web/src/lib/auth.ts` (before-hook, commit `b5e36bd`)
**Test coverage before:** none for the hook.

The hook only counts `/email-otp/send-verification-otp`. Better Auth's email-OTP plugin also
registers `/email-otp/request-password-reset`, `/forget-password/email-otp` and
`/email-otp/request-email-change`; each calls the same `sendVerificationOTP`, which Diwan
implements as "send a sign-in code". They were limited only by the plugin's per-IP rule
(3 a minute).

**Attack:** unauthenticated, one request per call:
`POST /api/auth/email-otp/request-password-reset {"email":"victim@example.com"}`.
From many IPs this floods the victim's inbox with sign-in-code mail, exactly what the Phase 1
fix claimed to stop. Exploitability: EASY. Impact: unwanted mail to any registered address
(the endpoint is silent for unknown addresses).

**Fix:** Diwan has no passwords, so the seven endpoints it never calls are switched off with
`disabledPaths` (`UNUSED_EMAIL_OTP_PATHS` in `lib/auth-email-limit.ts`).
**Regression tests:** `auth-endpoints.integration.test.ts` calls the real handler and expects
404 on each (it fails 7 of 9 without the fix); `auth-email-limit.test.ts` fails if a future
Better Auth upgrade registers an email-OTP endpoint that is neither used nor disabled.
`e2e/account.spec.ts` (real sign-in) still passes.

### 🟠 F2 (medium): the limit counts the address as typed, so aliases dodge it

**File:** `apps/web/src/lib/auth.ts` (`emailCodeAllowed` key).
`victim+1@gmail.com`, `victim+2@gmail.com` and `v.ictim@gmail.com` get separate counters and one
inbox. **Attack:** loop over aliases; no limit is ever reached. Exploitability: EASY.
**Fix:** the key is now `canonicalMailbox(email)`: lower case, `+tag` dropped, Gmail dots dropped,
`googlemail.com` folded into `gmail.com`. **Tests:** `auth-email-limit.test.ts`.

### 🟢 F3 (low): the cron bearer secret is compared with `===`

**File:** `apps/web/src/app/api/duels/sweep/route.ts`. A string comparison can leak, through
response time, how much of the secret matched. Practical exploitability over the internet: HARD,
but the fix is cheap. **Fix:** `secretsMatch` (`lib/secret-compare.ts`) hashes both sides and uses
`timingSafeEqual`. **Tests:** `secret-compare.test.ts`.

### 🟢 F4 (low, design): the global takedown cap lets anyone lock out a real claimant

**File:** `apps/web/src/app/actions/takedowns.ts` (commit `d6edc85`, 30 requests an hour for
everyone). The form needs no account and has no per-IP check, so one person submitting 30 junk
requests an hour keeps the form closed to a genuine rights-holder indefinitely. The cap trades
one abuse (flooding moderators) for another (blocking a legal channel).
**Fix:** the refusal now tells the sender to write to the support address
(`TAKEDOWN_BUSY_MESSAGE`). **Test:** `takedown-rules.test.ts`.
**Residual:** a proper answer needs a trusted client IP (see Phase 1, "Still open").

## Fixed in the same review (Phase 2)

`safeNextPath` accepted `/<TAB>/evil.com` (open redirect for signed-in users opening
`/sign-in?next=…`). See `docs/security-audit.md`, Phase 2. Tests: `safe-next.test.ts`.

## Test coverage of the changed code

All four fixes have a regression test (new test files: `auth-email-limit.test.ts`,
`auth-endpoints.integration.test.ts`, `secret-compare.test.ts`, `safe-next.test.ts`, plus cases
added to `takedown-rules.test.ts`). Still untested, as in Phase 1: the before-hook's counting
itself (it needs a database and the mail path; its key function is covered) and the in-process
duel-stream cap.

## Blast radius

Low. `canonicalMailbox`, `secretsMatch` and `safeNextPath` each have one or two call sites.
`disabledPaths` removes seven endpoints; a repo-wide search and the e2e sign-in found no caller.

## Methodology and limits

FOCUSED strategy, every HIGH-risk diff read in full, git history checked for every removed line,
adversarial modelling done by hand for the auth, upload, stream and takedown changes (the
optional `adversarial-modeler` agent was not installed). Not verified: production hosting
(client IP header, database role), the hourly counting under concurrent requests, and anything
outside the Phase 1 range other than the Phase 2 checks. Confidence: HIGH for the reviewed range,
MEDIUM overall.
