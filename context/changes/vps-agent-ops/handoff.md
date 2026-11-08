# Handoff — `vps-agent-ops` (slice fix:vps-agent-ops)

The `/10x-impl-review` step wrote this: the whole plan is reviewed, verdict APPROVED, `MERGE: CLEAR`, `change.md` is `impl_reviewed`. Three runbook warnings were fixed in `772f3be`, together with the orchestrator's revert of `RULE_PATH_ALLOW`. The next agent must not set `PROD_CURRENT_SHA_CMD`; it stays empty until the maintainer finishes `deploy/README.md` § 9 after the live proof.

## 1. State

| | |
|---|---|
| Branch | `feat/vps-agent-ops` (cut from `main` at `d5532f8`) |
| Commits | docs (change, research, plan, plan review), Phase 1 `0287db7`, Phase 2 `3c6a2a0`, Phase 3 `36fe25b`, Phase 4 `ae7114b`, epilogue `f3ff518`, review fixes `772f3be`, this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 11 `- [ ]`: 3.8 `[reviewer] (CI at ship)`, 4.8–4.17 `[human]` |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/vps-agent-ops/reviews/impl-review.md` | review report: evidence table, security pass, F1–F9, `MERGE: CLEAR` |
| `deploy/README.md` | `772f3be`: § 8 forwarding proof via `-R` + `ExitOnForwardFailure`, scp with a real file, journald wording; § 3 `rsync -rlpt`; § 6 `read -rs` for the PAT; § 1 `ops`/`cs-ops`/`deploy` wording; § 7 uid 1000 note |
| `context/foundation/autonomous-run.env`, `autonomous-run.md` | `772f3be`: `RULE_PATH_ALLOW=()` and § 10 "Paths asserted on purpose although absent" = `none` (orchestrator intervention); `deploy` root kept |
| `context/changes/vps-agent-ops/follow-ups/review-fixes.md` | `772f3be`: entry 6, engine uid (`Trigger: F-02`); 6 entries, 6 `Trigger:` lines |
| `context/changes/vps-agent-ops/plan.md` | Progress 1.9 and 4.7 ticked |
| `context/changes/vps-agent-ops/change.md` | `status: impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0; exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 225 passed in 15 files = baseline 192/13 + Phase 1 33/2 |
| `pnpm build` | ok |
| `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` | `ALL PASSED` (9 PASS lines) |
| shellcheck (7 scripts, `koalaman/shellcheck:stable`); actionlint (`rhysd/actionlint:latest`) | clean; clean |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | exit 0; `ALL PASSED` (7 PASS lines) |
| Real sshd in an Ubuntu container (reviewer script, loopback only, no server) | runbook `from=` line refuses 127.0.0.1; help 0, status 0, probe 1, `bash`/`status; id` 2, `-tt` 255, `SetEnv AD_OPS_*` dropped, scp/sftp refused, `-R` refused 255, `-L … help` exits 0 (F1), CoiledSpring `ops` still reaches `cs-ops` |
| External identifiers, live read-only | 4 action shas match `gh api …/commits/<tag>`; yt-dlp 2026.10.26 `SHA2-256SUMS` matches; npm `@anthropic-ai/claude-code@2.1.319`, `pnpm@12.18.0` exist; Docker Hub `node:22.22.3-bookworm-slim` exists (amd64) |
| Break 1 | `;` added to the shim's `allowed` regex → `rejects semicolon …` red; restored green. Meta: proves the shim layer on the real file |
| Break 2 (TDD RED) | `ad-ops-root` → `exit 99`: 10 root tests red, `expected 99 to be 2`; restored green, tree clean |
| `validate-rule-files.sh` after the revert | PASS, missing 0 |
| Hooks | `.claude/settings.json` untouched (mtime 2026-10-10), no `--no-verify` |

## 4. Next command

`/10x-archive vps-agent-ops` then ship (stop at open PR)

## 5. Open

- `[reviewer] (CI at ship)` row 3.8: workflow `Image` on the PR head, jobs `ops-check` and `image` `success` (`gh run list --workflow Image --commit <head sha> --json conclusion,databaseId`, `gh run view <id> --json jobs`).
- `[human]` checklist, post-merge, in `deploy/README.md` order: 4.8 first `Image` run on `main` + GHCR version; 4.9 key; 4.10 copy + `install-ops.sh`; 4.11 `authorized_keys`; 4.12 `known_hosts` + `Host ad-ops`; 4.13 GHCR pull + `APP_TAG`; 4.14 `secrets.env` + data dir; 4.15 live proof (row's "-L" = runbook § 8's `-R` line); 4.16 Claude Code permissions + restart; 4.17 `PROD_CURRENT_SHA_CMD` through a PR + `preflight.sh`.
- Follow-ups in `context/changes/vps-agent-ops/follow-ups/review-fixes.md`: S-04, F-01, F-02 ×3 (incl. engine uid), /10x-roadmap.
- Observations to carry: `ad-ops-root` shebang `#!/usr/bin/env bash` (could be `#!/bin/bash` when F-01 edits the file); version literals in `scripts/image-smoke.sh` duplicate the Dockerfile ARGs.
- Outside the repo: local image `ai-digest:local` remains (no containers running).

## 6. Autonomous decisions

- **Triage without asking.** Chosen: fix all three warnings now (runbook text only, cheap), record observations. Rejected: deferring F1 (the maintainer would run a proof that cannot fail). Would change it: a fix needing code changes in the ops scripts.
- **F2 engine uid.** Chosen: runbook note + `Trigger: F-02` follow-up. Rejected: `--user`/new uid now (the slice never runs the engine on the server). Would change it: the server's `getent passwd 1000` showing a user outside group `docker`.
- **Real-sshd proof.** Chosen: an ad-hoc reviewer script in the scratchpad, not added to `install-ops.test.sh`. Rejected: extending the committed test (longer CI, key handling in CI). Would change it: F-01 widening the allowlist, when an sshd-level test in `ops-check` becomes worth the minutes.
- **Row 4.15 title** kept with "-L" (Progress rows are never renamed); the runbook carries the correct command.
- **Orchestrator intervention** applied as instructed: `RULE_PATH_ALLOW=()`, § 10 row `none`, `deploy` root kept; validator PASS.
