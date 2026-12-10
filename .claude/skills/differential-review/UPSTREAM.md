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
7abe19ec9bb73b36141b999b861d24ad855e808bafe0f81e84cce28556f6c297  LICENSE
f9af6a8193fc1a9f8ca3c54bb8d19095a5f20c9472ca6d014488bbde50b67da0  SKILL.md
3cb823f38c6e551cbcf5f72325d2bb219dacdad774072519c31d50d92db19800  adversarial.md
0279d56f88dc1a04d4b1941a25fa7672912a3ceb0557b13c38d069908b30ae61  agents/openai.yaml
4bf74c789b38dcf6ad762c136b6832363d27ae19fbaa9a18ec18d66ecce6ca05  assets/trail-of-bits-mark.svg
16b335d24cf2145e3dc4a37f50056550d29db2efa20e6df78fec95ec1e6fb0b4  methodology.md
52abb18abbc73502a3d3b2f36a7a035adc1db40fd812d1d5424cf065036a06e9  patterns.md
0016876dc6f158e926448bff1b6f634796757c7afe09dff177cfe30250724fc4  reporting.md
```

Hashes are of the upstream (LF) bytes. Verify, whatever line endings git checked out:

```bash
cd .claude/skills/differential-review
grep -E '^[0-9a-f]{64}  ' UPSTREAM.md | while read -r h f; do
  [ "$(tr -d '\r' < "$f" | sha256sum | cut -c1-64)" = "$h" ] && echo "OK $f" || echo "CHANGED $f"
done
```
