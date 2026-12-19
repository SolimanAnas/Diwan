# Diwan CI

The existing required GitHub status remains **`checks`**. It succeeds only if format/lint/types, unit/integration tests, both Playwright projects, and the static build succeed. The gate fails on any failed, skipped, or cancelled prerequisite. No branch-rule changes are part of this milestone.

## What runs in parallel

- Format, lint, and types do not need a database.
- Unit and integration tests use their own temporary PostgreSQL and Mailpit.
- Phone and desktop each build the production web app and run their existing Playwright project, with one worker and a separate temporary database and mail service per runner. Failed legs publish separately named Playwright reports with first-retry traces.
- The static edition builds in a separate job without publishing. Its existing deployment workflow is unchanged.

All database URLs in CI target disposable local service containers, not production. The Playwright project split does not change the case list or filter individual tests.

## Measure the rollout

The improvement plan recorded **10m 02s** for a comparable old required check and **6m 05s** in its serial Playwright step. The split is intended to reduce elapsed time without increasing contention inside a single test database. The target is a **median of 6 minutes or less over 10 comparable pull-request runs**, not a claim about achieved speed. Compare GitHub Actions job start and end times, confirm both browser projects reported their results, and track flaky retries separately from failures.

## First parallel run

[PR #61's first green parallel run](https://github.com/SolimanAnas/Diwan/actions/runs/48930017625) finished the required gate in **4m 18s**, measured from the first job start to the gate completion. Phone and desktop started at the same time and finished in 4m 09s and 4m 14s, respectively. The desktop critical path included 2m 38s in Playwright, 35s installing Chromium, and 24s building. These are one run's timings, not the ten-run median.

## Sign-in integration coverage

Concurrent sign-in code requests remain covered by the existing integration suite. A bounded retry handles a transient verification-store conflict during issuance only. It does not repeat the request limiter, change what the limiter accepts, or change code hashing, expiry, or consumption. The Better Auth compatibility patch is pinned to the existing dependency version and should be rechecked when upgrading it. No production database migration is needed.

The ranked matchmaking test verifies the final queue state after the app's normal poll. A join may legitimately report “waiting” while a concurrent write is settling. The test still requires exactly one duel, distinct players, and one unmatched reader; cleanup runs even if an assertion fails.

The social browser suite waits for the like and save response headers, then confirms persisted state in a fresh page before reloading the original tab. It does not wait for the streamed action body to close; CI demonstrated that the stream can remain open after the action has responded. The moderation test checks visibility and removal by the created post’s URL, not by repeated verse text. A serial retry can leave a different post with identical text; that post must not determine whether moderation passed.

## Vercel preview builds

`apps/web/vercel.json` sets Vercel's Ignored Build Step to `apps/web/scripts/vercel-ignore-build.mjs`. Production builds from `main` always run. A preview build is skipped when every file changed since that branch's last deployment is documentation, a test, CI configuration or the static edition (`apps/pages`), because none of these change the deployed web app. The first deployment of a branch always builds, and so does any push the script cannot compare (for example when the last deployed commit is outside Vercel's shallow clone). GitHub Actions is unaffected: every check above still runs on every push. No test or check reads a preview URL.

Fewer previews means fewer deployments kept in Vercel's storage. The number of days old previews are kept is a separate project setting in the Vercel dashboard.
