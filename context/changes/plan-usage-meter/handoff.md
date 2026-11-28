# Handoff — `plan-usage-meter` (slice S-01)

Written by the `/10x-tdd` step (phase 3) of run `2026-11-28-m3`. Phases 1–3 are committed (`cc55698`, `0cbef4b`, `4920abc`); phases 4–5 remain.
The next agent must keep plan writes away from `src/core/usage/write-faults.ts` and keep every `rate_limit_event` outcome and journal word byte-equal.

## 1. State

| | |
|---|---|
| Branch | `feat/plan-usage-meter`, cut from `main` at `1eecf49` |
| Commits | phase 1 `cc55698`, phase 2 `0cbef4b`, phase 3 `4920abc`, plus handoff/Progress commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | see `grep -c '^- \[ \]' plan.md` (16 expected) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/chat/agent.ts`, `src/core/settings/preview-agent.ts` (+ tests) | `onPlan?: PlanRecorder` input, called in the `rate_limit_event` branch before status handling, try/catch |
| `src/core/usage/record.ts` `bindPlan` (+ `src/core/usage/plan-record.test.ts`) | portal recorder; `portal: plan_db=error | <Name CODE>` once per binding; never touches the usage breaker |
| `src/core/chat/turn.ts`, `share.ts`, `src/core/settings/preview.ts` | wiring + `recordPlan` dep (`TurnDeps`, preview deps); rows in `usage-capture.test.ts`, `preview.usage.test.ts` |
| `src/core/chat/e2e-query.ts` (+ `query-source.test.ts`) | `planEvent`: one `allowed` event (5 h 0.42, 7 d 0.17) before every normal chat/share/preview answer |
| `deploy/ops/ad-ops-root` (+ `ad-ops.test.ts`) | `runs` word list gains `plan_db=` |
| `AGENTS.md` | portal capture and word documented |

## 3. Verification

| command | result |
|---|---|
| RED (stub `bindPlan` no-op, no adapter hook) | 16 failed; e.g. `AssertionError: expected [] to have a length of 1 but got +0` (agent onPlan rows), `expected [ 'allowed_warning' ] to deeply equal [ 'allowed', 'allowed_warning' ]` (query-source), `expected [ …(18) ] to deeply equal [ …(20) ]` (ad-ops runs) |
| GREEN | 211 files, 4024 tests passed |
| Break 1: `noteUsageWriteFault` added to `bindPlan` catch | red: `bindPlan > never feeds or resets the usage write breaker` (`expected 7 to be 2`); meta-check: the count 2+5 proves faults reach the breaker, the test pre-seeds 2 so a reset by success would also show |
| Break 2: chat adapter `onPlan` block moved after the `allowed_warning` line (the `rejected` return skips it) | red: `hands both windows … on a rejected event` (`expected [] to have a length of 1`); preview adapter has the same block and its own rejected row, not broken separately |
| Break 3: `plan_db=` dropped from the `ad-ops-root` alternation | red: `keeps the chat and share portal words …` (18 vs 20 lines) |
| lint, format:check, tsc, build, `scripts/portal-local.sh smoke 3100` | OK |
| shellcheck `deploy/ops/ad-ops-root` (docker) | clean |
| Vitest | 211 files, 4024 tests (baseline 207 files; phase 2 ended 210/4005; phase 3 +1 file, +19 tests) |
| E2E | full suite skipped (`Full e2e in phase gate: no`); `tests/e2e/item-chat.spec.ts` ran (the fake's new event runs under it): 11 passed |

Refactor: none needed. Driver stays `tdd`; no redirect. No `ADAPT:`. Inline (non-test) part: the `AGENTS.md` docs.

## 4. Next command

`/10x-implement plan-usage-meter phase 4`

## 5. Open

- `[human]` rows (Step 6): 4.6 copy acceptance; 5.5 first nightly ` plan=` above 0 in production — blocks: S-03; 5.6 freshness bounds — blocks: S-03. `[visual]` 4.7 dashboard card.
- `[reviewer]` 1.6 image smoke line, 3.8 ops-check at ship (needs the installer container test).
- `[human-review]` decisions in `plan.md` `## Autonomous decisions`.
- DESIGN-GAP: plan tiles and note on `UsageCard` (Phase 4).
- Phase 3 edited `deploy/ops/ad-ops-root`: the reinstall happens at ship via DEPLOY_CMD. Phase 5 edits `playwright.config.ts`.

## 6. Autonomous decisions

1. **Gate prompts decided** (contract rule 1): commit the planned set only, stop after phase 3. Would change: a human in the loop.
2. **`recordPlan` dep** added to `TurnDeps` (shared by share) and the preview deps, signature of `recordPlanReadings`, mirroring `recordUsage`. Would change: nothing.
3. **Plan event placement**: the fake yields the `allowed` plan event before the `allowed_warning` one on `[e2e:warning]`, so the existing warning row now looks for the status among events instead of the first event. Would change: nothing.
4. **Rows 3.1–3.7 ticked in the second commit** with the phase sha (amend forbidden); 3.8 is `[reviewer]`.
