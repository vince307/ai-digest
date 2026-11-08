# Local CI on the Mac (`ci-local`) Implementation Plan

## Overview

Move this repo's CI off GitHub Actions (the minutes pool is shared with CoiledSpring) onto the maintainer's Mac: a new `scripts/ci-local.sh <40-hex sha>` runs the three existing jobs — `gate` (lint, typegen + tsc, Vitest, build), `ops-check` (shellcheck + the installer container test in `ubuntu:24.04`) and `image` (`linux/amd64` build + `scripts/image-smoke.sh`) — on exactly that commit's tree (`git archive`) in Docker, and posts the GitHub commit status `ci-local` (pending → success / failure / error). It mirrors CoiledSpring's local CI (read-only reference) minus dind, database, e2e and lanes, and uses its own names (`ad-ci-*`, label `ad-ci-local`, lock `~/.cache/ad-ci-local.lock`) so neither repo's cleanup can touch the other's objects. Workflows `CI` and `Image` become `workflow_dispatch`-only; the autonomous-run profile switches to the status context; `AGENTS.md` and `deploy/README.md` describe it. Non-roadmap change, before F-01. The run ships to a merge after a green `ci-local` and impl-review `MERGE: CLEAR`; no deploy.

## Current State Analysis

- No local CI exists: `scripts/` holds `image-smoke.sh`, `prod-common.sh`, `prod-current-sha.sh`, `prod-current-sha.test.ts`. `.gitignore` already ignores `.ci-local/` (comment "logi lokalnego CI (scripts/ci-local.sh, jeśli zostanie przeniesione)") (`change.md` correction 1).
- `.github/workflows/ci.yml` (`name: CI`, job `gate`, `timeout-minutes: 15`) runs on `pull_request` and push to `main`. `.github/workflows/image.yml` (`name: Image`) runs `ops-check` (hard-coded shellcheck list of 7 files + installer test; 10 min), `image` (PR only; buildx amd64 + smoke; 20 min) and `publish` (GHCR push) on `pull_request` (paths), `workflow_run` after `CI` on `main`, and `workflow_dispatch` (main-only guard in `ops-check`'s "Resolve commit SHA" step and in `publish`).
- Every job already works in a container unchanged (research § 2, measured on `daa3c27`): `gate` in `node:22.22.3-bookworm` with corepack pnpm 12.18.0, 15 files / 225 tests green, `next build` fetches Google Fonts over the container network; shellcheck `koalaman/shellcheck` 0.11.0 green on the 7 files; installer test in native `ubuntu:24.04` from a bind-mounted temp tree `ALL PASSED` (29 s); `docker buildx build --platform linux/amd64 … --load -` from the tar on stdin 44 s cold, smoke `ALL PASSED` 7 s. Whole serial run ≈ 2–3 min → no lanes.
- `scripts/image-smoke.sh` runs bare `docker run --rm` (from `PATH`, no name/label) after `cd "$(dirname "$0")/.."`, and bind-mounts `$PWD/sources.yaml` → it must run from a host-extracted tree, and tests must put the docker stub first on `PATH`.
- Trap observed in research: on this daemon (classic overlay2 store) `docker run --platform linux/amd64 ubuntu:24.04` re-points the maintainer's local tag `ubuntu:24.04` to amd64. Locally present shared tags (2026-11-08): `ubuntu:24.04`, `node:22`, `node:22.22.3-bookworm`, `node:22.22.3-bookworm-slim`, `koalaman/shellcheck:stable`, `rhysd/actionlint:1.7.7`; `node:22-bookworm` and `koalaman/shellcheck:v0.11.0` are absent.
- CoiledSpring's script (its local CI script; read-only) removes every container with label key `ci-local`, every image `ci-local-app:*` and holds `~/.cache/ci-local.lock`; its frame (argument parsing, `--log`, `post_status` cut to 140 chars, `finish` with one retry, reuse of a green parent, `mkdir` lock with pid, `DOCKER`/`GH` whole-command overrides, exit 0/1/2/3) is the pattern (research § 1).
- `vitest.config.ts` `include` already covers `scripts/**/*.test.ts` with `testTimeout: 30_000`; `scripts/prod-current-sha.test.ts` is the stub + `spawnSync("/bin/bash", …)` pattern. macOS `/bin/bash` is 3.2.57; no `timeout`, `gtimeout` or `flock` on the host.
- Skill scripts (read only): with `CI_STATUS_CONTEXT` set, `preflight.sh` and `ci-status.sh` read only the newest status of that context (`gh api repos/{owner}/{repo}/commits/<sha>/status`); `CI_WORKFLOW`/`CI_JOBS` become inert for the gate; `preflight.sh` FAILs on `CI_RUN_CMD` without `CI_STATUS_CONTEXT` (research § 6).
- `context/foundation/lessons.md` does not exist, so no lesson applies.

## Desired End State

- `scripts/ci-local.sh` + `scripts/ci-local/gate.sh` run `gate ops-check image` on one commit, serially, every job to the end, with logs in `.ci-local/<sha>/` and the status `ci-local` on GitHub; `--no-status`, `--jobs` (only with `--no-status`), `--full`, `--log <sha> [job]`; exit 0 green, 1 a job failed, 2 usage, 3 infrastructure.
- `scripts/ci-local.test.ts` proves the contract offline with `DOCKER`/`GH` stubs and throwaway git repos; it runs in the local gate and inside the `gate` job.
- No object the script creates or removes can match CoiledSpring's names, and no `docker run`/`pull` of a shared base image carries `--platform`.
- `CI` and `Image` run only on manual dispatch; `Image` dispatched on `main` stays the only GHCR path until F-02.
- Profile § 5 / § 8 and `autonomous-run.env` name `CI_STATUS_CONTEXT="ci-local"`, `CI_RUN_CMD`, `CI_LOG_CMD`; the standing authorisation reads "green `ci-local`"; `AGENTS.md` and `deploy/README.md` (new § 11 "Lokalne CI") describe it.

### Key Discoveries:

- CoiledSpring's script header is the full contract (usage, isolation, reuse, lock, logs, status, overrides, exit codes); reviewers read it, so mirror it.
- Its `start_runner` copies the tree in with `docker exec -i … tar -x` and commits it into a throwaway repo (`git init -q -b main && git add -A -f && git commit … && git update-ref refs/remotes/origin/main HEAD`); its `run_in` copies the job body to a file and runs it **without stdin** under `timeout --kill-after=30 <limit>` (never `bash -s`).
- Its status descriptions: pending `running: <jobs>`; success `<jobs> passed (<N> min)`; failure `failed: <jobs> (ok: <jobs>)`; reuse `green on <parent12>, reused (<reason>)`; error `error: <reason>`.
- Its reuse loops over all parents (`git rev-list --parents -n 1`), so a merge commit whose tree equals the green PR head reuses it.

## What We're NOT Doing

- No deploy-local, `deploy.sh`, timer or GHCR delivery from the Mac (F-02). No server contact, no `docker login`, no `docker push`, no GHCR call.
- No dind, database, `smoke`/`e2e` jobs, lanes, runner Dockerfile, pnpm-store volume, host-side time limit for `image`.
- No edit of `scripts/image-smoke.sh`, `deploy/ops/*`, `Dockerfile` or `src/` (older commits must run unchanged; the jobs only consume them).
- No deletion inside `image.yml` beyond triggers, the header and the shellcheck file list: the now-unreachable `image` job and the dead `workflow_run` branches of the `if:`/`concurrency` expressions stay (F-02 reworks image delivery).
- No edit of CoiledSpring, `.claude/` (settings, skills, hooks), `context/foundation/test-plan.md` or `roadmap.md` (owner skills; no roadmap row has Change ID `ci-local`).
- Phase agents never push and never post a status; only the ship step runs the script with a status.
- No migration (profile § 4), no UI (profile § 6).

## Implementation Approach

Test-first for the script, because its whole contract (arguments, exit codes, status sequence, reuse predicate, lock, names, cleanup filters, docker argv) is behaviour a failing Vitest spawn test with stubs can lead; then a real `--no-status` run on a scratch commit proves the container mechanics the stubs cannot. Phase 1 delivers a runnable local CI with one job (`gate`) — frame, basic status, lock, cleanup. Phase 2 hardens the status (commit check, retry, `error`, context override) and adds reuse. Phase 3 adds `ops-check` and `image` and proves a full real run. Phase 4 switches the workflows off, writes the profile and the docs, and sweeps the seams. Each phase leaves the local gate green.

## Critical Implementation Details

- **Names (fixed; every script, test, profile line and doc uses these strings):**
  - run id `run="<sha12>-$$"`;
  - containers `ad-ci-<run>-<job>` (and `ad-ci-<run>-shellcheck`, `ad-ci-<run>-ops`), each with `--label ad-ci-local --label ad-ci-local.run=<run>`;
  - image `ad-ci-app:<run>`;
  - lock `${CI_LOCAL_LOCK:-$HOME/.cache/ad-ci-local.lock}` (a `mkdir` lock holding `pid`);
  - log root `${CI_LOCAL_DIR:-<repo>/.ci-local}`, files `<sha>/summary` (`<job> success|failure|error <seconds>`, or `reused <parent> <reason>`) and `<sha>/<job>.log`;
  - host temp `mktemp -d "${TMPDIR:-/tmp}/ad-ci.XXXXXX"`;
  - status context `${CI_LOCAL_CONTEXT:-ci-local}`; overrides `DOCKER`, `GH` (whole commands, `read -r -a`).
  The env var names keep CoiledSpring's `CI_LOCAL_*` (process-local, no collision); only their defaults differ.
- **Never** create, filter on or remove `ci-local-*` containers, `label=ci-local`, `ci-local.run=…` or `ci-local-app:*` images. Stale sweep at start (under our lock): containers `label=ad-ci-local`, images `reference=ad-ci-app:*`. EXIT cleanup: containers `label=ad-ci-local.run=<run>`, then `ancestor=ad-ci-app:<run>` (the smoke's unlabelled `--rm` containers), then `rmi ad-ci-app:<run>`, temp dir, lock.
- **Shared base images** (`node:*`, `ubuntu:*`, `koalaman/shellcheck:*`): never `--platform`, never re-pulled. `ensure_image <ref>` = `image inspect` and, only if absent, a native `pull`. `--platform linux/amd64` appears exactly once: on `buildx build … -t ad-ci-app:<run> --load -`.
- **Pinned refs:** runner `node:<.nvmrc of the commit>-bookworm` (read with `git show <sha>:.nvmrc`, validated `^[0-9]+(\.[0-9]+){0,2}$`, else exit 3); shellcheck `koalaman/shellcheck:v0.11.0`; installer base `ubuntu:24.04`.
- **Time limits** (workflow `timeout-minutes` × 1.5; exit 124 = timed out → job failure): `gate` `timeout --kill-after=30 1350`, installer test `timeout --kill-after=30 900` inside `ubuntu:24.04`; shellcheck and the host-side `image` steps have none.
- **Status descriptions** (cut to 140 chars; these are what the ship rows assert):
  - pending `running: gate ops-check image`;
  - success `gate ops-check image passed (<N> min)`;
  - failure `failed: <failed jobs> (ok: <passed jobs>)`;
  - reuse `green on <parent sha12>, reused (same tree)` or `… reused (only context/ changed)`;
  - error `error: <reason>`.
- **Reuse predicate** (with a status and without `--full` only): for some parent, `git diff --no-renames --name-only <parent> <sha>` is empty (`same tree`), or every path is under `context/` and none ends in `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs` (`only context/ changed` — `tsconfig.json` `**/*.ts` and ESLint would read code there); and that parent's newest `ci-local` status is `success`. Then post the reuse status, write the summary, exit 0, no Docker call.
- **Bash 3.2**: no `mapfile`, `declare -A`, `${arr[@]}` of a possibly empty array under `set -u` without `${arr[@]+…}`, no `timeout` on the host.
- **Gate commands unchanged.** The local gate (profile § 2) stays exactly `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests`; `pnpm build`. Vitest's existing `include` collects `scripts/ci-local.test.ts`; from Phase 1 on the baseline is "225 tests in 15 files + delta". No new gate suite.
- **Real runs in phase agents**: the script is called with the Bash sandbox DISABLED and as the whole Bash call (contract; `gh`/Docker/`~/.docker/buildx`). Always `--no-status`. The commit under test is a **scratch commit object** that moves no ref: `GIT_INDEX_FILE=$TMPDIR/ad-ci-idx git read-tree HEAD && GIT_INDEX_FILE=… git add -A && tree=$(GIT_INDEX_FILE=… git write-tree) && git commit-tree "$tree" -p HEAD -m scratch` (sandbox disabled: git writes objects). Deliberate breaks use the same technique with the broken file in the scratch tree, so the branch and the working tree never hold the break. If Docker is denied, the agent does not commit: it writes the handoff with the exact commands and returns `STATUS: NEEDS_CONTINUATION — docker denied`.
- **Tag invariant check** for every real run: `docker image inspect --format '{{.Id}}' ubuntu:24.04 node:22.22.3-bookworm node:22.22.3-bookworm-slim` before and after must print the same ids.

## Phase 1: Script frame, basic status and job `gate`, test-first

Driver: tdd
Driver why: `scripts/ci-local.sh` is absent and its contract (arguments, exit codes, status sequence, lock, names, docker argv) is pure behaviour a failing Vitest spawn test with stubs can lead.
Full e2e in phase gate: no

### Overview

A runnable local CI with one job: frame, lock, logs, cleanup, basic status (pending → success/failure) and `gate`. `ALL_JOBS=(gate)` in this phase. Status hardening (commit known to GitHub, retry, `error` after pending, `CI_LOCAL_CONTEXT`) and reuse are Phase 2 (split at plan review: the original Phase 1 carried nearly the whole script contract, too much for one fresh TDD agent).

### Changes Required:

#### 1. The script

**File**: `scripts/ci-local.sh` (mode 755 in git)

**Intent**: Run the CI jobs on one commit's tree in Docker on the Mac and report them as the commit status `ci-local`, without any object CoiledSpring's local CI can touch.

**Contract**:
- Header comment = the contract (usage lines, isolation and names, lock, logs, status, overrides, exit codes; Phase 2 adds reuse, Phase 3 the other jobs), modelled on CoiledSpring's, naming `deploy/README.md` § 11 "Lokalne CI" (written in Phase 4) and `scripts/ci-local/<job>.sh`.
- Usage: `scripts/ci-local.sh [--no-status [--jobs "<subset>"]] <40-hex sha>`; `scripts/ci-local.sh --log <40-hex sha> [job]` (Phase 2 adds `--full`). Exit 2 on: no/extra args, a sha not `^[0-9a-f]{40}$`, `--jobs` without `--no-status`, an unknown job, `git cat-file -e <sha>^{commit}` failing, `--log` with no such run/job.
- `gh` always runs from the repo root (so `{owner}/{repo}` resolves); `post_status <state> <description>` POSTs `repos/{owner}/{repo}/statuses/<sha>` with `state`, `context`, `description` (≤ 140 chars); a no-op with `--no-status`, which never invokes `GH` at all.
- Order: parse → `docker info` (else exit 3) → lock (live holder → exit 3 "another ad-ci run"; dead holder's lock removed) → EXIT/INT/TERM traps → stale sweep → `git archive --format=tar -o <tmp>/tree.tar <sha>` → pending status → jobs in order, each to the end → final status via `finish` (one attempt in this phase; refused → exit 3). Phase 2 inserts the GitHub-knows-commit check and the reuse check after parse, and the retry/`error` path.
- `die <reason> [code]` (default 3): infrastructure error, written to the job log, the terminal (fd 4) and the summary as `<job> error <s>`.
- `run_job <job>`: output to `<sha>/<job>.log`, `<job> success|failure <seconds>` to the summary, last 30 log lines to stderr on failure.
- Job `gate` (`job_gate`): `ensure_image node:<nvmrc>-bookworm`; `docker run -d --name ad-ci-<run>-gate --label ad-ci-local --label ad-ci-local.run=<run> -w /work -e CI=true -e COREPACK_ENABLE_DOWNLOAD_PROMPT=0 <image> sleep infinity`; tree in via `docker exec -i <c> tar -x -C /work < tree.tar`; throwaway repo inside (`git init -q -b main`, `git add -A -f`, commit with `-c user.name=ad-ci -c user.email=ad-ci@localhost`, `git update-ref refs/remotes/origin/main HEAD`); job body copied with `docker exec -i <c> sh -c 'cat > /tmp/ad-ci-job.sh' < scripts/ci-local/gate.sh` from the **working checkout's** job folder; run with stdin closed: `docker exec <c> timeout --kill-after=30 1350 bash /tmp/ad-ci-job.sh`.

#### 2. Job body `gate`

**File**: `scripts/ci-local/gate.sh`

**Intent**: The in-container mirror of `ci.yml` job `gate`; "change both together".

**Contract**: `set -euo pipefail`, `cd /work`, `step <name>` echoes `::: <name>`; steps: `corepack enable` + `pnpm --version`; `pnpm install --frozen-lockfile`; `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests`; `pnpm build` (its output stays in `gate.log`, so the Google Fonts follow-up stays checkable through `--log <sha> gate`).

#### 3. Tests

**File**: `scripts/ci-local.test.ts`

**Intent**: Prove the contract offline on the real script, spawned through `/bin/bash` (3.2 on macOS, 5 in the gate container).

**Contract**:
- Hermetic: each test builds a throwaway git repo in a temp dir holding a copy of `scripts/ci-local.sh`, `scripts/ci-local/` and `.nvmrc`, commits with `git -c user.name=… -c user.email=…`, and spawns the copy (no reliance on the outer repo's `.git`, so it also runs in the gate container's throwaway repo).
- `docker` stub (bash): logs every argv line to `docker-calls`; `info` rc from a file; `image inspect` present/absent; `run`/`exec` emulate the job script copy and run, failing for jobs in `STUB_FAIL_JOBS`; `ps` ids from a file; `rm`/`rmi`/`pull`/`buildx` recorded. `gh` stub: records `state|context|description` per status POST (Phase 2 extends it: `commits/<sha>` known/unknown, `commits/<sha>/status` from `green-<sha>`/`red-<sha>` files, refusing a given state). Env = only `PATH` (stub dir first), `HOME` (temp), `TMPDIR`, `DOCKER`, `GH`, `CI_LOCAL_DIR`, `CI_LOCAL_LOCK`.
- Cases: usage/exit 2 (each listed reason); not a commit → 2; Docker down → 3; lock held by a live pid → 3, dead holder → runs; default lock path is `$HOME/.cache/ad-ci-local.lock`; `--log` summary / job / missing → 2; gate runner image `node:<nvmrc>-bookworm` pulled only when absent and never with `--platform`; job script copied then run without stdin under `timeout --kill-after=30 1350`; failing job → exit 1, summary `gate failure`, every job still runs; status pending → success with the exact descriptions above; failure description; description cut to 140 chars; `--no-status` never calls `gh`; `--jobs` without `--no-status` → 2.
- Isolation assertions over `docker-calls`: every created container is named `ad-ci-<run>-…` with both labels; stale sweep filters are exactly `label=ad-ci-local` and `reference=ad-ci-app:*`; EXIT cleanup filters on `label=ad-ci-local.run=<run>`; no line contains `ci-local-`, `label=ci-local`, `ci-local.run`, `ci-local-app`, `--privileged`, `-p `/`--publish`, `compose`, `push`, `login`; no `run`/`pull` line of `node:`/`ubuntu:` carries `--platform`.

### Success Criteria:

#### Automated Verification:

- Script tests pass: `node_modules/.bin/vitest run scripts/ci-local.test.ts` (sandbox disabled) covering argument/exit-code cases, lock, `--log`, the `gate` runner mechanics, the pending → success/failure sequence with exact descriptions, and `--no-status`
- Isolation tests pass in the same file: names and labels, sweep and cleanup filters, no CoiledSpring name, no `--privileged`/publish/compose/push/login, no `--platform` on shared base images
- Shell lint: `/bin/bash -n scripts/ci-local.sh scripts/ci-local/gate.sh` exits 0, and `docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0 scripts/ci-local.sh scripts/ci-local/gate.sh` (sandbox disabled) prints nothing
- Real run on a scratch commit of the working tree (Critical Implementation Details): `scripts/ci-local.sh --no-status --jobs gate <scratch sha>` (sandbox disabled, whole call) exits 0; `scripts/ci-local.sh --log <scratch sha>` prints `gate success <s>`; `--log <scratch sha> gate` shows Vitest = branch baseline + this phase's delta (the new test file passes inside the container) and a successful `next build`
- Deliberate break: (a) in the script, change the stale-sweep filter to `label=ci-local` → the isolation test goes red; (b) make `post_status` ignore `--no-status` → the "never calls gh" test goes red; (c) a scratch commit whose tree adds an ESLint error to a `src/core/` file → `--no-status --jobs gate <that sha>` exits 1, summary `gate failure`, `gate.log` names the lint error. All restored; meta-check recorded in the handoff: (c) is green on the clean working tree, so it proves the job reads the commit's tree, not the working tree; (a)/(b) spawn the real script, not a copy of a function
- Leftovers after the real runs: `docker ps -a --filter label=ad-ci-local -q` empty, the lock directory absent, no `$TMPDIR/ad-ci.*`; tag invariant check prints identical ids before and after
- `git diff --stat main -- src deploy Dockerfile scripts/image-smoke.sh` is empty
- Local gate green in contract order: `pnpm lint`, `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`, `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline 225 tests in 15 files + this phase's delta, +1 file), `pnpm build`

#### Manual Verification:

- [reviewer] Isolation review of `scripts/ci-local.sh`: every `docker` call that creates or removes something targets only `ad-ci-*` names, `ad-ci-local` labels or `ad-ci-app:*`; the header contract matches the behaviour

**Implementation Note**: Phase blocks use plain bullets; the checkboxes live in `## Progress`.

---

## Phase 2: Status hardening and reuse, test-first

Driver: tdd
Driver why: the GitHub-knows-commit check, `finish`'s retry, the `error` status after pending, `CI_LOCAL_CONTEXT` and the reuse predicate do not exist after Phase 1, and each is behaviour a failing stub test can lead; none needs Docker.
Full e2e in phase gate: no

### Overview

Everything the status mode needs beyond pending → success/failure: refuse a commit GitHub does not know, retry the final status, never leave a commit `pending`, the context override, and reuse of a green parent (Critical Implementation Details "Reuse predicate"). Pure stub work: no real Docker run is needed (reuse makes no Docker call; the frame's Docker path is unchanged and still proven by Phase 1's tests).

### Changes Required:

#### 1. The script

**File**: `scripts/ci-local.sh`

**Intent**: The status `ci-local` is always final and trustworthy, and docs-only commits do not re-run the jobs.

**Contract**:
- Usage gains `[--full]`; with a status: exit 2 when GitHub does not know the commit (`gh api repos/{owner}/{repo}/commits/<sha> --jq .sha`; message "push it first").
- Order becomes: parse → (status mode) commit-known check → reuse check (status mode, no `--full`) → `docker info` → … as Phase 1.
- `finish`: one retry after `sleep 2`; refused twice → exit 3. `die` and the EXIT/INT/TERM cleanup post `error: <reason>` (≤ 140 chars) when `pending` was posted without a final state.
- Context `${CI_LOCAL_CONTEXT:-ci-local}` on every POST and every status read.
- `reuse_from <parent>` over every parent of `git rev-list --parents -n 1 <sha>`, exactly the predicate in Critical Implementation Details; on a hit: post `green on <parent12>, reused (<reason>)` (same retry), write `reused <parent> <reason>` to the summary, exit 0 without any Docker call. The header documents reuse and `--full`.

#### 2. Tests

**File**: `scripts/ci-local.test.ts`

**Intent**: Extend Phase 1's suite; the `gh` stub gains `commits/<sha>` known/unknown, `commits/<sha>/status` from `green-<sha>`/`red-<sha>` files, and refusing a given state.

**Contract**: unknown commit → 2 without any Docker call; error after pending ≤ 140 chars (e.g. Docker dying mid-job); final status refused once → retried, twice → exit 3 + `error`; `CI_LOCAL_CONTEXT` override used for POST and reuse read; reuse: `.md` change under `context/` reuses a green parent without any Docker call; merge commit with the green PR head's tree reuses (`same tree`); a `src/` change, a `.ts` under `context/`, a rename from `src/` into `context/`, a red parent, and `--full` all run the job; `--no-status` never reuses and never calls `gh`.

### Success Criteria:

#### Automated Verification:

- Script tests pass: `node_modules/.bin/vitest run scripts/ci-local.test.ts` (sandbox disabled) covering unknown commit, retry/error, `CI_LOCAL_CONTEXT`, and every reuse case
- Shell lint: `/bin/bash -n` and `docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0 scripts/ci-local.sh scripts/ci-local/gate.sh` (sandbox disabled) clean
- Deliberate break: (a) drop the code-extension exclusion from the reuse predicate → the "`.ts` under `context/` runs the job" test goes red; (b) remove the retry in `finish` → the "refused once → retried" test goes red. Both restored; meta-check recorded: both spawn the real script, and (a) proves the narrowing, not just the `context/` prefix
- `git diff --stat main -- src deploy Dockerfile scripts/image-smoke.sh` is empty; local gate green in contract order (sandbox disabled for Vitest; baseline 225 tests in 15 files + Phase 1 and this phase's delta)

#### Manual Verification:

- [reviewer] Status review of `scripts/ci-local.sh`: no path leaves a posted `pending` without a final state; reuse never runs with `--no-status` or `--full`; every description ≤ 140 chars and matching Critical Implementation Details

**Implementation Note**: No real Docker run in this phase; if a change touches the Docker path, re-run Phase 1's real `--no-status --jobs gate` run on a scratch commit.

---

## Phase 3: Jobs `ops-check` and `image`, test-first, and a full real run

Driver: tdd
Driver why: `job_ops_check` and `job_image` are absent, and their contract (derived shellcheck list, native `ubuntu:24.04`, labelled names, the single `--platform` on our own build, ancestor cleanup) is behaviour stub tests can lead before a real run proves the Docker side.
Full e2e in phase gate: no

### Overview

`ALL_JOBS=(gate ops-check image)`, run serially in that order, each to the end. The commit's tree is also extracted on the host (both jobs need host paths).

### Changes Required:

#### 1. Host tree

**File**: `scripts/ci-local.sh`

**Intent**: `ops-check` bind-mounts the tree and `image` runs the commit's `scripts/image-smoke.sh` from it.

**Contract**: after `git archive`, `tar -x -C <tmp>/tree -f <tmp>/tree.tar`; `<tmp>` comes from `mktemp -d "${TMPDIR:-/tmp}/ad-ci.XXXXXX"` (Docker Desktop shares `/private` and `/var/folders`; the real run proves it); removed by cleanup.

#### 2. Job `ops-check`

**File**: `scripts/ci-local.sh` (`job_ops_check`)

**Intent**: The local mirror of `image.yml` job `ops-check`.

**Contract**:
- File list derived from the commit: `git ls-tree -r --name-only <sha>` filtered by `case` on `deploy/*.sh | scripts/*.sh | deploy/ops/ad-ops | deploy/ops/ad-ops-root` (`*` in `case` matches `/`, so `scripts/ci-local/gate.sh` is included); on today's tree that is the 7 files of `image.yml` plus `scripts/ci-local.sh` and `scripts/ci-local/gate.sh`.
- shellcheck: `ensure_image koalaman/shellcheck:v0.11.0`; `docker run --rm --name ad-ci-<run>-shellcheck --label ad-ci-local --label ad-ci-local.run=<run> -v <tree>:/mnt:ro -w /mnt koalaman/shellcheck:v0.11.0 <files>`.
- installer test: `ensure_image ubuntu:24.04`; `docker run --rm --name ad-ci-<run>-ops --label … -v <tree>:/src:ro ubuntu:24.04 timeout --kill-after=30 900 bash /src/deploy/ops/install-ops.test.sh` — native platform, no `--platform`.
- Both steps run even if shellcheck fails; the job fails if either fails.

#### 3. Job `image`

**File**: `scripts/ci-local.sh` (`job_image`)

**Intent**: The local mirror of `image.yml` job `image` (build + smoke), never a push.

**Contract**: `docker buildx build --platform linux/amd64 -t ad-ci-app:<run> --load - < <tmp>/tree.tar` (`.dockerignore` of the commit applies); then, from `<tmp>/tree`, `bash scripts/image-smoke.sh ad-ci-app:<run>` with `docker` on `PATH`. Cleanup (Critical Implementation Details) removes the smoke's containers by `ancestor` and the image.

#### 4. Tests

**File**: `scripts/ci-local.test.ts`

**Intent**: Extend Phases 1–2's suite to three jobs.

**Contract**: new/updated cases: default run executes `gate ops-check image` in order and the success description is `gate ops-check image passed (<N> min)`; a failing `ops-check` still runs `image`, exit 1, description `failed: ops-check (ok: gate image)`; the shellcheck argv lists exactly the derived files of the fixture commit (a new `scripts/x.sh` appears, a `src/x.sh` does not); installer run is `ubuntu:24.04` without `--platform`, read-only mount, `timeout … 900`; the only `--platform` in `docker-calls` is on `buildx build … -t ad-ci-app:<run> --load -`; the smoke's bare `docker run` calls hit the stub through `PATH`; cleanup lines include `ancestor=ad-ci-app:<run>` and `rmi ad-ci-app:<run>`; `--jobs "ops-check"` with `--no-status` runs only that job; no `push`/`login` anywhere.

### Success Criteria:

#### Automated Verification:

- Script tests pass: `node_modules/.bin/vitest run scripts/ci-local.test.ts` (sandbox disabled) including the three-job order, failure description, derived shellcheck list, native `ubuntu:24.04`, the single `--platform`, smoke through `PATH`, ancestor cleanup and `rmi`
- Shell lint: `/bin/bash -n` and `docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0 scripts/ci-local.sh scripts/ci-local/gate.sh` (sandbox disabled) clean
- Full real run on a scratch commit of the working tree: `scripts/ci-local.sh --no-status <scratch sha>` (sandbox disabled, whole call) exits 0; `--log <scratch sha>` prints `gate success`, `ops-check success`, `image success`; `ops-check.log` ends with the installer's `ALL PASSED` and lists the derived files; `image.log` ends with the smoke's `ALL PASSED`
- Deliberate break: (a) a scratch commit adding `scripts/zz-break.sh` containing an unquoted `rm $1` → `--no-status --jobs ops-check <that sha>` exits 1 and `ops-check.log` names SC2086 for `scripts/zz-break.sh`; (b) in the script, add `--platform linux/amd64` to the installer's `docker run` → the "no `--platform` on shared base images" test goes red. Both restored; meta-check recorded: (a) proves the list is derived from the commit (the file never existed in the working tree's `image.yml` list), (b) proves the test guards the observed tag-repointing trap, not a string the test itself wrote
- Leftovers: `docker ps -a --filter label=ad-ci-local -q` empty, `docker image ls 'ad-ci-app' -q` empty, the lock absent, no `$TMPDIR/ad-ci.*`; tag invariant check identical before and after
- `git diff --stat main -- src deploy Dockerfile scripts/image-smoke.sh` is empty; local gate green in contract order (sandbox disabled for Vitest; baseline 225 tests in 15 files + Phases 1–2 and this phase's delta)

#### Manual Verification:

- [reviewer] Isolation review of `job_ops_check` and `job_image`: native shared base images, our labels on every named container, no push, and the cleanup order (containers by run label, smoke containers by ancestor, then the image)

**Implementation Note**: If Docker is denied, follow Critical Implementation Details "Real runs in phase agents"; do not commit without an observed full green run.

---

## Phase 4: Workflows dispatch-only, profile, docs, follow-ups and seam sweep

Driver: impl
Driver why: workflow triggers, profile rows, a Polish runbook section and rule-file lines are configuration and documentation with no unit a failing test can lead; proof is actionlint, md/env agreement greps and the rule-file validator.
Full e2e in phase gate: no

### Overview

Switch GitHub Actions off for pushes and PRs, point the autonomous run at the `ci-local` status, and document the new path.

### Changes Required:

#### 1. Workflow `CI`

**File**: `.github/workflows/ci.yml`

**Intent**: Stop spending Actions minutes on every PR and push; keep a manual fallback.

**Contract**: `on: workflow_dispatch:` only; `name: CI`, job `gate`, steps and `concurrency` unchanged. Header comment: the CI now runs locally (`scripts/ci-local.sh`, job body `scripts/ci-local/gate.sh` — change both together), why (Actions minutes shared with CoiledSpring), and that the autonomous run reads the `ci-local` status, not this workflow.

#### 2. Workflow `Image`

**File**: `.github/workflows/image.yml`

**Intent**: No run on PRs or after `CI`; a manual dispatch on `main` still lints, tests and publishes (the only GHCR path until F-02).

**Contract**: `on: workflow_dispatch:` only (drop `pull_request` with its `paths`, and `workflow_run`); `ops-check`'s `shellcheck` step runs the same pinned linter as the script, on the same set: `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` (no unquoted `$(…)`: actionlint runs shellcheck on `run:` blocks and would flag SC2046; plan review: the runner's apt shellcheck is an older version that was never run on the new `ci-local.sh` — nothing runs Actions before the merge — and a red `ops-check` blocks `publish`, the only GHCR path); header comment rewritten (dispatch-only, `publish` pushes `ghcr.io/vince307/ai-digest:<sha>` on a dispatch on `main`, the `image` job is unreachable and kept until F-02, the local mirror is `scripts/ci-local.sh`). Nothing else changes.

#### 3. Profile and env

**File**: `context/foundation/autonomous-run.md` (§ 5, § 8, § 12, frontmatter `updated`), `context/foundation/autonomous-run.env` (kept in step)

**Intent**: The run gates on the local status and knows how to produce it.

**Contract**:
- env: `CI_STATUS_CONTEXT="ci-local"`, `CI_RUN_CMD="scripts/ci-local.sh {sha}"`, `CI_LOG_CMD="scripts/ci-local.sh --log {sha} {job}"`, `CI_JOBS="gate ops-check image"` (the `{job}` names), `CI_WORKFLOW="CI"` kept with a comment that it is inert while a context is set.
- § 5 rows: "CI" (local script posting status `ci-local`; `CI` and `Image` dispatch-only), the three slots, `CI_JOBS`, "Image workflow" (dispatch on `main` = the only GHCR path until F-02), "Standing authorisation" (merge with `gh pr merge --merge --delete-branch` when the newest `ci-local` status on the PR head is `success` (`ci-status.sh`) and impl-review says `MERGE: CLEAR`; the merge sha then gets its own green `ci-local` by running `CI_RUN_CMD` on it, reuse allowed; source: maintainer 2026-11-08), "Branch protection" keeps "the run's own check is the only gate".
- § 8: `scripts/ci-local.sh` runs with the sandbox disabled as the whole Bash call (`gh` keychain, Docker socket, `~/.docker/buildx`); never `--platform` on a shared base image; the maintainer may add `scripts/ci-local.sh *` to `sandbox.excludedCommands` (never edited by the run).
- § 12: a dated note that `main` has no `ci-local` status until the ship step runs `CI_RUN_CMD` on the merge sha.

#### 4. Rule file

**File**: `AGENTS.md`

**Intent**: Agents find the local CI and stop believing Actions runs on every PR.

**Contract**: Project Structure gains `scripts/ci-local.sh`, `scripts/ci-local/`, and `ci.yml`/`image.yml` lines say manual dispatch; Commands gain `scripts/ci-local.sh [--no-status] <sha>` and `scripts/ci-local.sh --log <sha> [job]` (sandbox disabled; exit codes); the shellcheck line uses the `git ls-files` pathspecs; the paragraph "Workflow `CI` … runs … on every pull request and on push to `main`" becomes "the gate is the `ci-local` commit status produced by `scripts/ci-local.sh`". The managed Next.js block is not touched.

#### 5. Runbook and `.gitignore`

**File**: `deploy/README.md` (Polish, tool names in English), `.gitignore`

**Intent**: The maintainer can run, read and trust the local CI, and knows how a new image reaches GHCR now.

**Contract**: § 1 table: `image.yml` row → uruchamiany ręcznie (`gh workflow run Image --ref main`), plus a `scripts/ci-local.sh` row; § 6 first paragraph → the image appears after a manual `Image` run on `main`, not after the merge; § 10 "Koszty" bullet → Actions only on manual dispatch, GHCR versions only from manual runs; new § 11 "Lokalne CI": usage, jobs and limits, names and isolation from CoiledSpring, reuse, lock, logs and `--log`, status context and descriptions, exit codes, sandbox note, `--platform` trap — modelled on CoiledSpring's § 13 minus dind/DB/e2e/lanes and without its stale "Actions nadal startują…" sentence. `.gitignore` comment loses "jeśli zostanie przeniesione".

#### 6. Follow-ups

**File**: `context/changes/ci-local/follow-ups/review-fixes.md` (new)

**Intent**: Carry what this change cannot finish to the moment it matters.

**Contract**: one entry each with a `Trigger:` line: (1) F-02 delivers images from the Mac (CoiledSpring's deploy-local pattern) and then retires or reworks `Image` (`publish`, the unreachable `image` job) — `Trigger: F-02`; (2) `context/foundation/test-plan.md` still says CI runs in Actions — `Trigger: /10x-test-plan --refresh`; (3) the archive step closes `context/archive/2026-11-07-ci-gate/follow-ups/review-fixes.md` "Widen the standing authorisation" with a pointer to this change — `Trigger: /10x-archive ci-local`. The "Google Fonts fetched at build" entry stays in ci-gate's file, checkable through `scripts/ci-local.sh --log <sha> gate`.

#### 7. Seam sweep

**Intent**: No duplicated helper, stale comment or wrong name left by Phases 1–3 or by the old trigger model.

**Contract**: one `ensure_image` and one `post_status` in `scripts/ci-local.sh`; no `ALL_JOBS=(gate)` leftover or Phase 1 comment saying only `gate` runs; the script header lists all three jobs and § 11; stub helpers in the test file not duplicated between describe blocks; `rg -n "on every pull request|po zielonym \`CI\`|workflow_run" AGENTS.md deploy/README.md context/foundation/autonomous-run.md` returns no stale claim; `rg -n "ci-local-app|label=ci-local[^.]|\.cache/ci-local\.lock" scripts/ci-local.sh scripts/ci-local/` returns nothing (the test file names these strings on purpose, as negative assertions).

### Success Criteria:

#### Automated Verification:

- Workflows: `on:` of both files is exactly `workflow_dispatch`; `git diff main -- .github/workflows/image.yml` touches only the header, the triggers and the `shellcheck` step; `ci.yml` jobs unchanged
- actionlint clean: `docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.7` (sandbox disabled) prints nothing
- The workflow's shellcheck pathspecs and the script's derivation agree: `git ls-files 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root` equals the file list in the Phase 3 real run's `ops-check.log`
- Profile and env agree: `bash -c 'source context/foundation/autonomous-run.env; printf "%s\n" "$CI_STATUS_CONTEXT" "$CI_RUN_CMD" "$CI_LOG_CMD" "$CI_JOBS" "$CI_WORKFLOW"'` prints `ci-local`, `scripts/ci-local.sh {sha}`, `scripts/ci-local.sh --log {sha} {job}`, `gate ops-check image`, `CI`, and § 5 of the md names the same five values and the "green `ci-local`" standing authorisation
- `bash .claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` passes
- Docs greps: `AGENTS.md` names `scripts/ci-local.sh` and `--log`; `deploy/README.md` has `## 11. Lokalne CI`, `gh workflow run Image --ref main`, `ad-ci-local`, and no "Actions nadal startują"; `.gitignore` comment updated
- Follow-ups file has 3 entries with `Trigger:` lines; seam-sweep greps return only intended hits
- Deliberate break: (a) set `CI_RUN_CMD` in the md only (env left old) → the agreement check fails; (b) point an `AGENTS.md` reference at `scripts/ci-local/missing.sh` → `validate-rule-files.sh` FAILs. Both restored; meta-check recorded: (a) proves the check compares md and env, not one file with itself
- `git diff --stat main -- src deploy/ops Dockerfile scripts/image-smoke.sh` is empty, `.claude/` untouched; local gate green in contract order (Vitest baseline 225/15 + Phase 1–3 delta)

#### Manual Verification:

- [reviewer] Runbook § 11 "Lokalne CI" is complete and matches the script's header (names, filters, limits, descriptions, exit codes); no stale claim that Actions runs on PRs or after `CI`
- [reviewer] (CI at ship) PR head: `gh api repos/vince307/ai-digest/commits/<PR head sha>/status` has a `ci-local` status with `state` `success` and `description` matching `^gate ops-check image passed \([0-9]+ min\)$` or `^green on [0-9a-f]{12}, reused \((same tree|only context/ changed)\)$` (posted by `scripts/ci-local.sh <sha>` with status on)
- [human] Optional: add `scripts/ci-local.sh *` to `sandbox.excludedCommands` in the maintainer's Claude Code settings (skill `references/permissions.md`); the run never edits `.claude/settings*`
- [human] Acknowledge the narrowed reuse rule: a commit touching only `context/` does NOT reuse the parent's green status when any changed path under `context/` is a code file (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`) — stricter than the source's literal "reuse … when only context/ changed" (Autonomous decisions "Reuse predicate")

---

## Testing Strategy

### Unit Tests:

- `scripts/ci-local.test.ts` (Vitest, spawns `/bin/bash` with `docker`/`gh` stubs in throwaway git repos): arguments and exit codes, lock, `--log`, runner mechanics, status sequence and descriptions, retry/error, reuse predicate, the three jobs' docker argv, isolation from CoiledSpring's names, the `--platform` rule, cleanup filters.

### Integration Tests:

- Real `--no-status` runs on scratch commit objects (Phase 1: `gate`; Phase 3: all three), with leftovers and the tag invariant checked afterwards.
- The `gate` job runs `scripts/ci-local.test.ts` itself inside `node:22-bookworm` (bash 5), so the suite is proven on both shells.

### Manual Testing Steps:

1. Ship step: run `scripts/ci-local.sh <PR head sha>` (status on) after the push, then on the merge sha; read the head's status with `gh api …/commits/<sha>/status` (Phase 4 `[reviewer] (CI at ship)` row 4.11). The merge sha's green `ci-local` is not a plan row (it exists only after the merge, when no commit can be added to the branch): the ship step's sub-step 5 produces it and the orchestrator's ship gate checks it (`ci-status.sh <merge sha>`).
2. The maintainer: the `[human]` rows of Phase 4.

## Performance Considerations

- A full run ≈ 2–3 min serial (research § 2); a cold `node:22-bookworm` pull (~1.1 GB) and `koalaman/shellcheck:v0.11.0` happen once. No pnpm-store volume: the cold install is 14 s.
- CoiledSpring's runs may overlap on the same 8 GB Docker VM (accepted in `change.md` correction 6): the locks are per repo.
- After the merge, GitHub Actions minutes are spent only on manual dispatch.

## Migration Notes

None: no schema or data change (profile § 4). Rollback = revert the merge: the workflow triggers come back and the profile slots empty again.

## Known risks

- **Docker Desktop file sharing of `$TMPDIR`** (`/var/folders/…`) is inferred, not measured (research measured `/private/tmp`). The Phase 3 real run proves it; if the bind mount is empty, the fallback is `mktemp -d /private/tmp/ad-ci.XXXXXX`, recorded as a plan deviation in the handoff.
- **`buildx --platform` and the base tag.** Research saw `node:22.22.3-bookworm-slim` unchanged by the amd64 build, but it was already amd64. The tag invariant check in every real run catches a re-point; if one occurs, the phase stops, restores the tag (as research did) and reports it.
- **Floating `node:22-bookworm`.** Pulled once, never re-pulled by the script; it diverges from Actions' `setup-node` over time. Accepted: the maintainer refreshes it by hand.
- **Smoke containers of a killed run** carry no label; Docker's daemon-side `--rm` removes them when their command ends, and the next run's cleanup only covers its own run's `ancestor`. A stale `ad-ci-app:*` image is removed by the next run's sweep, after its containers exit.
- **Ship sub-step 5 and `PROD_CURRENT_SHA_CMD`** (plan review): the profile sets `PROD_CURRENT_SHA_CMD="scripts/prod-current-sha.sh"` (`ssh ad-ops`, read-only), and the ship prompt runs it before every merge, while this run's contract says "No server contact". Not a plan defect (this change does not touch that slot); the orchestrator decides at ship whether the allowlisted read counts as contact, and records it.
- **Stale `[human]` row in an archived plan** (plan review): `context/archive/2026-11-08-vps-agent-ops/plan.md` keeps an open `[human] (post-merge)` row expecting the first `Image` run "triggered by `workflow_run` on `main`"; after Phase 4 that trigger is gone. The ship step names it in the PR body's "for the product owner" section (a new image now needs `gh workflow run Image --ref main`); archived plans are not edited.
- **Phase 2 tests in bash 5**: Phase 2 has no real run, so its new cases first run inside the `gate` container in Phase 3's full real run (the gate job runs the whole Vitest suite there).
- **Bootstrap**: once Phase 4 lands, this PR has no Actions gate and `main` (`53c7bb4`) has no `ci-local` status; the ship step's two runs produce both (contract "Bootstrap").

## Autonomous decisions

The source is the maintainer decision quoted in `change.md` "Source of this change". One choice narrows its literal text (reuse predicate) and carries a `[human]` row (Phase 4, last row).

- **Node image source (research Q1).** Chosen: `node:<.nvmrc of the commit>-bookworm` (today `node:22-bookworm`), pulled natively only when absent. Rejected: the `Dockerfile` pin `node:22.22.3-bookworm` (present locally). Why: parity with `CI`'s `setup-node` and CoiledSpring; research's recommendation. Would change it: the maintainer wanting the gate on the shipped image's exact Node, or the pull being refused.
- **shellcheck (Q2).** Chosen: `koalaman/shellcheck:v0.11.0`. Rejected: Debian 0.9.0 in a runner Dockerfile. Why: no image to build or tag; `AGENTS.md` already uses the koalaman image. Would change it: a finding the version differs in a way that reds `Image`'s dispatch run.
- **File list (Q3).** Chosen: derived from the commit's tree in the script, `git ls-files` pathspecs in `image.yml` and `AGENTS.md`. Rejected: a shared hard-coded list. Why: new `scripts/**/*.sh` (this change adds two) cannot be forgotten. Would change it: a `.sh` that must not be linted.
- **pnpm store volume (Q4).** Chosen: none. Rejected: `ad-ci-pnpm-store`. Why: ≤ 18 s saved, one fewer object on a shared daemon, reproducible cold install. Would change it: install time growing past a minute.
- **Reuse predicate (Q5).** Chosen: CoiledSpring's rule (same tree, or only `context/`) narrowed to exclude code extensions under `context/`. Rejected: the rule as is with only a comment. Why: `tsconfig.json` `**/*.ts` and ESLint read code anywhere, so a `.ts` under `context/` can change the gate's result; reuse is a permission, so narrowing never produces a false green. Against the source's literal text → `[human]` row. Would change it: the maintainer preferring the literal rule.
- **Host-side time limit for `image` (Q6).** Chosen: none. Rejected: a bash watchdog. Why: CoiledSpring has none on host buildx; the job is ~1 min; a watchdog adds untestable process plumbing. Would change it: a hung build observed.
- **Unreachable `image` job in `image.yml` (Q7).** Chosen: leave it, with a header note. Rejected: delete it. Why: `change.md` correction 8 ("nothing deleted beyond triggers"); F-02 reworks image delivery. Would change it: actionlint flagging it.
- **`CI_JOBS` (Q8).** Chosen: `"gate ops-check image"`. Rejected: `"gate"`. Why: documents the `{job}` names of `CI_LOG_CMD`; inert for the gate while a context is set. Would change it: the skill starting to read `CI_JOBS` alongside a status context.
- **Sandbox exclusion (Q9).** Chosen: a `[human]` row; the run always calls the script with the sandbox disabled. Rejected: editing `.claude/settings*` (forbidden). Would change it: nothing in this run.
- **Phase shape.** Chosen: 3 coarse phases (frame + `gate`; `ops-check` + `image`; workflows + profile + docs). Rejected: research's 5 (its frame phase with stub jobs is not a runnable vertical; its workflow and profile phases must land together, or `CI` stops running while the profile still waits for it). Would change it: Phase 1 proving too large for one fresh agent → split. **Plan review (2026-11-08) applied that split**: status hardening + reuse moved into a new Phase 2 (stub-only, no Docker), so the plan now has 4 phases; `gate` stays in Phase 1 so Phase 1 is still a runnable vertical.
- **Tests hermetic** (fixture repos with a copy of the script) instead of reading the outer repo's `HEAD`. Why: the gate container's throwaway repo, scratch commits and CI all differ in HEAD; a fixture repo is the same everywhere. The runner still builds a throwaway repo (parity with Actions' checkout). Would change it: nothing.
- **Real runs on scratch commit objects** (`commit-tree`, no ref moved). Rejected: committing first and fixing after (breaks "commit only on green"), or running on `HEAD` (does not contain the phase's code). Would change it: nothing.
- **Env var names** keep `CI_LOCAL_*` (process-local); only defaults are namespaced. Would change it: the maintainer wanting both repos' scripts sourced in one shell.
- **Profile edits in place** (md + env), as vps-agent-ops and ci-gate did; the source names § 5 and § 8.
- **No roadmap edit**: no item has Change ID `ci-local` (checked, 0 matches).

## References

- Research: `context/changes/ci-local/research.md`
- Change identity and corrections: `context/changes/ci-local/change.md`
- Run contract: `context/runs/2026-11-08-ci-local/agent-contract.md`
- Profile: `context/foundation/autonomous-run.md` § 2, § 5, § 8, § 12; `context/foundation/autonomous-run.env`
- Format example: `context/archive/2026-11-08-vps-agent-ops/plan.md`
- Repo: `.github/workflows/ci.yml`, `.github/workflows/image.yml` (`ops-check` step `shellcheck`), `scripts/image-smoke.sh`, `scripts/prod-current-sha.test.ts`, `vitest.config.ts`, `.nvmrc`, `.gitignore`, `deploy/README.md` § 1, § 6, § 10
- Skill (read only): `.claude/skills/10x-autonomous-run/scripts/preflight.sh`, `ci-status.sh`, `references/gates.md`, `references/permissions.md`
- CoiledSpring (read-only, described in words): its local CI script (header, `post_status`, `reuse_from`, `start_runner`, `run_in`, `finish`, `cleanup`), its job folder's `ci.sh`, its test file, its deploy README § 13 "Lokalne CI", its autonomous-run env, its `ci.yml` header

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Script frame, basic status and job `gate`, test-first

#### Automated

- [x] 1.1 Script tests pass: arguments/exit codes, lock, `--log`, gate runner mechanics, pending → success/failure descriptions, `--no-status` — 1b57c0a
- [x] 1.2 Isolation tests pass: names/labels, sweep and cleanup filters, no CoiledSpring name, no privileged/publish/compose/push/login, no `--platform` on shared bases — 1b57c0a
- [x] 1.3 `bash -n` and shellcheck `v0.11.0` clean on `ci-local.sh` and `gate.sh` — 1b57c0a
- [x] 1.4 Real `--no-status --jobs gate` run on a scratch commit exits 0; `--log` shows `gate success`, Vitest baseline + delta, build ok — 1b57c0a
- [x] 1.5 Deliberate break: `label=ci-local` sweep and ignored `--no-status` red their tests; lint-error scratch commit exits 1 with `gate failure`; restored, meta-check recorded — 1b57c0a
- [x] 1.6 No leftovers (containers, lock, temp); tag invariant identical — 1b57c0a
- [x] 1.7 `src`/`deploy`/`Dockerfile`/`image-smoke.sh` diff against `main` empty — 1b57c0a
- [x] 1.8 Local gate green in contract order, Vitest baseline + delta — 1b57c0a

#### Manual

- [x] 1.9 [reviewer] Isolation review of `ci-local.sh`: only `ad-ci-*` objects created/removed; header matches behaviour — 1abfdba

### Phase 2: Status hardening and reuse, test-first

#### Automated

- [x] 2.1 Script tests pass: unknown commit, retry/error, `CI_LOCAL_CONTEXT`, every reuse case — b9f3c0c
- [x] 2.2 `bash -n` and shellcheck `v0.11.0` clean — b9f3c0c
- [x] 2.3 Deliberate break: dropped code-extension exclusion and removed retry red their tests; restored, meta-check recorded — b9f3c0c
- [x] 2.4 `src`/`deploy`/`Dockerfile`/`image-smoke.sh` diff empty; local gate green in contract order, Vitest baseline + delta — b9f3c0c

#### Manual

- [x] 2.5 [reviewer] Status review: no `pending` left without a final state; reuse never with `--no-status`/`--full`; descriptions ≤ 140 chars and as specified — 1abfdba

### Phase 3: Jobs `ops-check` and `image`, test-first, and a full real run

#### Automated

- [x] 3.1 Script tests pass: three-job order, failure description, derived shellcheck list, native `ubuntu:24.04`, single `--platform`, smoke via `PATH`, ancestor cleanup and `rmi` — a262de8
- [x] 3.2 `bash -n` and shellcheck `v0.11.0` clean — a262de8
- [x] 3.3 Full real `--no-status` run on a scratch commit exits 0; all three jobs `success`; installer and smoke `ALL PASSED` — a262de8
- [x] 3.4 Deliberate break: `scripts/zz-break.sh` scratch commit reds `ops-check` with SC2086; `--platform` on the installer reds its test; restored, meta-check recorded — a262de8
- [x] 3.5 No leftovers (containers, `ad-ci-app` images, lock, temp); tag invariant identical — a262de8
- [x] 3.6 `src`/`deploy`/`Dockerfile`/`image-smoke.sh` diff empty; local gate green in contract order, Vitest baseline + delta — a262de8

#### Manual

- [x] 3.7 [reviewer] Isolation review of `job_ops_check`/`job_image`: native bases, labels, no push, cleanup order — 1abfdba

### Phase 4: Workflows dispatch-only, profile, docs, follow-ups and seam sweep

#### Automated

- [x] 4.1 Both workflows `on: workflow_dispatch` only; `image.yml` diff limited to header, triggers, shellcheck step; `ci.yml` jobs unchanged — 02ced84
- [x] 4.2 actionlint `1.7.7` clean — 02ced84
- [x] 4.3 Workflow pathspecs equal the script's derived list — 02ced84
- [x] 4.4 Profile md and env agree on the five CI values and the "green `ci-local`" authorisation — 02ced84
- [x] 4.5 `validate-rule-files.sh` passes — 02ced84
- [x] 4.6 Docs greps: `AGENTS.md`, `deploy/README.md` § 11 and § 1/§ 6/§ 10, `.gitignore` comment — 02ced84
- [x] 4.7 Follow-ups file has 3 `Trigger:` entries; seam-sweep greps clean — 02ced84
- [x] 4.8 Deliberate break: md-only `CI_RUN_CMD` fails the agreement check; missing `AGENTS.md` path fails the validator; restored, meta-check recorded — 02ced84
- [x] 4.9 Protected diffs empty, `.claude/` untouched; local gate green in contract order, Vitest baseline + delta — 02ced84

#### Manual

- [x] 4.10 [reviewer] Runbook § 11 complete and consistent with the script header; no stale Actions claim — 1abfdba
- [x] 4.11 [reviewer] (CI at ship) PR head has `ci-local` `success`, description `gate ops-check image passed (N min)` or `green on <12-hex>, reused (…)` (`gh api repos/vince307/ai-digest/commits/<sha>/status`) — CI ci-local@ef5f422 (PR #12 head: `success`, "gate ops-check image passed (2 min)")
- [x] 4.12 [human] Optional: add `scripts/ci-local.sh *` to `sandbox.excludedCommands` — accepted — maintainer adds it after the run (run-log 2026-11-08)
- [x] 4.13 [human] Acknowledge the narrowed reuse rule (code files under `context/` disable reuse) — acknowledged by the maintainer in chat (run-log 2026-11-08, "**2026-11-08** — Maintainer (in chat, mid-run)": accepts the narrowed reuse rule, then numbered 3.14)
