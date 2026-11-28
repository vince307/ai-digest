# Handoff — `plan-usage-meter` (slice S-01)

Written by the visual gate step of run `2026-11-28-m3`, final pre-merge state written by the archive + ship step (2026-11-28): archived to `context/archive/2026-11-28-plan-usage-meter/`, roadmap S-01 `done`, then pushed and shipped.
The next agent must not change any existing card selector or text (`usage.spec.ts` UM-E4, `run-and-source-status.spec.ts`, `plan-reading.spec.ts` `data-plan-window` / `data-plan-freshness`); the remaining open rows are CI-at-ship and the owner's.

## 1. State

| | |
|---|---|
| Branch | `feat/plan-usage-meter`, cut from `main` at `1eecf49` |
| Commits | phases `cc55698`, `0cbef4b`, `4920abc`, `c4388f2`, `64ad644`; review fix `a0541e8`; review docs `b434727`; plus this step's `docs(plan-usage-meter): bramka wizualna` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-28-m3/run-log.md |
| `change.md` status | `archived` |
| `## Progress` rows remaining | 6 open (`grep -c '^- \[ \]' plan.md`): 1.6, 3.8, 5.4 `[reviewer] (CI at ship)`; 4.6, 5.5, 5.6 `[human]` |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/plan-usage-meter/reviews/visual-review.md` | the gate: frames, DOM checks, hand-checked 42 % / 17 % / age / reset, comparison, `VISUAL: PASS` |
| `context/changes/plan-usage-meter/screenshots/README.md` | capture method (Claude-in-Chrome, 400 px through a same-origin iframe), data, file table |
| `context/changes/plan-usage-meter/screenshots/*.png` | 13 frames: `unknown-{1280,1000,400}-{dark,light}`, `fresh-{1280,1000,400}-{dark,light}`, `fresh-400-dark-top` |
| `context/changes/plan-usage-meter/plan.md` | Progress row 4.7 ticked |
| `context/changes/plan-usage-meter/follow-ups/review-fixes.md` | #11: the „Dziś” tile value wraps at 1280/1000 px (pre-existing, usage-metering), `Trigger:` next edit of `usage-card.tsx` |

## 3. Verification

| command | result |
|---|---|
| `pnpm build` (branch head `b434727`) | OK |
| engine seed `tests/e2e/support/engine-seed.ts <scratchpad>/vis/root` | exit 0 |
| `scripts/portal-local.sh serve 3101` + `/api/health/ready` | `ready=yes`, `chat=fake` |
| unknown state, DOM | both tiles `data-plan-freshness="unknown"`, „brak odczytu”, no „0 %” |
| one fake chat turn on `/items/e2eVidClaim01` | „Odpowiedź gotowa.”; `plan.db` rows `five_hour 0.42`, `seven_day 0.17`, `origin=unified` |
| fresh state, DOM | „42 % · odczyt sprzed <1 min · reset 22:41”, „17 % · odczyt sprzed <1 min · reset wt 21:41”, both `fresh` |
| hand-check | 0.42→42 %, 0.17→17 %; age 13.4 s → „<1 min”; 21:41Z → 22:41 Warsaw; 2026-12-01 Tue 20:41Z → „wt 21:41” |
| horizontal scroll | `scrollWidth` = viewport at 1280, 1000, 400 |
| local gate (lint, tsc, Vitest, smoke, E2E) | not re-run: no code changed in this step (docs and screenshots only) |
| ports after the step | 3100–3103 empty (`lsof -ti`) |

## 4. Next command

none — shipped

## 5. Open

- `[reviewer] (CI at ship)` 1.6 (`image`, `^PASS: plan track in the image$`), 3.8 (`ops-check`, `^ALL PASSED$`), 5.4 (`e2e`, `^\s+[0-9]+ passed`, expect 115).
- `[human]` 4.6 copy acceptance (frames in `screenshots/` show the copy); 5.5 first nightly ` plan=` above 0 in production — blocks: S-03; 5.6 freshness bounds (`src/core/usage/plan.ts` `PLAN_STALE_MS`) — blocks: S-03.
- `[human-review]` decisions in `plan.md` `## Autonomous decisions` (not backed up; freshness bounds).
- DESIGN-GAP 18: plan tiles, details and note in `src/app/dashboard/usage-card.tsx` `PLAN_NOTE`/`PLAN_TILES`, awaiting row 4.6.
- Follow-ups: `follow-ups/review-fixes.md` #3, #4, #10 (two events per call; S-03), #11 (the „Dziś” tile wrap, `usage-card.tsx` `todayValue`).
- `deploy/ops/ad-ops-root` changed: the ship's reinstall carries it.

## 6. Autonomous decisions

1. **Claude-in-Chrome for every frame, 400 px through a same-origin iframe**: the desktop window stops at 500 px (`innerWidth` 500 after a 400 resize) and the profile names no mobile trick; the gate reference allows the iframe. Rejected: the Playwright fallback (Chrome answered). Would change: the extension not answering.
2. **Own SMTP sink on 3103 for the login link** (the E2E sink port, test-only) and the portal env copied from `playwright.config.ts`; no Playwright run. Would change: a port conflict on 3103.
3. **No fix for the „Dziś” tile wrap**: it predates the slice (usage-metering) and does not touch the plan tiles; recorded as follow-up #11. Would change: the owner calling it a defect of this card.
4. **Local gate not re-run**: the step changed no code. Would change: a fix commit.
5. **Archive despite 6 open Progress rows (3 automated, 3 manual)** (archive + ship step): the three `[reviewer] (CI at ship)` rows 1.6, 3.8, 5.4 are ticked by the ship step from the `ci-local` logs, and the `[human]` rows 4.6, 5.5, 5.6 are the owner's post-run checklist (Step 6), not a blocker (`RUN_HUMAN_CHECKPOINTS=end`). Row 4.7 carries no SHA suffix (its proof is `reviews/visual-review.md`, docs commit). SHA-repoint offer declined; Progress unchanged. Would change: a `[reviewer]` row disproved by its CI log (→ BLOCKED).
