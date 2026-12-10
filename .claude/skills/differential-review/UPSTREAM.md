# Upstream pin

This directory is a verbatim copy of one skill from a third-party repository.
Nothing else from that repository is installed. The upstream files are not edited;
project settings live in this file only.

| Field        | Value                                                                       |
| ------------ | --------------------------------------------------------------------------- |
| Source       | https://github.com/trailofbits/skills                                       |
| Path         | `plugins/differential-review/skills/differential-review/`                   |
| Pinned to    | commit `c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5` (2026-12-10)              |
| Plugin ver.  | 1.1.4                                                                       |
| Licence      | CC BY-SA 4.0 (`LICENSE` here is upstream's, unchanged). Credit: Trail of Bits |
| Reviewed     | 2026-12-10: all of `SKILL.md`, `methodology.md`, `adversarial.md`, `reporting.md`, `patterns.md`, `agents/openai.yaml`, the plugin manifest, the `adversarial-modeler` agent and the `/diff-review` command. Markdown only; no scripts, no network access, no hooks. |
| Not installed | the `adversarial-modeler` agent and `/diff-review` command (the skill works without them), and the optional sibling skills `audit-context-building` and `issue-writer` |

## Updating

Never update in place. Clone upstream, diff `plugins/differential-review/skills/differential-review/`
against this directory, read every changed line, then copy and update the pin and hashes below.

## Project settings (Diwan)

- **Stays local.** Review with `git`, `grep` and file reads only. No source code goes to any
  external service.
- **Report location:** `docs/` (for example `docs/differential-review-<date>.md`), not the
  Desktop or `~/.claude`, which the upstream reporting guide lists as fallbacks.
- **Stack to read the patterns for:** TypeScript, Next.js 16 server actions and route handlers,
  Postgres/Drizzle, Better Auth. `patterns.md` is Solidity-heavy; its "Security Regressions"
  section and the access-control and validation ideas carry over, the contract-specific ones do not.
- **Where the trust boundaries are** (start here): `apps/web/src/app/api/**`,
  `apps/web/src/app/actions/**`, `apps/web/src/lib/{auth,viewer,http,recordings,recording-upload,audio-access}.ts`.
  The baseline is `docs/security-audit.md`.

## SHA-256 of the installed upstream files

```
fcc8a87920214067b4f9f81aceec79d4593e70184c25fe81f0e880ab30347856  LICENSE
dfdfebb578c6faae1086ec3183fd737e02a225d413185eb705b2e31fd5db9efe  SKILL.md
b2958140e37cf445c42a18b4a9e209af155dd4c251f6017db406e3b33b5be2ca  adversarial.md
28634eb753d77199ad9be9106b490162da5151ab4d0bca8ed999609de951b56d  agents/openai.yaml
471d8587dce637c2603fa29b91aa73a6b5414bfd109cf38d1262c712213703cb  assets/trail-of-bits-mark.svg
1ac704083312e2f440f9e368f65564d86d5b1699d55e703be26357ca78f67fa8  methodology.md
c5b97894724659678f04a02c890c10f3d98eaa76c37c7dd8451eef398bd606e7  patterns.md
73d250e8391d8ee0af403ac348ac1d588bdb3b3f8c5df115987c8e6ddd32e446  reporting.md
```

Verify: `cd .claude/skills/differential-review && grep -E '^[0-9a-f]{64}  ' UPSTREAM.md | sha256sum -c -`
