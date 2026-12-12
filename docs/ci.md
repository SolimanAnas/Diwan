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
