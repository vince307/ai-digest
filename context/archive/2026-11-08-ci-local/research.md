---
date: 2026-11-08T18:20:21+0100
researcher: Claude (autonomous run 2026-11-08-ci-local, research step)
git_commit: daa3c27191704cee1ee6b2ddd2ccd906dd862bc8
branch: feat/ci-local
repository: ai-digest
topic: "Local CI on the Mac (scripts/ci-local.sh, status ci-local) mirroring CoiledSpring's, replacing CI/Image on every push"
tags: [research, ci, docker, github-statuses, autonomous-run, scripts, workflows]
status: complete
last_updated: 2026-11-08
last_updated_by: Claude (autonomous run 2026-11-08-ci-local, research step)
---

# Research: local CI for ai-digest (`ci-local`)

**Date**: 2026-11-08T18:20:21+0100
**Researcher**: Claude (autonomous run, research step)
**Git Commit**: `daa3c27` (= `main` `53c7bb4` + the change-identity commit)
**Branch**: `feat/ci-local`
**Repository**: ai-digest

Anchors are file + symbol (step rule), never line numbers. CoiledSpring is a read-only reference in the sibling
directory; its files are described in words ("CoiledSpring's local CI script", "its job folder's `ci.sh`"), never as
paths of this repo.

## Research Question

From `change.md` (corrections 1–12, open unknowns, triggered follow-ups): how to build `scripts/ci-local.sh <40-hex
sha>` that runs this repo's three jobs (`gate`, `ops-check`, `image`) on exactly one commit's tree in Docker on the Mac,
posts the commit status `ci-local` through `gh`, and how the workflows, the autonomous-run profile and the docs change
around it. Specifically: CoiledSpring's script structure (jobs, status, reuse, lock, cleanup, tests) and what to drop;
how each job runs in a container (Node/pnpm, caches, typegen, tsx IPC tests, Google Fonts, shellcheck, installer
test, amd64 under emulation, image-smoke's unlabelled containers); offline tests; workflow triggers; profile/env edits
vs. `preflight.sh`/`ci-status.sh`; docs.

## Summary

- **The jobs work in containers today, unchanged, and they are fast.** Measured on this Mac (arm64, Docker Desktop
  29.1.3, overlay2 store, 12 CPUs / 8 GB VM, with a CoiledSpring `ci-local` run alive on the same daemon) on the tree
  of `daa3c27` (`git archive`): `gate` in `node:22.22.3-bookworm` — corepack pnpm 12.18.0 4 s, `pnpm install
  --frozen-lockfile` 14 s (cold, no store cache), lint + typegen/tsc + Vitest (15 files / 225 tests, tsx IPC tests
  included) + `next build` (Google Fonts fetched) 22 s; `ops-check` — shellcheck (koalaman 0.11.0) of the 7 files
  green, installer test in `ubuntu:24.04` from a bind-mounted temp tree 29 s; `image` — `docker buildx build
  --platform linux/amd64 … --load -` from the tar on stdin 44 s with no layer cache, `scripts/image-smoke.sh` on it
  7 s, ALL PASSED. A whole serial run is about 2–3 minutes → **no lanes** (CoiledSpring's two lanes exist for a 23-min
  e2e).
- **Mirror CoiledSpring's script almost verbatim for the frame** (argument parsing, `--log`, status posting with one
  retry and `error` on infrastructure, reuse of a green parent when only `context/` changed, `mkdir` lock with a pid,
  run-labelled containers, `DOCKER`/`GH` whole-command overrides, exit 0/1/2/3), and **drop** dind, the database,
  `smoke`/`e2e`, lanes (`CI_LOCAL_PARALLEL`), Playwright/DB version reads, IPv4 sysctl, image-size assertions,
  `HEALTH_TIMEOUT`, the dind image and probably the runner Dockerfile.
- **Names**: label key `ad-ci-local` + `ad-ci-local.run=<run>`, containers `ad-ci-<run>-<job>`, image
  `ad-ci-app:<run>`, volume `ad-ci-pnpm-store`, lock `~/.cache/ad-ci-local.lock`, env prefix `AD_CI_*` (or keep
  `CI_LOCAL_*` — env vars are per process, no collision), status context `ci-local`. CoiledSpring's cleanup filters
  (`label=ci-local`, `reference=ci-local-app:*`) cannot match these.
- **Two traps found by experiment**: (1) on this daemon (classic overlay2 store) `docker run --platform linux/amd64
  ubuntu:24.04` re-points the shared local tag `ubuntu:24.04` to amd64 — the script must never pass `--platform` to a
  shared base image (only to its own `ad-ci-app:<run>`); (2) the gate runs `scripts/ci-local.test.ts`, which (like
  CoiledSpring's) needs a git repository → the runner must commit the extracted tree into a throwaway repo, as
  CoiledSpring's `start_runner` does; the current suite does not need git (green without `.git`).
- **Profile**: set `CI_STATUS_CONTEXT="ci-local"`, `CI_RUN_CMD="scripts/ci-local.sh {sha}"`, `CI_LOG_CMD=
  "scripts/ci-local.sh --log {sha} {job}"`; keep `CI_WORKFLOW="CI"`; set `CI_JOBS="gate ops-check image"` (the job
  names `{job}` takes). With a context set, `preflight.sh` and `ci-status.sh` read only the statuses; `CI_WORKFLOW`/
  `CI_JOBS` become inert for the gate. Standing authorisation text must switch to "green `ci-local`".
- **Workflows**: `ci.yml` → `on: workflow_dispatch:` only; `image.yml` → drop `pull_request` and `workflow_run`, keep
  `workflow_dispatch` (main-only guard already in `ops-check` and `publish`), so `gh workflow run Image --ref main` is
  the one GHCR path until F-02.
- Proposed plan: **5 phases**, none touching rendered UI or routes (§ Phase shape).

## Detailed Findings

### 1. CoiledSpring's local CI (read-only reference)

Read: its local CI script (480 lines), its job folder (`ci.sh`, `smoke.sh`, `e2e.sh`, `image.sh`, `runner.Dockerfile`,
`dind.Dockerfile`), its test file (462 lines), its deploy README § 13 "Lokalne CI", its autonomous-run env, the head of
its `ci.yml`. Nothing was run there.

**Structure of the script** (symbols of CoiledSpring's local CI script):
- Header comment = the full contract (usage, isolation, reuse, lock, logs, status, overrides, exit codes). Worth
  mirroring: the plan's reviewers read it.
- `set -euo pipefail`; `repo_root` from `BASH_SOURCE`; `LOG_ROOT=${CI_LOCAL_DIR:-$repo_root/.ci-local}`;
  `LOCK=${CI_LOCAL_LOCK:-$HOME/.cache/ci-local.lock}`; `DOCKER_CMD`/`GH_CMD` read from `DOCKER`/`GH` as whole commands
  (`read -r -a`); `CONTEXT=${CI_LOCAL_CONTEXT:-ci-local}`.
- `die` (exit 3 by default, 2 for usage), with fd 4 kept on the terminal so an infrastructure error inside a job log is
  also seen; writes `<job> error <s>` into the summary; with lanes it hands the reason through `$tmp/die`.
- `gh_` runs `gh` from `repo_root` so `{owner}/{repo}` resolves from the remote; `post_status` POSTs
  `repos/{owner}/{repo}/statuses/$sha` with `state`, `context`, `description` cut to 140 chars; no-op with
  `--no-status`.
- Arguments: `--log <sha> [job]` prints `summary` or `<job>.log` (exit 2 if missing); `--no-status`, `--full`,
  `--jobs "<subset>"` (subset requires `--no-status`: only a full run may turn a commit green); sha must be 40-hex and
  `git cat-file -e "$sha^{commit}"`; with a status, GitHub must know the commit (`gh api …/commits/$sha --jq .sha`),
  else exit 2 "push it first".
- `reuse_from <parent>`: `git diff --no-renames --name-only parent sha`; empty → "same tree"; every path under
  `context/` → "only context/ changed"; then the parent's `ci-local` state via `…/commits/$parent/status` must be
  `success`; the script posts `success` "green on <parent12>, reused (<reason>)", writes `reused <parent> <reason>` as
  the summary and exits 0 without Docker. Loops over all parents (`rev-list --parents -n 1`), so a merge commit whose
  tree equals the green PR head reuses it.
- `docker info` must answer, else exit 3.
- Lock: `mkdir "$LOCK"`; if it exists and `kill -0 $(cat pid)` → exit 3 "another ci-local run"; a dead holder's lock
  is removed. Bash-3.2-safe (macOS has no `flock`, no `timeout` — confirmed on this Mac: `/usr/bin/env bash` and
  `/bin/bash` are 3.2.57, `timeout`/`gtimeout`/`flock` absent).
- `run="${sha:0:12}-$$"`; `cleanup` (EXIT trap): posts `error` if `pending` was posted without a final state; removes
  `docker ps -aq --filter label=ci-local.run=$run`; kills lanes; removes `$tmp` and the lock. `trap 'exit 130' INT TERM`.
- Before the run: removes **every** container with label key `ci-local` and every image `reference=ci-local-app:*`
  (stale leftovers; safe only because its lock is machine-wide for its names) — this is the behaviour that would delete
  our containers if we reused its names.
- `git archive --format=tar -o $tmp/tree.tar $sha`; reads versions from the commit (`.nvmrc`, Playwright from the
  lockfile, DB image from compose); shellcheck list derived from `git ls-tree -r --name-only $sha` with a `case` on
  `deploy/*.sh | scripts/*.sh | <two ops files>` (the `*` in `case` also matches `/`).
- `start_runner`: `docker run -d --name ci-local-$run-<job> --label ci-local --label ci-local.run=$run -w /work -v
  ci-local-npm-cache:/root/.npm -e CI=true … sleep infinity`, then `docker exec -i … tar -x -C /work < tree.tar` (no
  bind mount), then `git init -q -b main && git add -A -f && git commit … && git update-ref refs/remotes/origin/main
  HEAD` inside (comment: scripts' tests read `git rev-parse HEAD` / `origin/main`).
- `run_in <container> <script>`: copies the job body `cat > /tmp/ci-local-job.sh` via `exec -i`, then runs it
  **without stdin** under `timeout --kill-after=30 <limit> bash /tmp/ci-local-job.sh` (limit = workflow
  `timeout-minutes` × 1.5; 124 = timed out). Comment: never `bash -s` on stdin.
- `run_job`: job output into `$logs/<job>.log`, `<job> success|failure <seconds>` into `summary`; on failure prints the
  last 30 lines. Every job runs to the end even after a failure; final `failure` description names failed and passed
  jobs; `success` description `"<jobs> passed (N min)"`. `finish` retries the final status once (`sleep 2`), else exit
  3 and cleanup posts `error`.
- Job bodies (its job folder): one `step()` echo `::: <name>` per workflow step, `set -euo pipefail`, `cd /work` —
  "change both together" with the workflow.

**Its tests** (its test file): Vitest (it imports from `vitest`, file extension `.mjs`, run through its
`vitest.config` include `scripts/**/*.test.mjs` — so `change.md` correction 7's "node:test" is inaccurate; the
conclusion "TypeScript under Vitest here" stands). Pattern: per-test temp dir with a bash `docker` stub (records every
call to `docker-calls`, emulates `info`, `image`, `build`, `run`, `buildx`, `exec` copying/executing the job script and
failing for jobs listed in `STUB_FAIL_JOBS`, `ps` from a file) and a `gh` stub (records `statuses` as
`state|context|description`, answers `…/commits/<sha>` and `…/status` from `green-<sha>` files, can refuse a state).
`spawnSync("/bin/bash", [script, …])` with an env of only `PATH`, `HOME`, `TMPDIR`, stubs and `CI_LOCAL_DIR`/
`CI_LOCAL_LOCK`. `SHA = git rev-parse HEAD` of the repo (needs `.git`). Cases worth mirroring (by its `it` titles):
usage/exit 2; not a commit; Docker down → 3; job script copied then run without stdin; time limits; stale-image removal;
never publishes a port / never `docker compose`, every container named+labelled with the run; removes only its run's
containers; runs every job after a failure → exit 1; lock held → 3; `--log`; status pending→success, subset needs
`--no-status`, failure naming jobs, error after pending with ≤140 chars, unknown commit → 2, context override, final
status retried then `error`, `--no-status` never calls gh; reuse: context-only commit reuses green parent without
Docker, merge commit with same tree reuses the green PR head, code change / rename into `context/` / red parent /
`--full` run the jobs (built in a throwaway repo holding a copy of the script and the files it reads).

**Drop for ai-digest** (no counterpart here): dind (`dind.Dockerfile`, `job_image`'s dind half, `--privileged`,
`ci-local-dind-storage`) — its reason is `compose.yml`'s fixed project/port 4321 and `deploy.sh` pruning; this repo's
image smoke publishes no port and runs no compose (`scripts/image-smoke.sh`, every `docker run` is `--rm` with no
`-p`). The database (`start_db`, `--network container:`, `DATABASE_URL`, timescale image read), `smoke` and `e2e` jobs,
Playwright version/volume/report copy, IPv4 sysctl (no server in a container), lanes and `CI_LOCAL_PARALLEL`, image-size
and SDK-binary assertions, `HEALTH_TIMEOUT_SECONDS`. Its deploy README § 13 sentence "Actions nadal startują przy każdym
pushu…" is stale after its PR #127 (its own `ci.yml` is `on: workflow_dispatch:` only) — do not copy it.

### 2. This repo's jobs and how each runs in a container

Source jobs: `.github/workflows/ci.yml` job `gate` (steps: `pnpm/action-setup@v6` → pnpm from `package.json`
`packageManager: pnpm@12.18.0`; `setup-node` from `.nvmrc` = `22`; `pnpm install --frozen-lockfile`; `pnpm lint`;
`pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests`;
`pnpm build`; `timeout-minutes: 15`). `.github/workflows/image.yml` job `ops-check` (shellcheck of a hard-coded list
of 7 files; `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh`;
`timeout-minutes: 10`) and job `image` (buildx `linux/amd64` load, `scripts/image-smoke.sh "$TAG"`; `timeout-minutes:
20`); `publish` is not mirrored (GHCR push).

**gate — measured.** Container `node:22.22.3-bookworm` (present locally), tree copied in with `docker exec -i … tar -x`,
`CI=true`:
- `corepack enable && pnpm --version` → downloads pnpm 12.18.0 for linux-arm64 and prints `12.18.0` (4 s). Corepack
  printed its "about to download" notice and continued (no TTY); set `COREPACK_ENABLE_DOWNLOAD_PROMPT=0` anyway.
  Alternative: `npm i -g pnpm@<packageManager>` as the `Dockerfile`'s `deps` stage does (`ARG PNPM_VERSION`).
- `pnpm install --frozen-lockfile` 14.1 s cold. `better-sqlite3` 13.0.3 needs no build: it ships `prebuilds/`
  (`linux-arm64.node`, `linux-x64.node`, …), and `pnpm-workspace.yaml` `allowBuilds` blocks only `sharp`,
  `unrs-resolver`, `esbuild`.
- lint 3 s; typegen + tsc 5 s (typegen writes `next-env.d.ts`/`.next/types`, both absent from the archive — the step
  must run typegen first, as the profile § 2 says); Vitest 3 s, **15 files / 225 tests passed** (= the contract's
  baseline), including `src/core/run-fetch.test.ts` "real entry point under tsx" and `src/core/run-add-source.test.ts`
  (they spawn `node_modules/.bin/tsx`; the `listen EPERM` failure is the Bash sandbox, not containers) and the
  bash-spawning `deploy/ops/ad-ops.test.ts` / `scripts/prod-current-sha.test.ts` (bookworm's bash 5 is fine);
  `next build` 11 s — `src/app/layout.tsx` imports `Geist`/`Geist_Mono` from `next/font/google`, fetched over the
  container's network. Total ≈ 40 s + container start.
- The tree has no `.git`; the current suite passed without it. `scripts/ci-local.test.ts` (new) will need one (its
  `SHA = git rev-parse HEAD` and the script's `git cat-file -e`), so the runner must `git init` + commit the tree as
  CoiledSpring's `start_runner` does (`git` 2.39 is in `node:*-bookworm`; the archive has no `.gitignore`-ignored
  files, so `git add -A -f` is safe).
- Container user is root; nothing in the suite failed for it.
- Cache: optional named volume for the pnpm store (pnpm 12 on Linux as root: `$XDG_DATA_HOME/pnpm/store` →
  `/root/.local/share/pnpm/store`; inference from pnpm's documented default, not measured) and corepack's cache
  (`/root/.cache/node/corepack`). Saving ≤ 18 s of a ~1 min job; a plan choice, not a need. Volume name must be
  `ad-ci-*`.
- Google Fonts follow-up (`context/archive/2026-11-07-ci-gate/follow-ups/review-fixes.md`, Trigger "a red build step
  in CI whose log names fonts.googleapis.com"): the local job's `gate.log` holds `next build`'s output, so the trigger
  stays checkable through `CI_LOG_CMD … gate`.

**Node version source.** CoiledSpring builds its runner FROM `node:<.nvmrc>-bookworm`. Here `.nvmrc` = `22` (floating),
while `Dockerfile` pins `node:22.22.3-bookworm-slim` ("must match .nvmrc"). Options: (a) `node:$(cat .nvmrc)-bookworm`
= `node:22-bookworm` — same source as the `CI` workflow's `setup-node`; not present locally, one ~1.1 GB pull; drifts
with Docker Hub; (b) the exact version from the commit's `Dockerfile` `FROM` line → `node:22.22.3-bookworm` (present
locally, reproducible, same Node as the shipped image). **(a) mirrors the workflow**, **(b) mirrors the image**;
supporting both is over-engineering. Recommend (a) for parity with `CI` and CoiledSpring, reading the version from the
commit (`git show $sha:.nvmrc`), validated by regex.

**Runner image.** CoiledSpring builds `runner.Dockerfile` to add shellcheck, jq and Playwright deps. Here the stock
`node:*-bookworm` already has bash, git, coreutils `timeout`, curl; shellcheck can come from its own image (below).
So no runner Dockerfile is needed; if the plan wants shellcheck inside the runner (Debian 0.9.0 = ubuntu-latest's), a
two-line runner Dockerfile tagged by its blob hash, as CoiledSpring does, is the alternative.

**ops-check — measured.**
- shellcheck: `koalaman/shellcheck:stable` (local, prints version 0.11.0) on the 7 files of `image.yml` → exit 0.
  `AGENTS.md` already names the koalaman image for local use. The image is scratch-based (no shell, so no in-container
  `timeout`); pin a version tag (e.g. `v0.11.0`) in the script. GitHub's `ubuntu-latest` uses its preinstalled
  shellcheck (older); both versions pass today.
- File list: `image.yml` step `shellcheck` and `AGENTS.md` hard-code 7 files. New files to add: `scripts/ci-local.sh`
  and the job scripts. Recommendation: derive from the commit's tree like CoiledSpring (`git ls-tree -r --name-only
  $sha` + `case deploy/*.sh | scripts/*.sh | deploy/ops/ad-ops | deploy/ops/ad-ops-root`); on today's tree that yields
  exactly the 7 files plus whatever `scripts/**/*.sh` is added. Change `image.yml`'s step to the same pathspecs (`git
  ls-files 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root`, as CoiledSpring's `ci.yml` does)
  so the two cannot drift; `AGENTS.md` then names the pathspecs instead of the list.
- Installer test: `docker run --rm --label ad-ci-research --name ad-ci-research-ops -v "<scratch tree>:/src:ro"
  ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`, 10 PASS lines, 29 s (it `apt-get install`s
  `sudo openssh-server` each time — needs network). The bind mount from `/private/tmp/…` worked: Docker Desktop shares
  `/private` (and `/var/folders` → `/private/var/folders`, the usual unsandboxed `$TMPDIR`; inference, not separately
  measured). Alternative without file sharing: start the container idle and copy the tree in with `exec -i tar`, then
  run the test (loses the `:ro` guarantee). It must run with the run's name+label so cleanup catches it; `ubuntu` has
  `timeout` for the limit (`timeout-minutes` 10 × 1.5 = 900 s).
- **Trap (observed):** `docker run --platform linux/amd64 ubuntu:24.04 …` pulled the amd64 variant and re-pointed the
  local tag `ubuntu:24.04` from the maintainer's arm64 image to amd64 (classic overlay2 store keeps one platform per
  tag). I restored the original tag (`docker tag 95d16dfcd4ab ubuntu:24.04`) and removed the images I pulled. Rule for
  the script: never `--platform` on a shared base image; run `ubuntu:24.04` native.

**image — measured.**
- `docker buildx build --platform linux/amd64 -t ad-ci-research-app:daa3c27 --load - < tree.tar` → exit 0 in 44 s
  with **no layer cache hit** (steps `npm i -g pnpm` 14 s, `npm i -g @anthropic-ai/claude-code` 14 s, `ADD yt-dlp`
  17 s, `pnpm install --prod` 12 s, `COPY node_modules` 10 s, emulated where they RUN). The tar context honours
  `.dockerignore` (the smoke's "no .env*/data/context/.git under /app" check passed). Base tag
  `node:22.22.3-bookworm-slim` was already amd64 before the build (the maintainer's earlier `ai-digest:local` build;
  no dangling image appeared) — the build did not change it.
- `scripts/image-smoke.sh ad-ci-research-app:daa3c27`, run from the extracted tree with host bash 3.2 → `ALL PASSED`
  in 7 s; each `docker run` prints the platform-mismatch WARNING (harmless; the image is amd64-only and the smoke passes
  no `--platform`). Afterwards `docker ps -a --filter ancestor=<image>` was empty (all `--rm`).
- **Unlabelled smoke containers**: `image-smoke.sh` calls bare `docker run --rm` without name/label. Recommendation:
  do not change `image-smoke.sh` (older commits must run too); cleanup additionally removes `docker ps -aq --filter
  ancestor=ad-ci-app:<run>` before `docker rmi ad-ci-app:<run>`. A killed CLI leaves a `--rm` container that the
  daemon removes when its one-shot command ends (Docker's daemon-side `--rm`; inference from Docker semantics), so the
  ancestor filter is a belt-and-braces step.
- The smoke must run the **commit's** `scripts/image-smoke.sh` from the extracted host tree (it `cd`s to
  `$(dirname "$0")/..` and bind-mounts `$PWD/sources.yaml`), so the image job needs the tree extracted on the host
  under a shared path (the same one ops-check mounts). It runs on the host daemon: no dind, no `--privileged`.
- Tests must make the commit's `image-smoke.sh` hit the docker stub: it calls `docker` from `PATH`, not `$DOCKER` →
  tests put the stub dir first on `PATH` as well as setting `DOCKER`.
- Image tag: `ad-ci-app:<run>` (never `ci-local-app:*`, which CoiledSpring deletes, never `ai-digest:local`, the
  maintainer's manual tag in `AGENTS.md`); stale `reference=ad-ci-app:*` removed at start under our lock.
- Host-side steps (buildx, smoke) have no `timeout` on macOS; CoiledSpring's host buildx has no limit either. A bash
  watchdog is possible; recommend none (fast job) or a simple background `sleep N; kill` — plan choice.

**Time limits** (workflow `timeout-minutes` × 1.5, CoiledSpring's rule): `gate` 15 → 1350 s, `ops-check` 10 → 900 s,
`image` 20 → 1800 s.

**Serial, no lanes.** gate ≈ 1 min, ops-check ≈ 0.5 min, image ≈ 1 min (cold) — measured under concurrent CoiledSpring
load. Lanes would add the `$tmp/die` plumbing and the parallel-ordering tests for < 1 min gain. Order: `gate ops-check
image`, every job to the end.

### 3. Isolation from CoiledSpring on the same daemon

Observed during this step: CoiledSpring containers `ci-local-8aaddb180ef7-91972-{ci,e2e,ci-db,e2e-db}` (labels
`ci-local=`, `ci-local.run=…`) and `coiled-spring-run-db` (port 5433) were alive; I touched none. Its filters:
`label=ci-local` matches the label **key** `ci-local` (any value) — a key `ad-ci-local` does not match; `reference=
ci-local-app:*` does not match `ad-ci-app:*`; its lock is `~/.cache/ci-local.lock` (exists on this Mac). With our own
key/prefix/lock the two runs may overlap; the 8 GB VM is the shared resource (accepted in `change.md` correction 6).
Our stale sweep at start may remove **every** `label=ad-ci-local` container and `ad-ci-app:*` image because our lock
says no other ad-ci run is alive — same reasoning as CoiledSpring's.

### 4. Offline tests (`scripts/ci-local.test.ts`)

- Vitest `include` already covers `scripts/**/*.test.ts` and sets `testTimeout: 30_000` with the comment "Script tests
  spawn bash with stubs" (`vitest.config.ts`). Existing pattern: `scripts/prod-current-sha.test.ts` (stub script, env
  of only `PATH` + overrides, `spawnSync("/bin/bash", …)`).
- Port CoiledSpring's stubs to TypeScript: `docker` stub (calls log; `info` rc; `image inspect`; `run` → id; `buildx`
  → swallow stdin, rc; `exec` copy-job-script / run-job-script failing for `STUB_FAIL_JOBS`; `ps` ids from a file;
  `rm`/`rmi`), `gh` stub (statuses log, `commits/<sha>` known/unknown, `…/status` green from a file, refuse a state).
  Put the stub dir first on `PATH` too (image-smoke's bare `docker`).
- Fake commits: the reuse tests build a throwaway repo with a copy of `scripts/ci-local.sh` + `scripts/ci-local/` and
  the files the script reads from the commit (`.nvmrc` at least), then commit `src/…` / `context/…` changes and a
  `--no-ff` merge; `git -c user.name=… -c user.email=…` per commit.
- Bash 3.2: tests spawn `/bin/bash` (3.2 on macOS, 5.x in the gate container) — the script must be 3.2-safe (no
  `mapfile`, no `${arr[@]}` on empty arrays under `set -u` without `:-`, no `declare -A`), as CoiledSpring's is.
- Run Vitest with the Bash sandbox disabled (contract); inside the gate container it runs unsandboxed anyway — and
  needs the throwaway `.git` (§ 2).
- Assertions specific to this repo: containers named `ad-ci-<run>-…` and labelled `ad-ci-local.run=<run>`; no
  `--privileged`, no `-p/--publish`, no `docker compose`, no `--platform` on any `docker run` of `ubuntu:`/`node:`
  (trap above); the build is `buildx build --platform linux/amd64 -t ad-ci-app:<run> --load -`; nothing named
  `ci-local-*`/`ci-local-app:*` is ever created or removed; lock default `~/.cache/ad-ci-local.lock`; no `docker push`,
  no `docker login`.
- Real proof (phase agents): `scripts/ci-local.sh --no-status <local sha>` (only `git cat-file` is required without a
  status; no push), sandbox disabled, then `--log <sha>` and `--log <sha> gate`; a deliberate break (e.g. a lint error
  committed on a scratch commit) → exit 1 and `gate failure`.

### 5. Workflow triggers

- `ci.yml`: replace `on: pull_request` + `push: branches [main]` with `on: workflow_dispatch:`; the `concurrency`
  expression stays valid. Header comment: point at `scripts/ci-local.sh` / `scripts/ci-local/gate.sh` ("change both
  together") and say why (shared Actions minutes), as CoiledSpring's header does. Keep `name: CI`, job `gate`.
- `image.yml`: drop `pull_request` (paths) and `workflow_run`; keep `workflow_dispatch`. Effects by job: `ops-check`
  runs on dispatch (main-only guard in its "Resolve commit SHA" step); `publish` runs on dispatch (`if` is true for
  `workflow_dispatch`; main-only guard) → builds, smokes, pushes `ghcr.io/vince307/ai-digest:<sha>`; `image` (`if:
  github.event_name == 'pull_request'`) becomes unreachable. The `workflow_run` branches of the `if:`s and the
  `concurrency` group become dead but valid. Plan choice: leave them (smallest diff, `change.md` correction 8: "nothing
  deleted beyond triggers") or delete the unreachable `image` job; recommend leaving + a header comment, since F-02
  will rework image delivery anyway.
- Still dispatchable after the change: `CI` (any ref) and `Image` (main only; publishes).

### 6. Profile § 5 / § 8, env, and how the skill reads them

Read only (`.claude/skills/10x-autonomous-run/scripts/`, not edited):
- `profile.sh` defaults every slot to empty.
- `preflight.sh`: if `CI_RUN_CMD` set and `CI_STATUS_CONTEXT` empty → FAIL. If `CI_STATUS_CONTEXT` set → `ci-status.sh
  <origin/main sha>`: exit 0 ok, 4 "pending or missing — run CI_RUN_CMD on <sha> first", 3 unreadable, else red main;
  the `gh run list` / `CI_WORKFLOW` branch is skipped entirely. It also adds `Bash(gh api repos/*)` to the needed
  permissions instead of `Bash(gh run *)`.
- `ci-status.sh`: for each word of `CI_STATUS_CONTEXT`, the newest status of that context via `gh api
  repos/{owner}/{repo}/commits/$sha/status?per_page=100`; success → 0, failure/error → 1, missing/pending → 4 (with
  `--watch`, polls every 30 s up to 3600 s); never the combined state.
- `references/gates.md` ship row: with `CI_STATUS_CONTEXT` set, `ci-status.sh <merge sha>` exits 0 replaces the
  `CI_JOBS` check. `references/step-prompts.md` ship step 3/5: run `CI_RUN_CMD` in the background on the PR head after
  every push and on the merge sha; red → `CI_LOG_CMD` with `{job}` for the failed jobs.
- Env comment on `CI_STATUS_CONTEXT` in `context/foundation/autonomous-run.env`: "replaces CI_JOBS/CI_WORKFLOW reads".

Edits (md + env together):
- `CI_STATUS_CONTEXT="ci-local"`, `CI_RUN_CMD="scripts/ci-local.sh {sha}"`, `CI_LOG_CMD="scripts/ci-local.sh --log
  {sha} {job}"` (CoiledSpring's exact values).
- `CI_WORKFLOW="CI"` keep (inert while a context is set; CoiledSpring keeps it). `CI_JOBS`: recommend `"gate
  ops-check image"` — the names `{job}` takes in `CI_LOG_CMD`, as CoiledSpring lists its local jobs; inert for the
  gate. (Keeping `"gate"` also works; it would under-document `{job}`.)
- § 5 rows to rewrite: "CI" (local script, statuses; `CI`/`Image` dispatch-only), `CI_STATUS_CONTEXT`/`CI_RUN_CMD`/
  `CI_LOG_CMD`, "Image workflow (informational)" (dispatch-only on main = the only GHCR path until F-02), "Standing
  authorisation" (merge when the `ci-local` status is `success` on the PR head (`ci-status.sh`) and impl-review `MERGE:
  CLEAR`; the merge sha then needs its own green `ci-local`, reuse allowed) — the maintainer's 2026-11-08 "merge after
  green ci-local" is the source; "Branch protection" sentence keeps "the run's own check is the only gate".
- § 8: add `scripts/ci-local.sh` (whole Bash call, sandbox disabled: `gh` keychain, Docker socket, buildx writes to
  `~/.docker/buildx`); note `references/permissions.md` says a local `CI_RUN_CMD` pattern belongs in the maintainer's
  `excludedCommands` — that is `.claude/settings*` (maintainer-owned, never edited by the run): list it as a
  human-checklist item, not an edit. Also the `--platform` trap.
- § 12 "Proven on": the setup skill's `references/setup.md` says a missing status on main means running `CI_RUN_CMD`
  once on main's head; the ship step does it on the merge sha (contract "Bootstrap").

### 7. Docs to update

- `AGENTS.md`: Project Structure (`scripts/ci-local.sh`, `scripts/ci-local/`; `ci.yml`/`image.yml` lines → manual
  only), Commands (new `scripts/ci-local.sh` usage; the shellcheck line → pathspecs/derived list; the installer/docker
  lines keep working by hand), the paragraph "Workflow `CI` … runs … on every pull request and on push to `main`" →
  the `ci-local` status is the gate. Do not touch the managed Next.js block.
- `deploy/README.md` (Polish): § 1 table row for `image.yml` ("buduje i wypycha … po zielonym `CI` na `main`" → ręcznie,
  `gh workflow run Image --ref main`) plus a row for `scripts/ci-local.sh`; § 6 first paragraph (how an image reaches
  GHCR now); § 10 "Koszty" (Actions only on manual dispatch; GHCR versions only from manual runs); new section
  "Lokalne CI" (after § 10, i.e. § 11) modelled on CoiledSpring's § 13 minus dind/DB/e2e/lanes and minus its stale
  "Actions nadal startują…" sentence.
- `.gitignore`: comment "logi lokalnego CI (scripts/ci-local.sh, jeśli zostanie przeniesione)" → drop "jeśli zostanie
  przeniesione"; `.ci-local/` already ignored.
- Not edited here (owner skills): `context/foundation/test-plan.md` (where CI runs), `roadmap.md`.

## Code References

- `.github/workflows/ci.yml` — workflow `CI`, job `gate`, triggers `pull_request`/`push`.
- `.github/workflows/image.yml` — jobs `ops-check` (step `shellcheck` hard-coded list; step "Installer container
  test"), `image` (`if: pull_request`), `publish` (GHCR push), triggers.
- `scripts/image-smoke.sh` — bare `docker run --rm` calls, `cd "$(dirname "$0")/.."`, `$PWD/sources.yaml` mount.
- `deploy/ops/install-ops.test.sh` — header usage line; `apt-get install sudo openssh-server` (network).
- `vitest.config.ts` — `include`, `testTimeout`.
- `scripts/prod-current-sha.test.ts` — stub + `spawnSync("/bin/bash")` pattern.
- `src/core/run-fetch.test.ts` describe "real entry point under tsx"; `src/core/run-add-source.test.ts`.
- `src/app/layout.tsx` — `Geist`, `Geist_Mono` from `next/font/google`.
- `Dockerfile` — `deps` stage `ARG PNPM_VERSION`, `FROM node:22.22.3-bookworm-slim`.
- `.dockerignore` — excludes `context`, `scripts`, `deploy`, `.git`.
- `package.json` `packageManager`; `.nvmrc`; `pnpm-workspace.yaml` `allowBuilds`.
- `tsconfig.json` `include` `**/*.ts`; `eslint.config.mjs` `globalIgnores` — both would read a `.ts`/`.mjs` placed
  under `context/` (today `git ls-files context` = 54 `.md` + 1 `.env`), which bounds the reuse rule (Open questions).
- `.claude/skills/10x-autonomous-run/scripts/preflight.sh` (CI block), `scripts/ci-status.sh`, `scripts/profile.sh`.
- `context/foundation/autonomous-run.md` § 5, § 8, § 12; `context/foundation/autonomous-run.env` § 5 block.

## Architecture Insights

- The script is the CI: job bodies live in `scripts/ci-local/<job>.sh`, copied into containers from the **working
  checkout's** job folder (CoiledSpring's `jobs_dir`), not from the commit — so a fixed job body also runs an older
  commit. The tree under test is always `git archive $sha`, never the working tree.
- One run at a time per machine for our names; statuses are per repository, so the context name `ci-local` is shared
  with CoiledSpring without collision.
- Reuse makes the ship step cheap: the "dowody z CI" docs commit and a merge whose tree equals the green PR head get the
  status in seconds without Docker.

## Historical Context (from prior changes)

- `context/archive/2026-11-07-ci-gate/` — created `ci.yml` (`gate`); follow-ups: "Widen the standing authorisation"
  (Trigger: first green CI run on main) — **supported as done** (profile § 5 widened 2026-11-07), close it at archive
  with a pointer to this change; "Google Fonts fetched at build" — **still open**, now applies to `ci-local`'s `gate`;
  "Refresh test-plan after CI exists" (Trigger `/10x-test-plan --refresh`) — near-miss, owner skill.
- vps-agent-ops (archived) created `image.yml`, `scripts/image-smoke.sh`, `deploy/ops/*`; its follow-up #3 (Trigger
  F-02) expects image delivery to move under F-02 — consistent with dispatch-only `Image`.
- `change.md` correction 7 says CoiledSpring's test is "node:test" — **contradicted**: it is Vitest in a `.mjs` file;
  the recommendation (Vitest, TypeScript) is unaffected. Corrections 2–6, 8–12 — **supported** by this research;
  correction 3's open questions are answered in § 2 (build time, file sharing, smoke labels).

## Related Research

Not applicable (no other research under `context/changes/**` or `context/archive/**` covers local CI).

## Open Questions (plan decisions, with recommendations)

1. Node image source: `.nvmrc` (`node:22-bookworm`, parity with `CI`; one pull) vs `Dockerfile` pin
   (`node:22.22.3-bookworm`, local). Recommend `.nvmrc`.
2. shellcheck: pinned `koalaman/shellcheck:v0.11.0` image (recommended) vs Debian 0.9.0 in a runner Dockerfile.
3. File list: derive from the tree in the script + `git ls-files` pathspecs in `image.yml` (recommended) vs a shared
   hard-coded list.
4. pnpm store/corepack volume `ad-ci-pnpm-store`: optional (≤ 18 s saved).
5. Reuse predicate: "only `context/`" holds while `context/` has no `.ts/.tsx/.js/.mjs` (lint/tsc would read them).
   Recommend CoiledSpring's rule as is plus a comment; or exclude code extensions under `context/` from reuse.
6. Host-side time limit for `image` (no `timeout` on macOS): none (recommended, like CoiledSpring) or a bash watchdog.
7. `image.yml` unreachable `image` job: leave (recommended) or delete.
8. `CI_JOBS`: `"gate ops-check image"` (recommended) vs `"gate"`.
9. Human item: maintainer may add `scripts/ci-local.sh *` to `sandbox.excludedCommands` (`references/permissions.md`);
   the run itself always calls it with the sandbox disabled.

## Phase shape for the plan (proposal, 5 coarse phases; none touch rendered UI or routes)

1. **Script frame + status + reuse** (tdd) — `scripts/ci-local.sh` argument parsing, `--log`, exit codes, lock,
   cleanup by run label, stale sweep of `ad-ci-*`, `post_status` pending/final/error with retry, reuse of a green
   parent (same tree / only `context/`), job loop with stub job bodies; `scripts/ci-local.test.ts` with `docker`/`gh`
   stubs and fake commits.
2. **Job `gate`** (tdd → impl proof) — runner container from the commit's Node version, tree copied in + throwaway git
   repo, corepack pnpm, `scripts/ci-local/gate.sh` (install, lint, typegen+tsc, Vitest, build), time limit 1350 s;
   real `--no-status --jobs gate <sha>` run.
3. **Jobs `ops-check` and `image`** (tdd → impl proof) — derived shellcheck list + pinned shellcheck image; installer
   test in native `ubuntu:24.04`, labelled; buildx amd64 `ad-ci-app:<run>` from the tar, the commit's
   `image-smoke.sh` from the host tree, ancestor cleanup, `rmi`; real full `--no-status <sha>` run + a deliberate break.
4. **Workflows dispatch-only** (impl) — `ci.yml` `workflow_dispatch` only + header; `image.yml` triggers + shellcheck
   pathspecs + header.
5. **Profile, AGENTS.md, runbook** (impl) — profile § 5/§ 8 md + env, `AGENTS.md`, `deploy/README.md` § 1/§ 6/§ 10 +
   new "Lokalne CI", `.gitignore` comment; `validate-rule-files.sh` PASS.

Ship-only (not a phase): push, `scripts/ci-local.sh <PR head>` posts the first real `ci-local`; after merge, the same on
the merge sha (reuse allowed) so the next preflight finds main green.

## Experiment log (this step; all removed)

Containers `ad-ci-research-gate`, `ad-ci-research-sc`, `ad-ci-research-ops` (label `ad-ci-research`) and image
`ad-ci-research-app:daa3c27` — removed; `docker ps -a --filter label=ad-ci-research` empty. I also pulled
`tonistiigi/binfmt` (status-only run, no install) and an amd64 `ubuntu:24.04` — both removed, and the maintainer's
original `ubuntu:24.04` (arm64, `95d16dfcd4ab`) re-tagged; no volumes created. No CoiledSpring container, image or
volume was touched.
