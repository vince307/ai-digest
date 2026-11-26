# Handoff — `summarise-failure-visibility` (slice fix:summarise-failure-visibility)

Written by the `/10x-plan` step: `plan.md` (5 phases, all `tdd`, no phase gate E2E) and `plan-brief.md` are written;
no code changed. The next agent must not let `verdict-skew` judge one night or posts: the window is the stored video
summaries of the last 168 h (`recent_*` words printed by the engine, threshold `VERDICT_SKEW_MIN=8` in the wrapper),
and `summarise-exhausted` must grep the *summary* line, never the header's all-time `exhausted=`.

## 1. State

| | |
|---|---|
| Branch | `feat/summarise-failure-visibility`, cut from `main` at `b2d50f7` |
| Commits | 3 (`94a451d` identity, `fffa73a` research, this step's `docs(summarise-failure-visibility): plan`) |
| Pushed / PR / merged | no / no / no (this run stops at an open PR; ship step only) |
| `change.md` status | `planned` |
| Progress rows remaining | 35 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/summarise-failure-visibility/plan.md` | the plan: 5 phases with Driver lines, success criteria, `## Autonomous decisions`, `## Progress` |
| `context/changes/summarise-failure-visibility/plan-brief.md` | two-page brief with the key-decision table |
| `context/changes/summarise-failure-visibility/change.md` | `status: preparing → planned` |
| `context/changes/summarise-failure-visibility/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/summarise-failure-visibility` |
| Phase criteria vs Progress rows (awk count per phase, Automated/Manual) | 1:1 in every phase (4/1, 5/1, 5/1, 3/1, 5/9) |
| `grep -c summarise-failure-visibility context/foundation/roadmap.md` | `0`: non-roadmap change, no roadmap edit |
| `context/foundation/lessons.md` | absent; no lesson applies |
| Code facts re-read for the plan | `summaries` columns `verdict`, `created_at` (migration 0003); `items.kind` (0001); `run-summarise.ts` nothing-waiting path prints no summary line; `pending-failures.ts` API; wrapper `daily_alerts`/`friday_alerts`/`only_advisory_reasons`; `ADVISORY_REASONS` (8 tokens) and sentence style in `run-notify-failure.ts` |
| Gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step (baseline in the contract: unit 206 files / 3877 tests, e2e 113) |

## 4. Next command

`/10x-plan-review summarise-failure-visibility`

## 5. Open

- Human checklist (Progress `[human]` rows, owner via Step 6): 2.6 item-hold rule; 5.9 `verdict-skew` window 168 h, threshold 8, 100 % one verdict, advisory; 5.10 `summarise-exhausted` advisory; 5.11 `digest-skipped` Friday reason; 5.12 the three Polish sentences (DESIGN-GAP proposals in `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE`/`FRIDAY_SENTENCE`); 5.13 post-deploy nightly run in `ssh ad-ops runs`; 5.14 first Friday after the deploy. None blocks a later slice.
- Follow-ups to file in Phase 5 (`follow-ups/review-fixes.md`): chat/preview `AUTH_ERRORS` gap — `src/core/chat/agent.ts` `AUTH_ERRORS`; by-id `weekEntries` suffix carried — `src/core/db/digests.ts` `weekEntries`.
- Ship: `deploy/` changes in Phase 5, so the reinstall runs inside `DEPLOY_CMD`; this run stops at an open PR (no merge or deploy before the Friday 2026-11-27 send).
- Carried (not this change): OB-326/EF-4, OB-330, OB-318, digest language, draft-7 `cliJsonSchema`, minimal SDK `env`, OB-9.

## 6. Autonomous decisions

1. **Verdict-skew window = stored video summaries of the last 168 h, threshold 8, one verdict = 100 %** `[human-review]` (plan `## Autonomous decisions`, row 5.9). Rejected: research's ≥ 5 in one night (production max 3 a night, never fires); since the last built digest (blind Saturday–Tuesday). Would change: weekly volume under 8 (widen to 14 days) or more than one false alarm a month (raise the minimum or change the rule).
2. **The nothing-waiting run prints the summary line** so the window is visible on quiet nights. Would change: a parser that reads a summary line as „work done”.
3. **Five phases, all `tdd`, `Full e2e in phase gate: no`** (research proposal kept). Would change: plan-review finding Phase 5 too big, or a phase touching rendered UI.
4. **Research's other recommendations adopted as is** (word map, item-hold rule, reclaim, advisory status, sentences as DESIGN-GAP). Each with its reversal condition in the plan. No decision goes against the PRD's literal text, so no `[human-review]` beyond rows 2.6 and 5.9–5.12.
5. **The two research `QUESTION:` lines are now `[human]` Progress rows** (5.9, 5.12) rather than handoff questions: each has a recommended answer the plan builds, and only the owner's acceptance is open.
