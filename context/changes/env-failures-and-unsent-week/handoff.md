# Handoff — `env-failures-and-unsent-week` (slice fix:env-failures-and-unsent-week)

Written by the `/10x-plan` step of run 2026-11-11-fix-env-unsent. `plan.md` has 3 `tdd` phases (transcripts rule R,
summarise class + rule R, send catch-up + docs/follow-ups/seam sweep) and 27 Progress rows; no code changed yet.
The next agent must not classify transcripts `detail` strings and must keep one rule-R implementation
(`src/core/pending-failures.ts`, created in Phase 1, reused in Phase 2).

## 1. State

| | |
|---|---|
| Branch | `feat/env-failures-and-unsent-week`, cut from `main` at `7acf013` |
| Commits | 3 on the branch: change identity, research, `docs(env-failures-and-unsent-week): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 27 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/env-failures-and-unsent-week/plan.md` | Plan: 3 phases with `Driver: tdd`, success criteria (baseline + delta, deliberate breaks + meta-checks, local gate), Known risks, Autonomous decisions, `## Progress` |
| `context/changes/env-failures-and-unsent-week/plan-brief.md` | Two-page brief with the key-decision table |
| `context/changes/env-failures-and-unsent-week/change.md` | Frontmatter `status: planned`, `updated: 2026-11-11` |
| `context/changes/env-failures-and-unsent-week/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/env-failures-and-unsent-week` |
| Success Criteria ↔ Progress mapping (awk count per phase) | Phase 1: 5 auto + 2 manual; Phase 2: 5 + 1; Phase 3: 10 + 4 = 27 rows, all unchecked |
| Each phase body starts with `Driver:`, `Driver why:`, `Full e2e in phase gate: no` | yes (3/3) |
| `scripts/ci-local.sh --log 444cb8b2848d3410c6117ffee6ee438b9f8e4341 gate` | line `Test Files  41 passed (41)` (ANSI-coloured) seen — cited by row 3.12 |
| `metadata-guard.mjs mark-planned` | `changed: true` |
| lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline on main at 7acf013 inherited, unverified here) |
| Source read for the plan | `run-transcripts.ts`, `db/transcripts.ts`, `run-summarise.ts`, `summarise/agent.ts`, `run-send.ts`, `db/digests.ts` store signatures, test-case titles of the five touched test files |

## 4. Next command

`/10x-plan-review env-failures-and-unsent-week`

## 5. Open

- Human checklist (Progress, Phase 3): 3.13 `[human]` accept the stuck-only-queue residual risk (`runTranscripts`, `runSummarise` under rule R) against PRD FR-013's literal text; 3.14 `[human]` confirm environment failures stop a batch after 3 in a row, not at once like 429 (reading of failed-item-retries #9).
- Reviewer rows: 1.6 dead-proxy live check on a copied database (absolute scratchpad root, never `data/`); 1.7, 2.6, 3.11 code checks; 3.12 `(CI at ship)` gate log.
- Follow-ups to write in Phase 3 (`follow-ups/review-fixes.md`, 5 `Trigger:` lines): observability-fixes #24 and markdown-weekly-digest #6 carried (`agent.ts` edit fires them), stuck-only queue, S-07 mapping of the uncertain-older-week exit 1, immediate-stop alternative. Closed lines: failed-item-retries #1/#6/#9, digest-email-delivery #4/#5, note under #3.
- Orchestrator facts recorded in `plan.md` Current State Analysis: no pre-0006 week exists (server W46 sent, local `data/` at v3).
- No lessons file in the foundation folder (none applied).

## 6. Autonomous decisions

- No interview (skill's complexity/budget/phase-approval questions): decided from research and change.md; complexity MEDIUM. Would change: a human in the loop.
- Rule R for both stages (research). Rejected: env never counts ever (lone stuck video retried forever); `detail` regex classifier. Would change: owner requiring network `error` never to count.
- Stuck-only-queue residual risk accepted, not bounded: every migration-free bound spends attempts in a pass-less outage, against the owner rule. `[human]` 3.13. Would change: S-07 logs showing the same video uncounted in 7 consecutive daily runs, or the owner asking for a bound (outage counter, migration 0007).
- Env failures stop via the existing 3-in-a-row streak, not at once. `[human]` 3.14. Would change: owner asking for an immediate stop, or logs of wasteful 529 bursts.
- Single id = batch of one (env never counted), against research's "keep counting". Why: a manual try in an outage must not spend an attempt. Would change: owner wanting manual tries to count.
- SE-1: oldest first; uncertain → existing `refuse` line, exit ≥ 1, continue; first send failure stops the run; older compose failure → skip, exit 2; catch-up also when current week not built; one `verify()`. Would change: owner preferring the current week to go out regardless.
- 3 phases instead of research's 4 (docs folded into each command's phase). Would change: Phase 3 agent near its context limit (split send code from bookkeeping).
- No summarise live check (a dead-proxy run cannot guarantee zero real model calls). Would change: a way to force the bundled CLI offline.
- No migration; roadmap sync skipped (non-roadmap change).
