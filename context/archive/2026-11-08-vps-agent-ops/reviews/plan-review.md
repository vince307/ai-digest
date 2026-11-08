<!-- PLAN-REVIEW-REPORT -->
# Plan Review: VPS Agent Ops and Engine Image Implementation Plan

- **Plan**: `context/changes/vps-agent-ops/plan.md`
- **Mode**: Deep. The riskiest claims were checked inline against the code and the CoiledSpring reference, not through a sub-agent: the change is shell, CI and docs, and the claims were few and pointed.
- **Date**: 2026-11-08
- **Verdict**: REVISE → SOUND after the in-place fixes below
- **Findings**: 2 critical, 4 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F3–F6 fixed in plan) |
| Plan Completeness | FAIL → PASS (F1, F2 fixed in plan) |

## Grounding

The grounding checks below were all observed in this step:
- **Paths:** `deploy/`, `scripts/`, `Dockerfile` and `.dockerignore` are absent, as the plan says. `vitest.config.ts` `include` is `["src/core/**/*.test.ts"]`. `ci.yml` has `name: CI` and one job, `gate`. `sources.yaml` and `.nvmrc` are tracked.
- **Symbols:** all 7 resolve. `main` in `cli.ts` treats `ENOENT` from `loadEnvFile` as non-fatal. `resolveRoot`, `runFetch`, `loadSources` and `defaultMigrationsDir` exist. In CoiledSpring, `read_tag`, `ops_or_exit` (255 only), `install_file` and `ensure_dir` exist.
- **Brief and plan agree.**
- **Engine imports:** they stay inside `src/core` plus `better-sqlite3`, `yaml` and `zod`. So `COPY src/core` together with `pnpm install --prod` is enough.
- **Plan structure:**
  - Progress matches the phases: 4 phases and 38 rows.
  - No checkbox appears outside `## Progress`.
  - Every phase has a `Driver:` line and `Full e2e in phase gate: no`.

**Drivers checked.**
- Phase 1 `tdd` is right: nothing exists yet, and its whole contract is spawn-testable.
- Phases 2–4 `impl` are right. Phase 2 is an installer whose only proof is a container. Phase 3 is configuration. Phase 4 is documentation.
- No phase uses `e2e` (E2E=off).
- The shape stays at 4 coarse phases. Each one is independently green and sized for one agent.

**Follow-ups whose `Trigger:` names this change, F-01, F-02, deploy or the server.** Two exist, both in `context/archive/2026-11-07-first-video-fetch*`:
- "Confirm the server's `better-sqlite3` prebuild" (F-02) is carried as a Phase 4 follow-up. It will be closed with the Phase 3 smoke as evidence once F-02 runs the engine only in the image. Justified.
- "Cron line needs no `cd`" (F-02) stays open. It concerns the timer line, which is F-02's. Justified.

**PRD check.**
- No PRD sentence is contradicted. The PRD says the CLI runs on the author's own server, and an image run from the server is still that.
- The one PRD-adjacent tension is GHCR storage against "no recurring costs" (F8). The `[human]` row 4.13 now names it.

## Findings

### F1 — `fetch` smoke cannot print the `YOUTUBE_API_KEY` message on an empty root

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3, Success Criteria "Image smokes"; workflow `Image` smoke step
- **Detail**: The plan expected `docker run --rm ai-digest:local fetch` to exit 2 "with the `YOUTUBE_API_KEY` message (empty `/srv/ai-digest`)". The code does something else:
  - `runFetch` (`src/core/run-fetch.ts`) calls `loadSources(join(root, "sources.yaml"))` before it checks the key.
  - `loadSources` (`src/core/config/sources.ts`) is a bare `readFileSync`.
  - On an empty root the command therefore exits 2 with `ENOENT … sources.yaml`. The smoke as written would fail locally and in CI.
- **Fix**: mount the tracked `sources.yaml` read-only, with `-v "$PWD/sources.yaml:/srv/ai-digest/sources.yaml:ro"`. The key check runs before `openDatabase`, so the smoke still writes nothing.
- **Decision**: FIXED (plan.md Phase 3 smoke bullet)

### F2 — Deliberate break (b) of Phase 3 cannot go red

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Phase 3, Success Criteria "Deliberate break" (b); `.dockerignore` contract
- **Detail**: The planned break and the code it targets do not fit:
  - The break: drop `.env` from `.dockerignore` in a scratch context that has a root-level dummy `.env`, and the no-`.env` smoke is expected to go red.
  - The Dockerfile contract copies only named paths: `package.json`, the lockfile, `pnpm-workspace.yaml`, `tsconfig.json` and `src/core`. A root `.env` therefore never reaches `/app`, whatever `.dockerignore` says.
  - The smoke checks only `/app/.env`.
  - Result: the break stays green. The phase agent would be stuck, or it would record a false meta-check.
  - The real leak path that `.dockerignore` must guard is a stray `.env` inside a copied directory such as `src/core/`.
- **Fix** (applied):
  - `.dockerignore` gains `**/.env` and `**/.env.*`.
  - The smoke asserts that no `.env*` exists anywhere under `/app` outside `node_modules`, using `find`.
  - The break places the dummy in `src/core/.env` and drops `**/.env`.
- **Decision**: FIXED (plan.md Phase 3 `.dockerignore`, smoke and break)

### F3 — PR code runs in a job holding `packages: write`

- **Severity**: ⚠️ WARNING. This is the main risk area (security). No concrete server bypass exists, so it is not CRITICAL.
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3, workflow `Image`, job `image`
- **Detail**: The single job `image` had job-level `packages: write` and also ran on `pull_request`. Only the login and push steps skipped PRs.
  - So on every PR, the Dockerfile `RUN` steps from the PR branch and the third-party actions ran with a GHCR-write token in scope. With that token they could overwrite `ghcr.io/vince307/ai-digest:<sha>`, the tag the server will pull.
  - Permissions cannot be expression-gated, so the only way to bound this is the job structure.
  - A PR author can still edit the workflow file itself. The fix therefore bounds accidents and action compromise, not a malicious maintainer.
- **Fix** (applied): split into two jobs.
  - Job `image` runs only on `pull_request` and inherits `contents: read`. It builds and smokes.
  - Job `publish` runs on `workflow_run`/dispatch only, with `packages: write`. It builds and smokes the same way, then logs in and pushes.
  - Invariants and Progress row 3.5 are updated. Row 3.8 is unchanged: a PR still runs `ops-check` and `image`.
- **Decision**: FIXED (plan.md Phase 3 workflow contract, invariants, row 3.5, Testing Strategy, action-pinning decision)

### F4 — Runbook stores a GHCR PAT persistently in root's Docker config

- **Severity**: ⚠️ WARNING. It affects CoiledSpring isolation and secrets.
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4, runbook § 6
- **Detail**: The runbook said to run `docker login ghcr.io` as root. That has two problems:
  - The credential is written to `/root/.docker/config.json` for good.
  - A classic `read:packages` PAT reads every private package of the account, CoiledSpring's included.
  - CoiledSpring deliberately keeps no persistent registry credential on the server (its `deploy/README.md`: "na serwerze nie ma stałych poświadczeń do rejestru"). A shared `ghcr.io` entry would couple the two products, and a later `docker logout` by either one would break the other.
  - Nothing said the token stays out of argv and shell history.
- **Fix** (applied):
  - Use a throwaway `DOCKER_CONFIG="$(mktemp -d)"`, `--password-stdin`, `docker logout` and `rm -rf`.
  - Give the PAT a short expiry.
  - The runbook grep (4.1) and the `[human]` row 4.13 now name these.
- **Decision**: FIXED (plan.md runbook § 6, grep bullet, rows 4.1 and 4.13)

### F5 — Isolation from CoiledSpring is proven only on Ubuntu's default `sshd_config`

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2, install script and container test
- **Detail**: The container test compares `sshd -T -C` for `ops` and `root` before and after the install, but on a stock Ubuntu 24.04 config.
  - The real VPS config is Hostinger's plus CoiledSpring's drop-in, and may have extra `Include`, `Match` or cloud-init files.
  - The only real-server check left was the human's `ssh cs-ops help`, which runs after the reload.
- **Fix** (applied): `install-ops.sh` itself now does the check on the real server.
  - It records `sshd -T -C` for `ops` and `root` before installing the drop-in, and again after `sshd -t` but before the reload.
  - On any difference it restores the drop-in and dies.
  - It also confirms that `ad-ops`'s effective `forcecommand` is set.
  - Phase 2's deliberate breaks now prove both layers: the installer's self-check, and the test's own check with the self-check bypassed in a scratch copy.
- **Decision**: FIXED (plan.md Phase 2 install contract, break, row 2.3)

### F6 — Concurrency drops images of intermediate `main` shas

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, workflow `Image` `concurrency`
- **Detail**: All non-PR runs shared one group, `image-main`, with `cancel-in-progress: false`.
  - GitHub keeps one running and one pending run per group, and cancels the older pending run.
  - So three quick pushes to `main` leave the middle sha with no image. A merge sha the maintainer, or later F-02, wants to pull would then be missing.
- **Fix** (applied): group non-PR runs by `github.event.workflow_run.head_sha || github.sha`.
- **Decision**: FIXED (plan.md Phase 3 workflow contract, invariants)

### F7 — Root script did not disable globbing

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 1, `ad-ops-root` contract
- **Detail**: The shim has `set -euf`, but the root script's contract set no shell flags. CoiledSpring's `cs-ops-root` uses `set -euo pipefail` without `-f`. The shim's character class already excludes `*?[`, so this is defence in depth only.
- **Fix**: `set -euf -o pipefail` in `ad-ops-root`.
- **Decision**: FIXED (plan.md Phase 1 root-script contract)

### F8 — Actions minutes and GHCR storage as recurring cost

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3 `pull_request` `paths`; Known risks
- **Detail**: Two costs recur:
  - The PR `paths` include `src/core/**`. Almost every engine slice PR therefore pays a container test plus an image build, and minutes are metered for this private repo.
  - Every green `main` push adds a private image version, and nothing deletes old ones. GHCR storage is unbilled today, but that is vendor policy. The PRD promises "brak kosztów cyklicznych ponad już opłacany serwer".
- **Fix** (applied as records, not code):
  - Two Known-risk entries, one with the first lever to pull (drop `src/core/**` from the PR `paths`).
  - Retention added to the `Trigger: F-02` follow-up.
  - The `[human]` row 4.13 names the cost choice.
- **Decision**: FIXED (recorded in plan.md Known risks, the F-02 follow-up contract and row 4.13)

## Security pass: checked, no bypass found

Recorded in plan.md Known risks, so that impl-review does not repeat the work:

| Area | Why it holds |
|---|---|
| Shim character class | Excludes every metacharacter, quote, glob, tab and newline |
| Globbing during word splitting | `set -f` |
| Inherited `IFS` | Ignored by bash |
| sshd environment | sshd forwards only `AcceptEnv` (`LANG`, `LC_*`), neutralised by `LC_ALL=C`; `PermitUserEnvironment` stays `no` |
| `AD_OPS_*` hooks | Stripped by sudo `env_reset`, which is proven in the container |
| Leading-`-` arguments | sudo stops parsing options at the command path |
| Sudoers file name | Has no `.`, which sudo would silently skip |
| Docker group | `ad-ops` is not in it |
| Shim and root script | root:root 755 in `/usr/local/sbin`, installed from a root-owned copy and never from a CI-synced path |
| `deploy.env` | Never sourced; every printed value is validated, so a symlink yields `invalid` |
| Key line and `Match` block | `restrict`, `from=` (tailnet), forced command, and every kind of forwarding disabled |
| Secrets in the image | No secret in the image (only named paths are copied; `ANTHROPIC_API_KEY` is never set) or in logs (rejections are logged with `%q`, no values) |
| Workflow tokens | Actions pinned by sha; `workflow_run` guard (`success` and `push`); dispatch refuses outside `main` |

VERDICT: PROCEED — the approach mirrors CoiledSpring's proven pattern with namespaced names; two broken proofs and four security or isolation gaps were fixed in plan.md, and no concrete forced-command bypass exists.
