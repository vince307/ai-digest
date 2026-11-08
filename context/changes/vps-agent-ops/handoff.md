# Handoff — `vps-agent-ops` (slice fix:vps-agent-ops)

Written by the `/10x-new` step. The change folder exists with `change.md` (identity, verbatim source, the "source claim | repo now | correction" table against both repos, the human-on-server list, triggered follow-ups). Nothing is implemented. The next agent must not reuse CoiledSpring's Linux user `ops` or any of its file names: it lives on the same VPS (`change.md` correction 6).

## 1. State

| | |
|---|---|
| Branch | `feat/vps-agent-ops`, cut from `main` at `d5532f8` |
| Commits | 1 on the branch: `docs(vps-agent-ops): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a: no `plan.md` yet |
| Working tree | clean after the commit (only the two files below were staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/vps-agent-ops/change.md` | Change identity: verbatim source, 15-row claim/pattern table against ai-digest and CoiledSpring, migration (none), human-on-server steps, local-only proofs, triggered follow-ups, `## Autonomous decisions` |
| `context/changes/vps-agent-ops/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/vps-agent-ops` |
| Uniqueness: `context/changes/vps-agent-ops`, `context/archive/*vps-agent-ops*` | neither existed before this step |
| `grep -n 'Trigger:' context/archive/*/follow-ups/review-fixes.md` | 2 entries name F-02 (`better-sqlite3` prebuild, cron line `cd`); none names F-01, deploy, server, VPS or this change |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed; baseline on `main` per contract (192 tests in 13 files) is inherited, unverified |
| Tooling probe | `docker` present at `/usr/local/bin/docker`; `shellcheck` and `yt-dlp` not installed locally; Node v22.22.3; `.nvmrc` = `22` |

## 4. Next command

`/10x-research vps-agent-ops`

## 5. Open

- Research questions (from `change.md` corrections): pnpm 12 inside `node:22-bookworm-slim` (corepack); yt-dlp packaging under PEP 668 (pinned binary + checksum vs. venv); source of the Claude CLI before S-04 adds the SDK; image job in `CI` vs. a separate workflow (red `main` effect on `preflight.sh`); GHCR private package pull on the server; Vitest `include` for shell-script tests; shellcheck/actionlint through Docker.
- Risk: filling `PROD_CURRENT_SHA_CMD` before the maintainer's root-side install makes `.claude/skills/10x-autonomous-run/scripts/preflight.sh` FAIL every run (block `PROD_CURRENT_SHA_CMD`). Plan decides the timing.
- Risk: `references/setup.md` wants production slots proven on the live system; this run cannot connect (contract), so that proof is a maintainer step.
- Human-on-server checklist: `change.md` § "What the maintainer does by hand, as root on the server" (8 steps: key, copy + install script, `authorized_keys` line, pinned `known_hosts` + `Host ad-ops`, GHCR credential + pull + `APP_TAG`, secrets env file, prove incl. `ssh cs-ops help` still works, permission rules + merge).
- Follow-ups: `context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md` "Confirm the server's `better-sqlite3` prebuild" (partly answerable by the image smoke); `context/archive/2026-11-07-first-video-fetch-review/follow-ups/review-fixes.md` "Cron line needs no `cd`" (stays with F-02).
- Roadmap gap, not edited: `### F-01` lists no prerequisite although it needs this change.

## 6. Autonomous decisions

Recorded in full in `change.md` `## Autonomous decisions`; summary:

- Next step `/10x-research` over the skill default `/10x-plan`: the step prompt fixes it. Would change: nothing in this run.
- New namespaced account (`ad-ops`, `ad-ops-root`, `/etc/sudoers.d/ai-digest-ops`, `61-ai-digest-ops.conf`) instead of CoiledSpring's `ops`: same VPS, `Match User ops` `ForceCommand` would override. Would change: maintainer wanting one shared account.
- Image build placement left to research (job in `CI` on push vs. separate workflow); `deploy.yml` rejected as F-02's. Would change: evidence on the red-`main` effect.
- `PROD_CURRENT_SHA_CMD`: script and profile text in this PR, env-slot timing a plan decision. Would change: the install finishing before merge.
- Profile § 5/§ 8 + `autonomous-run.env` edited in place by the plan (source names them; ci-gate precedent). Roadmap not edited (`AGENTS.md`).
- `/10x-new` clipboard step skipped (unattended run); English change artifacts, Polish runbook.
