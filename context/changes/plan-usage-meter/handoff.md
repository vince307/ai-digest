# Handoff — `plan-usage-meter` (slice S-01)

Written by the `/10x-implement` step (phase 4) of run `2026-11-28-m3`. Phases 1–4 are committed (`cc55698`, `0cbef4b`, `4920abc`, `c4388f2`); phase 5 (e2e) remains.
The next agent must not change any existing card selector or text (`usage.spec.ts` UM-E4, `run-and-source-status.spec.ts`); the plan tiles are found by `data-plan-window` / `data-plan-freshness`.

## 1. State

| | |
|---|---|
| Branch | `feat/plan-usage-meter`, cut from `main` at `1eecf49` |
| Commits | phase 1 `cc55698`, phase 2 `0cbef4b`, phase 3 `4920abc`, phase 4 `c4388f2`, plus handoff/Progress commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 11 open (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/app/dashboard/usage-card.tsx` (+ test) | `UsageCard({usage, plan})`: `PlanTiles` (two `StatTile`s in wrappers with `data-plan-window`/`data-plan-freshness`, note `PLAN_NOTE`) in the ok and placeholder branches; week tile „, koszt znany dla <n>” when `known < summaries`; DESIGN-GAP 18 comment lists the proposed copy |
| `src/lib/usage-format.ts`, `src/lib/warsaw-clock.ts` (+ tests) | `formatPercent`, `formatAge`, `warsawWeekdayClock` (client-safe) |
| `src/app/page.tsx`, `dashboard-view.tsx` (+ test) | `readPlanStatus` read beside usage, prop `plan` |
| `tests/e2e/support/engine-seed.ts` | seed deletes `plan.db*` |
| `context/changes/plan-usage-meter/follow-ups/review-fixes.md` | new: #5/#6 closed, usage-API carried, older follow-ups' status lines |
| `change.md`, `AGENTS.md` | proposed copy bullet; plan bullet gains the surfaces and seed |

## 3. Verification

| command | result |
|---|---|
| Deliberate break: `<PlanTiles>` removed from the placeholder branch | red: `a fresh plan reading …` (the `none` render lacks the tile) and `an unknown reading is the dash …`; meta-check: the ok-branch assertions in the same rows stay satisfied, so the red comes from the placeholder branch alone; restored, 8 passed |
| lint, format:check, typecheck, build, `scripts/portal-local.sh smoke 3100` | OK |
| Vitest | 211 files, 4029 tests (baseline 207 files; phase 3 ended 211/4024; phase 4 +0 files, +5 tests: 4 card rows, 1 format row) |
| E2E (full, `Full e2e in phase gate: yes`) | 113 passed (baseline 113 + 0); no existing selector or text changed; Phase 3's fake event raised no red in chat/share/preview specs (plan Known risk F6 cleared) |
| Seam sweep | `planReadingsOf`/`classifyPlanReading` defined once in `src/core/usage/plan.ts`, used by the adapters and `status/plan.ts` only; `plan.db` named in `db/plan.ts`, the seed, docs and `scripts/image-smoke.sh` (a smoke path, noted in follow-up #4); no stale comment found in `usage-card.tsx`, `extract.ts`, `record.ts`, `e2e-query.ts` |

Driver `impl`; no `ADAPT:`. Ports 3100–3103 free at the end.

## 4. Next command

`/10x-e2e plan-usage-meter phase 5`

## 5. Open

- `[human]` rows: 4.6 copy acceptance; 5.5 first nightly ` plan=` above 0 in production — blocks: S-03; 5.6 freshness bounds — blocks: S-03. `[visual]` 4.7 dashboard card (both themes, 1280/400/1000 px; fresh needs one fake chat turn, unknown is the fresh seed).
- `[reviewer]` 1.6 image smoke line, 3.8 ops-check at ship, 4.8 seam sweep (done by this step, needs the reviewer's tick).
- `[human-review]` decisions in `plan.md` `## Autonomous decisions`.
- DESIGN-GAP: plan tiles, details and note on `UsageCard` (comment in `usage-card.tsx`, change.md bullet), awaiting row 4.6.
- Phase 3 edited `deploy/ops/ad-ops-root`: the reinstall happens at ship via DEPLOY_CMD. Phase 5 edits `playwright.config.ts`.

## 6. Autonomous decisions

1. **Gate prompts decided** (contract rule 1): commit the planned set only, stop after phase 3. Would change: a human in the loop.
2. **`recordPlan` dep** added to `TurnDeps` (shared by share) and the preview deps, signature of `recordPlanReadings`, mirroring `recordUsage`. Would change: nothing.
3. **Plan event placement**: the fake yields the `allowed` plan event before the `allowed_warning` one on `[e2e:warning]`, so the existing warning row now looks for the status among events instead of the first event. Would change: nothing.
4. **Rows 3.1–3.7 ticked in the second commit** with the phase sha (amend forbidden); 3.8 is `[reviewer]`.
5. **Phase 4 gate prompts decided**: commit the planned set only, stop after phase 4. Would change: a human in the loop.
6. **`formatPercent` uses a no-break space** (`23 %`) like `formatTokens`, so server and browser text match. Would change: the owner wants a plain space.
7. **7 d reset shows the Polish short weekday** through a small map in `warsaw-clock.ts` (no locale data). Would change: a different abbreviation set.
8. **Plan tiles sit below the three usage tiles** (above the per-source list), and below the placeholder tile in the placeholder branch. Would change: the owner's layout preference at the visual gate.
