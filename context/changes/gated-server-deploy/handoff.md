# Handoff — `gated-server-deploy` (slice F-02)

Written by the `/10x-new` step of run `2026-11-09-f02-f03`. The change identity exists (`change.md`, status `new`) with the roadmap-claim corrections, the maintainer's design from the contract's Change 1, and the triggered follow-ups. The next agent must not treat the maintainer's design as open: only "broad `deploy` account vs narrow forced command" (and the verify step) are open; and the workflow must be gated so it is skipped, not failed, until the maintainer enables it.

## 1. State

| | |
|---|---|
| Branch | `feat/gated-server-deploy`, cut from `main` at `8951b9a` |
| Commits | 1 on top of `main` (`docs(gated-server-deploy): change identity (autonomous run)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below staged) |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/gated-server-deploy/change.md` | change identity: maintainer's design, roadmap claim / repo now / correction table (10 rows), migration verdict (none), triggered follow-ups with scope take, `## Autonomous decisions` |
| `context/changes/gated-server-deploy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/gated-server-deploy` |
| change-id kebab-case + uniqueness (`context/changes/`, `context/archive/*-gated-server-deploy`) | ok, no collision |
| `grep -rn "Trigger:" context/archive/*/follow-ups/review-fixes.md` | 7 entries name F-02 (listed in `change.md`) |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research gated-server-deploy`

## 5. Open

- Research questions (from `change.md` corrections 2 and 6): does a commit status posted by `scripts/ci-local.sh` (`post_status`, maintainer's `gh` token) fire `on: status`; which payload fields give context/state/sha and how to check sha = `main` tip; broad `deploy` account vs narrow forced command (extend `deploy/ops/install-ops.sh` / `ad-ops-root` pattern vs CoiledSpring's `deploy` user); what "verify" means for an image with no service; `tailscale/github-action` pin; actionlint via Docker; image retention on disk (`KEEP_IMAGES`); retire vs keep workflow `Image`.
- Safety: the `DEPLOY_ENABLED`-style gate must make the job skip (not fail) on the ship step's own green `ci-local`; prove statically, never `gh workflow run`.
- Adjacent risk: `ci-local` success overwritten by `error` (`2026-11-08-ci-local-pending-recovery` follow-up) would already have fired the deploy.
- `[human]` rows to come (owner: maintainer, after merge): Tailscale OAuth client / auth key, deploy ssh key, repo secrets + enabling variable, server-side install as root, first real deploy, rollback drill.
- Archive rule: F-02 → `in-progress` (not `done`), S-07 stays `proposed`; plan needs an "Archive handling (roadmap)" section.
- Follow-ups in scope: `2026-11-08-vps-agent-ops` #3, #4; `2026-11-07-first-video-fetch` better-sqlite3 prebuild; `2026-11-08-ci-local` "Retire or rework the Image workflow". Re-trigger to S-07: vps-agent-ops #6 (uid), first-video-fetch-review #3 (cron `cd`).

## 6. Autonomous decisions

- Next step `/10x-research` over the skill's default `/10x-plan`: fixed by the step prompt; open technical questions need evidence. Would change: nothing in this run.
- No roadmap edit at identity time: `/10x-new` does not touch the roadmap; `/10x-plan` sets `planning`, archive sets `in-progress`. Would change: an orchestrator instruction.
- Account-shape decision deferred to research + plan (contract says so). Would change: research proving `on: status` cannot be fired by `ci-local`, forcing a recorded alternative trigger.
- Follow-up scoping as in `change.md` § Follow-ups: uid and cron moved to S-07 because F-02 does not run or schedule the engine. Would change: the plan picking an engine run as the verify step.
- Clipboard copy of the next command skipped (unattended run).
