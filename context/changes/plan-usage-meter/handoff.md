# Handoff — `plan-usage-meter` (slice S-01)

Written by the `/10x-tdd` step (phase 1) of run `2026-11-28-m3`. Phase 1 is committed (`cc55698`); phases 2–5 remain.
The next agent must keep plan writes away from `src/core/usage/write-faults.ts` and keep every `rate_limit_event`
outcome and journal word byte-equal.

## 1. State

| | |
|---|---|
| Branch | `feat/plan-usage-meter`, cut from `main` at `1eecf49` |
| Commits | phase 1 `cc55698` plus this handoff/Progress commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 29 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/db/plan-migrations/0001_plan.sql` | `readings` table, CHECKs, index |
| `src/core/db/plan.ts` (+ `plan.test.ts`) | `planDbPath`, `recordPlanReadings`, `withPlanRead`, `latestPlanReadings`, `closePlanDbs` |
| `src/core/usage/plan.ts` (+ `plan.test.ts`, `recordings/rate-limit-event.json`) | `planReadingsOf`, `classifyPlanReading`, `PLAN_STALE_MS`, `PlanRecorder` |
| `src/core/status/plan.ts` (+ `plan.test.ts`) | `readPlanStatus` |
| `next.config.ts`, `scripts/image-smoke.sh`, `AGENTS.md` | track in the bundle, `PASS: plan track in the image`, store bullet |

## 3. Verification

| command | result |
|---|---|
| RED (stubs throwing / zero bounds) | 25 failed, 1 passed; assertion: `expected { five_hour: +0, seven_day: +0 } to deeply equal { five_hour: 1800000, … }` (`PLAN_STALE_MS` row) |
| GREEN | 3 files, 26 tests passed on the first implementation |
| Break 1: `unifiedWindows` branch disabled | red: 3 rows (`reads both windows of the recorded live event`, top-level fallback, zero/units) |
| Break 2: `>=` at the stale bound | red: `is fresh up to the bound and stale one millisecond past it` |
| Break 3: reader via `openDatabase` instead of `readOnlyHandle` | red: `a newer user_version is unavailable for the reader` only. Meta-check: the "reader creates nothing" row stays green because `withPlanRead` checks `existsSync` first; the too-new row is what proves the read-only opener |
| lint, format:check, typegen + tsc | OK |
| Vitest | 210 files passed, 3996 tests: baseline 207 files + 3 files (26 tests) |
| build, `scripts/portal-local.sh smoke 3100` | OK; port 3100 freed |
| E2E | skipped (`Full e2e in phase gate: no`) |
| `image-smoke.sh` | `bash -n` only; Docker run is row 1.6 `[reviewer]` at ship |

Refactor: none needed. Driver stays `tdd`; no `tdd → impl` redirect. No `ADAPT:`.

## 4. Next command

`/10x-tdd plan-usage-meter phase 2`

## 5. Open

- `[human]` rows (Step 6): 4.6 copy acceptance; 5.5 first nightly ` plan=` above 0 in production — blocks: S-03;
  5.6 freshness bounds 30 min / 6 h / unknown after reset — blocks: S-03. `[visual]` 4.7 dashboard card, both themes.
- `[reviewer]` 1.6 image smoke line, 3.8 ops-check at ship.
- `[human-review]` decisions in `plan.md` `## Autonomous decisions`: `plan.db` out of the backup; freshness bounds.
- DESIGN-GAP: plan tiles and note on `UsageCard` (Phase 4).
- Phase 3 edits `deploy/ops/ad-ops-root` (`plan_db=`); Phase 5 edits `playwright.config.ts`.

## 6. Autonomous decisions

1. **Gate prompts decided** (contract rule 1): commit the planned set only, stop after phase 1. Would change: a human in the loop.
2. **Stub-first RED**: first run failed on thrown "not implemented" stubs; the quoted assertion is the `PLAN_STALE_MS` row. Would change: nothing.
3. **Rows 1.1–1.5 ticked before the commit**, sha appended in the handoff commit (amend forbidden). Would change: nothing.
4. **Parser takes the first `unifiedWindows` object as authoritative**: when present but yielding no valid window the top-level fallback is NOT used (plan: fallback only when absent). Would change: production showing events with a broken `unifiedWindows` and a valid top level.
5. **Test fixture is the full event** (`rate-limit-event.json`), reset times as plain numbers (1795000000 s), no account data.
