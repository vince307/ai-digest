---
date: 2026-11-08T08:47:58+01:00
researcher: Claude (autonomous run 2026-11-08-vps-agent-ops, research step)
git_commit: 3ae1e85a8abe492324dc58c7d44a8a202d9926bb
branch: feat/vps-agent-ops
repository: ai-digest
topic: "vps-agent-ops: engine image (Node 22, pnpm 12, yt-dlp, Claude CLI), GHCR build job vs workflow CI, forced-command account ad-ops, local-only proofs, PROD_CURRENT_SHA_CMD timing, phase shape"
tags: [research, docker, ghcr, github-actions, ops, ssh, yt-dlp, claude-cli, autonomous-run]
status: complete
last_updated: 2026-11-08
last_updated_by: Claude (autonomous run, research step)
---

# Research: vps-agent-ops

**Date**: 2026-11-08T08:47:58+01:00
**Researcher**: Claude (autonomous run 2026-11-08-vps-agent-ops, research step)
**Git Commit**: 3ae1e85a8abe492324dc58c7d44a8a202d9926bb
**Branch**: feat/vps-agent-ops
**Repository**: ai-digest

## Research Question

Derived from `change.md` (corrections 1–15, "What the run can prove locally only") and `handoff.md` § 5, since the run has no human to ask:

1. How to install yt-dlp and the Claude CLI in a Node 22 image, with pinned versions from official sources, and how pnpm 12 gets into that image.
2. Whether `better-sqlite3` loads on `linux/amd64` in that image.
3. How to push to GHCR from GitHub Actions in a private repo, and how the image job relates to workflow `CI` and its job `gate` (profile § 5 `CI_WORKFLOW`, `CI_JOBS`).
4. How `status`, `probe-transcripts` and the install script can be proven without a server.
5. When `PROD_CURRENT_SHA_CMD` can be filled without failing preflight.
6. What phase shape the plan should use.

Scope limits: no migration (profile § 4, `change.md` "Migration"), no UI (profile § 6), no server contact (contract "Run-specific notes").

## Summary

- **Image.** Use `node:22.22.3-bookworm-slim` (= `.nvmrc` 22 and the local Node v22.22.3, the same tag CoiledSpring's `Dockerfile` pins). Install pnpm 12.18.0 with `npm i -g pnpm@12.18.0` rather than corepack, then `pnpm install --prod --frozen-lockfile`. For yt-dlp, add the standalone `yt-dlp_linux` binary of release `2026.10.26` through `ADD --checksum=sha256:…` (it needs no Python, so PEP 668 does not matter) plus a config file with `--js-runtimes node`, because YouTube now needs a JS runtime and Node ≥ 22 qualifies. For Claude, install `@anthropic-ai/claude-code@2.1.319` globally with npm and set `DISABLE_UPDATES=1`; replacing it with the Agent SDK's bundled CLI is a follow-up for S-04. Set `ENV AI_DIGEST_ROOT=<mount dir>` (`resolveRoot` in `src/core/paths.ts`). The entry point is `tsx src/core/cli.ts`.
- **better-sqlite3 13.0.3** has no install script and ships `prebuilds/linux-x64.node` inside the npm package (N-API, so independent of the Node ABI). That binary needs at most `GLIBC_2.34`. Bookworm's glibc 2.36 should satisfy it (not checked inside the image); the `docker build` smoke `require('better-sqlite3')` turns this into evidence. No toolchain and no `allowBuilds` entry are needed.
- **GHCR.** Job-level `permissions: packages: write` (with `contents: read`), `docker/login-action` with `GITHUB_TOKEN`, `linux/amd64`, label `org.opencontainers.image.source`, tag the full sha. A private repo's package starts private. The server pulls with a **classic** PAT holding `read:packages`, because GHCR does not support fine-grained PATs. GitHub docs say Container registry storage and bandwidth are currently free. Actions minutes are metered for this private repo.
- **Placement. Recommended: a separate workflow (`Image`, `.github/workflows/image.yml`), not a job inside `CI`.** `preflight.sh` reads the conclusion of the last `CI` run on `main`. A failed image job inside `CI` would make main red and stop the next run from starting, which is why `CI_JOBS` stays `gate`. A separate workflow touches neither check.
- **Local proofs.** Vitest tests spawn the shim and root script with a dry-run switch, a fake app dir and stub `sudo`/`logger`/`docker`/`ssh` (CoiledSpring `scripts/cs-ops.test.mjs`, `prod-scripts.test.mjs`). An Ubuntu 24.04 container test proves the install script with real `useradd`/`visudo`/`sshd -t`/`sudo -l`, including that a pre-existing `ops` user and drop-in stay untouched. Add a local `docker build` and run of the image, and shellcheck/actionlint through Docker.
- **`PROD_CURRENT_SHA_CMD`. Leave the env slot empty in this PR.** `preflight.sh` FAILs on any non-sha output, and the ship step BLOCKs before the merge. The install can only start from merged `main`, so filling the slot in the PR would block every run until the maintainer finishes the runbook. The runbook's last step fills it, once `ssh ad-ops status` prints `app_tag=<40-hex>`.
- **Phases.** Four coarse phases: ops scripts with tests; install script with a container test; image plus the `Image` workflow; then runbook, profile and follow-ups. None of them touches rendered UI or routes.

## Detailed Findings

### 1. Engine image

**What the engine needs at run time (observed in the repo):**
- `package.json` `scripts.fetch` is `tsx src/core/cli.ts fetch`, and `tsx` is in `dependencies`, so `--prod` keeps it.
- `src/core/cli.ts` `main` knows `fetch | add-source` and returns 2 on anything else.
- `runFetch` in `src/core/run-fetch.ts` returns 2 when `YOUTUBE_API_KEY` is missing. That gives the "CLI exits 2 without a key" smoke from `change.md`.
- `resolveRoot` in `src/core/paths.ts` defaults to two levels above `src/core/`. That is the image's app dir, so mounting data there would shadow the code. The image should set `ENV AI_DIGEST_ROOT=<dir>` and mount `.env`/`sources.yaml`/`data/` there.
- `defaultMigrationsDir` in `src/core/db/open.ts` reads `./migrations/` relative to the module, so the `.sql` files must be copied with `src/core/`.
- `tsconfig.json` `paths` `@/*` is not used by `src/core` (grep for `from "@/` under `src/core`: none). Copying `tsconfig.json` is still harmless for tsx.

**Weight of the production dependencies:** `dependencies` also hold `next`, `react`, `react-dom` (`package.json`), so `pnpm install --prod` installs them although the engine never imports them. Splitting them out is not in this change's scope, so this is an accepted cost; record it as a note. GHCR storage is free (§ 3), so the only cost is size.

**Base image:**
- `node:22.22.3-bookworm-slim`.
- Same tag as CoiledSpring `Dockerfile` stage `base`, which carries the comment "Node version must match .nvmrc".
- Here `.nvmrc` = `22` and local `node --version` = v22.22.3 (observed).
- CoiledSpring pins the tag, not a digest.

**pnpm 12:**
- pnpm 12.18.0 is real: npm `latest`, published 2026-11-05, a Rust rewrite shipped as a native binary (https://pnpm.io/blog/releases/12.0, https://pnpm.io/installation).
- Node 22 ships corepack (local `corepack --version` = 0.34.6 with Node v22.22.3, observed). Under corepack, pnpm 12 runs through a `bin/pnpm.mjs` shim that downloads the native binary on first run (pnpm/pnpm#13922). A related corepack-side fix is still open (nodejs/corepack#887). That adds a network fetch and a moving part at build time.
- `npm i -g pnpm@12.18.0` is confirmed to work, because npm runs the install script that places the binary (pnpm/pnpm#14346).
- pnpm's Docker page also offers `ghcr.io/pnpm/pnpm:12` (https://pnpm.io/docker).
- **Recommended: `npm i -g pnpm@12.18.0` in the deps stage**, the version taken from `packageManager`. A plan check can compare that `ARG` with `package.json`.
- pnpm 12 breaking changes relevant here (https://pnpm.io/blog/whats-different-in-pnpm-12):
  - an unknown `pnpm-workspace.yaml` key is an error when `packageManager` pins a satisfied version (this repo pins one; `allowBuilds` is a valid key, https://pnpm.io/settings/build);
  - `--prod false`-style boolean values are rejected (use bare `--prod`).
- `pnpm install --prod --frozen-lockfile` is unchanged.
- `strictDepBuilds` defaults to true. Any new dependency with a build script must be listed in `allowBuilds`, or the install fails with `ERR_PNPM_IGNORED_BUILDS` (seen before: `context/archive/2026-11-07-first-video-fetch/research.md`, "pnpm trap").

**yt-dlp** (https://github.com/yt-dlp/yt-dlp/releases/latest, README, wiki "EJS"):
- Latest stable release: `2026.10.26`. Each release publishes `SHA2-256SUMS` and `SHA2-512SUMS` with GPG `.sig`. yt-dlp itself now needs Python 3.11+.
- Asset `yt-dlp_linux` is a standalone PyInstaller x86_64 build that needs glibc 2.17+ and no Python. The zipimport `yt-dlp` asset needs Python; bookworm's 3.11 would do. pip needs a venv under PEP 668 (this is an inference, not a yt-dlp doc quote).
- **Recommended: `yt-dlp_linux`.** Use a Dockerfile `ARG YTDLP_VERSION=2026.10.26` and `ADD --checksum=sha256:<from SHA2-256SUMS> https://github.com/yt-dlp/yt-dlp/releases/download/<v>/yt-dlp_linux /usr/local/bin/yt-dlp`, then `chmod 0755`.
  - `ADD --checksum` needs no curl or ca-certificates in the slim image.
  - It needs BuildKit (default in buildx and Docker Desktop) and a Dockerfile frontend that supports `--checksum`.
  - The plan copies the sha256 value from the release's `SHA2-256SUMS` at implementation time.
- **A JS runtime is now required for YouTube (EJS).** Deno is enabled by default. Node ≥ 22.0.0 is supported through `--js-runtimes node`, and the wiki recommends putting that in a config file. The official binaries bundle `yt-dlp-ejs`.
  - So write `/etc/yt-dlp.conf` (system config location) containing `--js-runtimes node`.
  - The image smoke `yt-dlp --version` does not exercise the JS path. Only F-01's probe on the server will.
- ffmpeg: documented as needed for merging and post-processing. Plan § 2 `transcript.ts` needs only `--write-auto-sub --skip-download`, so the image does not need ffmpeg. That this mode runs without ffmpeg is UNCONFIRMED; F-01 confirms it.
- Plan § 6 "installed on the VPS via pip; keep it updated monthly" is superseded by the image approach in the change source. The monthly update becomes bumping `YTDLP_VERSION` + checksum in a PR, which a push to `main` then builds.

**Claude CLI** (https://code.claude.com/docs/en/setup, …/agent-sdk/typescript, …/authentication):
- npm `@anthropic-ai/claude-code` is still published and documented. It needs Node 22+ and installs the same native binary through per-platform optional dependencies plus a postinstall.
- The native installer is recommended in general, pinned as `curl -fsSL https://claude.ai/install.sh | bash -s <version>`.
- Dist-tags at research time: `latest` 2.1.319, `stable` 2.1.311. The local `claude --version` prints `2.1.319 (Claude Code)` (observed).
- Native installs auto-update. `DISABLE_UPDATES` blocks every update path; `DISABLE_AUTOUPDATER=1` stops only the background check.
- `@anthropic-ai/claude-agent-sdk` (0.3.319, which tracks CLI 2.1.319) bundles the native CLI as optional deps `…-linux-x64` (glibc) and `…-linux-x64-musl`; "Most installs need no separate Claude Code install". The linux-x64 package is about 340 MB unpacked.
- **Recommended: `npm i -g @anthropic-ai/claude-code@2.1.319` + `ENV DISABLE_UPDATES=1`**, set via `ARG CLAUDE_CODE_VERSION`. npm is already in the base image, the version is exact, and there is no `curl | bash`.
- Rejected: adding the Agent SDK now. It would be a dependency with no consumer until S-04 (lockfile churn, a 340 MB local install for a package nothing imports).
- Follow-up `Trigger: S-04`: when the SDK lands, drop the global CLI and rely on the bundled binary, removing the musl variant as CoiledSpring's `prod-deps` stage does. Alternatively keep the global CLI and point `pathToClaudeCodeExecutable` at it.
- The npm postinstall runs under `npm i -g`, not pnpm, so `allowBuilds` does not apply.
- Auth stays out of the image:
  - `claude setup-token` gives a one-year token for `CLAUDE_CODE_OAUTH_TOKEN`;
  - `ANTHROPIC_API_KEY` takes precedence and must stay unset;
  - `--bare` does not read the token (`AGENTS.md` Hard Rules; shape-notes `## Forward: tech-stack`).
- The image smoke proves only `claude --version`, which needs no token.

**`.dockerignore`:**
- Mirror CoiledSpring `.dockerignore`: `node_modules`, `.git`, `.github`, `.claude`, `.env`, `.env.*`, `context`, `deploy`, `Dockerfile`, `.dockerignore`, `*.log`, `.DS_Store`.
- Add this repo's `data/`, `digest/`, `logs/`, `.next/`, `.pnpm-store/`, `designs/` (profile § 7, `.gitignore`).
- The smoke asserts that the image contains no `.env` and no `data/`.

### 2. better-sqlite3 on linux/amd64

- Observed in `node_modules/.pnpm/better-sqlite3@13.0.3/node_modules/better-sqlite3`:
  - `package.json` `scripts` has no `install`/`postinstall`;
  - `files` includes `prebuilds/**`;
  - `prebuilds/` holds `linux-x64.node`, `linuxmusl-x64.node`, arm64, darwin and win32 builds.
- `lib/binding.js` `getPrebuildPath` picks `linuxmusl-<arch>` or `<platform>-<arch>` from `process.report` glibc detection.
- The highest symbol version in `prebuilds/linux-x64.node` is `GLIBC_2.34` (grep of the binary). Bookworm ships glibc 2.36, and Ubuntu 24.04 (the VPS, CoiledSpring README) ships 2.39.
- This confirms the earlier archived finding: "ships prebuilt binaries and has no install script, so `allowBuilds` needs no entry" (`context/archive/2026-11-07-first-video-fetch/research.md` "SQLite driver": **supported**).
- Follow-up "Confirm the server's `better-sqlite3` prebuild" (`context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md`, Trigger F-02):
  - the image smoke `node -e "require('better-sqlite3')"`, plus opening an in-memory DB, under `--platform linux/amd64` answers it for the image;
  - closing it stays with F-02, which decides whether the engine runs only inside the image (as `change.md` already says).

### 3. GHCR push and the relation to workflow `CI`

**Push mechanics** (https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images, …/working-with-the-container-registry):
- Permissions: job-level `packages: write` + `contents: read`. The workflow-level `permissions: contents: read` from `ci.yml` stays.
- Login: `docker/login-action` with `registry: ghcr.io`, `username: ${{ github.actor }}`, `password: ${{ secrets.GITHUB_TOKEN }}`.
- Current majors:

| Action | Major (release) |
|---|---|
| `docker/login-action` | v4 (v4.8.0) |
| `docker/setup-buildx-action` | v4 (v4.4.1) |
| `docker/build-push-action` | v7 (v7.4.0) |
| `actions/checkout` | v7 (v7.0.1) |

- CoiledSpring `deploy.yml` job `build` pins the three docker actions by commit sha with a version comment. This repo's `ci.yml` pins by major tag, and the ci-gate research found `sha_pinning_required: false` (`context/archive/2026-11-07-ci-gate/research.md` "Pinning by SHA"). Either style is allowed. Because this job holds a write token, sha pinning is the stronger option. Plan decision.
- `setup-buildx-action` is required for `cache-from: type=gha` / `cache-to: type=gha,mode=max` (https://docs.docker.com/build/cache/backends/gha/). Cache storage is 10 GB per repo.
- Visibility: "When you first publish a package, the default visibility is private." The `org.opencontainers.image.source=https://github.com/vince307/ai-digest` label links the package to the repo, and a linked package inherits the repo's access.
- Server pull: "GitHub Packages only supports authentication using a personal access token (classic)", so the maintainer creates a classic PAT with `read:packages` for `docker login ghcr.io` on the server. A fine-grained PAT does not work. The alternative is making the package public; `change.md` step 5 leaves that to the maintainer.
- Cost (https://docs.github.com/en/billing/concepts/product-billing/github-packages, …/reference/product-usage-included):
  - "Container image storage and bandwidth for the Container registry is currently free", with one month's notice before any change, so per-sha images do not hit the 500 MB Packages quota today;
  - Actions compute for a private repo draws from the Free plan's $12/month included usage;
  - CoiledSpring ran out of minutes on 2026-10-09 (CoiledSpring profile § 8; `change.md` correction 5). One image build per push to `main`, with the gha cache, is the minimum.
- Tag: the full 40-hex sha only (CoiledSpring `deploy.yml` `build` validates `^[0-9a-f]{40}$`), because `status` must print it for `prod-current-sha.sh`. Do not tag `latest`. A moving tag would make `APP_TAG` ambiguous.

**Relation to `CI` / `gate` (observed in `.claude/skills/10x-autonomous-run/scripts/preflight.sh`):**
- `preflight.sh` reads `gh run list --branch main --workflow "$CI_WORKFLOW" --limit 1`. Anything but `success/*` is FAIL "never start on a red main". That includes an `in_progress` run, whose conclusion is empty.
- The newest run of another workflow produces only "NOTE … (not CI — informational)".
- The ship gate (`references/gates.md`, ship row) checks only the jobs named in `$CI_JOBS` on the merge sha.
- Consequences:
  - **Job inside `CI`** (`needs: gate`, `if: github.event_name == 'push'`):
    - a failure turns `CI` red on `main`, and every next run's preflight FAILs. The causes would be GHCR, Docker Hub `toomanyrequests` on the base pull (CoiledSpring profile § 8), or a yt-dlp download;
    - it also lengthens the `in_progress` window after each merge by the build time;
    - on a PR the job is skipped, and skipped jobs report success (https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions), so PR runs stay green;
    - it would not be in `CI_JOBS`, but it would still decide red main.
  - **Separate workflow `Image`:**
    - its failure is a NOTE in preflight, not a FAIL, and `CI`'s conclusion is unaffected;
    - triggers: `on: workflow_run: workflows: [CI], types: [completed], branches: [main]` with `if: github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push'`, building `github.event.workflow_run.head_sha` (CoiledSpring `deploy.yml` `build` pattern), plus `workflow_dispatch` for a rebuild;
    - this builds only shas that passed `gate`;
    - `workflow_run` fires only for the workflow file on the default branch, so the first real build happens after this PR merges. That matches "provable only after merge, by the maintainer" (`change.md`);
    - `concurrency: { group: image, cancel-in-progress: false }`, so pushes queue.
- **Recommended: the separate `Image` workflow.** `CI_WORKFLOW` and `CI_JOBS` stay `CI` / `gate`, and profile § 5 gains one row naming `Image` as informational.
- This revises `change.md` "Autonomous decisions" → "Where the image build lives", whose first choice was a job in `CI`. That entry's "would change the answer" condition (red-main evidence) is met.
- A real GHCR failure stays visible: it shows in the Actions tab, and F-02's deploy will depend on the image existing.

### 4. Ops account, scripts and proofs without a server

**Pattern to mirror** (CoiledSpring, read-only):

- **Shim** (`deploy/ops/cs-ops`):
  - `set -euf -o pipefail`, `LC_ALL=C`;
  - reads `SSH_ORIGINAL_COMMAND`; allowed characters `^[A-Za-z0-9._:/ -]+$`; `read -r -a` with `MAX_WORDS`;
  - `exec sudo -n /usr/local/sbin/cs-ops-root "${words[@]}"`;
  - `reject` logs through `logger -t cs-ops` and exits 2.
- **Root script** (`deploy/ops/cs-ops-root`):
  - fixed `PATH`; `EUID` check;
  - per-command argument check, then the allowlist `case`;
  - `audit` and an EXIT trap `result exit=$rc`; `run` is the single executor;
  - `CS_OPS_DRY_RUN=1` (prints `DRY:` to fd 3) and `CS_OPS_APP_DIR` for tests; sudo `env_reset` strips both on the server.
- **One sudo rule**: `ops ALL=(root) NOPASSWD: /usr/local/sbin/cs-ops-root`.
- **`status`** (`cmd_status`) prints `app_tag=$(read_tag APP_TAG)`:
  - `read_tag` reads the deploy-owned env file with `sed -n "s/^[[:space:]]*KEY=//p" | tail -n 1`, strips quotes, prints `none` or `invalid` and never sources it;
  - `prod-common.sh` `app_tag_of` parses `app_tag=`.
- **`probe-binance`** (`cmd_probe`): a fixed URL array passed as argv into `compose exec`, never interpolated.
- **`install-ops.sh`**:
  - root-only; idempotent through `cmp` + `stat '%a %U:%G'` (`install_file`, `ensure_dir`), ending with "done: no changes";
  - `useradd --create-home`; removes the user from the `docker` group; creates an empty `authorized_keys` 600 and never edits its contents;
  - `visudo -cqf` on a temp file, then a global `visudo -cq`;
  - sshd drop-in `Match User ops` with `ForceCommand`, `DisableForwarding yes`, `PermitTTY no`, `PermitTunnel no`, password and keyboard-interactive auth off;
  - `sshd -t` with restore on failure; reload only `if systemctl is-active --quiet ssh.service` (CoiledSpring impl-review F9);
  - installs to `/usr/local/sbin`, and lives outside the CI-synced `deploy/*.sh` glob.
- **`prod-common.sh` / `prod-current-sha.sh`**:
  - `CS_OPS_SSH` stub, default `ssh -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=15 cs-ops`;
  - exit 4 only on ssh rc 255 (impl-review F1), 1 on a non-40-hex tag, 0 + sha.

**Mapping to this change:**
- Every installed name is namespaced:
  - user `ad-ops`; on Ubuntu `useradd`'s default name rule accepts lowercase with `-` (inference, proven by the container test);
  - `/usr/local/sbin/ad-ops`, `/usr/local/sbin/ad-ops-root`;
  - `/etc/sudoers.d/ai-digest-ops`;
  - `/etc/ssh/sshd_config.d/61-ai-digest-ops.conf` with `Match User ad-ops`;
  - journald tag `ad-ops`.
  - These are the working names from `change.md` "Autonomous decisions"; nothing found contradicts them.
- The `ad-ops` user must not be in the `docker` group. Only the root script runs `docker`.
- Commands are exactly `help`, `status`, `probe-transcripts` (`change.md` correction 7). Excluded: `sql`, `rollback`, `logs`, `health`, deploy lock (correction 8).
- **`status`** for a cron CLI with no running container prints:
  - `app_tag=<value|none|invalid>`, read from a root-owned env file in the app dir (e.g. `/opt/ai-digest/.env` key `APP_TAG`), validated with CoiledSpring's `read_tag` regex, never sourced;
  - `image_present=yes|no` from `docker image inspect ghcr.io/vince307/ai-digest:<tag>`, run only when the tag is valid;
  - a fixed `image=` line.
  - The plan fixes the exact app-dir path and file. F-02 later makes its `deploy.sh` the owner of that key.
- **`probe-transcripts`** until F-01: an allowlisted entry that prints a clear "not available until F-01 (server-transcript-probe)" and exits non-zero, without running anything. CoiledSpring's exit convention is 1 = error, 2 = bad argument; the plan picks one (1 recommended: the command is valid but not implemented yet). F-01 later replaces the body with a fixed `docker run --rm` of the configured image, passing validated video ids as argv (the `cmd_probe` pattern).
- **App dir and secrets:**
  - there is no `bootstrap.sh` here (F-02), so the install script either creates `/opt/ai-digest` itself (root-owned, minimal) or refuses with a message naming the runbook step (`change.md` correction 9);
  - recommended: create it, because nothing else will before F-02 and idempotent `ensure_dir` already exists as a pattern;
  - the secrets env file (`YOUTUBE_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`) is root-owned 600 and unreadable by `ad-ops`;
  - the mounted data dir must be writable by the container user if the image runs as `USER node` (uid 1000, as in CoiledSpring's `Dockerfile`). That is a runbook line.
- **sshd interplay** with CoiledSpring's `60-coiled-spring-ops.conf` (`Match User ops`):
  - a later `Match User ad-ops` starts a new block, so neither block applies to the other user;
  - whether a drop-in `Match` can leak into the main config after the `Include` is UNVERIFIED by the CoiledSpring worker;
  - the container test settles it with `sshd -T -C user=ad-ops,…`, `sshd -T -C user=ops,…` (with a fake 60- drop-in present) and `sshd -T -C user=root,…` unchanged.

**Proofs without a server** (all local; the contract forbids server contact):

| What | How | Tooling note |
|---|---|---|
| Shim + root script | Vitest `deploy/ops/*.test.ts` spawning `/bin/bash` (Bash 3.2 on macOS) with stub `sudo`/`logger`/`docker` on `PATH`, `AD_OPS_DRY_RUN=1`, `AD_OPS_APP_DIR=<tmp>`. Covers: allowlist, `it.each` rejections (`;`, `$( )`, backticks, `>`, `*`, newline, tab, quotes, `~`, too many words), unknown command, `status` on valid/empty/`bad;tag` `APP_TAG`, `probe-transcripts` refusing | `vitest.config.ts` `include` is `src/core/**/*.test.ts`. Widen it to `deploy/**/*.test.ts` and `scripts/**/*.test.ts`, which keeps them in `gate`. CoiledSpring needed `testTimeout: 30_000` for spawned bash |
| `prod-current-sha.sh` | Vitest with `AD_OPS_SSH` pointing at a stub: exit 0 + sha, 4 on stub rc 255, 1 on `app_tag=none`/non-hex, 1 on another remote failure | same |
| Install script | `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` (CoiledSpring `bootstrap-ops.test.sh` pattern). The fixture includes a fake CoiledSpring `ops` user + `60-` drop-in, to check they stay byte-identical. Asserts: modes and owners, `visudo -cq`, `sshd -t`, `sshd -T -C` per user, exactly one NOPASSWD rule, `su ad-ops` + `SSH_ORIGINAL_COMMAND` help/reject, second run "no changes" | Docker: sandbox DISABLED (profile § 8 to gain the entry if missing). Not in `gate` (it would pull Ubuntu on every PR). Run it locally in the phase gate, and optionally as a job in `Image` |
| Image | `docker build --platform linux/amd64 -t ai-digest:local .`, then `docker run --rm`: `node -e "require('better-sqlite3')…"`, `yt-dlp --version` = pinned version, `claude --version` = pinned version, `tsx src/core/cli.ts fetch` with an empty root exits 2, `test ! -e /app/.env && test ! -e /app/data` | Sandbox DISABLED; never pushed (contract) |
| Shell lint | `docker run --rm -v "$PWD:/mnt" -w /mnt koalaman/shellcheck:stable <explicit file list>` (CoiledSpring lists files explicitly). Locally in the phase gate | sandbox DISABLED |
| Workflow lint | `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest` | sandbox DISABLED |

Adding shellcheck as a step of `gate` would make `ci.yml` diverge from profile § 2. Its header comment says the gate commands "mirror context/foundation/autonomous-run.env". It is therefore better as a step in the `Image` workflow's ops job, or left local. Plan decision.

### 5. When `PROD_CURRENT_SHA_CMD` can be filled

- `preflight.sh`: when the slot is set, `bash -c "$PROD_CURRENT_SHA_CMD" | tail -1` must be 40-hex, or FAIL "production access broken". It also FAILs when `PROD_VERIFY_CMD`/`PROD_ROLLBACK_CMD` are set without it; both stay empty here (F-02).
- `references/step-prompts.md`, ship step 5 MERGE: when set, run it first; failure or no full sha → BLOCKED before merging.
- `references/setup.md`: production slots are proven on the live system. This run cannot do that (contract).
- The slot prints a sha only when all of these hold:
  1. the install script ran on the server from merged `main` (`change.md` human step 2). It cannot run before the merge, because the runbook copies `deploy/` from `main`;
  2. the `authorized_keys` line, the pinned `known_hosts` entry and `Host ad-ops` exist;
  3. an image `ghcr.io/vince307/ai-digest:<40-hex>` was pulled and `APP_TAG` was recorded. That needs the `Image` workflow's first run after merge;
  4. the Claude Code session can run `ssh ad-ops` (permission rule + sandbox exclusion, then a session restart: CoiledSpring profile § 8 "excludedCommands … did not take effect in the session that added them"), because MagicDNS does not resolve inside the sandbox.
- **Recommendation:**
  - this PR ships `scripts/prod-current-sha.sh` + `scripts/prod-common.sh`;
  - profile § 5's row describes the command as **"ready, not set: `scripts/prod-current-sha.sh` after deploy/README.md § <agent account> step N"**;
  - § 8 gets the `ssh ad-ops` sandbox trap; § 5 Limits names `ssh ad-ops` as the only server access, and `ssh root@`/`scp` as forbidden;
  - the env slot stays `PROD_CURRENT_SHA_CMD=""`;
  - the runbook's last step sets it and proves it with `preflight.sh` (the CoiledSpring order: install → live proof → slot, CoiledSpring archived plan Phase 6).
- Filling it in the PR would FAIL every preflight from the merge until all four conditions hold. That would block F-01, the very slice this change unblocks.
- Leaving it empty costs nothing today: with `DEPLOY_CMD`/`PROD_VERIFY_CMD` empty, its only use is recording `prev_sha`.

### 6. PRD position

- PRD § Functional Requirements FR-004 and Open Question 2 ("Czy pobieranie transkryptów działa z docelowego serwera?" — Block: yes) motivate the access. The PRD is silent on containers, registries and agent access.
- PRD § Non-Functional Requirements, "Produkt nie generuje kosztów cyklicznych ponad już opłacany serwer i subskrypcję": GHCR storage is currently free and Actions minutes come from the included $12. The requirement holds as long as builds stay at one per push to `main` (§ 3).
- PRD § Access Control: "dostęp wynika z dostępu do tego serwera". The forced-command account narrows the agent's access and does not change the operator's. No contradiction.
- Plan § 6 / § 7 step 7 (`cd /opt/ai-digest && pnpm run digest`, `yt-dlp … via pip`, `claude login`) contradicts the image approach and `claude setup-token`. The change source (maintainer decision 2026-11-08) and shape-notes `## Forward: tech-stack` supersede it. Cron-on-host vs. image stays F-02's decision.

## Code References

- `package.json` `scripts.fetch`, `dependencies` (`tsx`, `better-sqlite3`, `next`), `packageManager`: what the image installs and runs
- `src/core/cli.ts` `main`: commands and exit 2
- `src/core/run-fetch.ts` `runFetch`: exit 2 without `YOUTUBE_API_KEY`
- `src/core/paths.ts` `resolveRoot`: `AI_DIGEST_ROOT` override and its default two levels above `src/core`
- `src/core/db/open.ts` `defaultMigrationsDir`: migrations read next to the module
- `pnpm-workspace.yaml` `allowBuilds`: `sharp`, `unrs-resolver`, `esbuild` false
- `vitest.config.ts` `test.include`: `src/core/**/*.test.ts` only
- `.github/workflows/ci.yml` `name: CI`, job `gate`, `permissions`, `concurrency`
- `.claude/skills/10x-autonomous-run/scripts/preflight.sh`: "last CI" check, `PROD_CURRENT_SHA_CMD` check
- `.claude/skills/10x-autonomous-run/references/step-prompts.md` ship step "5. MERGE"; `references/gates.md` ship row; `references/setup.md` production-slot proof
- `node_modules/.pnpm/better-sqlite3@13.0.3/node_modules/better-sqlite3/lib/binding.js` `getPrebuildPath`, `isLinuxMusl`
- CoiledSpring (read-only): `deploy/ops/cs-ops`, `deploy/ops/cs-ops-root` (`cmd_status`, `read_tag`, `cmd_probe`, `audit`, `run`), `deploy/ops/install-ops.sh` (`install_file`, `ensure_dir`), `deploy/ops/bootstrap-ops.test.sh`, `scripts/prod-common.sh` (`ops_or_exit`, `is_sha`, `app_tag_of`), `scripts/prod-current-sha.sh`, `scripts/cs-ops.test.mjs`, `scripts/prod-scripts.test.mjs`, `Dockerfile`, `.dockerignore`, `.github/workflows/deploy.yml` job `build`, `deploy/README.md` § 8, § 12

## Architecture Insights

- Privilege boundary:
  - the forced command plus a single sudo rule onto one root script, with validation in both;
  - nothing root runs comes from a CI-synced path;
  - the server, not the Claude Code permission rule, enforces the limit (`references/permissions.md`: "the boundary of a production command must be enforced by the production side").
- One account per product on the shared VPS keeps revocation and audit (journald tag) separate. CoiledSpring stays untouched, and the container test proves that.
- The image fixes OS, glibc, architecture and Node for the engine. The host keeps only Docker. The engine already supports a mounted root (`resolveRoot`).
- The autonomous run reads red main from workflow `CI` only. Anything that can fail for external reasons (registry, rate limits) belongs outside it.

## Historical Context (from prior changes)

Each claim is checked separately:
- `context/archive/2026-11-07-first-video-fetch/research.md` "SQLite driver" (prebuilt binaries, no install script, no `allowBuilds` entry): **supported**, by the package contents observed on this branch.
- Same file "pnpm trap" (`esbuild` needs `allowBuilds: false`): **supported** (`pnpm-workspace.yaml`). It still applies to any new build-script dependency.
- `context/archive/2026-11-07-ci-gate/research.md` "Pinning by SHA" (`sha_pinning_required: false`) and "one job" recommendation: **supported**. `ci.yml` has one job, and the `Image` workflow leaves it so.
- `context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md` "Confirm the server's `better-sqlite3` prebuild" (Trigger F-02): **partly answered** by the planned image smoke; it stays open until F-02 fixes where the engine runs.
- `context/archive/2026-11-07-first-video-fetch-review/follow-ups/review-fixes.md` "Cron line needs no `cd`": **out of scope**, stays with F-02.
- CoiledSpring `context/archive/2026-10-09-vps-agent-ops/`, lessons carried over:
  - exit 4 only on ssh rc 255;
  - `LC_ALL=C` in the shim;
  - `result exit=` audit trap;
  - reload only when `ssh.service` is active;
  - the ops container test belongs in CI or a gate, not optional;
  - MagicDNS fails inside the sandbox;
  - `ssh -tt`, not `-t`, proves the PTY denial;
  - `scp` arrives as `scp -t …` and must be rejected;
  - Actions minutes can run out;
  - Docker Hub `toomanyrequests`.

## Related Research

- `context/archive/2026-11-07-ci-gate/research.md`: workflow shape, action versions, `CI_WORKFLOW`/`CI_JOBS`
- `context/archive/2026-11-07-first-video-fetch/research.md`: `better-sqlite3`, pnpm `allowBuilds`

## Proposed phase shape for /10x-plan

| # | Phase | Driver | Proof | UI/routes |
|---|---|---|---|---|
| 1 | Ops scripts: `deploy/ops/ad-ops` (shim), `deploy/ops/ad-ops-root` (`help`, `status`, `probe-transcripts` refusing until F-01), `scripts/prod-common.sh` + `scripts/prod-current-sha.sh`, Vitest `include` widened | `tdd` | Vitest with stubs and dry-run; shellcheck via Docker; `bash -n` under `/bin/bash` 3.2 | none |
| 2 | Install script `deploy/ops/install-ops.sh` + Ubuntu 24.04 container test (CoiledSpring `ops` fixture untouched) | `impl` | container test green twice (second run "no changes") | none |
| 3 | Image: `Dockerfile`, `.dockerignore`, `/etc/yt-dlp.conf`, `.github/workflows/image.yml` (`workflow_run` after CI on main + `workflow_dispatch`, `packages: write`, gha cache, full-sha tag) | `impl` | local `docker build --platform linux/amd64` + run smokes; actionlint via Docker; gate unchanged | none |
| 4 | Runbook and profile: `deploy/README.md` (Polish: key, copy + install, `authorized_keys` line, pinned `known_hosts` + `Host ad-ops`, GHCR classic PAT + pull + `APP_TAG`, secrets file, prove incl. `ssh cs-ops help`, permission rules + sandbox exclusion, fill `PROD_CURRENT_SHA_CMD` last); profile § 5/§ 8 + `autonomous-run.env` comment; `AGENTS.md` structure/commands lines; follow-ups (`Trigger: S-04` SDK CLI swap; `Trigger: F-01` probe body; `Trigger: F-02` APP_TAG ownership + better-sqlite3 entry) | `impl` | `validate-rule-files.sh` PASS; `preflight.sh` unchanged with the empty slot (SKIP); full local gate | none |

No phase touches rendered UI or routes (`Full e2e in phase gate: no` everywhere; E2E is off, profile § 11).

## Open Questions

Plan decisions, none blocking:
1. Action pinning in `image.yml`: by commit sha (CoiledSpring, write-token job) or by major tag (this repo's `ci.yml`). Recommended: sha.
2. Exit code of `probe-transcripts` before F-01: 1 (recommended) or 2.
3. Whether the install script creates `/opt/ai-digest` (recommended) or refuses, and the exact path and key of the `APP_TAG` file.
4. Whether the ops container test and shellcheck run as a job in `Image` or only locally.
5. `USER node` in the image and the matching ownership of the mounted data dir (runbook).

Verified only after merge, by the maintainer:
- the first GHCR push;
- the classic PAT pull;
- real sshd and tailnet;
- yt-dlp's JS-runtime path against YouTube (F-01);
- whether subtitle-only yt-dlp needs ffmpeg (F-01).
