<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Gated server deploy (F-02)

- **Plan**: context/changes/gated-server-deploy/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-09
- **Verdict**: APPROVED
- **Findings**: 0 critical, 4 warnings (3 fixed in `086a3a0`, 1 open as a `[human]` row), 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Verification (re-run by the reviewer on `feat/gated-server-deploy`)

| check | result |
|---|---|
| `pnpm lint` | rc 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | rc 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 22 files / 395 tests passed = baseline 19 / 336 + 3 files / 59 tests (`ad-deploy.test.ts` + `deploy-workflow.test.ts` + `prod-verify.test.ts` = 58 tests, `ci-local.test.ts` +1) |
| `pnpm build` | rc 0 |
| shellcheck v0.11.0 over the tracked set | rc 0, 12 files |
| actionlint 1.7.7 (whole repo) | rc 0, no output |
| installer container test (ubuntu:24.04) | `ALL PASSED`, incl. `PASS: ad-deploy deploy reads the token from stdin through sudo` and the env_reset check |
| Deliberate break 1: `write_env` before `smoke` in `ad-deploy-root` `cmd_deploy` | red: `node smoke failure …` and `usage smoke failure … leaves deploy.env unchanged` (`expected 'APP_TAG=0123…' to be 'APP_TAG=aaaa…'`); restored, 48/48 green. Meta: the assertion is on `deploy.env` bytes, so it proves the ordering, not just the exit code |
| Deliberate break 2: drop `vars.DEPLOY_ENABLED == 'true' &&` from job `deploy` `if` | red: `deploy.yml gate > both job ifs start with the DEPLOY_ENABLED variable…`; restored. Meta: only the YAML test holds this policy (actionlint cannot) |
| bash EXIT trap on SIGTERM / SIGHUP (ssh drop during a pull) | trap runs (rc 143 / 129) → `cleanup` removes the throwaway `DOCKER_CONFIG` |
| Hook bypass | none: no `.claude/` path in the diff, no `--no-verify` in the branch log |
| Server | `ssh ad-ops status` only: `app_tag=2853e38…`, `image_present=yes` (no `ad-deploy` yet, as expected) |
| After fixes (`086a3a0`, comments/docs only) | shellcheck rc 0, actionlint rc 0, `ci-local.test.ts` + `deploy-workflow.test.ts` 92 passed, lint rc 0 |

## Security reading (the core of this slice)

- **Forced command + sudo**: `deploy/ops/ad-deploy` = `ad-ops` shim with `ROOT_CMD=/usr/local/sbin/ad-deploy-root`, `MAX_WORDS=2`, char allowlist, `exec sudo -n` (stdin inherited). Sudoers `/etc/sudoers.d/ai-digest-deploy` is the single rule (container test counts `NOPASSWD` = 1); sshd `Match User ad-deploy` drop-in guarded by the `ops`/`root`/`ad-ops` snapshot; `ad-deploy` not in `docker`; the two accounts cannot run each other's root script.
- **Root script input**: `ad-deploy-root` accepts only `help`, `status` (no args) and `deploy <^[0-9a-f]{40}$>`; `IMAGE`/`GHCR_USER` are constants; `PATH` fixed unless dry-run, and env_reset drops `AD_DEPLOY_*` (container-proven).
- **Token**: one line from stdin (`read -r -t 10 -n 256`, `^[A-Za-z0-9_]{20,255}$`), only into `docker --config "$CFG_DIR" login --password-stdin` via the `printf` builtin; never in argv, `DRY:`/`AUDIT:` lines or stdout (tested); `CFG_DIR` from `mktemp -d`, removed by `cleanup` on the success path and by the EXIT trap on every `die`/signal path.
- **Workflow**: `DEPLOY_ENABLED` is the first conjunct of both job `if`s; status path filtered to context `ci-local`, `success`, `event.sha == github.sha`, plus the main-tip re-check in `Resolve commit SHA` (sets `skip`, before login); dispatch refused unless ref `main`, 40-hex, compare `ahead|identical`, `ci-local` `success` — all before any `secrets.*` is read; no `${{` inside `run:`; permissions: top `contents: read`, only `build` has `packages: write` (+ `statuses: read`), `deploy` has `packages: read`; every `uses:` pinned to a 40-hex sha; concurrency candidate → `deploy`, noise → `deploy-noise-<run_id>`, `cancel-in-progress: false`; image smoke (`scripts/image-smoke.sh`) before push on the runner, and the server smoke before `APP_TAG` is written; rollback = dispatch with `PREV_TAG`.
- **`from=` on the deploy key**: the runbook's reason for omitting it was wrong (an ephemeral tailnet node still gets an address in `100.64.0.0/10` / `fd7a:115c:a1e0::/48`). Fixed (F1).

## Findings

### F1 — Deploy key without `from=`, on a wrong premise

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/README.md § 13 step 3
- **Detail**: Step 3 installed the deploy key as `restrict,command="/usr/local/sbin/ad-deploy"` without `from=`, "because the runner gets an ephemeral address". Every tailnet node, ephemeral or not, gets an address from the tailnet ranges, which `ad-ops`'s key already uses (§ 4). Without `from=` a leaked `DEPLOY_SSH_KEY` works from anywhere sshd is reachable and can switch `APP_TAG` among locally present images without a token.
- **Fix**: `from="100.64.0.0/10,fd7a:115c:a1e0::/48"` added to the step 3 line, rationale rewritten (Tailscale ACL stays a second layer).
- **Decision**: FIXED — `086a3a0`

### F2 — Runbook retention and revocation drift

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/README.md § 10
- **Detail**: § 10 said the server keeps "3 latest images plus the current and the previous"; `ad-deploy-root` `prune` keeps `KEEP_IMAGES=3` in total, always including `APP_TAG`/`PREV_TAG`. § 10 "Odwołanie dostępu" named only `ad-ops`.
- **Fix**: retention sentence matches `prune`; revocation and full removal of `ad-deploy` (key line, `DEPLOY_ENABLED`, sudoers, drop-in, both scripts, `userdel`) added.
- **Decision**: FIXED — `086a3a0`

### F3 — Stale comments about the removed `image` job (phase-3 seam)

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/ci-local.sh header (`image = image.yml job \`image\``); .github/workflows/image.yml header
- **Detail**: Phase 3 removed `image.yml` job `image`, but both headers still described ci-local job `image` as mirroring it; the phase-4 seam sweep grepped only for "until F-02"-style words.
- **Fix**: both headers now name the build + smoke of `image.yml` `publish` / `deploy.yml` `build`.
- **Decision**: FIXED — `086a3a0`

### F4 — The real deploy path is unproven until the maintainer's first deploy

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Success Criteria
- **Location**: plan.md Known risks; Progress row 4.14 `[human]`
- **Detail**: The phases simulated: the server deploy in dry-run with docker stubs, the workflow statically. Not provable by the run (contract forbids dispatch, secrets, server install): `docker login ghcr.io` with the job `GITHUB_TOKEN` off-runner as `vince307`, `sudo` stdin under the server's exact `use_pty` build, `on: status` firing from the user-token `ci-local` status, the Tailscale OAuth join.
- **Fix**: stays the `[human]` row 4.14, exact check: after § 13 steps 1-5, Actions → `Deploy` → Run workflow on `main` with `git rev-parse origin/main`; the run's `deploy` job step `Verify` prints `app_tag=<sha>` and `image_present=yes`; then on the Mac `scripts/prod-verify.sh <sha>` exits 0 and `ssh ad-ops status` shows `app_tag=<sha>`, and `ssh ad-deploy status` (as the deploy key) shows `prev_tag=2853e38af90ff007062d0984b379723a6a19000c`. A GHCR refusal at login → plan Known risks fallback (validated actor argument). Recorded in `follow-ups/review-fixes.md`.
  - Strength: keeps every live action with the maintainer, as the contract requires.
  - Tradeoff: F-02 stays `in-progress` until then.
  - Confidence: HIGH — the contract fixes this split.
  - Blind spot: the server's sudo/use_pty build.
- **Decision**: ACCEPTED — `[human]` row 4.14 + follow-up

### F5 — Hardening string differs in form in `ad-deploy-root`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/ops/ad-deploy-root `smoke`
- **Detail**: Plan 4.2's literal `rg -F` hardening string matches `ad-ops-root` and `image-smoke.sh` only; `smoke` builds the same flags as an array (`--tmpfs "/tmp:…"`) plus `--network none --memory 512m --pull never`. Same substance, stronger; the implementer recorded it.
- **Fix**: none.
- **Decision**: ACCEPTED

### F6 — Throwaway config survives only SIGKILL

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/ops/ad-deploy-root `cmd_deploy`, EXIT trap
- **Detail**: TERM/HUP run the EXIT trap (verified). A SIGKILL mid-pull leaves a root-only `mktemp -d` dir under `/tmp` with a job token that expires when the job ends.
- **Fix**: none.
- **Decision**: ACCEPTED

### F7 — Trust boundary is push access / status posters

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/deploy.yml; plan Known risks F4/F5
- **Detail**: Repository secrets are readable by a workflow on any pushed branch, and the status sender is not checked. Documented in plan Known risks and runbook § 13 "Model zaufania"; bounded by `ad-deploy`.
- **Fix**: none in this change.
- **Decision**: ACCEPTED

### F8 — Dispatch of an image already in GHCR skips the runner smoke

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/deploy.yml step `Check for an existing image`
- **Detail**: Matches CoiledSpring; the server smoke in `ad-deploy-root` still runs before `APP_TAG` changes.
- **Fix**: none.
- **Decision**: ACCEPTED

### F9 — Helpers duplicated between the two root scripts

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: deploy/ops/ad-deploy-root `run`, `audit`, `read_tag`, `cmd_status`, `usage`, `fail_usage`
- **Detail**: Standalone files installed to `/usr/local/sbin` cannot source each other; deliberate (plan decision "Shim duplicated").
- **Fix**: none.
- **Decision**: ACCEPTED

## Manual rows

- Ticked by the reviewer: 1.6 (`cmd_deploy` read), 3.7 (`deploy.yml` skip/refuse paths and concurrency read), 4.8 (runbook § 13 as maintainer, after F1/F2).
- Left for ship: 2.7 — `scripts/ci-local.sh --log <PR head sha> ops-check` must contain `^PASS: ad-deploy deploy reads the token from stdin through sudo$` before `ALL PASSED` (seen locally); 3.8 — the same log must contain `^::: actionlint$` after `^::: shellcheck \(12 files\)$` (`job_ops_check` echoes `::: shellcheck (${#files[@]} files)`; the set is 12 files).
- Left for the maintainer: `[human]` 4.9-4.17.

MERGE: CLEAR — no open CRITICAL, every automated criterion re-run green (395/22 = baseline + 59/+3), three warnings fixed in 086a3a0, and the live deploy is correctly held behind DEPLOY_ENABLED and the [human] rows
