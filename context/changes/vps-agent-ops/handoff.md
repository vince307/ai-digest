# Handoff — `vps-agent-ops` (slice fix:vps-agent-ops)

Written by the `/10x-research` step. `research.md` answers the image, GHCR/CI, ops-account, local-proof and `PROD_CURRENT_SHA_CMD` questions. It proposes four phases. Nothing is implemented yet. The next agent must not put the image build inside workflow `CI`, and must not fill `PROD_CURRENT_SHA_CMD` in `autonomous-run.env` in this PR. Doing either makes `preflight.sh` FAIL on `main` (`research.md` §§ 3, 5).

## 1. State

| | |
|---|---|
| Branch | `feat/vps-agent-ops`, cut from `main` at `d5532f8` |
| Commits | 2 on the branch: `3ae1e85` change identity, plus this step's `docs(vps-agent-ops): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a: no `plan.md` yet |
| Working tree | clean after the commit (only the three files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/vps-agent-ops/research.md` | The research. It covers: image (base, pnpm 12, yt-dlp, Claude CLI, `.dockerignore`, `AI_DIGEST_ROOT`), `better-sqlite3` on linux/amd64, GHCR push and placement relative to `CI`/`gate`, the ops account mapping and proofs, `PROD_CURRENT_SHA_CMD` timing, PRD position, and the phase shape |
| `context/changes/vps-agent-ops/change.md` | Frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/vps-agent-ops/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/vps-agent-ops` |
| `grep -o 'GLIBC_[0-9.]*' …/better-sqlite3/prebuilds/linux-x64.node` | max `GLIBC_2.34` (bookworm has 2.36) |
| `better-sqlite3@13.0.3` `package.json` `scripts`, `prebuilds/` listing | no install script; `linux-x64.node` present |
| `node --version`, `corepack --version`, `claude --version` | v22.22.3, 0.34.6, 2.1.319 |
| Reading `preflight.sh` | it FAILs when the last `CI` run on main is not `success`, and when a set `PROD_CURRENT_SHA_CMD` prints no 40-hex sha |
| Web sources | cited per finding in `research.md` (yt-dlp releases/EJS wiki, code.claude.com setup/auth/agent-sdk, pnpm.io, docs.github.com Packages billing/Container registry/Actions) |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed. The contract baseline on `main` (192 tests in 13 files) is inherited and was not re-measured |
| `docker build` | not run: research only. Planned as Phase 3 proof |

## 4. Next command

`/10x-plan vps-agent-ops`

## 5. Open

- **Plan decisions** (`research.md` "Open Questions"):
  - action pinning in `image.yml` (sha recommended);
  - `probe-transcripts` exit code before F-01 (1 recommended);
  - whether the install script creates `/opt/ai-digest`, plus the path and key of the `APP_TAG` file;
  - whether the ops container test and shellcheck run in `Image` or only locally;
  - `USER node` and the ownership of the data mount.
- **UNVERIFIED:** whether a `Match` block in a drop-in (CoiledSpring's `60-coiled-spring-ops.conf`) affects other users. The Phase 2 container test settles it with `sshd -T -C user=…` for `ad-ops`, `ops` and `root`.
- **Provable only after merge, by the maintainer:**
  - the first `Image` run (`workflow_run` fires only from the default branch);
  - the GHCR pull with a classic `read:packages` PAT (fine-grained is not supported);
  - real sshd and tailnet;
  - yt-dlp's `--js-runtimes node` path against YouTube, and whether subtitle-only mode needs ffmpeg (F-01).
- **Human-on-server checklist:** `change.md` § "What the maintainer does by hand, as root on the server". Research adds two points:
  - the classic PAT;
  - a session restart after the sandbox exclusion for `ssh ad-ops`, before filling `PROD_CURRENT_SHA_CMD` as the runbook's last step.
- **Follow-ups to write in the plan's last phase** (`follow-ups/review-fixes.md`):
  - `Trigger: S-04`: swap the global Claude CLI for the SDK's bundled binary;
  - `Trigger: F-01`: replace the `probe-transcripts` body in `ad-ops-root`;
  - `Trigger: F-02`: ownership of `APP_TAG` moves to `deploy.sh`, and close the `better-sqlite3` prebuild entry when the engine runs only in the image.
- **Accepted cost:** `pnpm install --prod` brings `next`/`react` into the image (`package.json` `dependencies`). Not split in this change.
- **Roadmap gap, not edited:** `### F-01` lists no prerequisite, although it needs this change.

## 6. Autonomous decisions

- **Image build placement.**
  - Chosen: a separate workflow `Image` (`workflow_run` after `CI` succeeds on a push to main, plus `workflow_dispatch`).
  - Rejected: a job inside `CI` (the first choice in `change.md`).
  - Why: `preflight.sh` reads only `CI`'s last conclusion on main. External failures (GHCR, Docker Hub rate limit, yt-dlp download) would turn main red and block the next run.
  - Would change the answer: `preflight.sh` reading only `CI_JOBS`' jobs, or the maintainer wanting image failures to stop runs.
- **`PROD_CURRENT_SHA_CMD` slot.**
  - Chosen: empty in this PR. The runbook's last step fills it.
  - Rejected: filling it now.
  - Why: the install needs merged `main`, so filling it now would FAIL every preflight and BLOCK every ship until the install is done.
  - Would change the answer: the maintainer finishing the install before merge.
- **Claude CLI source.**
  - Chosen: `npm i -g @anthropic-ai/claude-code@2.1.319` + `DISABLE_UPDATES=1`.
  - Rejected: the Agent SDK now (no consumer until S-04, 340 MB) and the `curl | bash` installer (unpinned network script in a build).
  - Would change the answer: S-04 landing first.
- **yt-dlp.**
  - Chosen: the standalone `yt-dlp_linux` 2026.10.26 via `ADD --checksum`, with `--js-runtimes node` in `/etc/yt-dlp.conf`.
  - Rejected: pip/venv (PEP 668, needs Python) and the zipimport build.
  - Would change the answer: F-01 showing the standalone build failing on the server.
- **pnpm in the image.**
  - Chosen: `npm i -g pnpm@12.18.0`.
  - Rejected: corepack, because the pnpm 12 shim downloads the binary on first run and a corepack-side fix is open.
  - Would change the answer: the Phase 3 build failing with npm, or corepack#887 shipping in Node 22.
- **Phase count.**
  - Chosen: 4 coarse phases (step prompt: 5–6 at most, fewer is fine).
  - Would change the answer: the plan finding the runbook/profile work too large for one phase.
- **No AskUserQuestion.** Scope came from `change.md` and the step prompt. No skill "ask" point was reached.
