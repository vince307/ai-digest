# VPS Agent Ops and Engine Image Implementation Plan

## Overview

Give the autonomous run a narrow, server-enforced way into the shared Hostinger VPS, and give the engine a container image the server can run. Three parts: a forced-command account `ad-ops` (commands `help`, `status`, `probe-transcripts`) with an idempotent root-side install script; a Docker image of the CLI engine (Node 22, pnpm 12, yt-dlp, Claude CLI) built and pushed to `ghcr.io/vince307/ai-digest:<sha>` by a new workflow `Image`; and a Polish runbook plus profile text so the maintainer can install it as root after the merge. This is a non-roadmap prerequisite of roadmap F-01. Server prep, deploy and the `DEPLOY_*`/`PROD_VERIFY`/`PROD_ROLLBACK` slots stay with F-02. The run stops at an open PR.

## Current State Analysis

- Nothing for this change exists yet: no `deploy/`, `scripts/`, `Dockerfile` or `.dockerignore`. `.github/workflows/ci.yml` has one job, `gate` (`change.md`, "Checked on").
- The engine runs as `tsx src/core/cli.ts <fetch|add-source>`, and `tsx` is a runtime dependency (`package.json`). Unknown commands exit 2 (`main` in `src/core/cli.ts`). A missing `.env` is fine: `ENOENT` from `process.loadEnvFile` is ignored. `runFetch` exits 2 without `YOUTUBE_API_KEY` (`src/core/run-fetch.ts`).
- `resolveRoot` (`src/core/paths.ts`) reads `AI_DIGEST_ROOT` from the process environment. Without it, the root is the code's own directory. The image must set it so mounted data never shadows code. `defaultMigrationsDir` (`src/core/db/open.ts`) reads `.sql` next to the module, so `src/core/` is copied whole.
- `better-sqlite3@13.0.3` ships `prebuilds/linux-x64.node` (max `GLIBC_2.34`) and has no install script (research § 2).
- Vitest collects only `src/core/**/*.test.ts` (`vitest.config.ts`). `tsconfig.json` `include` already covers `**/*.ts`, and ESLint lints every file, so `.ts` tests under `deploy/` and `scripts/` are type-checked and linted with no config change.
- `preflight.sh` FAILs on a non-`success` last run of workflow `CI` on main, and on a set `PROD_CURRENT_SHA_CMD` that prints no 40-hex sha (research § 3, § 5).
- `validate-rule-files.sh` recognises the path roots `\.claude|\.github|src|docs|context|tests|scripts` (profile § 10). `deploy/` is not one of them, so an `AGENTS.md` reference to `deploy/…` would go unchecked.
- The same VPS already has CoiledSpring's `ops` user, its `Match User ops` drop-in, its sudoers file and `/usr/local/sbin/cs-ops*` (change.md correction 6). None of these may be touched.
- `context/foundation/lessons.md` does not exist, so no lesson applies.

## Desired End State

- `deploy/ops/ad-ops` (shim) and `deploy/ops/ad-ops-root` (allowlist) behave as the contract below says. Vitest tests prove this with stubs on macOS Bash 3.2 and on CI's Bash.
- `deploy/ops/install-ops.sh` installs the account idempotently. A throwaway Ubuntu 24.04 container proves it, including that CoiledSpring's fixture stays byte-identical.
- `scripts/prod-current-sha.sh` prints the production sha or exits 4/1. It is ready for `PROD_CURRENT_SHA_CMD`, but the slot is not set.
- `Dockerfile` builds a `linux/amd64` image that holds no `.env`, `data/`, `context/` or `.git`. It runs as `node` and answers the smoke checks. The workflow `Image` lints, tests and builds it on PRs that touch it. After `CI` succeeds on a push to `main`, `Image` pushes the full-sha tag. `CI` is unchanged.
- `deploy/README.md` (Polish) walks the maintainer through the root-side install, ending with filling `PROD_CURRENT_SHA_CMD`. Profile § 5, § 8 and § 10, `autonomous-run.env` and `AGENTS.md` describe the new access and keep the slot empty.

### Key Discoveries:

- CoiledSpring `deploy/ops/cs-ops` and `cs-ops-root` (read-only) are the pattern for this change:
  - `set -euf -o pipefail` and `LC_ALL=C`;
  - the allowed-character regex `^[A-Za-z0-9._:/ -]+$`, a word cap, then `exec sudo -n <root script>`;
  - in the root script: a fixed `PATH`, the single executor `run`, `audit` with an EXIT trap, and `read_tag`, which validates a value and never sources the file;
  - test hooks: `CS_OPS_DRY_RUN` (to fd 3) and `CS_OPS_APP_DIR`, which sudo's `env_reset` strips.
- CoiledSpring `deploy/ops/install-ops.sh` contributes four patterns:
  - `install_file` and `ensure_dir` (idempotent through `cmp` plus `stat '%a %U:%G'`);
  - `visudo -cqf` on a temporary file, then a global `visudo -cq`;
  - `sshd -t` with restore on failure;
  - reload only when `systemctl is-active --quiet ssh.service`.
  `bootstrap-ops.test.sh` is the container-test pattern.
- CoiledSpring `scripts/prod-common.sh`: `ops_or_exit` exits 4 only when ssh exits 255 (their impl-review F1). `app_tag_of` parses `app_tag=`.
- CoiledSpring `.github/workflows/deploy.yml` job `build`:
  - triggers on `workflow_run` after `CI` and on `workflow_dispatch`;
  - the `if:` guard is `conclusion == 'success' && event == 'push'`;
  - job-level `packages: write`;
  - actions pinned by commit sha, platform `linux/amd64`, gha cache.

## What We're NOT Doing

- No `deploy.sh`, no systemd timer or cron line, no deploy workflow, no server bootstrap, no deploy user. No `DEPLOY_CMD`, `PROD_VERIFY_CMD` or `PROD_ROLLBACK_CMD` (F-02).
- No transcript probe logic. `probe-transcripts` is an allowlist entry that refuses until F-01.
- No ssh, scp, tailscale or `docker push` against the server or the registry from the run. No live proof: those are `[human]` rows.
- No edit of CoiledSpring files, of its `ops` account, or of `.claude/` (skills, hooks, settings). The run does not add Claude Code permission rules.
- No change to workflow `CI`, `CI_WORKFLOW` or `CI_JOBS`, and no shellcheck step in `gate`.
- `PROD_CURRENT_SHA_CMD` stays empty in `autonomous-run.env`.
- No Agent SDK dependency (S-04). No split of `next`/`react` out of `dependencies` (accepted image weight). No ffmpeg in the image.
- No roadmap edit: no row has Change ID `vps-agent-ops`. F-01 keeps `ready`, F-02 keeps `proposed`.
- No migration (profile § 4) and no UI (profile § 6).

## Implementation Approach

Build the code that will run on the server first, test-first, because its contract (allowlist, rejections, exit codes, the `app_tag=` line) is pure behaviour a failing test can lead. Then build the install script, whose only honest proof is a real Ubuntu container. Then build the image and its workflow. The workflow carries the shellcheck and container test as a job, so CI runs them on every PR that touches `deploy/`/`scripts/`, without making `CI` red for external reasons. Last come the human-facing runbook, the profile, the rule files and the follow-ups. Each phase leaves the local gate green.

## Critical Implementation Details

- **Gate-scope change (Phase 1).** `vitest.config.ts` `test.include` becomes exactly `["src/core/**/*.test.ts", "deploy/**/*.test.ts", "scripts/**/*.test.ts"]`. The gate command `node_modules/.bin/vitest run --passWithNoTests` does not change, but what it runs widens, so CI job `gate` runs the new tests too. From the Phase 1 commit on, the baseline is "192 + Phase 1 delta". Set `testTimeout: 30_000` for the spawned-bash tests (CoiledSpring flake at 5 s).
- **Names on the shared VPS** are fixed and namespaced:
  - user `ad-ops`;
  - `/usr/local/sbin/ad-ops` and `/usr/local/sbin/ad-ops-root`;
  - `/etc/sudoers.d/ai-digest-ops`;
  - `/etc/ssh/sshd_config.d/61-ai-digest-ops.conf` (`Match User ad-ops`);
  - journald tag `ad-ops`;
  - app dir `/opt/ai-digest`;
  - deploy-state file `/opt/ai-digest/deploy.env` (key `APP_TAG`, root:root 644, never sourced);
  - secrets file `/opt/ai-digest/secrets.env` (root:root 600);
  - engine root `/opt/ai-digest/root` (owned 1000:1000, mounted at the image's `AI_DIGEST_ROOT`);
  - image `ghcr.io/vince307/ai-digest`.

  Every script, test, the runbook and the profile use these exact strings.
- **`status` line format is a contract** between `ad-ops-root` and `scripts/prod-current-sha.sh`, and later F-02. It prints exactly three lines, `app_tag=<40-hex|none|invalid>`, `image=ghcr.io/vince307/ai-digest` and `image_present=<yes|no|unknown>`, with `unknown` when the tag is not a valid sha.
- **Docker in a phase agent.** `docker build`, the container test, shellcheck and actionlint all run through Docker with the Bash sandbox disabled (contract, profile § 8). If the phase agent is denied Docker, it does not commit. It writes the handoff with the exact commands still to run and returns `STATUS: NEEDS_CONTINUATION — docker denied`. The orchestrator runs those commands verbatim with the sandbox disabled, pastes their output into the handoff, and re-dispatches the phase to tick the rows and commit on green. The image is never pushed from the Mac.
- **Pinned values copied at implementation time:**
  - the `yt-dlp_linux` sha256, from release `2026.10.26` `SHA2-256SUMS`;
  - the commit shas of the action tags `actions/checkout@v7`, `docker/setup-buildx-action@v4`, `docker/login-action@v4` and `docker/build-push-action@v7`, via `gh api repos/<o>/<r>/commits/<tag>` (sandbox disabled), each written with a `# vX.Y.Z` comment.

  A guessed value is a defect. If either cannot be fetched, the phase stops and reports `ARTIFACT GAP`.

## Phase 1: Ops scripts (shim, allowlist, current-sha) test-first

Driver: tdd
Driver why: the shim, the allowlist and `prod-current-sha.sh` are absent, and their contract (rejections, exit codes, the `app_tag=` line) is pure behaviour that a failing Vitest spawn test with stubs can lead.
Full e2e in phase gate: no

### Overview

The code that will run on the server and on the Mac, with its tests, and the widened Vitest scope that brings those tests into the gate.

### Changes Required:

#### 1. Vitest scope

**File**: `vitest.config.ts`

**Intent**: Collect the script tests in the same gate CI already runs.

**Contract**: `include: ["src/core/**/*.test.ts", "deploy/**/*.test.ts", "scripts/**/*.test.ts"]`; `environment: "node"` unchanged.

#### 2. Forced command (shim)

**File**: `deploy/ops/ad-ops` (mode 755 in git)

**Intent**: sshd runs this as `ad-ops`. It splits `SSH_ORIGINAL_COMMAND` into words, rejects anything outside a small character set, and hands the words to the root script through the one sudo rule. It holds no command logic.

**Contract**:
- Mirrors CoiledSpring `cs-ops`: `set -euf -o pipefail`, `export LC_ALL=C`, `ROOT_CMD=/usr/local/sbin/ad-ops-root`, `MAX_WORDS=6` (a command plus up to five video ids for F-01).
- It rejects, with exit 2, an empty or whitespace-only command, any character outside `^[A-Za-z0-9._:/ -]+$`, and more than `MAX_WORDS` words. Each rejection logs `logger -t ad-ops -- "rejected user=… reason=… command=<%q, cut to 200>"` and prints to stderr `ad-ops: <reason>; run \`ssh ad-ops help\` for the command list`.
- Otherwise it runs `exec sudo -n "$ROOT_CMD" "${words[@]}"`.
- Bash 3.2 compatible.

#### 3. Root script (allowlist)

**File**: `deploy/ops/ad-ops-root` (mode 755 in git)

**Intent**: The only code `ad-ops` runs as root. It validates the command and its arguments against a fixed allowlist, audits every call, and runs only fixed programs.

**Contract**:
- `set -euf -o pipefail` (noglob as in the shim: arguments are never glob-expanded as root), fixed `PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin` and `LC_ALL=C`.
- Without dry-run, `EUID != 0` means exit 1 (`ad-ops: error: must run as root through sudo`).
- `APP_DIR="${AD_OPS_APP_DIR:-/opt/ai-digest}"`. `AD_OPS_DRY_RUN=1` prints `DRY: <%q argv>` to fd 3 instead of executing, and skips the EUID check.
- `audit` writes `logger -t ad-ops -- "<command> <args>"` (in dry-run, an `AUDIT:` line to stderr). An EXIT trap logs `result exit=$rc`.
- Commands (anything else prints usage to stderr and exits 2):

| Command | Behaviour |
|---|---|
| `help` | the command list on stdout, exit 0; extra args → exit 2 |
| `status` | the three `status` lines (Critical Implementation Details). `APP_TAG` is read from `$APP_DIR/deploy.env` with the CoiledSpring `read_tag` approach: the last `APP_TAG=` line through `sed`, quotes stripped, `none` when the file or key is missing, `invalid` when it is not `^[0-9a-f]{40}$`. `image_present` comes from `run docker image inspect --format '{{.Id}}' ghcr.io/vince307/ai-digest:<tag>` (output discarded, exit 0 → `yes`) and is `unknown` without a valid tag. Exit 0 whatever the tag; extra args → exit 2 |
| `probe-transcripts` | no args: `probe-transcripts: not available until F-01 (server-transcript-probe)` on stderr, exit 1, nothing executed; any args → exit 2 (F-01 defines and validates them) |

- Bash 3.2 compatible.

#### 4. Shared prod helpers and current sha

**File**: `scripts/prod-common.sh` (sourced, `# shellcheck shell=bash`), `scripts/prod-current-sha.sh` (755)

**Intent**: The Mac-side half that the profile's `PROD_CURRENT_SHA_CMD` will call: one `ad-ops status` call, with a failure contract the ship step can trust.

**Contract**:
- `prod-common.sh` mirrors CoiledSpring:
  - `read -r -a AD_OPS_CMD <<<"${AD_OPS_SSH:-ssh -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=15 ad-ops}"`;
  - `EXIT_NO_ACCESS=4`;
  - `ops`, `ops_or_exit` (exit 4 only on rc 255), `app_tag_of` and `is_sha`.
- `prod-current-sha.sh`:
  - on success, stdout carries only the 40-hex sha and the exit code is 0;
  - exit 4 when ssh exits 255;
  - exit 1 on any other remote failure, or when the tag is `none`, `invalid`, missing or not 40-hex.

#### 5. Tests

**File**: `deploy/ops/ad-ops.test.ts`, `scripts/prod-current-sha.test.ts`

**Intent**: Prove the contract above on the real scripts, spawned through `/bin/bash` (Bash 3.2 on macOS) with stubs. No network, Docker or sudo.

**Contract**:
- The shim tests use stub `sudo`/`logger` on `PATH`, which record their argv in a log file. They assert:
  - `help` and `status` reach `sudo -n /usr/local/sbin/ad-ops-root <words>`;
  - an `it.each` of rejections (exit 2, sudo never called, logger called): `;`, `$(id)`, backticks, `|`, `>`, `*`, `~`, a quote, a tab, a newline, an empty command, 7 words;
  - an exit code from sudo is passed through.
- The root-script tests run with `AD_OPS_DRY_RUN=1`, `AD_OPS_APP_DIR=<tmp>` and a stub `docker` on `PATH`. They assert:
  - `help`;
  - `status` with a valid tag (`image_present=yes`, and `=no` when the docker stub exits 1);
  - `status` with no file, with no key, with `bad;tag`, with a quoted valid tag, and with two `APP_TAG` lines (the last one wins);
  - `probe-transcripts` exits 1 with its message and no `DRY:` line; with an argument it exits 2;
  - an unknown command and extra args exit 2;
  - without dry-run as a non-root user it exits 1.
- `prod-current-sha.test.ts` points `AD_OPS_SSH` at a stub script with a canned stdout and exit code. Cases: exit 0 + sha, exit 4 on stub rc 255, exit 1 on `app_tag=none`, `app_tag=invalid` or a non-hex tag, exit 1 on stub rc 1.
- `vi.setConfig({ testTimeout: 30_000 })`.

### Success Criteria:

#### Automated Verification:

- Vitest scope widened: `vitest.config.ts` `include` equals `["src/core/**/*.test.ts", "deploy/**/*.test.ts", "scripts/**/*.test.ts"]`, and `node_modules/.bin/vitest list --passWithNoTests` (sandbox disabled) names tests from both new files
- Shim tests pass: `node_modules/.bin/vitest run deploy/ops/ad-ops.test.ts` (sandbox disabled), covering the allowlist, every listed rejection, the word cap and the sudo argv
- Root-script tests pass in the same file: `help`, every `status` tag case with `image_present`, `probe-transcripts` exit 1/2, unknown command, extra args, non-root exit 1
- Current-sha tests pass: `node_modules/.bin/vitest run scripts/prod-current-sha.test.ts`: exit 0 + sha only on stdout, 4 on rc 255, 1 on `none`/`invalid`/non-hex/rc 1
- Shell lint: `/bin/bash -n` on `deploy/ops/ad-ops deploy/ops/ad-ops-root scripts/prod-common.sh scripts/prod-current-sha.sh` exits 0, and `docker run --rm -v "$PWD:/mnt" -w /mnt koalaman/shellcheck:stable deploy/ops/ad-ops deploy/ops/ad-ops-root scripts/prod-common.sh scripts/prod-current-sha.sh` (sandbox disabled) prints nothing. A phase-only proof here; Phase 3 adds it to workflow `Image`
- Deliberate break: in `ad-ops`, widen the allowed regex to include `;`, and the `;` rejection test goes red; in `prod-common.sh`, make `ops_or_exit` exit 4 on any non-zero rc, and the "rc 1 → exit 1" test goes red. Both restored. Meta-check recorded in the handoff: the tests spawn the real files under `deploy/ops/` and `scripts/` (not copies), and the second break proves the 255-only rule, not just "non-zero"
- `git diff --stat main -- src` is empty
- Local gate green in contract order: `pnpm lint`, `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`, `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline 192 tests in 13 files + this phase's delta, 2 new files), `pnpm build`

#### Manual Verification:

- [reviewer] Escalation review of `deploy/ops/ad-ops-root`: every execution path runs a fixed program with validated arguments; nothing is sourced or evaluated from `$APP_DIR`; the dry-run and app-dir hooks cannot be set by `ad-ops` (sudo `env_reset`; Phase 2 proves it in the container)

**Implementation Note**: Phase blocks use plain bullets; the checkboxes live in `## Progress`.

---

## Phase 2: Root-side install script and its Ubuntu container test

Driver: impl
Driver why: an installer of users, sudoers and sshd files has no unit a Vitest test can lead; its only honest proof is a real Ubuntu 24.04 container.
Full e2e in phase gate: no

### Overview

An idempotent, root-only installer for the `ad-ops` account. It leaves CoiledSpring's account and files untouched, and a throwaway container proves that.

### Changes Required:

#### 1. Install script

**File**: `deploy/ops/install-ops.sh` (755)

**Intent**: The maintainer runs it as root from a copy of `deploy/` on the server. It creates or updates everything the account needs and prints `changed:`/`ok:` lines. A second run prints `done: no changes`.

**Contract**:
- It mirrors CoiledSpring `install-ops.sh`, with the namespaced values from Critical Implementation Details, and with no `deploy` user, no `bootstrap.sh` prerequisite and no database role. It refuses unless run as root and unless `ad-ops` and `ad-ops-root` sit next to it.
- Steps, each idempotent:
  - `ensure_dir /opt/ai-digest 755 root:root`;
  - user `ad-ops` (`useradd --create-home --shell /bin/bash`, no password), removed from group `docker` if present;
  - `~ad-ops/.ssh` 700 and an empty `authorized_keys` 600, created only when absent, never edited;
  - `/usr/local/sbin/ad-ops` and `/usr/local/sbin/ad-ops-root` 755 root:root through `install_file`;
  - `/etc/sudoers.d/ai-digest-ops` 440, containing exactly `ad-ops ALL=(root) NOPASSWD: /usr/local/sbin/ad-ops-root`. It is checked with `visudo -cqf` before install and with `visudo -cq` after;
  - `/etc/ssh/sshd_config.d/61-ai-digest-ops.conf` 644: `Match User ad-ops` with `ForceCommand /usr/local/sbin/ad-ops`, `DisableForwarding yes`, `AllowTcpForwarding no`, `AllowStreamLocalForwarding no`, `AllowAgentForwarding no`, `X11Forwarding no`, `PermitTunnel no`, `PermitTTY no`, `PasswordAuthentication no` and `KbdInteractiveAuthentication no`. It is checked with `sshd -t`, with restore on failure. sshd is reloaded only when `ssh.service` is active.
  - Isolation self-check on the real server (plan-review F5: the container fixture's `sshd_config` is Ubuntu's default, not the VPS's). Before installing the drop-in, record `sshd -T -C user=ops,host=vps,addr=100.64.0.1` and `sshd -T -C user=root,host=vps,addr=100.64.0.1` into the temp dir. After installing it and after `sshd -t`, but before the reload, record both again. If either differs, restore the previous drop-in state exactly like the `sshd -t` failure path and die with `effective sshd config of ops/root changed; previous state restored`. Then confirm that `sshd -T -C user=ad-ops,…` shows `forcecommand /usr/local/sbin/ad-ops`, and die (with restore) otherwise.
- It never creates `deploy.env`, `secrets.env` or `root/`; the runbook does.
- It ends with a note when `authorized_keys` is empty. Bash 3.2 syntax.

#### 2. Container test

**File**: `deploy/ops/install-ops.test.sh` (755)

**Intent**: Prove the installer with real `useradd`, `visudo`, `sshd -t`, `sshd -T` and `sudo`, on the server's OS, with a pre-existing CoiledSpring setup.

**Contract**: Run as `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh`. It follows CoiledSpring's `bootstrap-ops.test.sh`.

The fixture:
- installs `sudo` and `openssh-server`;
- runs `ssh-keygen -A` and creates `/run/sshd`;
- creates a fake CoiledSpring setup: user `ops`, `/usr/local/sbin/cs-ops` (a stub), `/etc/sudoers.d/coiled-spring-ops`, and `/etc/ssh/sshd_config.d/60-coiled-spring-ops.conf` with `Match User ops` / `ForceCommand /usr/local/sbin/cs-ops`;
- records a sha256 of each fixture file and the `sshd -T -C` output for `ops` and `root`.

It asserts, each with a `PASS:` line and ending in `ALL PASSED`:
- modes and owners of every installed path, including `/opt/ai-digest` 755 root:root;
- `ad-ops` is not in group `docker`;
- `visudo -cq` and `sshd -t` pass;
- `sshd -T -C user=ad-ops,host=vps,addr=100.64.0.1` contains every directive above;
- `ops` still shows `forcecommand /usr/local/sbin/cs-ops`, and `root`'s effective config is unchanged. This settles the UNVERIFIED drop-in `Match` question;
- `sudo -l -U ad-ops` shows exactly one NOPASSWD rule, for `ad-ops-root`, and `su ad-ops -c 'sudo -n /bin/true'` fails;
- through the forced command as sshd would run it (`su ad-ops` with `SSH_ORIGINAL_COMMAND`):
  - `help` works;
  - `status` prints `app_tag=none` and `image_present=unknown`, and still does so with `AD_OPS_APP_DIR=/tmp/evil` set in the caller's environment, where `/tmp/evil/deploy.env` holds a valid sha (sudo `env_reset` strips the hook);
  - `status; id` exits 2, `bash` exits 2, and `scp -t /tmp` exits 2;
  - running `ad-ops-root` without sudo exits 1;
- the CoiledSpring fixture files are byte-identical after both runs;
- the second run prints `install-ops: done: no changes` and no `changed:` line.

Docker is absent in the container, so `image_present` cannot be `yes` here (Phase 1 proves that branch).

### Success Criteria:

#### Automated Verification:

- `/bin/bash -n deploy/ops/install-ops.sh deploy/ops/install-ops.test.sh` exits 0, and shellcheck (the Phase 1 Docker command, with these two files appended to the list) prints nothing
- Container test passes: `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` (sandbox disabled) ends with `ALL PASSED`. It covers modes, visudo, `sshd -T` for `ad-ops`/`ops`/`root`, one sudo rule, `env_reset`, forced-command help and rejections, a byte-identical CoiledSpring fixture, and a second run with no changes
- Deliberate break: (a) delete the `ForceCommand` line from the generated drop-in, and the test FAILs (the installer's own `ad-ops` forcecommand check dies, and the test reports the installer's non-zero exit as a FAIL); (b) change `Match User ad-ops` to `Match User ad-ops,ops`, and the installer dies on its `ops`/`root` isolation self-check with the drop-in restored, which the test reports as a FAIL. Then, for each break, also bypass the installer's self-check once (scratch copy only) and confirm the test's own `sshd -T` / fixture check goes red too. All restored, and the test is green again. Meta-check recorded in the handoff: (a) proves both layers read sshd's effective config, not the file text; (b) proves the CoiledSpring isolation check can fail on the real server (installer) and in the test
- `git diff --stat main -- src` is empty, and the local gate is green in contract order (as Phase 1; Vitest baseline + Phase 1 delta + 0)

**Implementation Note**: If Docker is denied, follow Critical Implementation Details "Docker in a phase agent"; do not commit without an observed `ALL PASSED`.

---

## Phase 3: Engine image and workflow `Image`

Driver: impl
Driver why: a Dockerfile and a workflow are configuration whose proof is a local `docker build` with run smokes and actionlint, not a failing unit test.
Full e2e in phase gate: no

### Overview

A `linux/amd64` image of the CLI engine with yt-dlp and the Claude CLI, and a separate workflow. On PRs that touch them, it lints and tests the ops scripts and builds the image. After `CI` succeeds on `main`, it pushes the full-sha tag to GHCR.

### Changes Required:

#### 1. Build context filter

**File**: `.dockerignore`

**Intent**: Keep secrets, runtime data, agent files and docs out of the build context.

**Contract**: It mirrors CoiledSpring and adds this repo's entries: `node_modules`, `.git`, `.github`, `.claude`, `.env`, `.env.*`, `**/.env`, `**/.env.*` (a stray `.env` inside a copied directory such as `src/core/` stays out too), `context`, `deploy`, `scripts`, `docs`, `designs`, `data`, `digest`, `logs`, `.next`, `.pnpm-store`, `Dockerfile`, `.dockerignore`, `*.log`, `.DS_Store`, `tsconfig.tsbuildinfo`, `next-env.d.ts`.

#### 2. yt-dlp config

**File**: `docker/yt-dlp.conf`

**Intent**: YouTube needs a JS runtime (EJS). Node ≥ 22 is supported through a config option.

**Contract**: one line `--js-runtimes node`, copied to `/etc/yt-dlp.conf`.

#### 3. Dockerfile

**File**: `Dockerfile`

**Intent**: A one-shot CLI image. Each `docker run` executes one engine command against a mounted root.

**Contract**:
- Two stages, both on `node:22.22.3-bookworm-slim`, with the comment "Node version must match .nvmrc; change both together".
- `deps` stage: `ARG PNPM_VERSION=12.18.0` (comment: must equal `package.json` `packageManager`), `npm i -g pnpm@${PNPM_VERSION}`, then `COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./` and `pnpm install --prod --frozen-lockfile`.
- `runtime` stage:
  - `LABEL org.opencontainers.image.source=https://github.com/vince307/ai-digest`;
  - `ARG CLAUDE_CODE_VERSION=2.1.319`, then `npm i -g @anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}`;
  - `ARG YTDLP_VERSION=2026.10.26`, then `ADD --checksum=sha256:<copied from SHA2-256SUMS> https://github.com/yt-dlp/yt-dlp/releases/download/${YTDLP_VERSION}/yt-dlp_linux /usr/local/bin/yt-dlp` and `chmod 0755`. `ADD --chmod` is fine if the frontend supports it; if `ADD --checksum` rejects a variable in the URL, the URL is written literally with a comment;
  - `COPY docker/yt-dlp.conf /etc/yt-dlp.conf`;
  - `ENV NODE_ENV=production DISABLE_UPDATES=1 AI_DIGEST_ROOT=/srv/ai-digest`, and `ANTHROPIC_API_KEY` is never set;
  - `WORKDIR /app`, `COPY --from=deps /app/node_modules ./node_modules`, `COPY package.json tsconfig.json ./`, `COPY src/core ./src/core`;
  - `RUN install -d -o node -g node /srv/ai-digest`, then `USER node`;
  - `ENTRYPOINT ["/app/node_modules/.bin/tsx", "src/core/cli.ts"]`, with no `CMD`, no `EXPOSE` and no `next build`.

#### 4. Workflow `Image`

**File**: `.github/workflows/image.yml`

**Intent**: Build and push the engine image for every sha that passed `gate` on `main`. On PRs that touch them, prove the ops scripts and the image too, without making workflow `CI` red for registry or network failures.

**Contract**:
- A header comment says this is not `CI`: `preflight.sh` reads only `CI`, so an `Image` failure shows only as a NOTE in preflight.
- `name: Image`.
- `on`:
  - `pull_request` with `paths: [Dockerfile, .dockerignore, docker/**, deploy/**, scripts/**, .github/workflows/image.yml, package.json, pnpm-lock.yaml, pnpm-workspace.yaml, src/core/**]`;
  - `workflow_run: {workflows: [CI], types: [completed], branches: [main]}`;
  - `workflow_dispatch` (no inputs).
- Workflow-level `permissions: contents: read`, and `concurrency: {group: image-${{ github.event_name == 'pull_request' && github.ref || github.event.workflow_run.head_sha || github.sha }}, cancel-in-progress: ${{ github.event_name == 'pull_request' }}}`. Non-PR runs are grouped per sha, not in one `main` group: GitHub keeps only one pending run per group and cancels the older pending one even with `cancel-in-progress: false`, so two quick pushes to `main` would leave a merge sha without an image (plan-review F6).
- Every job carries the guard `github.event_name != 'workflow_run' || (github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push')`.
- Job `ops-check` (`timeout-minutes: 10`):
  - checkout of the resolved sha;
  - `shellcheck` (preinstalled on `ubuntu-latest`) on the explicit list `deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/install-ops.sh deploy/ops/install-ops.test.sh scripts/prod-common.sh scripts/prod-current-sha.sh`;
  - then the Phase 2 container command.
- Two build jobs with the same build-and-smoke steps, so that no job running PR code holds `packages: write` (plan-review F3; a PR's code and the third-party actions it runs never see a registry-write token):
  - Job `image` (`needs: ops-check`, `if:` additionally `github.event_name == 'pull_request'`, `timeout-minutes: 20`, no job-level `permissions`, so it inherits `contents: read`): build and smoke only.
  - Job `publish` (`needs: ops-check`, `if:` additionally `github.event_name != 'pull_request'`, `timeout-minutes: 20`, job-level `permissions: {contents: read, packages: write}`): the same build and smoke, then login and push.
- Shared steps of both jobs (duplicated in YAML, or a YAML anchor if actionlint accepts it):
  - resolve the sha: `pull_request` uses `github.event.pull_request.head.sha`, `workflow_run` uses `github.event.workflow_run.head_sha`, and `workflow_dispatch` uses `github.sha` and refuses unless `github.ref == 'refs/heads/main'`. The step validates `^[0-9a-f]{40}$`;
  - checkout of that sha, then `docker/setup-buildx-action`;
  - `docker/build-push-action` with `platforms: linux/amd64`, `load: true`, `push: false`, tag `ghcr.io/vince307/ai-digest:<sha>`, `cache-from: type=gha` and `cache-to: type=gha,mode=max`;
  - a smoke step running the Phase 3 smoke commands against that tag.
- Only in `publish`, after the smoke: `docker/login-action` (`registry: ghcr.io`, `username: ${{ github.actor }}`, `password: ${{ secrets.GITHUB_TOKEN }}`) and `docker push ghcr.io/vince307/ai-digest:<sha>`.
- No `latest` or other moving tag.
- All third-party actions are pinned by commit sha with a version comment.
- `.github/workflows/ci.yml` is not edited.

### Success Criteria:

#### Automated Verification:

- Image builds: `docker build --platform linux/amd64 -t ai-digest:local .` (sandbox disabled) exits 0
- Image smokes (sandbox disabled), each exiting 0:
  - `docker run --rm --entrypoint node ai-digest:local -e "new (require('better-sqlite3'))(':memory:').prepare('select 1 as x').get()"` (run from `/app`);
  - `docker run --rm --entrypoint yt-dlp ai-digest:local --version` prints `2026.10.26`;
  - `docker run --rm --entrypoint claude ai-digest:local --version` prints `2.1.319` first;
  - `docker run --rm --entrypoint cat ai-digest:local /etc/yt-dlp.conf` prints `--js-runtimes node`;
  - `docker run --rm -v "$PWD/sources.yaml:/srv/ai-digest/sources.yaml:ro" ai-digest:local fetch` exits 2 with the `YOUTUBE_API_KEY` message. The mounted tracked `sources.yaml` is required: `runFetch` calls `loadSources` before the key check, so an empty `/srv/ai-digest` exits 2 with an `ENOENT … sources.yaml` message instead (plan-review F1). The key check runs before `openDatabase`, so nothing is written;
  - `docker run --rm --entrypoint sh ai-digest:local -c 'test -z "$(find /app -path /app/node_modules -prune -o -name ".env*" -print)" && test ! -e /app/data && test ! -e /app/context && test ! -e /app/.git && test "$(id -u)" = 1000'` (no `.env*` file anywhere under `/app` outside `node_modules`);
  - `docker inspect ai-digest:local` env contains `DISABLE_UPDATES=1` and `AI_DIGEST_ROOT=/srv/ai-digest`, and no `ANTHROPIC_API_KEY`.
- Pins agree: the Dockerfile `PNPM_VERSION` equals the version in `package.json` `packageManager`; the Node major of the base tag equals `.nvmrc`; the `yt-dlp_linux` checksum equals the `SHA2-256SUMS` line of release `2026.10.26` (fetched with sandbox disabled)
- Workflow lint: `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest` (sandbox disabled) prints nothing for both workflows, and every `with:` key in `image.yml` exists in its action's `action.yml` at the pinned sha (`gh api repos/<o>/<r>/contents/action.yml?ref=<sha>`)
- Workflow invariants (grep):
  - `^name: Image$`;
  - the three triggers and the `workflow_run` guard on every job are present;
  - `packages: write` appears only under job `publish`, whose `if:` excludes `pull_request`; job `image` runs only on `pull_request` and has no `permissions:` key;
  - login and push appear only in job `publish`;
  - the concurrency group of non-PR runs is keyed by sha;
  - the sha regex check is present, and no `:latest` appears;
  - every `uses:` is pinned to a 40-hex sha;
  - `git diff main -- .github/workflows/ci.yml` is empty.
- Deliberate break:
  - (a) change one hex digit of the yt-dlp checksum, and `docker build` fails at that `ADD`;
  - (b) in a scratch build context (`git archive HEAD` of the branch plus this phase's files, extracted under the scratchpad, with a dummy `src/core/.env` holding `X=1`), drop `**/.env` from `.dockerignore`, build `ai-digest:break`, and the no-`.env*` smoke goes red. A root-level dummy `.env` would NOT prove anything: the Dockerfile copies only named paths (`package.json`, `tsconfig.json`, `src/core`), so a root `.env` never reaches `/app` whatever `.dockerignore` says (plan-review F2).

  Both are restored, `ai-digest:break` is removed, and the scratch copy is deleted. Meta-check recorded in the handoff: (a) proves the checksum is enforced, not decorative; (b) proves the smoke detects a leaked file inside a copied directory and that `.dockerignore` is what keeps it out, without ever putting the real `.env` in an image
- `git diff --stat main -- src` is empty, and the local gate is green in contract order (Vitest baseline + Phase 1 delta + 0)

#### Manual Verification:

- [reviewer] (CI at ship) On the PR head sha, workflow `Image` (triggered by `pull_request`, since the PR touches `deploy/**` and `Dockerfile`) concludes `success`, with jobs `ops-check` and `image` both `success` (`gh run list --workflow Image --commit <head sha> --json conclusion,databaseId`, then `gh run view <id> --json jobs`). No log line is asserted: `Image` has never run, so no earlier log exists to copy one from. This row proves only the PR path (lint, container test, build, smokes), not the push

**Implementation Note**: If Docker is denied, follow Critical Implementation Details "Docker in a phase agent".

---

## Phase 4: Runbook, profile, rule files, follow-ups and seam sweep

Driver: impl
Driver why: a Polish runbook, profile rows, rule-file lines and follow-ups are documentation glue with no testable unit; proof is grep agreement and the rule-file validator.
Full e2e in phase gate: no

### Overview

Everything the maintainer needs to install the access by hand after the merge, the run profile that describes it while keeping the slot empty, and a sweep of what earlier phases left behind.

### Changes Required:

#### 1. Runbook

**File**: `deploy/README.md` (Polish, tool names in English)

**Intent**: A first-time, root-side install the maintainer can follow top to bottom. Its last step fills the profile slot.

**Contract**: numbered sections:
1. **Co jest w katalogu.** Files of `deploy/ops/`, `scripts/prod-*.sh`, the namespaced names, and a note that the same VPS hosts CoiledSpring's `ops`/`cs-ops` and nothing here touches them.
2. **Klucz agenta na Macu.** `ssh-keygen -t ed25519 -N "" -f ~/.ssh/ai_digest_ops -C ai-digest-ops`. Never committed, never pasted.
3. **Instalacja na serwerze.** After the merge, copy `deploy/` of merged `main` over the tailnet to a root-owned `/root/ai-digest-deploy/`, run `bash /root/ai-digest-deploy/ops/install-ops.sh` as root, and read the `changed:`/`ok:` lines. Re-run it after every later change to `deploy/ops/` (CI never deploys it).
4. **`authorized_keys`.** One line in `~ad-ops/.ssh/authorized_keys`: `restrict,command="/usr/local/sbin/ad-ops",from="100.64.0.0/10,fd7a:115c:a1e0::/48" <pub>`. Not in `~ops`.
5. **`known_hosts` i `~/.ssh/config`.** Pin the host key (`ssh-keyscan` compared with `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` on the server). Add `Host ad-ops` with `HostName <tailnet name>`, `User ad-ops`, `IdentityFile ~/.ssh/ai_digest_ops`, `IdentitiesOnly yes`, `StrictHostKeyChecking yes`, and `UserKnownHostsFile` pointing at the pinned entry.
6. **Obraz z GHCR.**
   - The first `Image` run after the merge pushes `ghcr.io/vince307/ai-digest:<merge sha>`.
   - The package is private. Either create a **classic** PAT with only `read:packages` (fine-grained PATs do not work with GHCR) and a short expiry, or make the package public: the maintainer's choice. The PAT reads every private package of the account, CoiledSpring's included, so it is never stored on the server: the pull uses a throwaway Docker config, `DOCKER_CONFIG="$(mktemp -d)"`, `docker login ghcr.io -u vince307 --password-stdin` (the token is typed or piped, never in argv or shell history), `docker pull`, `docker logout ghcr.io`, then `rm -rf "$DOCKER_CONFIG"`. Never `docker login` into root's default `~/.docker/config.json`: CoiledSpring keeps no persistent registry credential on the server (its `deploy/README.md`), and a shared `ghcr.io` entry there would couple the two products (plan-review F4).
   - Then `docker pull` the sha and record `APP_TAG=<sha>` in `/opt/ai-digest/deploy.env` (root:root 644). F-02's `deploy.sh` will take over this file.
7. **Sekrety i katalog danych.**
   - `/opt/ai-digest/secrets.env` (root:root 600) holds `YOUTUBE_API_KEY` and `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`). Never `ANTHROPIC_API_KEY`, never `--bare`.
   - `/opt/ai-digest/root/` (owned `1000:1000`, the image's `node` user) holds `sources.yaml` and `data/`.
   - An example one-shot run: `docker run --rm --env-file /opt/ai-digest/secrets.env -v /opt/ai-digest/root:/srv/ai-digest ghcr.io/vince307/ai-digest:<sha> fetch`. This is informational only; scheduling is F-02.
8. **Dowód.**
   - `ssh ad-ops help`;
   - `ssh ad-ops status`, which prints `app_tag=<sha>` and `image_present=yes`;
   - `ssh ad-ops bash`, `ssh -tt ad-ops`, `scp x ad-ops:/tmp` and `ssh -L 1:localhost:1 ad-ops help` are all refused;
   - `ssh ad-ops probe-transcripts` exits 1 with the F-01 message;
   - `ssh cs-ops help` still works;
   - on the server, `journalctl -t ad-ops --since -10min` shows the calls.
9. **Claude Code i `PROD_CURRENT_SHA_CMD`.**
   - Allow `Bash(ssh ad-ops *)` and `Bash(scripts/prod-current-sha.sh)` in the maintainer's own `.claude/` settings, and add a sandbox exclusion for them (MagicDNS does not resolve inside the sandbox). Restart the Claude Code session, because the exclusion does not take effect in the session that added it.
   - Then set `PROD_CURRENT_SHA_CMD="scripts/prod-current-sha.sh"` in `context/foundation/autonomous-run.env` and the § 5 row, and prove it with `scripts/prod-current-sha.sh`, which prints the `APP_TAG`, and with `preflight.sh` on `main`. These go through a PR, like any profile edit.
10. **Utrzymanie i odwołanie.**
    - Revoke by removing the `authorized_keys` line. `userdel -r ad-ops` plus the three files removes everything.
    - A yt-dlp or Claude CLI update is a PR bumping `YTDLP_VERSION` (with its checksum) or `CLAUDE_CODE_VERSION`.
    - Actions minutes are metered for this private repo.

#### 2. Profile and env

**File**: `context/foundation/autonomous-run.md` (§ 5, § 8, § 10, frontmatter `updated`), `context/foundation/autonomous-run.env` (kept in step)

**Intent**: The run knows the access exists, how it may be used once the maintainer enables it, and that until then nothing calls it.

**Contract**:
- § 5:
  - a new row "Image workflow (informational)": `Image` (`.github/workflows/image.yml`); not `CI_WORKFLOW`, not in `CI_JOBS`; its failure is a NOTE in preflight;
  - the row `PROD_CURRENT_SHA_CMD` becomes "ready, not set: `scripts/prod-current-sha.sh`; the maintainer sets it as the last step of `deploy/README.md` § 9, after the live proof";
  - the "Deploy provider" and "Rollback" rows name F-02 unchanged;
  - "Limits that always hold" gains: server access only through `ssh ad-ops <allowlisted command>` and `scripts/prod-*.sh`, never `ssh root@`, `scp`, another host alias, or `docker` against the server or GHCR from the run.
- § 8 gains a trap: `ssh ad-ops` and `scripts/prod-*.sh` need the Bash sandbox disabled (MagicDNS does not resolve inside it), and a new sandbox exclusion needs a session restart. Docker commands (build, container test, shellcheck, actionlint) also need it.
- § 10: path roots gain `deploy`.
- `.env`:
  - `PROD_CURRENT_SHA_CMD=""` stays empty, with its comment extended: "set to scripts/prod-current-sha.sh by deploy/README.md § 9";
  - `RULE_PATH_ROOTS='\.claude|\.github|src|docs|context|tests|scripts|deploy'`;
  - `CI_WORKFLOW` and `CI_JOBS` unchanged.

#### 3. Rule file

**File**: `AGENTS.md`

**Intent**: Agents find the new parts and the commands that prove them.

**Contract**:
- "Project Structure" gains:
  - `Dockerfile` + `.dockerignore` + `docker/yt-dlp.conf` (engine image);
  - `deploy/` (runbook `deploy/README.md`, ops account `deploy/ops/`);
  - `scripts/` (`prod-current-sha.sh`);
  - `.github/workflows/image.yml` (workflow `Image`, not part of the gate).
- "Commands" gains:
  - the widened Vitest include in the test line;
  - the container test command;
  - the shellcheck command;
  - `docker build --platform linux/amd64 -t ai-digest:local .`.
- "Hard Rules" gains one line: the run reaches the server only through `ssh ad-ops`, and never edits CoiledSpring's `ops`/`cs-ops`.
- The managed Next.js block is left untouched.

#### 4. Follow-ups

**File**: `context/changes/vps-agent-ops/follow-ups/review-fixes.md` (new)

**Intent**: Carry what this change cannot finish to the moment it matters.

**Contract**: one entry each, with a `Trigger:` line:
- swap the global Claude CLI for the Agent SDK's bundled binary, or point `pathToClaudeCodeExecutable` at it (`Trigger: S-04`);
- replace the `probe-transcripts` body in `deploy/ops/ad-ops-root` with a fixed `docker run --rm` of `APP_TAG`'s image and validated video ids as argv, and confirm whether subtitle-only yt-dlp needs ffmpeg and whether `--js-runtimes node` works against YouTube (`Trigger: F-01`);
- `deploy.sh` takes ownership of `/opt/ai-digest/deploy.env` (`APP_TAG`, later `LAST_GOOD_TAG`), the `Image` build may move into or under F-02's deploy workflow, and image retention is decided (keep N versions in GHCR and on disk, as CoiledSpring's `KEEP_IMAGES`), together with how the server pulls without a persistent registry credential (`Trigger: F-02`);
- close `2026-11-07-first-video-fetch` "Confirm the server's `better-sqlite3` prebuild" once F-02 runs the engine only in the image; the image smoke from Phase 3 is the evidence (`Trigger: F-02`);
- roadmap `### F-01` lists no prerequisite although it needs this change (`Trigger: /10x-roadmap`).

#### 5. Seam sweep

**Intent**: No duplicated helper, stale comment or wrong name is left by Phases 1–3.

**Contract**:
- One sha/tag regex per side: `is_sha` in `prod-common.sh` and one check in `ad-ops-root`, with no third copy in the tests beyond fixtures.
- Header comments of every new script name the right file, user and runbook section (`deploy/README.md § N`).
- `grep -rnE 'cs-ops|coiled|CoiledSpring|/opt/coiled' deploy scripts Dockerfile .dockerignore docker .github AGENTS.md` hits only the intended mentions: the runbook's "untouched" notes, the container fixture and AGENTS.md's hard rule.
- `grep -rnE 'TODO|XXX|FIXME'` over the new files returns nothing.
- Profile text no longer says "none: no deployment exists yet" where § 5 now has rows to point at; the F-02 slots still say F-02.

### Success Criteria:

#### Automated Verification:

- Runbook content (grep on `deploy/README.md`):
  - `restrict,command="/usr/local/sbin/ad-ops",from="100.64.0.0/10,fd7a:115c:a1e0::/48"`;
  - `Host ad-ops`, `read:packages` and `CLAUDE_CODE_OAUTH_TOKEN`;
  - `DOCKER_CONFIG="$(mktemp -d)"`, `--password-stdin` and `docker logout ghcr.io` in § 6 (no persistent registry credential);
  - `ANTHROPIC_API_KEY` appears only in a "never" sentence;
  - `ssh cs-ops help`, `PROD_CURRENT_SHA_CMD` and `/opt/ai-digest/deploy.env`;
  - sections 1–10 in order.
- Profile and env agree:
  - `bash -c 'source context/foundation/autonomous-run.env && test -z "$PROD_CURRENT_SHA_CMD" && echo "$CI_WORKFLOW|$CI_JOBS|$RULE_PATH_ROOTS"'` prints `CI|gate|\.claude|\.github|src|docs|context|tests|scripts|deploy`;
  - § 5 has the `Image` row and the "ready, not set" `PROD_CURRENT_SHA_CMD` row;
  - § 5 Limits names `ssh ad-ops`;
  - § 8 has the `ssh ad-ops` trap;
  - § 10 lists `deploy`.
- `bash .claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` passes, now checking `AGENTS.md`'s `deploy/…` references
- Deliberate break:
  - move `deploy/README.md` aside, and `validate-rule-files.sh` FAILs on the `AGENTS.md` reference;
  - in a scratch copy of the env, set `PROD_CURRENT_SHA_CMD="x"`, and the agreement check above fails.

  Both are restored. Meta-check recorded in the handoff: the first proves `deploy` is now a recognised root (before this phase the same move would pass vacuously); the second proves the check reads the value, not the key's presence
- Follow-ups file has 5 entries, each with a `Trigger:` line; the seam-sweep greps return only the intended hits
- `git diff --stat main -- src` is empty, `.claude/` is untouched (it is gitignored, so not editing it is the check), and the local gate is green in contract order (Vitest baseline + Phase 1 delta + 0)

#### Manual Verification:

- [reviewer] Runbook `deploy/README.md` is complete and in order for a first-time root install, matches the names in Critical Implementation Details, and never asks to print or commit a secret
- [human] (post-merge) The first `Image` run after the merge, triggered by `workflow_run` on `main`, concludes `success` and `ghcr.io/vince307/ai-digest:<merge sha>` exists (`gh api /user/packages/container/ai-digest/versions`)
- [human] Generate the agent key `~/.ssh/ai_digest_ops` on the Mac (runbook § 2)
- [human] Copy `deploy/` of merged `main` to `/root/ai-digest-deploy/` and run `install-ops.sh` as root; read its `changed:`/`ok:` lines (runbook § 3)
- [human] Add the `restrict,command=…,from=<tailnet>` line to `~ad-ops/.ssh/authorized_keys` (runbook § 4)
- [human] Pin the host key in `known_hosts` and add `Host ad-ops` to `~/.ssh/config` (runbook § 5)
- [human] GHCR pull credential (classic `read:packages` PAT used once through a throwaway `DOCKER_CONFIG`, or make the package public — the maintainer's call, also on GHCR storage cost), pull the merge sha, and record `APP_TAG` in `/opt/ai-digest/deploy.env` (runbook § 6)
- [human] Create `/opt/ai-digest/secrets.env` (600, `YOUTUBE_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`, never `ANTHROPIC_API_KEY`) and `/opt/ai-digest/root/` owned 1000:1000 (runbook § 7)
- [human] Live proof: help, status `app_tag=<sha>`, refusals (bash, `-tt`, scp, `-L`), `probe-transcripts` exit 1, `ssh cs-ops help` still works, `journalctl -t ad-ops` (runbook § 8)
- [human] Allow `ssh ad-ops` and `scripts/prod-current-sha.sh` in Claude Code permissions with a sandbox exclusion, then restart the session (runbook § 9)
- [human] Set `PROD_CURRENT_SHA_CMD="scripts/prod-current-sha.sh"` in profile § 5 and `autonomous-run.env` through a PR, and prove it with `preflight.sh` on `main` (runbook § 9)

---

## Testing Strategy

### Unit Tests:

- `deploy/ops/ad-ops.test.ts`: shim allowlist, rejections, word cap, sudo argv; root-script commands, every `status` tag case, `probe-transcripts`, unknown command and extra args, the non-root refusal.
- `scripts/prod-current-sha.test.ts`: every exit code of the current-sha contract with a stub ssh.

### Integration Tests:

- `deploy/ops/install-ops.test.sh` in Ubuntu 24.04: the real installer, sshd, sudo and the CoiledSpring fixture. It runs locally in Phase 2 and in job `ops-check` of workflow `Image` on PRs and on `main`.
- Image build and run smokes: locally in Phase 3, and in jobs `image` (PRs) and `publish` (`main`, before the push) of workflow `Image`.

### Manual Testing Steps:

1. Ship step: the `[reviewer] (CI at ship)` row of Phase 3, from `gh run view` of workflow `Image` on the PR head.
2. The maintainer, after merge: the `[human]` rows of Phase 4, in runbook order.

## Performance Considerations

- Actions minutes are metered for this private repo (research § 3; CoiledSpring ran out on 2026-10-09).
- `Image` runs on PRs only when the listed paths change, and once per green push to `main`. The gha cache keeps rebuilds short.
- The image carries `next`/`react` through `pnpm install --prod`. This is accepted, because GHCR storage is currently free.

## Migration Notes

None: no schema or data change (profile § 4). On the server, the access is additive and is revoked by removing one `authorized_keys` line.

## Known risks

- **`ADD --checksum` with a build-arg URL.** Some frontends reject variables there. The Dockerfile contract allows a literal URL with a comment, and the Phase 3 deliberate break proves the checksum holds either way.
- **pnpm 12 through npm.** If `npm i -g pnpm@12.18.0` misbehaves in the slim image, the fallback is `ghcr.io/pnpm/pnpm:12` as the deps stage (research § 1). That is a plan deviation recorded in the handoff.
- **Claude CLI postinstall** downloads the native binary for linux-x64 at build time. A network failure in `Image` is a NOTE, not red main.
- **Match block isolation** is UNVERIFIED until the Phase 2 container test runs. If `ops`'s or `root`'s effective config changes, the drop-in name or placement changes before commit.
- **The PR trigger of `Image`** runs the container test on every PR touching `deploy/` or `scripts/`. F-02 will touch both, which costs minutes, accepted. Its `paths` also include `src/core/**`, so nearly every engine slice PR (S-02…S-05) pays one container test plus one image build (plan-review F8). Accepted for this change; if minutes run short, drop `src/core/**` from the PR `paths` first (the `main` push still builds every sha).
- **GHCR storage and retention vs the PRD's "no recurring costs"** (plan-review F8). Every green push to `main` adds one private image version and nothing deletes old ones. GitHub currently does not bill Container registry storage, but that is a vendor policy, not a guarantee. The maintainer's choice in runbook § 6 (private + PAT, or public) is the `[human]` row 4.13; retention (keep N versions) is carried in the `Trigger: F-02` follow-up on `deploy.env`.
- **Plan-review security pass, no bypass found** (recorded so the reviewer does not redo it): the shim's character class excludes every shell metacharacter, quote, glob, tab and newline, and `set -f` stops globbing during word splitting; bash ignores an inherited `IFS`; sshd forwards only `AcceptEnv` names (`LANG`, `LC_*`) and `LC_ALL=C` neutralises them; `PermitUserEnvironment` stays default `no`; sudo `env_reset` strips `AD_OPS_*` (proved in Phase 2); arguments starting with `-` reach `ad-ops-root` only after the command path, so sudo does not parse them; the sudoers file name has no `.` (sudo would skip it); `ad-ops` is outside group `docker`; the shim and root script are root:root 755 in `/usr/local/sbin` and the installer runs from a root-owned copy, never from a CI-synced path; `deploy.env` is read through `sed` and every printed value is validated, so a planted symlink can only yield `invalid`.

## Autonomous decisions

No decision here goes against the PRD's literal text. Plan § 6 (`yt-dlp` via pip, `claude login`) and plan § 7 step 7 (`cd /opt/ai-digest && pnpm run digest`) come from `ai-digest-2-PLAN.md`, not the PRD. They are superseded by the change source and shape-notes `## Forward: tech-stack` (research § 6). So no `[human]` row is needed for a PRD deviation.

- **Image build placement.**
  - Chosen: a separate workflow `Image`.
  - Rejected: a job in `CI`.
  - Why: preflight reads only `CI`, and a registry failure must not turn main red (research § 3).
  - Would change it: `preflight.sh` reading only `CI_JOBS`, or the maintainer wanting image failures to stop runs.
- **`Image` also runs on PRs** (paths-filtered: lint, container test, build, smokes, no push).
  - Rejected: `workflow_run` and dispatch only.
  - Why: it gives this very PR a real Linux proof of the Dockerfile and the installer (CoiledSpring lesson: the ops container test belongs in CI, not optional), and still keeps `CI` untouched.
  - Would change it: minutes running short (drop the PR trigger), or the maintainer preferring a local-only proof.
- **Shellcheck and the container test live in `Image` job `ops-check`.**
  - Rejected: a step in `gate`, which would diverge from profile § 2 (`ci.yml`'s header says it mirrors the env), and local-only, which is optional and gets forgotten.
  - Why: a CI home that does not change the gate commands.
  - Would change it: profile § 2 gaining a shellcheck gate.
- **Gate scope.**
  - Chosen: widen Vitest `include` to `deploy/**` and `scripts/**`, so the spawn tests join `gate` (local and CI).
  - Rejected: tests under `src/core/` (the wrong owner for shell scripts) and a separate config.
  - Would change it: the spawn tests proving flaky in CI. Then move them to `ops-check`.
- **Action pinning.**
  - Chosen: commit sha with a version comment in `image.yml`.
  - Rejected: major tags (as in `ci.yml`).
  - Why: `publish` holds a `packages: write` token (research Open Question 1).
  - Would change it: the maintainer standardising on tags.
- **`probe-transcripts` before F-01.**
  - Chosen: exit 1 with a message naming F-01, and exit 2 for any argument.
  - Rejected: exit 2 for the bare call.
  - Why: the command is valid but not yet implemented; 2 is "bad usage" (research Open Question 2).
  - Would change it: F-01 defining another convention.
- **App dir and files.**
  - Chosen: the installer creates only `/opt/ai-digest` (root 755). `APP_TAG` lives in `/opt/ai-digest/deploy.env`, secrets in `/opt/ai-digest/secrets.env`, and engine data in `/opt/ai-digest/root/` mounted at `/srv/ai-digest`.
  - Rejected: `APP_TAG` in `/opt/ai-digest/.env`. The engine's root `.env` is loaded by `process.loadEnvFile`, so mixing deploy state and engine secrets in one file would invite sourcing it, and would mount secrets into the container.
  - Why: nothing else creates the dir before F-02, and three files with one owner each keep the root script reading only a non-secret file (research Open Question 3).
  - Would change it: F-02 choosing another layout. The follow-up carries it.
- **`USER node` (uid 1000).**
  - Chosen: run as `node`, with the runbook chowning `/opt/ai-digest/root` to 1000:1000.
  - Rejected: running as root in the container.
  - Would change it: F-02 needing another uid.
- **`MAX_WORDS=6` in the shim.**
  - Why: a command plus five video ids for F-01's probe. The root script still validates each command's own argument count.
  - Would change it: F-01 needing more ids per call.
- **`PROD_CURRENT_SHA_CMD` stays empty** in this PR; runbook § 9 sets it last.
  - Why: set now, it would FAIL every preflight until the post-merge install, blocking F-01 (research § 5).
  - Would change it: the maintainer finishing the install before the merge.
- **`deploy` added to the rule-file path roots** (profile § 10 and `RULE_PATH_ROOTS`).
  - Why: otherwise `AGENTS.md`'s new `deploy/…` references go unchecked.
  - Would change it: the maintainer wanting § 10 changed only by `--setup`.
- **Phase shape.**
  - Chosen: 4 coarse phases, as research proposed: Phase 1 `tdd`, the rest `impl`.
  - Rejected: splitting the image from its workflow (they share the smoke list), and merging Phases 1 and 2 (different drivers and proofs).
  - Would change it: one phase proving too large for a fresh agent.
- **Profile edits by hand, not by `--setup`.** The source names § 5 and § 8 explicitly, and ci-gate set the precedent (`change.md` "Profile edits").
- **No roadmap edit.** No item has Change ID `vps-agent-ops` (checked). The F-01 prerequisite gap becomes a follow-up.

## References

- Research: `context/changes/vps-agent-ops/research.md`
- Change identity and corrections: `context/changes/vps-agent-ops/change.md`
- Run contract: `context/runs/2026-11-08-vps-agent-ops/agent-contract.md`
- Profile: `context/foundation/autonomous-run.md` § 2, § 5, § 8, § 10; `context/foundation/autonomous-run.env`
- Format examples: `context/archive/2026-11-07-add-source-command/plan.md`, `context/archive/2026-11-07-ci-gate/plan.md`
- CoiledSpring (read-only):
  - `deploy/ops/cs-ops`, `deploy/ops/cs-ops-root` (`read_tag`, `run`, `audit`);
  - `deploy/ops/install-ops.sh` (`install_file`, `ensure_dir`), `deploy/ops/bootstrap-ops.test.sh`;
  - `scripts/prod-common.sh`, `scripts/prod-current-sha.sh`, `scripts/cs-ops.test.mjs`;
  - `Dockerfile`, `.dockerignore`, `.github/workflows/deploy.yml` job `build`, `deploy/README.md` § 8, § 12;
  - `context/archive/2026-10-09-vps-agent-ops/plan.md`.
- Engine: `src/core/cli.ts` `main`, `src/core/paths.ts` `resolveRoot`, `src/core/run-fetch.ts` `runFetch`, `src/core/db/open.ts` `defaultMigrationsDir`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Ops scripts (shim, allowlist, current-sha) test-first

#### Automated

- [x] 1.1 Vitest `include` widened to `src/core`, `deploy`, `scripts`; `vitest list` names both new test files — 0287db7
- [x] 1.2 Shim tests pass: allowlist, every rejection, word cap, sudo argv — 0287db7
- [x] 1.3 Root-script tests pass: `help`, `status` tag cases with `image_present`, `probe-transcripts` 1/2, unknown command, extra args, non-root 1 — 0287db7
- [x] 1.4 Current-sha tests pass: 0 + sha, 4 on rc 255, 1 on `none`/`invalid`/non-hex/rc 1 — 0287db7
- [x] 1.5 `bash -n` and shellcheck (Docker) clean on the four scripts — 0287db7
- [x] 1.6 Deliberate break: widened regex reds the `;` test, exit-4-on-any-rc reds the rc 1 test, restored, meta-check recorded — 0287db7
- [x] 1.7 `src` diff against `main` empty — 0287db7
- [x] 1.8 Local gate green in contract order, Vitest baseline + delta — 0287db7

#### Manual

- [x] 1.9 [reviewer] Escalation review of `ad-ops-root`: fixed programs, validated args, nothing sourced, hooks not settable by `ad-ops` — impl-review (real sshd in container)

### Phase 2: Root-side install script and its Ubuntu container test

#### Automated

- [x] 2.1 `bash -n` and shellcheck clean on `install-ops.sh` and `install-ops.test.sh` — 3c6a2a0
- [x] 2.2 Container test ends `ALL PASSED`: modes, visudo, `sshd -T` per user, one sudo rule, `env_reset`, forced command, CoiledSpring fixture identical, second run no changes — 3c6a2a0
- [x] 2.3 Deliberate break: missing `ForceCommand` and `Match User ad-ops,ops` each fail the test (installer self-check and, with it bypassed, the test's own check), restored, meta-check recorded — 3c6a2a0
- [x] 2.4 `src` diff empty; local gate green in contract order, Vitest baseline + Phase 1 delta — 3c6a2a0

### Phase 3: Engine image and workflow `Image`

#### Automated

- [x] 3.1 `docker build --platform linux/amd64 -t ai-digest:local .` exits 0 — 36fe25b
- [x] 3.2 Image smokes pass: better-sqlite3, yt-dlp version, claude version, yt-dlp.conf, `fetch` exit 2, no `.env`/`data`/`context`/`.git`, uid 1000, env — 36fe25b
- [x] 3.3 Pins agree: pnpm vs `packageManager`, Node vs `.nvmrc`, yt-dlp checksum vs `SHA2-256SUMS` — 36fe25b
- [x] 3.4 actionlint clean on both workflows; `with:` keys exist at the pinned shas — 36fe25b
- [x] 3.5 Workflow invariants: name, triggers, guard, `packages: write` only in `publish` (never on PR), push only in `publish`, per-sha concurrency, sha check, no `latest`, sha-pinned `uses:`, `ci.yml` unchanged — 36fe25b
- [x] 3.6 Deliberate break: bad checksum fails the build, dropped `.env` ignore reds the smoke in a scratch context, restored, meta-check recorded — 36fe25b
- [x] 3.7 `src` diff empty; local gate green in contract order, Vitest baseline + Phase 1 delta — 36fe25b

#### Manual

- [x] 3.8 [reviewer] (CI at ship) Workflow `Image` on the PR head: `ops-check` and `image` both `success` — CI run 42463700060

### Phase 4: Runbook, profile, rule files, follow-ups and seam sweep

#### Automated

- [x] 4.1 Runbook greps: `authorized_keys` line, `Host ad-ops`, `read:packages`, throwaway `DOCKER_CONFIG` + `--password-stdin` + logout, `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_API_KEY` only as "never", `ssh cs-ops help`, `PROD_CURRENT_SHA_CMD`, `deploy.env`, sections 1–10 — ae7114b
- [x] 4.2 Profile and env agree: slot empty, `CI|gate|…|deploy`, `Image` row, ready-not-set row, Limits, § 8 trap, § 10 root — ae7114b
- [x] 4.3 `validate-rule-files.sh` passes — ae7114b
- [x] 4.4 Deliberate break: moved runbook fails the validator, set slot fails the agreement check, restored, meta-check recorded — ae7114b
- [x] 4.5 Follow-ups file has 5 entries with `Trigger:` lines; seam-sweep greps return only intended hits — ae7114b
- [x] 4.6 `src` diff empty, `.claude/` untouched; local gate green in contract order — ae7114b

#### Manual

- [x] 4.7 [reviewer] Runbook complete, in order, names match, no secret printed or committed — 772f3be
- [x] 4.8 [human] (post-merge) First `Image` run on `main` succeeds and `ghcr.io/vince307/ai-digest:<merge sha>` exists — zrobione (deploy/README.md § 8: dowód przeszedł 2026-11-08 na obrazie 9379ef3; profil § 5 PROD_CURRENT_SHA_CMD ustawione 2026-11-08 po tym dowodzie, PR #10; wykluczenie sandboxa w profilu § 8; ssh ad-ops status działa 2026-11-11), zamknięte 2026-11-11
- [x] 4.9 [human] Generate agent key `~/.ssh/ai_digest_ops` on the Mac — zrobione (deploy/README.md § 8: dowód przeszedł 2026-11-08 na obrazie 9379ef3; profil § 5 PROD_CURRENT_SHA_CMD ustawione 2026-11-08 po tym dowodzie, PR #10; wykluczenie sandboxa w profilu § 8; ssh ad-ops status działa 2026-11-11), zamknięte 2026-11-11
- [x] 4.10 [human] Copy `deploy/` of merged `main` and run `install-ops.sh` as root — zrobione (deploy/README.md § 8: dowód przeszedł 2026-11-08 na obrazie 9379ef3; profil § 5 PROD_CURRENT_SHA_CMD ustawione 2026-11-08 po tym dowodzie, PR #10; wykluczenie sandboxa w profilu § 8; ssh ad-ops status działa 2026-11-11), zamknięte 2026-11-11
- [x] 4.11 [human] Add the `restrict,command=…,from=<tailnet>` line to `~ad-ops/.ssh/authorized_keys` — zrobione (deploy/README.md § 8: dowód przeszedł 2026-11-08 na obrazie 9379ef3; profil § 5 PROD_CURRENT_SHA_CMD ustawione 2026-11-08 po tym dowodzie, PR #10; wykluczenie sandboxa w profilu § 8; ssh ad-ops status działa 2026-11-11), zamknięte 2026-11-11
- [x] 4.12 [human] Pin `known_hosts` and add `Host ad-ops` to `~/.ssh/config` — zrobione (deploy/README.md § 8: dowód przeszedł 2026-11-08 na obrazie 9379ef3; profil § 5 PROD_CURRENT_SHA_CMD ustawione 2026-11-08 po tym dowodzie, PR #10; wykluczenie sandboxa w profilu § 8; ssh ad-ops status działa 2026-11-11), zamknięte 2026-11-11
- [x] 4.13 [human] GHCR pull credential, pull the merge sha, record `APP_TAG` in `/opt/ai-digest/deploy.env` — zrobione (deploy/README.md § 8: dowód przeszedł 2026-11-08 na obrazie 9379ef3; profil § 5 PROD_CURRENT_SHA_CMD ustawione 2026-11-08 po tym dowodzie, PR #10; wykluczenie sandboxa w profilu § 8; ssh ad-ops status działa 2026-11-11), zamknięte 2026-11-11
- [x] 4.14 [human] Create `secrets.env` (600) and `/opt/ai-digest/root/` owned 1000:1000 — zrobione 2026-11-11: `secrets.env` root:root 600 (stat), `/opt/ai-digest/root/` 1000:1000 (uid 1000 = deploy) z `sources.yaml`; wcześniej brakowało katalogu i pierwszy `build-digest` padł na EACCES; po naprawie build-digest i send exit 0, zamknięte 2026-11-11
- [x] 4.15 [human] Live proof: help, status, refusals, `probe-transcripts` 1, `ssh cs-ops help`, `journalctl -t ad-ops` — zrobione (deploy/README.md § 8: dowód przeszedł 2026-11-08 na obrazie 9379ef3; profil § 5 PROD_CURRENT_SHA_CMD ustawione 2026-11-08 po tym dowodzie, PR #10; wykluczenie sandboxa w profilu § 8; ssh ad-ops status działa 2026-11-11), zamknięte 2026-11-11
- [x] 4.16 [human] Allow `ssh ad-ops` and `scripts/prod-current-sha.sh` with a sandbox exclusion, restart the session — zrobione (deploy/README.md § 8: dowód przeszedł 2026-11-08 na obrazie 9379ef3; profil § 5 PROD_CURRENT_SHA_CMD ustawione 2026-11-08 po tym dowodzie, PR #10; wykluczenie sandboxa w profilu § 8; ssh ad-ops status działa 2026-11-11), zamknięte 2026-11-11
- [x] 4.17 [human] Set `PROD_CURRENT_SHA_CMD` through a PR and prove it with `preflight.sh` on `main` — zrobione (deploy/README.md § 8: dowód przeszedł 2026-11-08 na obrazie 9379ef3; profil § 5 PROD_CURRENT_SHA_CMD ustawione 2026-11-08 po tym dowodzie, PR #10; wykluczenie sandboxa w profilu § 8; ssh ad-ops status działa 2026-11-11), zamknięte 2026-11-11
