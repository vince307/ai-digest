# Handoff — `plan-usage-meter` (slice S-01)

Written by the `/10x-plan-review` step of run `2026-11-28-m3`. The plan is reviewed (VERDICT: PROCEED) and amended;
nothing is implemented. The next agent must keep plan writes away from `src/core/usage/write-faults.ts`, build
`planDbPath` on `engineRoot(env)` like `usageDbPath`, and keep every `rate_limit_event` outcome and journal word byte-equal.

## 1. State

| | |
|---|---|
| Branch | `feat/plan-usage-meter`, cut from `main` at `1eecf49` |
| Commits | 4 on the branch after this step (identity, research, plan, `docs(plan-usage-meter): plan review`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/plan-usage-meter/reviews/plan-review.md` | review report: 1 critical, 4 warnings, 3 observations, all triaged; `VERDICT: PROCEED` |
| `context/changes/plan-usage-meter/plan.md` | amended: Phase 5 spec renamed `plan-reading.spec.ts` in its own Playwright project before `chromium` (F1); `StatTile` wrapper `<div>` for `data-plan-*` (F2); `planDbPath` on `engineRoot` (F3); `dashboard-view.test.ts`, `status/usage.test.ts` named, seam rows on the two closing-line EREs only (F4); older fired follow-ups get status lines in the Phase 4 follow-ups file (F5); new `## Known risks` (F6, F7) |
| `context/changes/plan-usage-meter/plan-brief.md` | Phase 5 row updated for F1 |
| `context/changes/plan-usage-meter/change.md` | `status: planned → plan_reviewed` |
| `context/changes/plan-usage-meter/handoff.md` | this handoff |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/plan-usage-meter` |
| grounding (`ls`, `grep` of the plan's paths and symbols) | 12/12 paths (one test file absent, plan allows a new one), symbols ✓ |
| `grep plan.db/plan_db` over `src deploy scripts tests` on 1eecf49 | no hit: the previous image never names the file |
| `src/core/run-backup.ts` file list; wrapper/`ad-ops-root` greps for `usage=` | explicit list, no glob; no grep anchors on the closing `summarise:` tail |
| `playwright.config.ts` projects | `chromium.testIgnore` and `usage.testMatch` use unanchored `/usage\.spec\.ts/` (would catch `plan-usage.spec.ts`) → F1 |
| `src/core/db/read-only.ts` `readOnlyHandle` | caches one handle per path → deleting `plan.db` in a spec is invisible to the portal → F1 |
| Progress ↔ phase mapping, `Driver:` and `Full e2e in phase gate:` lines | 5 phases, Progress last, 34 rows; drivers tdd/tdd/tdd/impl/e2e and gates no/no/no/yes/yes checked right |
| gate (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |

No deliberate break: nothing executable changed. No server or background shell was started.

## 4. Next command

`/10x-tdd plan-usage-meter phase 1`

## 5. Open

- `[human]` rows (Step 6): 4.6 copy acceptance; 5.5 first nightly ` plan=` above 0 in production — blocks: S-03;
  5.6 freshness bounds 30 min / 6 h / unknown after reset — blocks: S-03. `[visual]` 4.7 dashboard card, both themes,
  1280/400/1000.
- `[human-review]` decisions in `plan.md` `## Autonomous decisions`: `plan.db` out of the backup; the freshness bounds.
- DESIGN-GAP: plan tiles and note on `src/app/dashboard/usage-card.tsx` `UsageCard` (Phase 4).
- Phase 3 edits `deploy/ops/ad-ops-root` `cmd_runs` (`plan_db=`): the ship's `DEPLOY_CMD` reinstall (`prod-reinstall-local.sh`) carries it.
- Phase 5 edits `playwright.config.ts` (new project `plan-reading`, `chromium` depends on it).
- Known risks in `plan.md` `## Known risks`: a Phase 4 E2E red in chat/share/preview specs → suspect Phase 3's fake event first.
- Follow-ups: `usage-metering` #5 and #6 closed by this slice; usage-API fallback carried; older fired triggers get status lines in `follow-ups/review-fixes.md` (Phase 4, F5).

## 6. Autonomous decisions

1. **Triage without asking** (skill Step 6/7 asks the user; contract rule 1): every finding decided by its recommended
   fix; CRITICAL and obvious WARNINGs fixed in `plan.md`, observations into `## Known risks`. Would change: a human in the loop.
2. **F1 fix = own Playwright project before `chromium`**, rejected: deleting `plan.db` in the spec (cached read handle),
   dropping the browser „unknown” case (loses the absent-store proof). Would change: the portal re-opening read handles per request.
3. **Phase 3 keeps `Full e2e in phase gate: no`** (no rendered UI or route file edited); the fake-event risk goes to
   `## Known risks`. Would change: Phase 3 editing a route or the chat pane.
4. **`onPlan` callback kept over research's outcome field** (checked: ≥6 return branches in the chat adapter, two
   attempts in summarise). Would change: a path where the callback fires after the reading is lost.
5. **No product decision overturned**: freshness bounds and backup exclusion already `[human-review]` with `[human]` rows.
