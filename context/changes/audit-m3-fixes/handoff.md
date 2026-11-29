# Handoff — `audit-m3-fixes` (slice fix:audit-m3-fixes)

Written by the `/10x-tdd audit-m3-fixes phase 5` step of run `2026-11-29-audit-fixes`. Phases 1 (`10dd205`), 2 (`a886c0f`), 3 (`ec885a7`), 4 (`bf7cdcb`) and 5 (`c63f7fc`) are committed; phase 6 is open. Do not change the two byte-identical lines (`run: mode=daily
portal_errors=unknown`, `run: mode=check engine_db=… usage_db=…`). Watch `team-summary-share.spec.ts:39` in the full E2E (flaky under load, no issue open).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-m3-fixes` |
| Commits | `10dd205` (p1), `a886c0f` (p2), `ec885a7` (p3), `bf7cdcb` (p4), `c63f7fc` (p5), docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is NOT yet set (unchanged: `plan_reviewed`) |
| Progress rows remaining | phase 1: 1.6-1.8 (reviewer/human); phases 2-4 automated rows ticked; phase 5 automated 5.1-5.7 ticked, 5.8 [visual] and 5.9 [reviewer] open; phase 6 open |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/usage/plan.ts` | `parsePlanEvent` (`{readings, unparsed}`; date must be valid, `utilization` 0..`MAX_UTILIZATION` 1.5; unknown shape = 1), `planReadingsOf` wraps it, `PlanRecorder(readings, note?)` |
| `src/core/chat/agent.ts` | `failedSuccess` (last assistant `error` -> auth/limit/error, `stop_reason` max_tokens/model_context_window_exceeded/refusal -> `stop_<r>`, empty text -> `empty`), `AUTH_ERRORS` + `verification_required`, `cloud_credential_error`; `lastAssistantError` cleared by a later error-free assistant message |
| `src/core/settings/preview-agent.ts`, `src/core/summarise/agent.ts` | same success-branch check (preview), `onPlan(readings, {unparsed})` when readings or unparsed |
| `src/core/usage/record.ts` | `bindPlan` logs one `portal: plan_db=unparsed source=<s>` per binding, writes nothing for an empty event |
| `src/core/run-summarise.ts` | closing line ends ` plan=<n> plan_events=<n> plan_unparsed=<n>` |
| `src/core/db/plan.ts`, `src/core/status/plan.ts`, `src/app/page.tsx`, `src/app/dashboard/usage-card.tsx` | `PlanRead` keeps `code`; `readPlanStatus(env, now, log?)` logs a deduped `plan_db=<busy|unavailable> \| <CODE>` only when `log` is given (page passes `{}`, the CLI none); tiles show „Silnik pracuje”/„Niedostępne” and `data-plan-store` |
| tests | `plan.test.ts` (`parsePlanEvent`), `chat/agent.test.ts`, `preview-agent.test.ts`, `summarise/agent.test.ts`, `chat/share.test.ts` (real adapter, max_tokens), `plan-record.test.ts`, `status/plan.test.ts`, `usage-card.test.ts`, `run-summarise.test.ts`, `db/plan.test.ts`, scan/seam STATE rows, `tests/e2e/plan-reading.spec.ts` (`data-plan-store`) |
| `context/changes/audit-m3-fixes/plan.md` | Progress rows 5.1-5.7 ticked with sha |

## 3. Verification

- RED (assertions): `plan.test.ts` `expected { readings: [], unparsed: +0 } to deeply equal { readings: [], unparsed: 1 }` and `RangeError: Invalid time value`; chat adapter `expected { kind: 'complete', …(3) } to match object { kind: 'error', …(1) }` (stop_reason max_tokens); `expected { kind: 'complete', text: 'x' } to match object { kind: 'auth' }` (verification_required); usage-card, status and bindPlan rows red on missing text/line. A stub `parsePlanEvent` (no behaviour) was the only scaffolding.
- GREEN: `vitest run` (sandbox off) 243 files / 4808 tests (baseline after p4 243/4775, +33 tests, 0 files). lint, format:check (one prettier fix), next typegen + tsc, build, smoke 3100 OK.
- E2E (`Full e2e in phase gate: yes`): run 1 and run 2 failed `team-summary-share.spec.ts:39` (the stopped answer completed before Stop; page snapshot shows the answer complete; 95 passed, 41 did not run); isolated runs: 1 failed, 1 passed; run 3 full: 137 passed (baseline 137, +0). Load average was 5-8 on the machine. No GitHub issue is open for that spec: reported, not accepted as a known flaky.
- Deliberate breaks: (1) `BAD_STOP_REASONS` check disabled -> 8 rows red, all stop_reason rows (chat x3 + records row, preview x3, share real-adapter), the assistant-error rows stayed green: the stop_reason row does not pass through `assistantError`; restored. (2) `planDetail` returned `PLACEHOLDER.none` for unknown -> `plan-reading.spec.ts` PU-E1 red (`Expected substring: "brak odczytu"`, received `Plan: okno 5 h—Brak pomiarów`); restored. Meta-check: break 1 proves the check is its own branch; break 2 proves the E2E reads the rendered copy, not only the unit.
- Not run: 5.8 [visual], 5.9 [reviewer] post-ship. The `Next.js … unstable value new Date()` lines in the Playwright build output appear on every build, not new.

## 4. Next command

`/10x-tdd audit-m3-fixes phase 6`

## 5. Open

- `[human]` rows: 1.7 threshold 1 for `door_failed=`; 1.8 SMTP classification by `err.command`; 6.12 FRIDAY_SENTENCE proposals.
- `[reviewer]` 1.6 ops-check at ship; `[visual]` 5.8 (scratch engine root: unreadable `plan.db`, held lock); `[reviewer]` 5.9 post-ship `plan_events`/`plan_unparsed` counts.
- Flaky `tests/e2e/team-summary-share.spec.ts` first test (Stop vs fake completion timing) failed 2 of 3 full runs here and 2 in phase 1; no issue open; the lesson says open one or have the owner accept before ship.
- `plan_events` counts events that called `onPlan` (readings or unparsed), not every `rate_limit_event`; a top-level rejection event without utilization counts as 1 unparsed (informational only).
- Earlier open items of the plan review (SDK `max_output_tokens` behaviour, re-armed follow-ups for phase 6, PR #142 lessons) unchanged.

## 6. Autonomous decisions

- Mixed phase: TDD for operations/door/ERE/wrapper; inline scaffolding = `startSink({ onMailFrom })`. Driver stays `tdd`.
- Commit: one commit with the planned set only, message `feat(...)` (production code dominates), docs follow-up for shas/handoff; stopped after phase 1.
- `onReason` callback instead of a result object (ADAPT above). `[human-review]` unchanged: threshold 1, `RCPT TO`-only rejection.
- First E2E run with 2 unrelated flakes not accepted; reran the whole suite once, green.
- Phase 2: mixed phase not needed (all testable), `Driver: tdd` kept. Commit message `feat(...)`. New `guests_db=error op=<w>` heads are counted in `faults=` via the ERE (both copies). `confirmLoginLink` split into two `try` blocks so an owner-store fault keeps the owner words. `portal-readiness.anon.spec.ts` updated in place.
- Phase 3: mixed phase not needed, `Driver: tdd` kept. Commit `feat(...)`. The new check line is printed under the same condition as the engine line. `guests-lost`/`newsletter-lost` use `check_fail` directly, stamp write failure follows `stamp_failed`. No `ADVISORY_REASONS` change.
- Phase 4: mixed phase not needed, `Driver: tdd` kept. Commit `test(...)`. TEMPLATES table hand-kept. `plan_db=unavailable` stays a state word; `newsletter_db=unavailable` is a fault.
- Phase 5: mixed phase not needed, `Driver: tdd` kept (no stub beyond `parsePlanEvent`). Commit `feat(...)` (production dominates). Reading `stop_reason` from the result message (sdk.d.ts `SDKResultSuccess`/`SDKResultError` `stop_reason: string | null`); the recovered-retry rule uses a separate `lastAssistantError`, the `is_error` branch keeps the sticky `assistantError`. `readPlanStatus` logs only with an explicit `log` argument so the `usage` CLI stays free of `portal:` lines. An event of another window type (`seven_day_opus`, `overage`, …) is not counted unparsed; an event with no usable window of an unknown shape is. The existing test "does not call onPlan for an event without windows" was changed (a top-level `five_hour` event without utilization now calls it with `[]` and `{unparsed: 1}`). Preview does not apply the empty-text check (its answer is structured output). Wrapper EREs did not need a change (existing `plan=` rows with the new tail still match). Row 5.7 ticked with the flake named in the row; the orchestrator decides whether that stands.
