# Handoff — `vps-agent-ops` (slice fix:vps-agent-ops)

The `/10x-implement` step wrote this for Phase 4 (runbook, profile, rule files, follow-ups, seam sweep), the last phase; all four phases are committed and `change.md` is `implemented`. The next agent must not set `PROD_CURRENT_SHA_CMD`: it stays empty until the maintainer finishes `deploy/README.md` § 9 after the live proof.

## 1. State

| | |
|---|---|
| Branch | `feat/vps-agent-ops` (cut from `main` at `d5532f8`) |
| Commits | plan-review commits, Phase 1 (`0287db7`), Phase 2 (`3c6a2a0`), Phase 3 (`36fe25b`), Phase 4 (`ae7114b`), epilogue commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 13 `- [ ]`, all `[reviewer]`/`[human]`: 1.9, 3.8, 4.7, 4.8-4.16 |
| Working tree | clean after the epilogue commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/README.md` | Polish runbook, sections 1-10 (files, agent key, install, `authorized_keys`, `known_hosts`/ssh config, GHCR pull via throwaway `DOCKER_CONFIG`, secrets and data dir, live proof, Claude Code + `PROD_CURRENT_SHA_CMD`, upkeep and revocation) |
| `context/foundation/autonomous-run.md`, `autonomous-run.env` | `updated: 2026-11-08`; § 5 rows `Image workflow (informational)`, `PROD_CURRENT_SHA_CMD` "ready, not set", Limits; § 8 `ssh ad-ops` sandbox trap; § 10 root `deploy` and the allow-list for two CoiledSpring reference paths; env `RULE_PATH_ROOTS`, `RULE_PATH_ALLOW`, comment on the empty slot |
| `AGENTS.md` | structure lines (Dockerfile, deploy, scripts, Image), commands (Vitest scope, container test, shellcheck, build + smoke), Hard Rule on `ssh ad-ops`; managed Next.js block untouched |
| `context/changes/vps-agent-ops/follow-ups/review-fixes.md` | 5 entries, each with `Trigger:` (S-04, F-01, F-02, F-02, /10x-roadmap) |
| `deploy/ops/ad-ops`, `ad-ops-root`, `install-ops.sh`, `scripts/prod-common.sh`, `prod-current-sha.sh` | comment-only edits: headers name `deploy/README.md § N` |
| `plan.md`, `change.md` | rows 4.1-4.6 ticked with `ae7114b`; status implemented |

## 3. Verification

| Command | Result |
|---|---|
| Runbook greps (`restrict,command=…from=…` literal line, `Host ad-ops`, `read:packages`, `CLAUDE_CODE_OAUTH_TOKEN`, `DOCKER_CONFIG="$(mktemp -d)"`, `--password-stdin`, `docker logout ghcr.io`, `ssh cs-ops help`, `PROD_CURRENT_SHA_CMD`, `/opt/ai-digest/deploy.env`) | all found; `ANTHROPIC_API_KEY` once, in a "never" sentence; `## 1.` to `## 10.` in order |
| `source autonomous-run.env && test -z "$PROD_CURRENT_SHA_CMD" && echo …` | `CI\|gate\|\.claude\|\.github\|src\|docs\|context\|tests\|scripts\|deploy` |
| `validate-rule-files.sh` | `rule files: 7 · paths checked: 59 · patterns skipped: 11 · missing: 0`, PASS. First run FAILed on 3 pre-existing MISSING lines from the run contract (`.github/workflows/deploy.yml`, `context/archive/2026-10-09-vps-agent-ops` x2: CoiledSpring paths in another repo); fixed with `RULE_PATH_ALLOW` (the profile's own mechanism) |
| `preflight.sh` (sandbox disabled, uncommitted tree) | PASS profile confirmed, skill_version, `gh authenticated`, `last CI (CI) on main: success/completed`, test-plan, rule files, no ask rule; FAIL `not on main`, `main differs from origin`, `tree dirty` (branch and uncommitted work, by design); SKIPs/NOTEs as at run start. Inside the sandbox `gh not authenticated` appears (sandbox, not the product) |
| Break a | `deploy/README.md` moved aside: validator `MISSING: deploy/README.md`, FAIL; restored, PASS. Meta: `deploy` is a recognised root now, so the move is no longer vacuous (the contract also asserts the path, and AGENTS.md's `deploy/…` references are checked under the same root) |
| Break b | scratch env with `PROD_CURRENT_SHA_CMD="x"`: agreement command exits 1 and prints nothing; real env prints `OK`. Meta: the check reads the value, not the key |
| Seam sweep | one sha regex per side (`read_tag` in `ad-ops-root`, `is_sha` in `prod-common.sh`), none in tests beyond fixtures; `cs-ops/coiled/CoiledSpring` greps hit only the installer comments, the container-test fixture and the runbook; TODO/XXX/FIXME none; headers name sections; `bash -n` on the five edited scripts clean (shellcheck not re-run: comment-only edits) |
| `git diff --stat main -- src`; `.claude/` | empty; untouched |
| Local gate | lint OK; typegen + tsc OK; Vitest 225 passed in 15 files (baseline 192/13 + Phase 1 33/2 + 0); build OK |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Outside the repo (only reported) | scratch build context under the scratchpad from Phase 3, and local Docker image `ai-digest:local` remain |

## 4. Next command

`/10x-impl-review vps-agent-ops`

## 5. Open

- `[reviewer]` rows: 1.9 (`ad-ops-root` escalation review), 3.8 (`Image` on the PR head: `ops-check` and `image` success, CI at ship), 4.7 (runbook complete, in order, no secret).
- `[human]` rows 4.8-4.16, post-merge, in runbook order: first `Image` run on `main` + GHCR image, key, install, `authorized_keys`, `known_hosts`/`Host ad-ops`, GHCR credential + `APP_TAG`, `secrets.env` + data dir, live proof, Claude Code permissions + restart. Then set `PROD_CURRENT_SHA_CMD` through a PR (runbook § 9).
- Runbook assumes `<host>.<tailnet>.ts.net` and rsync to `/root/ai-digest-deploy/`; the `Image` workflow's `publish` has never run, and GHCR package visibility is the maintainer's call (§ 6).
- Follow-ups in `context/changes/vps-agent-ops/follow-ups/review-fixes.md` (S-04, F-01, F-02 x2, /10x-roadmap).
- `scripts/image-smoke.sh` pins yt-dlp and claude versions as literals; bump with the Dockerfile ARGs.
- Contract-time `validate-rule-files.sh` now depends on `RULE_PATH_ALLOW` for two CoiledSpring paths; drop them from the profile when the run contract stops naming them.

## 6. Autonomous decisions

- **Driver and execution mode.** Chosen: `impl`, written in this context (no subagent). Rejected: delegation (documentation glue, small). Would change it: a much larger phase.
- **Validator failure on the contract's CoiledSpring paths.** Chosen: `RULE_PATH_ALLOW` with the two paths in `.env` and § 10 (kept consistent, `updated:` bumped). Rejected: editing the run contract (orchestrator's) or leaving the validator FAIL. Would change it: the contract naming only paths that exist here.
- **Literal `authorized_keys` line in runbook § 4** besides the `printf` command (escaped quotes would not match the required grep and are harder to read). Chosen: both.
- **Runbook additions beyond the contract:** `rsync` for the copy in § 3 (the contract said "copy"), `scp` of `sources.yaml` to seed the data dir, `install -d` for `/opt/ai-digest` before `deploy.env`. Would change it: the maintainer preferring other tooling.
- **AGENTS.md** gained `scripts/` (`prod-common.sh`, `image-smoke.sh` too) and spelled the container-test and shellcheck commands in full, as in `image.yml`.
- **Commit message and stop.** Chosen: Polish `docs(...)` subject (docs dominate) with the proposed body; epilogue commit `chore(vps-agent-ops): close out plan (epilogue)`; stop after the epilogue.
