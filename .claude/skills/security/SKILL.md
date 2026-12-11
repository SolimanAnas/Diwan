---
name: security
description: Security audit and hardening for web apps, PWAs and APIs (Next.js, Flask, static sites, Supabase/Postgres, service workers). Use when asked to audit a repository's security, check for vulnerabilities, review security-related changes, continue or verify an existing security audit, fix a security finding, or prepare an app for production or an app store. Covers finding, proving, fixing with regression tests, and honestly documenting each issue.
---

# Security audit and hardening

A field-tested procedure built from real audits of a Next.js + Postgres + Better Auth app and a
static PWA + Supabase app. Every check in `references/checklist.md` exists because it found a real
bug, or confirmed a real control, in one of those projects.

## Non-negotiable rules

1. **Evidence, not assumptions.** A finding needs a file and line, and where possible a reproduced
   exploit (a request, a payload, a failing test). "Looks risky" is a note, not a finding.
2. **Prove every fix.** Each fix gets a regression test that **fails without the fix and passes
   with it**. Run the test against the broken code once (temporarily revert, run, restore) and say
   so in the report. A test that never failed proves nothing.
3. **Report status honestly.** Use exactly: **Fixed**, **Partly mitigated (not fixed)**,
   **Open**, **Accepted** (with who accepted and why), **Fine** (checked, no issue). Never call a
   mitigation a fix. Never write "all fixed" when one is partial.
4. **No source code to external services** unless the user explicitly allows it. Scanners and
   reviews run locally.
5. **Ask before anything irreversible or outward-facing:** git history rewrites, force pushes,
   secret rotation, merging, deploying, downloading large artefacts, contacting third parties.
6. **Stay in scope.** Only change the repository you were asked to work in. Other repositories
   and audit files from other projects are read-only reference material.
7. **Keep fixes small and separate.** One finding per commit where practical; never mix a
   security fix with unrelated refactoring or formatting churn (format only the files you touched).

## Workflow

### 1. Orient (10 minutes)

- Read any existing audit (`docs/security*`, `SECURITY.md`, `docs/*audit*`). Continue it, don't
  restart it; re-verify its claims against the current code (checkbox and reality often disagree).
- Identify the stack, the hosting platform (it decides which headers and client IPs can be
  trusted), the trust boundaries (browser, API routes, server actions, workers, cron, webhooks,
  third-party callbacks) and where secrets live.
- `git log --oneline -30` and the diff of recent security work: new code is where regressions are.
- Run `scripts/quick-scan.sh <repo>` for a fast first pass. Treat its hits as leads, not findings.

### 2. Audit by category

Walk `references/checklist.md` category by category. For each item record one of the five
statuses above with evidence. Prioritise by attacker reach: unauthenticated and internet-facing
first, then authenticated users, then admins, then build/CI/supply chain.

For a change-focused review (a PR, a branch, "review the recent security changes"), also do a
differential pass: for every HIGH-risk file in the diff, read the whole hunk, check the git
history of removed lines (was a previous security fix undone?), and model the attacker for each
new control: **what does it protect, how is it bypassed, what does it break for real users?**
New limits frequently either have a side door (another endpoint doing the same thing) or create
a denial of service against legitimate users.

### 3. Verify each candidate

- Reproduce it: craft the request, payload or sequence. For browser issues use Playwright.
- Check library behaviour in the installed version (read `node_modules/<pkg>/dist`), not from
  memory. Example: an auth plugin may register endpoints the app never calls.
- Decide severity by exploitability × impact (see `references/reporting.md`). Downgrade
  theoretical issues; say why.

### 4. Fix

- Prefer removing attack surface (disable unused endpoints, delete dead admin gestures) over
  adding checks.
- Put the security logic in a small pure function with unit tests; keep framework glue thin.
- Patterns for the common fixes are in `references/checklist.md` next to each item.

### 5. Test (see `references/testing.md`)

- Unit test the pure logic, integration-test the real handler/middleware against a real database,
  and add an E2E (Playwright) test when the bug is visible in a browser (redirects, XSS, CSP).
- Mutation-check: break the fix, confirm the test fails, restore.
- Then run the project's full gate: format, lint, typecheck, unit + integration, production
  build, E2E. Report what ran and what did not (with the reason).

### 6. Document and hand off

- Update the audit file (`docs/security-audit.md` or the project's equivalent) using
  `references/reporting.md`: findings table, fixes with tests, **open items**, and limitations.
- Update every other doc the change makes stale: README env-var tables, `.env.example`,
  architecture/security sections, known-limitations. Grep the docs for the names you changed.
- Commit on a dedicated `security/...` branch, open a PR if permitted, never merge. In the
  final message state real CI status, what was not verified, and remaining risks.

## Reference files

- `references/checklist.md`: the catalogue of checks, with how to find, verify, fix and test each.
- `references/testing.md`: regression-test patterns (unit, DB-backed integration, Playwright,
  mutation checks) and a manual security test plan.
- `references/reporting.md`: report structure, severity and risk scoring, status vocabulary,
  patch SLAs.
- `references/process.md`: secure SDLC hygiene: branch protection, CODEOWNERS, CI least
  privilege, secrets, environment separation, history purges, release checklist, pinning
  third-party code and skills.
- `scripts/quick-scan.sh`: grep-based first pass (read-only).
