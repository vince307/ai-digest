# Handoff — `plan-usage-meter` (slice S-01)

Written by the `/10x-tdd` step (phase 2) of run `2026-11-28-m3`. Phases 1–2 are committed (`cc55698`, `0cbef4b`); phases 3–5 remain.
The next agent must keep plan writes away from `src/core/usage/write-faults.ts` and keep every `rate_limit_event` outcome and journal word byte-equal.

## 1. State

| | |
|---|---|
| Branch | `feat/plan-usage-meter`, cut from `main` at `1eecf49` |
| Commits | phase 1 `cc55698`, phase 2 `0cbef4b`, plus handoff/Progress commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | see `grep -c '^- \[ \]' plan.md` (23 expected) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/summarise/agent.ts` (+ test) | `onPlan` opt, `rate_limit_event` branch in `attempt` |
| `src/core/run-summarise.ts` (+ test) | `recordPlan` dep, `planFor`, closing line ends ` plan=<n|record_failed>`; all full-line expectations gained ` plan=0` |
| `src/core/run-usage.ts` (+ test) | `planLines`: two `usage: plan …` lines (also after `usage: none`), `known=` on the week line |
| `src/core/db/week-cost.ts`, `src/core/status/usage.ts` (+ tests, `usage-card.test.ts` fixtures) | `known` count |
| `deploy/engine-line-fixtures.ts`, `AGENTS.md` | comment naming ` plan=` informational; docs |

## 3. Verification

| command | result |
|---|---|
| RED (existing code, new rows) | 35 failed; e.g. `AssertionError: expected 'summarise: ok=0 failed=1 exhausted=1 …' to match / plan=1$/` and `expected 'summarise: ok=1 failed=0 exhausted=0 …' to match / usage=ok plan=record_failed$/` (no missing-module failure: all modules existed) |
| GREEN | `vitest run src/core`: 131 files, 2218 tests passed |
| Break 1: `onPlan?.(readings)` removed in agent | red: `calls onPlan once with both windows of a rate_limit_event` only. Meta-check: the "no call"/"throwing onPlan" rows pass by nature; run-summarise rows call `opts.onPlan` from a fake summariser, so the adapter wiring is proven by the agent row alone |
| Break 2: ` plan=` moved before ` usage=` | red: 27 rows (every full-line expectation + the EREs rows) |
| Break 3: `usage: none` returns without plan lines | red: `an absent usage.db prints usage: none …` |
| lint, format:check, typegen + tsc | OK (after adding `known` to `usage-card.test.ts` fixtures) |
| Vitest | 210 files, 4005 tests (baseline 207 files; phase 1 +3; phase 2 adds 0 files, +9 tests). The last full run preceded the 2-line `usage-card.test.ts` type fix; `src/app/dashboard` re-run green |
| build, `scripts/portal-local.sh smoke 3100` | OK |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Wrapper / `deploy/ops` | unchanged (only a comment in `deploy/engine-line-fixtures.ts`) |

Refactor: none needed. Driver stays `tdd`; no redirect. No `ADAPT:`.

## 4. Next command

`/10x-tdd plan-usage-meter phase 3`

## 5. Open

- `[human]` rows (Step 6): 4.6 copy acceptance; 5.5 first nightly ` plan=` above 0 in production — blocks: S-03; 5.6 freshness bounds — blocks: S-03. `[visual]` 4.7 dashboard card.
- `[reviewer]` 1.6 image smoke line, 3.8 ops-check at ship.
- `[human-review]` decisions in `plan.md` `## Autonomous decisions`.
- DESIGN-GAP: plan tiles and note on `UsageCard` (Phase 4).
- Phase 3 edits `deploy/ops/ad-ops-root` (`plan_db=`); Phase 5 edits `playwright.config.ts`.

## 6. Autonomous decisions

1. **Gate prompts decided** (contract rule 1): commit the planned set only, stop after phase 2. Would change: a human in the loop.
2. **Plan-line format**: `utilization` is the rounded 0-100 integer; an `unknown` window (none, past reset) prints `-` for all figures; ` store=<word>` only for `busy|unavailable` (none/absent prints no suffix); plan lines go after the source lines and before the `usage: week=` line; `usage: none` prints plan lines then returns (no week line, as before). Would change: owner wants the week line after `usage: none`.
3. **`recordPlan` dep has the signature of `recordPlanReadings`** (env, readings, source, now). Would change: nothing.
4. **Rows 2.1–2.6 ticked in the second commit** with the phase sha (amend forbidden).
