<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Gated server deploy (F-02) Implementation Plan

- **Plan**: context/changes/gated-server-deploy/plan.md
- **Mode**: Deep (codebase verified inline; no subagent — the risky claims were few and the files small)
- **Date**: 2026-11-09
- **Verdict**: REVISE → SOUND after the fixes applied below
- **Findings**: 1 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING (F3) |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL → fixed (F1, F2, F4) |
| Plan Completeness | PASS (observations only) |

## Grounding

Grounding: 7/7 existing paths ✓ (`deploy/ops/ad-ops`, `ad-ops-root`, `install-ops.sh`, `install-ops.test.sh`,
`scripts/ci-local.sh`, `scripts/prod-common.sh`, `.github/workflows/image.yml`); 4 new paths absent as expected
(`deploy/ops/ad-deploy`, `ad-deploy-root`, `.github/workflows/deploy.yml`, `scripts/prod-verify.sh`); symbols ✓
(`job_ops_check` `case` set, `ensure_image`, `SHELLCHECK_IMAGE`, `read_tag`, `cmd_status`, `run`, `audit`,
`ops_or_exit`, `app_tag_of`, `is_sha`, `EXIT_NO_ACCESS`, cli `Usage:` on stderr + exit 2, `install-ops.sh`
`ensure_dir "$APP_DIR"` so the lock dir exists); brief↔plan ✓; Progress↔Phase ✓ (38 rows, every Success Criteria
bullet mapped, no checkboxes in phase blocks, one `## Progress` at the end); `Driver:` and
`Full e2e in phase gate: no` present and right on all 4 phases (P1 tdd: scripts absent; P2 impl: container test, not
Vitest; P3 tdd: `deploy.yml` absent; P4 tdd: `prod-verify.sh` absent).

Follow-ups with `Trigger: F-02` (grep of `context/archive/*/follow-ups/review-fixes.md`): vps-agent-ops #3 (in, core),
#4 + first-video-fetch better-sqlite3 (closed at archive with pointer), #6 uid and first-video-fetch-review cron `cd`
(re-triggered to S-07 — justified: F-02 runs no engine and mounts no data), ci-local "retire Image" (kept as
fallback with a follow-up — justified by F-03's need for an image before Deploy is enabled), ci-local reduced-env
smoke (carried, `job_image` untouched). All accounted for.

Security checklist against the code/plan: forced command + `MAX_WORDS=2` + one sudo rule + root-side `deploy <40-hex>`
allowlist ✓ (mirrors `ad-ops`; sudo rule allows any argv, root script validates — same as today); token only on
stdin, bounded `read -r -t 10`, regex, throwaway `DOCKER_CONFIG` with trap, never in audit/DRY/stdout (test case 2,
break (b)) ✓; dry-run hooks only via env that sudo `env_reset` drops (container test) ✓; gate `vars.DEPLOY_ENABLED`
first conjunct in both job `if`s, proven by YAML test + break (a) ✓; status filter context + state + `sha ==
github.sha` + in-step re-check of main's tip ✓; dispatch: ref main + 40-hex + compare ✓ (+ F3); pinned shas incl.
tailscale `064b105…` ✓; minimal permissions per job ✓; no `pull_request_target`; untrusted strings only in `if` (+ F2);
concurrency ✗ → F1.

## Findings

### F1 — Fixed `concurrency: deploy` lets a noise status cancel a queued real deploy

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 — Workflow; Critical Implementation Details
- **Detail**: `on: status` fires for every status on every commit, so every `ci-local` pending/failure/PR-branch status creates a run. Workflow-level concurrency applies before job `if`s, and GitHub cancels the existing *pending* run in a group when a new one queues. With CoiledSpring's fixed `group: deploy` (fine there: `workflow_run` filtered to CI on main), two quick merges + any other status while the first deploy runs → the second (real) deploy is cancelled by a skipped noise run; the server silently stays one merge behind — against the end state "a merged change reaches the server".
- **Fix**: Group key `(dispatch || (ci-local && success && sha == github.sha)) && 'deploy' || format('deploy-noise-{0}', github.run_id)`; YAML test pins it; deliberate break (d) "fixed `group: deploy`" goes red.
- **Decision**: FIXED (Critical Implementation Details "Concurrency key", Phase 3 test contract + break (d), Progress 3.5, reviewer row 3.7)

### F2 — Untrusted strings could reach `run:` through expressions

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 — test contract
- **Detail**: The test forbade only `${{ secrets.` in `run:`. `inputs.sha` (dispatch) and `github.event.description`/`target_url`/`context` (free text by whoever posts a status) would be script injection if interpolated into `run:` before validation. `image.yml` already passes everything through `env:`.
- **Fix**: No `run:` contains `${{` at all; everything reaches shell via `env:`.
- **Decision**: FIXED (Critical Implementation Details "No expression inside `run:`", Phase 3 test contract)

### F3 — `workflow_dispatch` bypasses the checks

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Phase 3 — Workflow `build` step `Resolve commit SHA`
- **Detail**: Roadmap outcome: a change reaches the server "only after the automatic checks pass". The status path guarantees it; dispatch checked only ref main + 40-hex + ancestry of main, so any main commit — e.g. one whose `ci-local` failed — could be deployed, and the proposed `PROD_ROLLBACK_CMD` makes the run itself a dispatcher.
- **Fix**: Dispatch also requires the sha's `ci-local` combined-status entry to be `success` (`build` gets `statuses: read`). · Strength: both paths enforce the same gate; rollback targets were deployed after a success anyway. · Tradeoff: a rollback to a sha without `ci-local` success needs the § 6 manual path. · Confidence: HIGH — checked: `2853e38…` (server today) and `main` both have `ci-local` `success`. · Blind spot: a success later overwritten by `error` (existing follow-up) blocks dispatch of that sha.
- **Decision**: FIXED (Critical Implementation Details "Dispatch needs the checks too", Phase 3 workflow + test, Known risks, `[human]` row 4.17 confirms the tightening)

### F4 — Deploy secrets are reachable from any pushed branch

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Known risks; runbook § 13
- **Detail**: Repository secrets (`DEPLOY_SSH_KEY`, `TS_OAUTH_*`) are readable by any workflow on any pushed branch, including the run's `feat/*` branches, and the main-only checks live in a workflow file a branch can replace. Environment secrets with a `main`-only branch policy would close it, but need a paid plan for a private repo (free plan per change.md). Blast radius is bounded by `ad-deploy` (pull + verify + tag one image name, no shell, no docker group).
- **Fix**: Record the trust model in Known risks and a „Model zaufania” note in § 13 (option: environment secrets if the plan allows).
- **Decision**: FIXED as Known risk + § 13 note

### F5 — Status sender is not checked

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — job `if`s
- **Detail**: Anyone who may post a status (repo writers; an App with `statuses: write`) can trigger a deploy of main's tip. Today = only the maintainer; deploying main's tip is no escalation over push access.
- **Fix**: Recorded in Known risks with the upgrade (`github.event.sender.login == github.repository_owner`); not applied (an unverified payload assumption would silently skip every deploy).
- **Decision**: ACCEPTED (Known risks)

### F6 — Retention "newest" undefined

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Critical Implementation Details — Retention
- **Detail**: "keep the newest up to 3" had no ordering or tie-break and no rule for non-sha tags.
- **Fix**: Order by `CreatedAt` desc, ties by tag, only 40-hex tags considered.
- **Decision**: FIXED

### F7 — actionlint image not ensured in `ci-local`

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 — change 4
- **Detail**: `job_ops_check` calls `ensure_image` before each tool image; the plan named only the constant.
- **Fix**: `ensure_image "$ACTIONLINT_IMAGE"` added to the intent.
- **Decision**: FIXED

## Not findings (checked)

- Phase sizes: each phase is one surface (root script; installer; workflow + gate; script + docs) — fits one fresh agent.
- Shellcheck count "12 files" at ship (9 today + 2 in P2 + `prod-verify.sh` in P4) is consistent.
- `yaml` npm parses `on:` as a string (YAML 1.2 core), so the test's `on` key assertion works.
- Product decisions vs PRD: PRD silent on deploy mechanics; deviations (two jobs, `ad-deploy`, `Image` kept, dispatch needs checks) all named in `[human]` row 4.17.

VERDICT: PROCEED — approach (narrow forced command, statically proven skip gate, token over stdin) is sound; the one critical (concurrency key) and three warnings are fixed in plan.md.
