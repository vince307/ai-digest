# Handoff — `plan-usage-meter` (slice S-01)

Written by the `/10x-research` step of run `2026-11-28-m3`. Research is complete (`research.md`); nothing is planned
or implemented. The next agent must not read the plan windows from the documented top-level `rate_limit_info.utilization`
alone: on a plain `allowed` event it is absent (live), the two windows come in the undocumented `unifiedWindows` field
(fraction 0–1, `resetsAt` epoch seconds), which the parser must treat as `unknown` input.

## 1. State

| | |
|---|---|
| Branch | `feat/plan-usage-meter`, cut from `main` at `1eecf49` |
| Commits | 2 on the branch after this step (`docs(plan-usage-meter): change identity (autonomous run)`, `docs(plan-usage-meter): research`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the three files below changed) |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/plan-usage-meter/research.md` | research: source answer (types + bundle + 1 live call), repo capture points, store/rollback/backup shape, owner surface and DESIGN-GAP copy proposal, freshness proposal, 5-phase shape, open questions |
| `context/changes/plan-usage-meter/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/plan-usage-meter/handoff.md` | this handoff |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/plan-usage-meter` |
| live probe (scratchpad `probe/probe.mjs`, local login, no `ANTHROPIC_API_KEY`, absolute scratchpad `AI_DIGEST_ROOT`, no DB) | **1 call of 5**: one `rate_limit_event` `status:"allowed"` with `unifiedWindows.five_hour.utilization 0.23` and `seven_day 0.31`; usage API on the open query `rate_limits_available:true`, 23 / 32 (0–100), session cost 0 |
| bundle read (CLI binary 0.3.322) | emission rule `extractQuotaStatusFromHeaders` → `emitStatusChange` on derived change or window-part change; `lastEmittedWindowParts` empty per process |
| gate (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |
| `ls context/foundation/lessons.md` | absent (no lesson to apply) |

No deliberate break: nothing executable changed. No server was started; the probe process exited on its `result`.

## 4. Next command

`/10x-plan plan-usage-meter`

## 5. Open

- Production proof missing: the setup token (`CLAUDE_CODE_OAUTH_TOKEN`) was not observed; the plan adds ` plan=<n|record_failed>`
  on the `summarise:` closing line (`src/core/run-summarise.ts` `runSummarise`) and a `[human]` row for the first nightly run
  after deploy. Fallback if 0: usage API on the open query (`Query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET`).
- DESIGN-GAP: plan tiles on `src/app/dashboard/usage-card.tsx` `UsageCard` — copy proposal in `research.md` § G; `[human]`
  acceptance row in the plan.
- Freshness bounds (5 h: 30 min, 7 d: 6 h; `unknown` after `resets_at`) — proposal in `research.md` § H, `[human-review]`.
- Follow-ups: `2026-11-17-usage-metering` #5 closed by this slice; #6 in (phase 4); #4, #7 not fired (plan.db out of backup,
  idempotent 0001); `2026-11-16-chat-share-obs-fixes` usage-API note answered (not adopted, carried with a new trigger);
  `2026-11-26-summarise-failure-visibility` #1 ride-along candidate.
- Existing E2E texts/selectors of the card stay (`tests/e2e/usage.spec.ts` UM-E4, `tests/e2e/run-and-source-status.spec.ts`);
  `tests/e2e/support/engine-seed.ts` must delete `plan.db*`.

## 6. Autonomous decisions

1. **Source = `rate_limit_event` `unifiedWindows`, fallback top-level `rateLimitType`+`utilization`; usage API not adopted.**
   Why: arrives on every call that gets a response (bundle + live), zero extra fetch; the usage API needs a profile scope the
   setup token may lack, costs a fetch and is labelled unstable. Would change: production lines with `plan=0` while chat/summarise
   succeed, or a stable usage API in an SDK bump.
2. **Live calls: 1 (cap 5).** One call answered both sources; more would only repeat. Would change: the plan needing a
   json_schema (summarise) or `rejected` sample — the bundle shows the same emitter for all.
3. **Store = new `data/plan.db`, own track `plan-migrations/0001`, out of the backup, no readiness line.** Why: previous image
   never opens it; backup regexes and the Pi script unchanged; readiness consumers unchanged. Would change: the owner wanting the
   week of readings backed up (then follow-up #4 and the Pi script fire, `[human-review]`).
4. **Plan writes never feed the usage write breaker** (`src/core/usage/write-faults.ts`), since S-01 gates nothing. Would change:
   S-03 deciding a plan-store fault must close the guests' gate (it should, fail-closed — S-03's call).
5. **Phase shape: 5 coarse phases, only phase 5 touches UI/route (dashboard `/`) and runs the full e2e.** Would change: the plan
   merging phases 2–3 (one capture phase) if the shared parser makes them small.
