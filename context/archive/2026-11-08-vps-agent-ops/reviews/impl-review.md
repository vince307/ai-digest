<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: VPS Agent Ops and Engine Image

- **Plan**: context/changes/vps-agent-ops/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-08
- **Verdict**: APPROVED
- **Findings**: 0 critical, 3 warnings (all fixed in 772f3be), 6 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | WARNING |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

Lessons: `context/foundation/lessons.md` does not exist, so no lesson was applied.

## Evidence (observed in this step)

| Check | Result |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 225 tests in 15 files = baseline 192/13 + 33/2. Phase 1 delta: `ad-ops.test.ts` 25 (shim 15, root 10) + `prod-current-sha.test.ts` 8 |
| `pnpm build` | ok |
| Container test `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` | 9 `PASS:` lines, `ALL PASSED`; first run `done: 8 change(s)`, second run `no changes`, CoiledSpring fixture byte-identical |
| shellcheck (`koalaman/shellcheck:stable`, the 7 scripts `ops-check` lists) | no output, exit 0 |
| actionlint (`rhysd/actionlint:latest`) | no output, exit 0 |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | build exit 0; smoke 7 `PASS:` lines and `ALL PASSED` (better-sqlite3, yt-dlp 2026.10.26, claude 2.1.319, yt-dlp.conf, `fetch` exit 2, no `.env*`/data/context/.git under /app and uid 1000, image env) |
| **Real sshd, offline** (reviewer script in the scratchpad: Ubuntu 24.04 container, installer, the runbook's `authorized_keys` line, `/usr/sbin/sshd`, ssh to 127.0.0.1) | runbook line with `from=` tailnet: login from 127.0.0.1 → `Permission denied` 255. With `from="127.0.0.1"`: `help` 0, `status` → `app_tag=none`/`image_present=unknown` 0, `probe-transcripts` 1, `bash` 2, `status; id` 2, `status $(id)` 2, `-tt` → `PTY allocation request failed` 255, `SetEnv=AD_OPS_DRY_RUN=1`/`AD_OPS_APP_DIR=/tmp` → unchanged status (sshd drops them), `SetEnv LC_ALL=tr_TR.UTF-8` → same output, scp (sftp mode) → `Connection closed` 255 and nothing written, `scp -O` → `unknown command: scp`, sftp → refused, `-R 0:localhost:22` with `ExitOnForwardFailure` → `remote port forwarding failed` 255, **`-L 2299:localhost:22 … help` → exit 0** (see F1); CoiledSpring fixture `ops` over ssh → `cs-ops stub: help` 0 |
| External identifiers (live, read-only) | action shas via `gh api repos/<o>/<r>/commits/<tag>`: checkout v7.0.1 `3d3c42e5…`, setup-buildx v4.4.1 `f87e5991…`, build-push v7.4.0 `c3c9e263…`, login v4.8.0 `8aa5831f…`, all equal to `image.yml`. yt-dlp `SHA2-256SUMS` of 2026.10.26: `767ba9dc…6795  yt-dlp_linux` equals the Dockerfile. npm registry: `@anthropic-ai/claude-code` 2.1.319 and `pnpm` 12.18.0 exist. Docker Hub `library/node:22.22.3-bookworm-slim` exists with amd64. `.nvmrc` 22, `packageManager` `pnpm@12.18.0` |
| Deliberate break 1 (re-executed) | `allowed` regex in `deploy/ops/ad-ops` widened with `;`: `rejects semicolon …` red (1 failed, 24 passed); restored, 25 passed. Meta: the test spawns the real shim; with `;` allowed the shim would hand `status;id` to sudo, so the test proves the shim layer, not the root script's own rejection |
| Deliberate break 2 = TDD RED re-executed | `deploy/ops/ad-ops-root` replaced by `exit 99`: 10 root-script tests red with `AssertionError: expected 99 to be 2` (the assertion the Phase 1 handoff named); the 15 shim tests stay green, as they should (stub sudo). Restored, 25 passed, `git status deploy/` clean |
| Hooks | `.claude/settings.json` mtime 2026-10-10 (before the run) and still names the three hooks; no `--no-verify` in the branch's commits |
| `validate-rule-files.sh` after the orchestrator intervention (`RULE_PATH_ALLOW=()`, § 10 row `none`) | `rule files: 7 · paths checked: 59 · … missing: 0`, PASS; env agreement prints `CI\|gate\|…\|scripts\|deploy`, `PROD_CURRENT_SHA_CMD` empty |

## Security pass (main risk)

No concrete bypass found. Tried and recorded:

- **Shim (`deploy/ops/ad-ops`)**: metacharacters, quotes, globs, tab, newline, `$()` and backticks are rejected before `read -a` (Vitest and real sshd). `set -f` stops globbing; inherited `IFS` is ignored by bash; arguments go after `$ROOT_CMD`, so sudo never parses them as options. Leading `--`/`-x` words reach `ad-ops-root` as an unknown command (exit 2).
- **Environment**: sshd forwards only `AcceptEnv` names (`SetEnv AD_OPS_*` proved dropped over real sshd); sudo `env_reset` strips `AD_OPS_APP_DIR`, `AD_OPS_DRY_RUN`, `AD_OPS_TEST_PATH` (container test, with a positive control that root honours them). The test hooks of `ad-ops-root` are therefore unreachable through the installed rule. `AD_OPS_TEST_PATH` is honoured only together with dry-run.
- **Root script (`ad-ops-root`)**: fixed `PATH`, `LC_ALL=C`, only `docker image inspect` with a validated 40-hex tag is executed; `deploy.env` is read through `sed`, never sourced, every printed value validated. `probe-transcripts` executes nothing.
- **Sudoers**: exactly one rule `ad-ops ALL=(root) NOPASSWD: /usr/local/sbin/ad-ops-root`, file name without a dot, 440, `visudo -cqf` then `visudo -cq`; `sudo -n /bin/true` refused.
- **CoiledSpring**: installer compares `sshd -T` for `ops`/`root` before and after and restores on difference; fixture byte-identical; `ops` login over real sshd still reaches `cs-ops`.
- **Workflow**: `packages: write` only in job `publish`, which excludes `pull_request`; `workflow_run` guard requires `event == 'push'` and success (a fork branch named `main` fails it); `pull_request` (not `_target`); `persist-credentials: false`; gha cache of PR runs is ref-scoped, so `publish` on `main` cannot read a PR-written cache; `GITHUB_TOKEN` only through `docker/login-action`; all actions sha-pinned; no moving tag.
- **Image/logs/runbook**: no secret in image env or layers (smoke), no secret logged (shim logs `%q` of the rejected command; root logs validated args), runbook never prints a secret (§ 7 editor, § 6 now `read -rs`).

## Findings

### F1 — Runbook § 8 forwarding and scp proofs could not fail

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: deploy/README.md § 8 (`## 8. Dowód`)
- **Detail**: `ssh -L 1:localhost:1 ad-ops help` exits 0 even with `DisableForwarding yes` (proved over real sshd: `-L 2299:localhost:22 … help` → 0), because a local forward is refused only when a connection opens a channel. `scp x ad-ops:/tmp` fails on the Mac when `x` does not exist, before connecting. Both "refusals" would look like proof without proving anything. The plan's Phase 4 contract named the same `-L` command, so this is a plan defect carried into the runbook.
- **Fix**: `ssh -o ExitOnForwardFailure=yes -R 0:localhost:22 ad-ops help` (refused at once, 255, proved) and `touch /tmp/ad-ops-x && scp /tmp/ad-ops-x ad-ops:/tmp/`, plus a sentence on why `-L` proves nothing; journald description corrected (shim rejections log one `rejected …` line).
- **Decision**: FIXED — 772f3be

### F2 — uid 1000 on the shared VPS is CoiledSpring's `deploy`

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: deploy/README.md § 7; Dockerfile `USER node`
- **Detail**: Runbook § 7 chowns `/opt/ai-digest/root` to 1000:1000 (the image's `node`). CoiledSpring's `deploy/bootstrap.sh` creates `deploy` first with plain `useradd`, so on this VPS uid 1000 is most likely that user, which then owns ai-digest's engine data. No new privilege (it is in group `docker`, root-equivalent), and `secrets.env` stays root 600 outside the dir, but it couples the two products.
- **Fix**: Runbook note (check `getent passwd 1000`, why it is acceptable now) and follow-up 6 (`Trigger: F-02`: dedicated uid + `docker run --user`).
  - Strength: no behaviour change in a slice that does not run the engine on the server.
  - Tradeoff: the coupling stays until F-02.
  - Confidence: MED — uid order inferred from CoiledSpring's bootstrap, not observed on the server (no server access).
  - Blind spot: the server's real `/etc/passwd`.
- **Decision**: FIXED (note + follow-up) — 772f3be

### F3 — `rsync -a` keeps the Mac's uid/gid on the root-side copy

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/README.md § 3
- **Detail**: Run as root on the receiver, `rsync -a` preserves owner and group (uid 501 / gid 20 from the Mac), contradicting "katalog należący do roota" that the plan-review security pass relied on. Installed copies are root:root anyway (`install_file`), and `/root` is 700, so the exposure is small.
- **Fix**: `rsync -rlpt --delete` with a comment.
- **Decision**: FIXED — 772f3be

### F4 — Runbook wording: token echo, `cs-ops` as an account

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/README.md § 1, § 6
- **Detail**: Typing the PAT into `docker login --password-stdin` echoes it on screen; § 1 called `cs-ops` an account (it is the Mac alias / forced command of account `ops`).
- **Fix**: `read -rs` piped into `--password-stdin`; § 1 names `ops`, alias `cs-ops` and CoiledSpring's `deploy`.
- **Decision**: FIXED — 772f3be

### F5 — `#!/usr/bin/env bash` in the sudo target

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/ops/ad-ops-root (shebang)
- **Detail**: `env` resolves `bash` through sudo's `secure_path` (set on Ubuntu, and `ad-ops` cannot change its PATH anyway). `#!/bin/bash` would not depend on sudoers defaults. Mirrors CoiledSpring `cs-ops-root`; not a bypass.
- **Fix**: Optional, with F-01's edit of the same file.
- **Decision**: RECORDED

### F6 — Version literals duplicated in `scripts/image-smoke.sh`

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/image-smoke.sh (yt-dlp and claude version checks) vs Dockerfile `ARG YTDLP_VERSION`, `ARG CLAUDE_CODE_VERSION`
- **Detail**: Two places to bump; documented in runbook § 10 and handoff. A bump that forgets the smoke fails `Image` loudly, so it is safe.
- **Fix**: Optional: read the ARG values from the Dockerfile in the smoke.
- **Decision**: RECORDED

### F7 — Unplanned but harmless additions

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: scripts/image-smoke.sh; .github/workflows/image.yml job `ops-check` step `shellcheck`; deploy/README.md § 5 (`RequestTTY no`, `ServerAliveInterval`)
- **Detail**: The smoke list became a script shared by local proof and both build jobs (the plan said "smoke step"), and shellcheck covers it too. Phase 4's `RULE_PATH_ALLOW` entries were reverted here on orchestrator instruction (validator PASSes with `()`).
- **Fix**: none needed.
- **Decision**: RECORDED

### F8 — Progress row 4.15 still says `-L`

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: plan.md `## Progress` row 4.15
- **Detail**: Row titles are not renamed (progress format). The maintainer performs the forwarding refusal with runbook § 8's `-R … ExitOnForwardFailure` line (F1).
- **Fix**: none; read 4.15's "-L" as runbook § 8's forwarding proof.
- **Decision**: RECORDED

### F9 — `ad-ops` owns its own `authorized_keys`

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/ops/install-ops.sh (`authorized_keys` creation)
- **Detail**: `ad-ops:ad-ops 600`, as CoiledSpring. Safe: `ad-ops` can run nothing but the forced command, and `Match User ad-ops` `ForceCommand`/`DisableForwarding` apply whatever a key line says. A root-owned file would be stricter.
- **Fix**: none now.
- **Decision**: RECORDED

## Manual rows

- 1.9 `[reviewer]` escalation review: PASS, ticked (security pass above, real-sshd proof).
- 4.7 `[reviewer]` runbook: PASS after 772f3be, ticked. Sections 1–10 in order, names match Critical Implementation Details, no secret printed or committed.
- 3.8 `[reviewer] (CI at ship)`: open for the ship step. It names workflow `Image`, jobs `ops-check` and `image`, and the proof (`gh run list --workflow Image --commit <head sha> --json conclusion,databaseId`, then `gh run view <id> --json jobs`).
- 4.8–4.17 `[human]`: post-merge, in runbook order; each names its runbook section and its proof (4.8 `gh api /user/packages/container/ai-digest/versions`; 4.10 `changed:`/`ok:` lines and `done: no changes` on re-run; 4.11 `grep -c ai-digest-ops` = 1; 4.12 fingerprint comparison; 4.15 `ssh ad-ops status` `app_tag=<sha>`/`image_present=yes`, `ssh ad-ops bash` refused, `ssh cs-ops help` works, `journalctl -t ad-ops`; 4.17 `scripts/prod-current-sha.sh` and `preflight.sh` on `main`).

MERGE: CLEAR — no open CRITICAL, every automated criterion re-run green (gate 225/15 = 192/13 + 33/2, container test, real-sshd proof, image build + smoke, shellcheck, actionlint, identifiers verified live); the three warnings are fixed in 772f3be, and the open rows are the ship step's CI row and the post-merge `[human]` rows.
