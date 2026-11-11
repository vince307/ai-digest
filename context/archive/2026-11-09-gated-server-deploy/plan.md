# Gated server deploy (F-02) Implementation Plan

## Overview

Roadmap foundation F-02: the server is prepared, and a change merged to `main` reaches it only after the automatic
checks pass (PRD FR-012, NFR "piątek do 9:00"; unlocks S-07). The checks are the local `ci-local` commit status
(`scripts/ci-local.sh`). This plan builds, and proves statically and locally:

- a workflow `Deploy` fired by a `ci-local` `success` status on `main`'s tip (plus `workflow_dispatch <sha>` for a
  deploy or a rollback), gated by the repo variable `DEPLOY_ENABLED == 'true'` in every job so that it is **skipped,
  not failed**, until the maintainer enables it;
- a narrow server deploy identity `ad-deploy` (forced command → one sudo rule → `ad-deploy-root`), which pulls exactly
  one 40-hex sha with the job's short-lived `GITHUB_TOKEN` read from stdin, verifies the image, and only then writes
  `APP_TAG` to `/opt/ai-digest/deploy.env`;
- `scripts/prod-verify.sh <sha>` (the proposed `PROD_VERIFY_CMD`), the runbook section the maintainer follows, and
  actionlint in the local CI.

The deploy goes live only after `[human]` rows (Tailscale OAuth client, deploy ssh key, repo secrets, server
re-install, `DEPLOY_ENABLED`, first deploy, rollback drill). At archive F-02 becomes `in-progress`, never `done`.

## Current State Analysis

- Server side today (`deploy/ops/`): account `ad-ops` = forced command `deploy/ops/ad-ops` (character allowlist
  `^[A-Za-z0-9._:/ -]+$`, `MAX_WORDS`, `exec sudo -n "$ROOT_CMD"`) → `deploy/ops/ad-ops-root` (`help`, `status`,
  `probe-transcripts`; `read_tag` parses `deploy.env`, never sources it; `run`/`audit`; dry-run hooks
  `AD_OPS_DRY_RUN`, `AD_OPS_APP_DIR`, `AD_OPS_TEST_PATH`). `deploy/ops/install-ops.sh` installs the user, both
  scripts, sudoers `/etc/sudoers.d/ai-digest-ops`, sshd drop-in `61-ai-digest-ops.conf`, guarded by `snapshot`
  (effective sshd config of `ops` and `root` before/after, `restore_sshd`). Tests: `deploy/ops/ad-ops.test.ts`
  (Vitest, stubs), `deploy/ops/install-ops.test.sh` (Ubuntu 24.04 container; `as_ops`; prints `PASS: …`/`ALL PASSED`).
- `deploy.env` (`APP_TAG`) is written by hand today (runbook § 6, throwaway `DOCKER_CONFIG`, PAT).
- `.github/workflows/image.yml` (`Image`, dispatch-only): `ops-check` (shellcheck + installer test), unreachable PR job
  `image`, `publish` (`packages: write`, build + `scripts/image-smoke.sh` + `docker/login-action` + push). Its run
  `42641855425` proved `GITHUB_TOKEN` can push to the private package (research (b)).
- `scripts/ci-local.sh` `job_ops_check`: shellcheck on a `case` file set (`deploy/*.sh | scripts/*.sh |
  deploy/ops/ad-ops | deploy/ops/ad-ops-root`) then the installer test. No actionlint anywhere in the gate.
- `scripts/prod-common.sh` (`ops`, `ops_or_exit`, `app_tag_of`, `is_sha`, `EXIT_NO_ACCESS=4`),
  `scripts/prod-current-sha.sh` + `scripts/prod-current-sha.test.ts` (stub via `AD_OPS_SSH`).
- `src/core/cli.ts` `main`: no command → stderr `Unknown command: (none). Usage: …`, exit 2. `Dockerfile`:
  `LABEL org.opencontainers.image.source=…`, no revision label; `USER node`.
- No `context/foundation/lessons.md`. E2E off. No migration (profile § 4; change.md § Migration).

## Desired End State

- `.github/workflows/deploy.yml` exists; with `DEPLOY_ENABLED` unset every job is skipped for every event. Proven by
  `scripts/deploy-workflow.test.ts` and by actionlint, which now runs in `scripts/ci-local.sh` job `ops-check`.
- `ssh ad-deploy@<server> deploy <sha>` (token on stdin) pulls, verifies, writes `APP_TAG`/`PREV_TAG` and prunes;
  `ssh ad-deploy@<server> status` reads it back. Proven by `deploy/ops/ad-deploy.test.ts` (dry-run) and the installer
  container test (stdin reaches the root script through the forced command and sudo).
- `scripts/prod-verify.sh <sha>` exits 0 when `ad-ops status` shows `app_tag=<sha>` and `image_present=yes`.
- `deploy/README.md` § 13 lists every maintainer step; the `[human]` rows of Phase 4 mirror it.

### Key Discoveries:

- `on: status` has no `branches`/`types` filter and fires for every status on every commit; `GITHUB_SHA` = default
  branch tip; `github.event.branches` is not a head test (research (a)).
- `vars` is allowed in `jobs.<id>.if`, `secrets` is not; a job skipped by `if` reports success (research (f)).
- `tailscale/github-action` `v4.4.0` = `064b10558093f38325e838ddea35486bdc6b1d5c`; OAuth client with `tag:ci`
  already granted to `tag:server tcp:22` (research (c)).
- CoiledSpring's `deploy.yml` (read-only reference): `build` → `deploy`, `concurrency: deploy`, main-tip re-check in
  step `Resolve commit SHA`, token over stdin, `docker manifest inspect` skip on dispatch.

## What We're NOT Doing

- No `gh workflow run`, no `gh secret`/`gh variable` writes, no GHCR push, no `docker login`, no server contact beyond
  `ssh ad-ops help|status` (contract). Every key, secret, variable and server step is a `[human]` row.
- No engine run on the server, no data mount, no `secrets.env`, no timer (S-07). Uid follow-up (#6) and cron `cd`
  stay re-triggered to S-07.
- No change to `scripts/ci-local.sh` `job_image` (reduced-env smoke follow-up carried forward).
- No GHCR-side retention (runbook note only). No edit of `autonomous-run.md` (a "Profile change:" note instead), no
  edit of `tech-stack.md`/PRD.
- Not making the package public (contract).

## Implementation Approach

Four vertical phases, each green on its own:

1. **`ad-deploy` / `ad-deploy-root`**, test-first with dry-run stubs (the core: token handling, verify-before-write,
   atomic `deploy.env`, retention).
2. **Installer and lint sets**: `install-ops.sh` grows the `ad-deploy` account; the container test proves stdin
   through sudo and the extended guard; shellcheck sets include the new files.
3. **Workflow `Deploy`**, test-first with a YAML-parsing Vitest test, plus actionlint as a new suite in `ci-local`
   `ops-check` (and `Image`'s `ops-check` for parity); `Image` loses its unreachable job and gains the revision
   label.
4. **`prod-verify.sh`, runbook § 13, docs, follow-ups, seam sweep, `[human]` rows**, test-first for the script.

Research proposed 5 phases; its P4 (retire `Image` + `prod-verify.sh`) is split: the `Image` edits join Phase 3
(same workflow surface, same actionlint proof), `prod-verify.sh` joins the docs phase (it is only meaningful next to
the runbook that uses it).

## Critical Implementation Details

- **`ad-deploy-root deploy <sha>` order (state sequencing):** validate args (exactly `deploy` + `^[0-9a-f]{40}$`)
  → read ONE token line from stdin (`read -r -t 10`, bounded length, `^[A-Za-z0-9_]{20,255}$`; never echoed, never in
  argv, never in the audit line; empty allowed only if the image is already present) → `flock -n
  $APP_DIR/.deploy.lock` (busy → exit 1) → if `$IMAGE:<sha>` is absent: `cfg=$(mktemp -d)`, trap `rm -rf`,
  `docker --config "$cfg" login ghcr.io -u "$GHCR_USER" --password-stdin` (token on stdin), `docker --config "$cfg"
  pull`, `docker --config "$cfg" logout ghcr.io` → `docker image inspect` → revision check → smoke → write
  `deploy.env` → prune → print `app_tag=`, `prev_tag=`, `result=deployed`. Any failure before the write leaves
  `deploy.env` byte-identical and exits 1. `IMAGE` and `GHCR_USER` (`vince307`) are constants.
- **Revision check:** label `org.opencontainers.image.revision` equal to `<sha>` → ok; different → exit 1; absent →
  a `note: revision label absent` line and continue (images built before this change, e.g. the server's current
  `2853e38…`, have none; strict would block a rollback to them).
- **Server smoke (fixed argv, no caller input, `--pull never --network none --read-only --tmpfs
  /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges --memory 512m`):** (1)
  `--entrypoint node -w /app <img> -e "<better-sqlite3 select 1>"` exit 0; (2) `<img>` with no command → exit 2 and
  stderr containing `Usage:`. The hardening string is the same as in `ad-ops-root` and `scripts/image-smoke.sh`.
- **`deploy.env` write:** parse, never source; keep every line except `APP_TAG=`/`PREV_TAG=`, append
  `APP_TAG=<sha>` and `PREV_TAG=<old APP_TAG>` (only when the old one is a valid sha different from `<sha>`; a
  redeploy of the same sha keeps the old `PREV_TAG`); write to `deploy.env.tmp` (root 644), `mv -f`.
  `ad-ops-root` `read_tag` keeps reading it unchanged.
- **Retention `KEEP_IMAGES=3`:** among `$IMAGE` tags, never remove `APP_TAG` or `PREV_TAG`; keep the newest up to 3
  in total ("newest" = `docker image ls --format '{{.CreatedAt}} {{.Tag}}'` sorted descending, ties broken by tag,
  only 40-hex tags considered — other tags are never touched); `docker image rm` without `-f`, failures ignored (an image used by a container stays).
- **Stdin through `sudo`:** Ubuntu 24.04 sudoers has `Defaults use_pty`; the installer container test must prove the
  token line arrives (rejected-token vs empty-stdin messages differ) — the run cannot test it on the server.
- **Workflow job `if`s (exact strings, the YAML test pins them):** `build`: `vars.DEPLOY_ENABLED == 'true' &&
  (github.event_name == 'workflow_dispatch' || (github.event.context == 'ci-local' && github.event.state ==
  'success' && github.event.sha == github.sha))`; `deploy`: `vars.DEPLOY_ENABLED == 'true' &&
  needs.build.outputs.skip != 'true'`.
- **Token to the server:** only the `deploy` job's token (`packages: read`), only as `printf '%s\n' "$GITHUB_TOKEN" |
  ssh … "deploy $SHA"`; `${{ secrets.* }}` appears only under `env:`/`with:`, never inside a `run:` string.
- **No expression inside `run:` (plan review F2):** no `run:` string contains `${{` at all. `inputs.sha`,
  `github.event.*` (the status `context`/`description`/`target_url` are free text set by whoever posts the status),
  `github.actor`, secrets and step outputs reach shell code only through `env:` — as in `image.yml` today.
- **Concurrency key (plan review F1):** workflow-level concurrency applies to every run, including the skipped
  noise runs that every `ci-local` status (pending, failure, PR branches) creates, and a newly queued run in a group
  CANCELS the pending one. A fixed `group: deploy` would let a noise status cancel a queued real deploy while another
  deploy runs. Exact form (the YAML test pins it):
  `group: ${{ (github.event_name == 'workflow_dispatch' || (github.event.context == 'ci-local' && github.event.state
  == 'success' && github.event.sha == github.sha)) && 'deploy' || format('deploy-noise-{0}', github.run_id) }}`,
  `cancel-in-progress: false`. Candidate runs share `deploy`; noise runs each get their own group.
- **Dispatch needs the checks too (plan review F3):** besides ref `main`, 40-hex and the compare check, step `Resolve
  commit SHA` requires the sha's `ci-local` status to be `success` (`gh api repos/$GITHUB_REPOSITORY/commits/$SHA/status
  --jq '[.statuses[] | select(.context == "ci-local") | .state][0]'`; `build` gets `statuses: read`). Otherwise
  `::error::` and exit 1 before login. So both paths deploy only main commits whose checks passed (roadmap outcome).
  Checked 2026-11-09: the server's current `2853e38…` and `main` both have `ci-local` `success`, so the rollback
  drill target passes.

## Phase 1: `ad-deploy` forced command and `ad-deploy-root`, test-first

Driver: tdd
Driver why: neither script exists, and dry-run tests with docker/flock stubs fail on every behaviour today.
Full e2e in phase gate: no

### Overview

The server entry point the workflow calls, modelled on `ad-ops`/`ad-ops-root`, proven offline.

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/ops/ad-deploy.test.ts` (new)

**Intent**: Mirror `deploy/ops/ad-ops.test.ts` (spawn through `/bin/bash`, stubs for `sudo`, `logger`, `docker`,
`flock`; dry-run env `AD_DEPLOY_DRY_RUN=1`, `AD_DEPLOY_APP_DIR`, `AD_DEPLOY_TEST_PATH`). The docker stub records argv
and, for `login`, the stdin it received; `image inspect` presence and the revision label are driven by env.

**Contract**: cases — shim: passes `deploy <sha>` and `status` to sudo with stdin intact, rejects metacharacters and
more than 2 words (exit 2); root: (1) `deploy <sha>` with image absent → login with token on stdin only, pull, logout,
config dir removed, smoke argv pinned in full, `deploy.env` has `APP_TAG=<sha>` and `PREV_TAG=<old>`, other lines
kept; (2) token never appears in any DRY line, audit line or stdout; (3) image present → no login/pull, empty stdin
accepted; (4) image absent and empty/malformed token → exit 1 before docker login, `deploy.env` unchanged; (5) label
mismatch → exit 1, unchanged; label absent → note + deployed; (6) smoke failure (stub) → exit 1, unchanged; (7) lock
busy → exit 1; (8) same-sha redeploy keeps `PREV_TAG`; (9) retention removes only tags beyond 3 and never
`APP_TAG`/`PREV_TAG`; (10) bad sha / extra args / unknown command → exit 2; `status` prints `app_tag=`, `prev_tag=`,
`image_present=`; non-root without dry-run → exit 1.

#### 2. Forced command

**File**: `deploy/ops/ad-deploy` (new)

**Intent**: Same shape as `deploy/ops/ad-ops` with its own constants: `ROOT_CMD=/usr/local/sbin/ad-deploy-root`,
`MAX_WORDS=2`, log tag `ad-deploy`. Stdin is inherited by `exec sudo -n`. Deliberately a copy with fixed constants
(no path derived from `$0`).

**Contract**: exit 2 on reject; otherwise sudo's exit code.

#### 3. Root script

**File**: `deploy/ops/ad-deploy-root` (new)

**Intent**: Commands `help`, `status`, `deploy <sha>` as in Critical Implementation Details; `run`/`audit`/`read_tag`
patterns from `ad-ops-root` (Bash 3.2 compatible, `set -euf -o pipefail`, `LC_ALL=C`, `SAFE_PATH`, dry-run on fd 3).

**Contract**: exit 0 deployed / status ok; 1 failure with `deploy.env` unchanged; 2 usage. Output keys
`app_tag=`, `prev_tag=`, `image_present=`, `result=deployed`.

### Success Criteria:

#### Automated Verification:

- Red first: with only `deploy/ops/ad-deploy.test.ts` in place, `node_modules/.bin/vitest run deploy/ops/ad-deploy.test.ts` (sandbox disabled) fails on the missing scripts; every other test file passes
- Green: the same command passes every case listed in change 1 (≥ 16 tests; actual count recorded in the handoff)
- Shell syntax: `/bin/bash -n deploy/ops/ad-deploy` and `/bin/bash -n deploy/ops/ad-deploy-root` exit 0; `docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0 deploy/ops/ad-deploy deploy/ops/ad-deploy-root` (sandbox disabled) prints nothing
- Deliberate break + meta-check: (a) write `deploy.env` before the smoke → case (6) goes red; (b) pass the token as `-p "$token"` → case (2) goes red; (c) drop the `APP_TAG`/`PREV_TAG` exclusion when rewriting → case (8) or (1) goes red. Each restored; handoff records that (b) proves the argv assertion inspects the full login argv, not merely the absence of a flag
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline 19 files / 336 tests + delta +1 file, + the new tests); `pnpm build`

#### Manual Verification:

- [reviewer] Read `cmd_deploy` against Critical Implementation Details: no caller input except the validated sha reaches docker, the token only on stdin of `docker login`, the throwaway config removed on every exit path, `deploy.env` written only after the smoke

**Implementation Note**: Phase blocks use plain bullets; the checkboxes live in `## Progress`. No server contact.

---

## Phase 2: Installer, container proof and shellcheck sets

Driver: impl
Driver why: the installer change is proven by the Ubuntu container test (a shell integration test run in Docker), not by a Vitest red→green loop.
Full e2e in phase gate: no

### Overview

`install-ops.sh` installs the second account; the container test proves the account, the guard, and that stdin reaches
`ad-deploy-root` through the forced command and sudo.

### Changes Required:

#### 1. Installer

**File**: `deploy/ops/install-ops.sh`

**Intent**: Add `DEPLOY_USER="ad-deploy"` beside `OPS_USER`: user (no password, removed from `docker`), `~/.ssh` 700,
empty `authorized_keys` 600, `/usr/local/sbin/ad-deploy` + `ad-deploy-root` (755 root), sudoers
`/etc/sudoers.d/ai-digest-deploy` (`ad-deploy ALL=(root) NOPASSWD: /usr/local/sbin/ad-deploy-root`, `visudo -cqf`),
sshd drop-in `/etc/ssh/sshd_config.d/62-ai-digest-deploy.conf` with the same `Match` block body. `snapshot` compares
`ops`, `root` AND `ad-ops` before/after each drop-in; a difference restores and dies. Header comment and the
source-file check list the new files. Never uid 1000 is forced (useradd picks), never touches `/opt/ai-digest/root`.

**Contract**: idempotent (second run `done: no changes`); exit 1 on any guard failure with previous state restored.

#### 2. Container test

**File**: `deploy/ops/install-ops.test.sh`

**Intent**: Assertions for `ad-deploy` like those for `ad-ops` (files/modes, one sudo rule, sshd -T lines, not in
docker, `ad-ops` effective config unchanged by the second drop-in), plus an `as_deploy` helper and the stdin proof:
`as_deploy "deploy <40-hex>"` with stdin `not a token!` → exit 1 and a `token rejected` message; with empty stdin →
exit 1 and a `no token` message (image absent: docker is not installed); env_reset drops `AD_DEPLOY_*`; `ad-deploy`
cannot run `ad-ops-root` and vice versa.

**Contract**: new lines `PASS: ad-deploy: files, sudo rule and sshd scoped to ad-deploy`, `PASS: ad-deploy deploy reads the token from stdin through sudo`, `PASS: ad-deploy and ad-ops cannot run each other's root script`, before `ALL PASSED`.

#### 3. Shellcheck file sets

**Files**: `scripts/ci-local.sh` (`job_ops_check` `case`), `.github/workflows/image.yml` (step `shellcheck`),
`AGENTS.md` (shellcheck command)

**Intent**: Add `deploy/ops/ad-deploy` and `deploy/ops/ad-deploy-root` to all three sets.

**Contract**: the three sets list the same files.

### Success Criteria:

#### Automated Verification:

- Installer container test: `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` (sandbox disabled) prints the three new PASS lines and `ALL PASSED`
- Shell lint: `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/ad-deploy deploy/ops/ad-deploy-root | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` (sandbox disabled) prints nothing
- Sets agree: `rg -c "deploy/ops/ad-deploy-root" scripts/ci-local.sh .github/workflows/image.yml AGENTS.md` counts ≥ 1 in each
- Deliberate break + meta-check: (a) in a scratch copy (`INSTALL_SH=…`), make the `ad-deploy` drop-in a bare `ForceCommand` outside `Match` → the installer dies on the `ops`/`root`/`ad-ops` comparison and the test fails; (b) make `ad-deploy` exec sudo with `</dev/null` → the stdin PASS line fails. Each restored; handoff records that (b) distinguishes "stdin arrives" from "the script fails anyway" because the two messages differ
- `rule files`: `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` prints PASS
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phase 1 delta, no new Vitest file in this phase)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> ops-check` has a line matching `^PASS: ad-deploy deploy reads the token from stdin through sudo$` before `ALL PASSED` — the same line kind seen as `PASS: forced command reaches ad-ops-root through sudo; rejections hold` in `scripts/ci-local.sh --log 661c2aa5c5c1636e0b0e9acb2da06e0c84b712a1 ops-check`

**Implementation Note**: The run never runs `install-ops.sh` on the server; that is a `[human]` row in Phase 4.

---

## Phase 3: Workflow `Deploy`, its static proof and actionlint in the local CI

Driver: tdd
Driver why: `.github/workflows/deploy.yml` does not exist, and a YAML-parsing test of triggers, gates, permissions and pins fails first.
Full e2e in phase gate: no

### Overview

The gated workflow, proven without dispatching it, and actionlint added to the gate.

### Changes Required:

#### 1. Test (red first)

**File**: `scripts/deploy-workflow.test.ts` (new)

**Intent**: Parse `.github/workflows/deploy.yml` with the `yaml` dependency and pin the safety properties.

**Contract**: asserts — `name: Deploy`; `on` keys exactly `status` and `workflow_dispatch` (input `sha` required,
type string); top-level `permissions` `contents: read`; `concurrency` group equals the exact expression in Critical
Implementation Details (candidate → `deploy`, noise → per-run group), `cancel-in-progress: false`;
jobs exactly `build`, `deploy`; each job's `if` starts with `vars.DEPLOY_ENABLED == 'true' &&` and equals the exact
strings in Critical Implementation Details; `build` permissions `contents: read, packages: write, statuses: read`;
`deploy` permissions `contents: read, packages: read` and `needs: build`; every `uses:` matches `@[0-9a-f]{40}`; no
`run:` contains `${{` at all; step `Resolve commit SHA` checks the `ci-local` state on dispatch; exactly one `run:`
contains `| ssh` and it pipes `"$GITHUB_TOKEN"` into `ssh` with
`deploy "$SHA"` (no token in argv); the tailscale step uses `064b10558093f38325e838ddea35486bdc6b1d5c` with
`tags: tag:ci`; the build step sets label `org.opencontainers.image.revision`; `build` runs `scripts/image-smoke.sh`
before the push step.

#### 2. Workflow

**File**: `.github/workflows/deploy.yml` (new)

**Intent**: CoiledSpring's shape adapted. `build`: step `Resolve commit SHA` (dispatch: ref must be `main`, input sha
40-hex, and `gh api repos/$GITHUB_REPOSITORY/compare/$SHA...main --jq .status` ∈ {`ahead`, `identical`} so only main
commits deploy, and the sha's `ci-local` status is `success` (Critical Implementation Details); status: sha = event sha, re-check `gh api …/commits/main --jq .sha`, differs → `skip=true`, exit 0);
login; on dispatch `docker manifest inspect` → skip build when present; checkout `ref: sha`, buildx, build (load,
amd64, revision label), `scripts/image-smoke.sh`, push. `deploy`: tailscale (OAuth, `tag:ci`), configure ssh (user
`ad-deploy`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST`, `StrictHostKeyChecking yes`), step `Deploy`
(token over stdin), step `Verify` (`ssh … status` must show `app_tag=$SHA` and `image_present=yes`). Header comment:
gate, skip semantics, "never dispatch before § 13 is done".

**Contract**: outputs `build.outputs.sha`, `build.outputs.skip`; secrets used: `TS_OAUTH_CLIENT_ID`,
`TS_OAUTH_SECRET`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST`; variable `DEPLOY_ENABLED`.

#### 3. `Image` workflow trimmed

**File**: `.github/workflows/image.yml`

**Intent**: Remove the unreachable `image` job; `publish` adds the same revision label; `ops-check` gains the
actionlint step; header comment: dispatch-only fallback until the first real Deploy (follow-up to retire it).

**Contract**: jobs `ops-check`, `publish`; dispatch-only unchanged.

#### 4. actionlint in the local CI

**File**: `scripts/ci-local.sh` (`job_ops_check`), `scripts/ci-local.test.ts`

**Intent**: New constant `ACTIONLINT_IMAGE="rhysd/actionlint:1.7.7"`; after shellcheck print `::: actionlint`,
`ensure_image "$ACTIONLINT_IMAGE"` (as for `SHELLCHECK_IMAGE`), and run
`docker_ run --rm --name "ad-ci-$run-actionlint" --label ad-ci-local --label "ad-ci-local.run=$run" -v
"$tmp/tree:/repo:ro" -w /repo "$ACTIONLINT_IMAGE"` (failure → `rc=1`). Header comment of the script names it. One
test: ops-check invokes the actionlint image on the tree.

**Contract**: new gate command (also by hand): `docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.7`.

### Success Criteria:

#### Automated Verification:

- Red first: with only the test, `node_modules/.bin/vitest run scripts/deploy-workflow.test.ts` (sandbox disabled) fails (file missing); every other test file passes
- Green: `node_modules/.bin/vitest run scripts/deploy-workflow.test.ts scripts/ci-local.test.ts` passes
- actionlint: `docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.7` (sandbox disabled) exits 0 with no output
- Gate proof (the skipped path): the test asserts `vars.DEPLOY_ENABLED == 'true'` as the first conjunct of both job `if`s; `rg -n "gh workflow run|gh secret|gh variable" scripts deploy .github` prints only documentation lines (no executed call)
- Deliberate break + meta-check: (a) drop `vars.DEPLOY_ENABLED == 'true' &&` from `deploy`'s `if` → the YAML test goes red (actionlint stays green: the gate is a policy only the test holds); (b) put `${{ secrets.GITHUB_TOKEN }}` inside the deploy `run:` → the YAML test goes red; (c) an invalid expression (`github.event.sate`) → actionlint goes red; (d) a fixed `group: deploy` → the YAML test goes red. Each restored; handoff records (a)'s meta-check
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phase 1 delta + 1 file + the new tests); `pnpm build`

#### Manual Verification:

- [reviewer] Read `deploy.yml` against research (a)/(b)/(f): a `pending`/`failure` status, a non-`ci-local` context, a non-tip sha and a dispatch from a non-main ref, with a non-main sha or with a sha lacking `ci-local` `success` all end skipped or refused before any secret is used, and a noise run cannot cancel a queued real deploy (concurrency key)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> ops-check` has a line matching `^::: actionlint$` after `^::: shellcheck \(12 files\)$` — the same line kinds seen as `::: installer test` and `::: shellcheck (9 files)` in `scripts/ci-local.sh --log 661c2aa5c5c1636e0b0e9acb2da06e0c84b712a1 ops-check`

**Implementation Note**: Never `gh workflow run`; the first dispatch is a `[human]` row.

---

## Phase 4: `prod-verify.sh`, runbook § 13, docs and seam sweep

Driver: tdd
Driver why: `scripts/prod-verify.sh` does not exist and a stubbed-ssh test like `prod-current-sha.test.ts` fails first; the docs ride along.
Full e2e in phase gate: no

### Overview

The proposed `PROD_VERIFY_CMD`, the maintainer's runbook, agent docs, follow-ups, the seam sweep and the `[human]`
checklist.

### Changes Required:

#### 1. Verify script (red first)

**Files**: `scripts/prod-verify.test.ts` (new), `scripts/prod-verify.sh` (new)

**Intent**: `prod-verify.sh <sha>` sources `prod-common.sh`, calls `ops_or_exit status`, compares `app_tag_of` with
the argument and requires `image_present=yes`.

**Contract**: exit 0 match; 1 mismatch / image absent / remote failure; 2 usage (missing or non-40-hex arg); 4
unreachable. Prints one line `prod-verify: app_tag=<…> image_present=<…>` on stderr for mismatches.

#### 2. Runbook

**File**: `deploy/README.md`

**Intent**: New § 13 „Wdrożenie przez workflow Deploy (F-02)” in Polish: how it works (status → build → deploy, the
gate, skipped runs in the Actions list), then numbered maintainer steps: (1) package „Manage Actions access” lists
`vince307/ai-digest` with Write; (2) Tailscale OAuth client „ai-digest deploy” (`auth_keys` write, `tag:ci`) →
secrets `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET`; (3) deploy key on the Mac (`ssh-keygen -t ed25519`), public key into
`/home/ad-deploy/.ssh/authorized_keys` with `restrict,command="/usr/local/sbin/ad-deploy"`, host key into
`DEPLOY_KNOWN_HOSTS`, secrets `DEPLOY_SSH_KEY`, `DEPLOY_HOST`; (4) re-install ops (§ 3); (5) variable
`DEPLOY_ENABLED=true`; (6) first deploy (dispatch with `main`'s sha) + `scripts/prod-verify.sh <sha>`; (7) rollback
drill (dispatch with `PREV_TAG`) + verify; (8) revoke PAT `ai_digest_pull`; disabling = delete the variable. A short
„Model zaufania” note: who can fire a deploy (push access, status posters) and what `ad-deploy` bounds (Known risks). § 1 lists
the new files, § 6 becomes the manual fallback, § 9 names `prod-verify.sh`, § 10 notes GHCR-side retention by hand.

**Contract**: § 13 exists; secret/variable names identical to `deploy.yml`.

#### 3. Agent docs and follow-ups

**Files**: `AGENTS.md`, `scripts/image-smoke.sh` (comment), `context/changes/gated-server-deploy/follow-ups/review-fixes.md` (new)

**Intent**: `AGENTS.md`: `deploy.yml` (workflow `Deploy`, gated by `DEPLOY_ENABLED`), `image.yml` as fallback,
`deploy/ops/ad-deploy*`, `scripts/prod-verify.sh`, the actionlint command. Follow-ups, each with `Trigger:`: retire
`Image` (Trigger: first green real Deploy); reduced-env smoke (carried, Trigger: a change to `job_image`); uid #6 and
cron `cd` (Trigger: S-07); `ci-local` success overwritten by `error` already deployed (Trigger: a deploy of a sha
whose final `ci-local` is `error`).

#### 4. Seam sweep

**Intent**: Remove stale words left by earlier phases and the runbook: "until F-02", "unreachable", "kept until F-02
reworks", "the only GHCR path until F-02"; confirm the hardening string is identical in the three scripts; confirm the
`AD_DEPLOY_*` hook names and `deploy.env` key names agree across scripts, tests and runbook; no duplicated helper
beyond the deliberate shim copy.

### Success Criteria:

#### Automated Verification:

- Red first: with only `scripts/prod-verify.test.ts`, `node_modules/.bin/vitest run scripts/prod-verify.test.ts` (sandbox disabled) fails; green after the script (≥ 7 tests: match, mismatch, image absent, remote rc 1, 255 → 4, missing arg, short sha)
- Seam sweep: `rg -n "until F-02|unreachable now|kept until F-02|only GHCR path until F-02" deploy scripts .github AGENTS.md` prints nothing; `rg -c -F -- "--read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges" deploy/ops/ad-ops-root deploy/ops/ad-deploy-root scripts/image-smoke.sh` counts ≥ 1 in each; every secret/variable name in `deploy.yml` (`TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST`, `DEPLOY_ENABLED`) appears in `deploy/README.md` § 13; `follow-ups/review-fixes.md` has 4 `Trigger:` lines
- `rule files`: `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` prints PASS
- Shell lint over the full set (now 12 files incl. `scripts/prod-verify.sh`) prints nothing; actionlint exits 0
- Scope: `git diff main --stat` lists only `deploy/ops/*`, `deploy/README.md`, `scripts/ci-local.sh`, `scripts/ci-local.test.ts`, `scripts/deploy-workflow.test.ts`, `scripts/prod-verify*`, `scripts/image-smoke.sh`, `.github/workflows/deploy.yml`, `.github/workflows/image.yml`, `AGENTS.md`, `context/foundation/roadmap.md` and the change dir
- Deliberate break + meta-check: make `prod-verify.sh` ignore `image_present` → the image-absent test goes red; restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + all deltas: +4 files, the new tests); `pnpm build`

#### Manual Verification:

- [reviewer] Read `deploy/README.md` § 13 as the maintainer: every step names where it happens (Mac, GitHub, Tailscale, server), secret names match `deploy.yml`, and enabling comes after the install and the secrets
- [human] GitHub: package `ai-digest` → Manage Actions access lists `vince307/ai-digest` with Write (§ 13 step 1)
- [human] Tailscale: OAuth client „ai-digest deploy” (`auth_keys` write, `tag:ci`) and repo secrets `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET` (§ 13 step 2)
- [human] Deploy ssh key: authorized_keys of `ad-deploy` with the forced command, secrets `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST` (§ 13 step 3)
- [human] Server, as root: re-install ops from merged `main` (`deploy/README.md` § 3) so `ad-deploy` exists
- [human] Set repo variable `DEPLOY_ENABLED=true` only after the four rows above (§ 13 step 5)
- [human] First real deploy: dispatch `Deploy` with `main`'s sha (or let the next merge's `ci-local` success fire it), then `scripts/prod-verify.sh <sha>` exits 0 (§ 13 step 6)
- [human] Rollback drill: dispatch `Deploy` with the previous sha, `scripts/prod-verify.sh <prev sha>` exits 0, then redeploy `main` (§ 13 step 7)
- [human] Revoke the old PAT `ai_digest_pull` (§ 13 step 8); apply the handoff's "Profile change:" (`DEPLOY_*`/`PROD_*`) through `/10x-autonomous-run --setup`; then F-02 → `done` through `/10x-roadmap`
- [human] Confirm or reverse the run's deviations from the design: two jobs instead of one, the `ad-deploy` account, `Image` kept as a fallback, dispatch requiring `ci-local` `success` (`## Autonomous decisions`)

**Implementation Note**: The `[human]` rows stay unchecked at archive; the run never touches the server, secrets,
variables or GHCR.

---

## Testing Strategy

### Unit Tests:

- `deploy/ops/ad-deploy.test.ts`: shim and root script in dry-run (token handling, ordering, atomic write, retention).
- `scripts/deploy-workflow.test.ts`: static workflow policy (triggers, gates, permissions, pins, token path).
- `scripts/prod-verify.test.ts`: stubbed `AD_OPS_SSH`.
- `scripts/ci-local.test.ts`: ops-check runs actionlint.

### Integration Tests:

- `deploy/ops/install-ops.test.sh` in Ubuntu 24.04: account, sudo, sshd, guard, stdin through sudo.
- actionlint over `.github/workflows/` (also in `ci-local` `ops-check`).

### Manual Testing Steps:

1. Reviewer: the `[reviewer]` rows of Phases 1–4.
2. Maintainer: the `[human]` rows of Phase 4, in order (§ 13).

## Performance Considerations

Every `ci-local` status creates a Deploy run whose jobs are skipped (no runner minutes). A real deploy builds once
(~gha cache) and pulls ~1.15 GB; `KEEP_IMAGES=3` bounds disk on the shared VPS.

## Migration Notes

None: no schema, no data. Rollback of this change = revert the merge; with `DEPLOY_ENABLED` unset nothing runs.
Rollback of a deploy = dispatch with the previous sha (`PREV_TAG`); migrations stay forward-only.

## Profile change (proposed, not applied)

Carried into handoff § 5 as "Profile change:"; applied by the maintainer through `/10x-autonomous-run --setup` after
the first real deploy:

- `DEPLOY_CMD`: none needed — the merge sha's own `ci-local` success fires `Deploy` (`on: status`).
- `DEPLOY_WATCH_CMD`: `gh run list --workflow Deploy --limit 10 --json databaseId,headSha,event,status,conclusion`
  → the run with `headSha == {sha}` → `gh run watch <id> --exit-status`.
- `PROD_VERIFY_CMD`: `scripts/prod-verify.sh {sha}`.
- `PROD_ROLLBACK_CMD`: `gh workflow run Deploy --ref main -f sha={prev_sha}`.
- § 5 "Image workflow" row: fallback only; § 5 limits: the run still never dispatches `Image`.

## Archive handling (roadmap)

Contract § Change 1 overrides `/10x-archive`'s default (`done`). After the archive skill runs, in the same
`chore(archive): zamknij gated-server-deploy` commit, `context/foundation/roadmap.md` must show: F-02 `Status:
in-progress` in both the `## At a glance` row and the `### F-02` body (never `done`); no F-02 entry under `## Done`
(remove it if the skill added one); the `## Backlog Handoff` F-02 row's Notes = „workflow Deploy i konto ad-deploy
scalone, bramka DEPLOY_ENABLED wyłączona; czeka na sekrety, instalację na serwerze, pierwsze wdrożenie i próbę
rollbacku ([human], deploy/README.md § 13)”; S-07 stays `proposed`. Phase 4's `[human]` rows stay unchecked; F-02
becomes `done` only through `/10x-roadmap` after the first real deploy and the rollback drill. At archive also close
`2026-11-08-vps-agent-ops` #3/#4 and `2026-11-07-first-video-fetch` "better-sqlite3 prebuild" with a pointer to this
change (the server smoke's `better-sqlite3` check and `scripts/image-smoke.sh`). Check: `grep -n "F-02"
context/foundation/roadmap.md` shows `in-progress` and no `done` for F-02.

## References

- Change: `context/changes/gated-server-deploy/change.md`; research: `context/changes/gated-server-deploy/research.md`
- Contract: `context/runs/2026-11-09-f02-f03/agent-contract.md` § Change 1
- Format example: `context/archive/2026-11-08-server-transcript-probe/plan.md`
- Code: `deploy/ops/ad-ops` `MAX_WORDS`; `deploy/ops/ad-ops-root` `run`, `audit`, `read_tag`, `cmd_status`;
  `deploy/ops/install-ops.sh` `install_file`, `ensure_dir`, `snapshot`, `restore_sshd`;
  `deploy/ops/install-ops.test.sh` `as_ops`; `deploy/ops/ad-ops.test.ts` `stub`, `root`;
  `scripts/ci-local.sh` `job_ops_check`, `SHELLCHECK_IMAGE`, `ensure_image`; `scripts/prod-common.sh`;
  `scripts/prod-current-sha.test.ts`; `.github/workflows/image.yml` `publish`; `src/core/cli.ts` `main`
- Read-only reference: CoiledSpring `.github/workflows/deploy.yml`, `deploy/deploy.sh`

## Known risks

- **`GITHUB_TOKEN` used off-runner** for `docker login` is undocumented (CoiledSpring relies on it); proven only by the
  first real deploy (`[human]`). Fallback if refused: none in this plan — a follow-up would be needed.
- **GHCR username**: `ad-deploy-root` logs in as the constant `vince307`; GHCR accepts the job token with the owner's
  name (as `docker/login-action` with `github.actor` does on status/dispatch events by the owner). A refusal on the
  first deploy → pass a validated actor argument instead.
- **`sudo` `use_pty` and stdin**: proven in the container (Phase 2), not on the server's exact sudo build.
- **A `ci-local` `success` later overwritten by `error`** already fired the deploy (follow-up); the server smoke is
  the guard.
- **Skipped-run noise** in the Actions list (every status creates a run).
- **Trust boundary = push access (plan review F4).** The deploy secrets are repository secrets: any workflow on any
  pushed branch (the maintainer's or the run's) can read them, and the main-only checks live in a workflow file that
  a branch can replace. What such a workflow can do is bounded by `ad-deploy` (pull + verify + tag one
  `ghcr.io/vince307/ai-digest` image; no shell, no docker group). Environment secrets with a `main`-only deployment
  branch policy would close it but need a paid plan for a private repo; § 13 states the trust model and the option.
- **Status sender not checked (plan review F5).** Anyone who may post a commit status (repo writers, an App with
  `statuses: write`) can fire a deploy of `main`'s tip; today that is only the maintainer. A
  `github.event.sender.login == github.repository_owner` conjunct is the upgrade if an App ever gets that scope.
- **Rollback refuses a sha without `ci-local` `success`** (F3): an emergency rollback to such a sha needs the § 6
  manual path.

## Autonomous decisions

- **Account: narrow `ad-deploy` forced command** (research (d)). Rejected: broad docker-group account (≈ root on the
  VPS shared with CoiledSpring; name/uid `deploy` taken), a `deploy` command on `ad-ops` (the agent's key could
  deploy, against profile § 5). Would change it: the maintainer preferring CoiledSpring parity, or sudo not passing
  stdin on the server.
- **Two jobs (`build` `packages: write`, `deploy` `packages: read`)** instead of the design's one job. Why: only a
  read token reaches the server; still "job token, no PAT". This deviates from the contract's design (not from the
  PRD) → `[human]` confirmation row. Would change it: the maintainer insisting on one job.
- **Verify on the server before writing `APP_TAG`**: inspect + revision label (absent tolerated) + offline smoke
  (`better-sqlite3` and the CLI usage exit 2). Rejected: `fetch` (needs `sources.yaml` mount), `probe-transcripts`
  offline (couples to its output format, slower). Would change it: S-07 needing an engine run as part of deploy.
- **`PREV_TAG` instead of `LAST_GOOD_TAG`**: with verify-before-write `APP_TAG` is always good; the previous tag is
  what a rollback needs. Would change it: S-07 introducing a post-deploy health signal.
- **`KEEP_IMAGES=3`** (~3.5 GB). Would change it: disk pressure on the VPS.
- **Dispatch accepts only commits on `main`** (compare API `ahead`/`identical`). Rejected: any 40-hex sha (could
  deploy an unreviewed branch commit). Would change it: a hotfix-from-branch need.
- **`Image` kept as a dispatch-only fallback**, unreachable `image` job removed, retirement as a follow-up triggered
  by the first green real Deploy. Rejected: deleting it now (F-03's re-probe needs a way to publish an image before
  the maintainer enables Deploy). Would change it: Deploy enabled before F-03 needs an image.
- **actionlint `1.7.7` added to `ci-local` `ops-check`** (and `Image`'s `ops-check`). Why: makes the workflow proof
  part of the gate; image already local. Would change it: actionlint 1.7.7 not understanding a construct.
- **Tailscale `v4.4.0` pinned by sha, separate OAuth client, `tag:ci`** (research (c)). Would change it: OIDC adopted.
- **Logout**: no separate "log the server out" step; the root script's trap logs out and removes the throwaway config
  inside the one call (stronger than CoiledSpring's `always()` step). Would change it: nothing in this change.
- **Shim duplicated** (`ad-deploy` copies `ad-ops`'s 30 lines with its own constants). Rejected: one shim deriving
  its root script from `$0`. Why: fixed constants are auditable. Would change it: a third account.
- **Roadmap F-02 → `planning` committed with this plan** (contract override of the skill's "do not commit"); archive
  sets `in-progress`, never `done`; S-07 stays `proposed`.
- **No decision against the PRD's literal text** (PRD is silent on deploy mechanics, research Open Questions).
- **Plan review (2026-11-09)**: concurrency key split candidate/noise runs (F1); no `${{` inside any `run:` (F2);
  dispatch also requires the sha's `ci-local` `success` (F3, tightens the design's "any sha for deploy or rollback"
  toward the roadmap's "only after the checks" → part of `[human]` row 4.17). Would change it: the maintainer wanting
  rollback to unchecked shas through the workflow.
- **No questions, no subagents**: research answered every codebase question; the interview is replaced by the
  decisions above (unattended run). Would change it: an interactive session.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: ad-deploy forced command and ad-deploy-root, test-first

#### Automated

- [x] 1.1 Red first: ad-deploy.test.ts fails on the missing scripts, other files pass — ec24695
- [x] 1.2 Green: ad-deploy.test.ts passes every listed case — ec24695
- [x] 1.3 Shell syntax and shellcheck clean on ad-deploy and ad-deploy-root — ec24695
- [x] 1.4 Deliberate breaks (write before smoke, token in argv, key exclusion) go red and are restored — ec24695
- [x] 1.5 Local gate green (baseline + delta) — ec24695

#### Manual

- [x] 1.6 [reviewer] cmd_deploy: only the sha reaches docker, token only on login stdin, config removed, write after smoke — 086a3a0 (impl-review)

### Phase 2: Installer, container proof and shellcheck sets

#### Automated

- [x] 2.1 Installer container test prints the three new PASS lines and ALL PASSED — c2caa11
- [x] 2.2 Shellcheck over the extended file set prints nothing — c2caa11
- [x] 2.3 The three shellcheck sets list ad-deploy-root — c2caa11
- [x] 2.4 Deliberate breaks (unscoped drop-in, stdin dropped) fail the container test and are restored — c2caa11
- [x] 2.5 validate-rule-files.sh PASS — c2caa11 (validator re-run in p3 after the contract fix)
- [x] 2.6 Local gate green (baseline + delta) — c2caa11

#### Manual

- [x] 2.7 [reviewer] (CI at ship) ops-check log shows the ad-deploy stdin PASS line before ALL PASSED — CI ci-local@33e9cbc

### Phase 3: Workflow Deploy, its static proof and actionlint in the local CI

#### Automated

- [x] 3.1 Red first: deploy-workflow.test.ts fails, other files pass — 1ccb45a, 0cdc41f
- [x] 3.2 Green: deploy-workflow.test.ts and ci-local.test.ts pass — 1ccb45a, 0cdc41f
- [x] 3.3 actionlint exits 0 with no output — 1ccb45a, 0cdc41f
- [x] 3.4 Gate proof: DEPLOY_ENABLED first conjunct in both job ifs; no executed gh workflow run / secret / variable call — 1ccb45a, 0cdc41f
- [x] 3.5 Deliberate breaks (gate removed, secret in run, bad expression, fixed concurrency group) go red and are restored — 1ccb45a, 0cdc41f
- [x] 3.6 Local gate green (baseline + delta) — 1ccb45a, 0cdc41f

#### Manual

- [x] 3.7 [reviewer] Non-success, foreign context, non-tip sha and non-main dispatch end skipped or refused before any secret — 086a3a0 (impl-review)
- [x] 3.8 [reviewer] (CI at ship) ops-check log shows ::: actionlint after ::: shellcheck (12 files) — CI ci-local@33e9cbc

### Phase 4: prod-verify.sh, runbook § 13, docs and seam sweep

#### Automated

- [x] 4.1 Red first then green: prod-verify.test.ts (ab68f8e)
- [x] 4.2 Seam sweep: no stale F-02 words, hardening string in three scripts, secret names in § 13, four Trigger lines (ab68f8e)
- [x] 4.3 validate-rule-files.sh PASS (ab68f8e)
- [x] 4.4 Shell lint over 12 files clean; actionlint exits 0 (ab68f8e)
- [x] 4.5 Scope: diff lists only the planned files (ab68f8e)
- [x] 4.6 Deliberate break (ignore image_present) goes red and is restored (ab68f8e)
- [x] 4.7 Local gate green (baseline + all deltas) (ab68f8e)

#### Manual

- [x] 4.8 [reviewer] Runbook § 13 read as the maintainer: places, names and order are right — 086a3a0 (impl-review)
- [x] 4.9 [human] GitHub package Manage Actions access lists the repo with Write — zrobione (deploy/README.md § 13 kroki 1–7 przeszły 2026-11-10: DEPLOY_ENABLED ustawione, pierwsze wdrożenie i próba cofnięcia do 2853e38 z prod-verify 0 — profil § 12 „Refresh 2026-11-10”; PR #22–#24), zamknięte 2026-11-11
- [x] 4.10 [human] Tailscale OAuth client and secrets TS_OAUTH_CLIENT_ID, TS_OAUTH_SECRET — zrobione (deploy/README.md § 13 kroki 1–7 przeszły 2026-11-10: DEPLOY_ENABLED ustawione, pierwsze wdrożenie i próba cofnięcia do 2853e38 z prod-verify 0 — profil § 12 „Refresh 2026-11-10”; PR #22–#24), zamknięte 2026-11-11
- [x] 4.11 [human] Deploy ssh key in ad-deploy authorized_keys and secrets DEPLOY_SSH_KEY, DEPLOY_KNOWN_HOSTS, DEPLOY_HOST — zrobione (deploy/README.md § 13 kroki 1–7 przeszły 2026-11-10: DEPLOY_ENABLED ustawione, pierwsze wdrożenie i próba cofnięcia do 2853e38 z prod-verify 0 — profil § 12 „Refresh 2026-11-10”; PR #22–#24), zamknięte 2026-11-11
- [x] 4.12 [human] Server: re-install ops from merged main so ad-deploy exists — zrobione (deploy/README.md § 13 kroki 1–7 przeszły 2026-11-10: DEPLOY_ENABLED ustawione, pierwsze wdrożenie i próba cofnięcia do 2853e38 z prod-verify 0 — profil § 12 „Refresh 2026-11-10”; PR #22–#24), zamknięte 2026-11-11
- [x] 4.13 [human] Set DEPLOY_ENABLED=true after the rows above — zrobione (deploy/README.md § 13 kroki 1–7 przeszły 2026-11-10: DEPLOY_ENABLED ustawione, pierwsze wdrożenie i próba cofnięcia do 2853e38 z prod-verify 0 — profil § 12 „Refresh 2026-11-10”; PR #22–#24), zamknięte 2026-11-11
- [x] 4.14 [human] First real deploy and prod-verify.sh exits 0 — zrobione (deploy/README.md § 13 kroki 1–7 przeszły 2026-11-10: DEPLOY_ENABLED ustawione, pierwsze wdrożenie i próba cofnięcia do 2853e38 z prod-verify 0 — profil § 12 „Refresh 2026-11-10”; PR #22–#24), zamknięte 2026-11-11
- [x] 4.15 [human] Rollback drill to the previous sha, verify, redeploy main — zrobione (deploy/README.md § 13 kroki 1–7 przeszły 2026-11-10: DEPLOY_ENABLED ustawione, pierwsze wdrożenie i próba cofnięcia do 2853e38 z prod-verify 0 — profil § 12 „Refresh 2026-11-10”; PR #22–#24), zamknięte 2026-11-11
- [x] 4.16 [human] Revoke PAT ai_digest_pull, apply the Profile change, F-02 to done through /10x-roadmap — zrobione 2026-11-10 (właściciel odwołał PAT ai_digest_pull; Profile change w PR #24, F-02 done w PR #25), zamknięte 2026-11-11
- [x] 4.17 [human] Confirm or reverse the deviations: two jobs, ad-deploy account, Image kept as fallback, dispatch needs ci-local success — decyzja właściciela 2026-11-11: potwierdzone
