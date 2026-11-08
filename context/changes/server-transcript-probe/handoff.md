# Handoff — `server-transcript-probe` (slice F-01)

Written by the `/10x-plan` step of run `2026-11-08-pending-f01`: `plan.md` (3 phases: tdd, impl, tdd) and `plan-brief.md` are committed, `change.md` is `planned`, roadmap F-01 is `planning`. The next agent must not claim a server result: only the maintainer's `ssh ad-ops probe-transcripts` (Phase 3 `[human]` rows) answers F-01, and F-01 must never become `done` at archive (contract § Change 2).

## 1. State

| | |
|---|---|
| Branch | `feat/server-transcript-probe`, cut from `main` at `9b34a36` |
| Commits | 3 on the branch after this step: `docs(server-transcript-probe): tożsamość zmiany (autonomous run)`, `docs(server-transcript-probe): research`, `docs(server-transcript-probe): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 31 (`grep -c '^- \[ \]' plan.md`): 22 automated, 9 manual (2 `[reviewer]`, 2 `[reviewer] (CI at ship)`, 5 `[human]`) |
| Working tree | clean after the commit |
| Roadmap | F-01 `planning` (At a glance row + `### F-01` body, frontmatter `updated: 2026-11-08`), committed with the plan; archive sets `in-progress`, never `done`; S-03 stays `blocked` |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/server-transcript-probe/plan.md` | full plan: 3 phases with Driver lines, criteria, `## Autonomous decisions`, `## Progress` |
| `context/changes/server-transcript-probe/plan-brief.md` | two-page brief with the key-decision table |
| `context/changes/server-transcript-probe/change.md` | frontmatter `status: planned`, `updated` |
| `context/foundation/roadmap.md` | F-01 status `ready` → `planning` (two places), `updated` |
| `context/changes/server-transcript-probe/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/server-transcript-probe` |
| Success Criteria ↔ Progress mapping (python count per phase) | P1 8+1 = 8+1, P2 6+1 = 6+1, P3 8+7 = 8+7 |
| `metadata-guard.mjs inspect` / `mark-planned --expected-sha256 038fc18…` | inspect OK; `{"changed":true}` |
| `printf ' %q' /tmp:rw,exec,…` in `/bin/bash` (3.2) | commas escaped as `\,` — plan's exact-argv test compares unescaped |
| `scripts/ci-local.sh` logs at `a866c47` (`.ci-local/a866c47…/`) | image: `PASS: fetch exits 2 with the YOUTUBE_API_KEY message`; ops-check: `PASS: forced command reaches ad-ops-root through sudo; rejections hold`; gate: `✓ deploy/ops/ad-ops.test.ts (25 tests)`, 16 files / 301 tests — anchors for the `(CI at ship)` rows |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed; baseline 301 tests / 16 files inherited from the contract, unverified |

## 4. Next command

`/10x-plan-review server-transcript-probe`

## 5. Open

For plan review:
- Phase 3 exact-argv test vs `printf %q` escaping in bash 3.2 and 5 (plan compares unescaped) — check it holds in the `gate` container.
- `--ignore-no-formats-error` is unverified against a server answer; Phase 2's local run must show it does not change subtitle outcomes.
- Doc-shaped block fixtures (`LOGIN_REQUIRED`, 429, captcha, yt-dlp "not a bot") are not recordings; `src/core/transcripts/doc-shaped-samples.ts` must say so.
- Phase 1 needs network: registry for the pin, `www.youtube.com` for recordings and the Mac run (sandbox disabled or `allowed_domains`).

Human checklist (Phase 3 `[human]` rows, maintainer only, after merge):
- [ ] 3.11 Dispatch `Image` on merged `main` (`gh workflow run Image --ref main`), note the sha.
- [ ] 3.12 Server: pull the image, set `APP_TAG` (`deploy/README.md` § 6).
- [ ] 3.13 Server: re-install ops from merged `main` (`deploy/README.md` § 3).
- [ ] 3.14 Mac: `ssh ad-ops probe-transcripts`; record in `deploy/README.md` § 12 "Wyniki".
- [ ] 3.15 Resolve PRD Open Question 2 (`/10x-prd`) and roadmap F-01/S-03 (`/10x-roadmap`), pointing at § 12.

Follow-ups: Phase 3 writes `context/changes/server-transcript-probe/follow-ups/review-fixes.md` (both mechanisms blocked; S-03 items; `vps-agent-ops` #2 status). Carried unknown: what if both mechanisms fail on the server (author's call).

## 6. Autonomous decisions

- **No interview** (unattended run): complexity MEDIUM, 0 questions — research and the contract settle every product choice; the remaining choices are recorded in `plan.md` `## Autonomous decisions`. Would change: an interactive session.
- **Three phases** (research's P3 + P4 merged: the runbook phase was docs-only and § 8 changes truth only with the new body). Drivers: P1 tdd, P2 impl, P3 tdd; seam sweep in P3. Would change: plan review finding P3 too large.
- **Result record place** `deploy/README.md` § 12 "Wyniki" table (research recommendation). Would change: the maintainer preferring another tracked location.
- **Classification precedence** ok → blocked → unavailable → no_captions → error, blocks from observed responses. Would change: a library version surfacing `playabilityStatus` itself.
- **`--ignore-no-formats-error`** added, verified locally in Phase 2. Would change: Phase 2 showing it alters subtitle outcomes.
- **`ad-ops-root`**: 900 s `timeout`, fixed container name, `rm -f` only on timeout, exit 0/1 pass-through, other codes → 1; `MAX_WORDS` comment only. Would change: the server run timing out, or a review asking for distinct infra exit codes.
- **No decision against the PRD's literal text** (FR-004's server check stays, routed to `[human]` rows), so no extra `[human]` decision row.
- **Roadmap `planning` committed with the plan** (contract overrides the skill's "leave uncommitted"). Would change: nothing in this run.
- **plan-brief.md written** (skill requires it); clipboard copy skipped (unattended). No subagents: research covered the codebase.
