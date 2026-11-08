# Handoff — `server-transcript-probe` (slice F-01)

Written by the `/10x-new` step of run `2026-11-08-pending-f01`: the change folder and its identity exist, nothing else. The next agent must not claim a server result at any point: the run builds the probe and the runbook; only the maintainer runs it on the server (contract, Run-specific notes § Change 2).

## 1. State

| | |
|---|---|
| Branch | `feat/server-transcript-probe`, cut from `main` at `9b34a36` |
| Commits | 1 on the branch: `docs(server-transcript-probe): tożsamość zmiany (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |
| Roadmap | F-01 still `ready` (not edited; `/10x-plan` sets `planning`, archive sets `in-progress`, never `done`) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/server-transcript-probe/change.md` | identity; Notes: roadmap-claim corrections (9 rows), primary/fallback mechanisms vs. the repo, migration (none expected), run vs. maintainer split, follow-ups, autonomous decisions |
| `context/changes/server-transcript-probe/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/server-transcript-probe` |
| `grep -rn -i transcript src/core` | no matches (no transcript code exists) |
| `grep -n 'Trigger' context/archive/*/follow-ups/review-fixes.md` | one F-01 trigger: `2026-11-08-vps-agent-ops` #2 |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed; baseline on main inherited, unverified (`9b34a36`: 16 test files, 301 tests) |

## 4. Next command

`/10x-research server-transcript-probe`

## 5. Open

Questions for research (details in `change.md` Notes):
- Primary mechanism: does `youtube-transcript` (npm, plan § 2) still work against YouTube today, and what does it add to the image? Alternative: an in-house caption fetch.
- Fallback: `yt-dlp` `2026.10.26` in the image (`Dockerfile`, `/etc/yt-dlp.conf` = `--js-runtimes node`); does subtitle-only need ffmpeg; VTT parsing.
- `cmd_probe_transcripts` in `deploy/ops/ad-ops-root`: fixed `docker run --rm` of `APP_TAG`, no caller arguments, bounded runtime; shim limits in `deploy/ops/ad-ops` (`MAX_WORDS`, allowed characters).
- Where the server result is recorded (plan decides); a fixed list of real public video ids kept in the repo, verified live (read-only, `allowed_domains`).
- Unknown carried from the roadmap: what if both mechanisms fail on the server (author's call; not this change's).

Human checklist (future `[human]` Progress rows, maintainer only):
- [ ] Dispatch `Image` on merged `main` (`gh workflow run Image --ref main`).
- [ ] Server: pull the new image, update `APP_TAG` in `/opt/ai-digest/deploy.env` (`deploy/README.md` § 6).
- [ ] Server: re-install ops from merged `main` (`deploy/README.md` § 3).
- [ ] Mac: `ssh ad-ops probe-transcripts`; record the result where the plan says; resolve PRD Open Question 2 / roadmap through their skills.

Follow-ups: `context/archive/2026-11-08-vps-agent-ops/follow-ups/review-fixes.md` #2 (Trigger F-01) is in scope; adjacent entries listed in `change.md`.

## 6. Autonomous decisions

- Next step `/10x-research`, not the skill default `/10x-plan` — the step prompt fixes it; mechanisms and image constraints need evidence. Would change: nothing in this run.
- No roadmap status edit here — `/10x-new` does not edit the roadmap; precedent `3bf2181` sets `planning` in the plan step. Would change: an orchestrator instruction to edit at identity time.
- Probe video ids fixed in the repo, no caller arguments (overrides follow-up #2's "ids as argv") — contract Change 2. Would change: the maintainer asking for ad-hoc ids.
- Clipboard copy of the next command skipped (unattended run). Would change: an interactive session.
