<!-- PLAN-REVIEW-REPORT -->
# Plan Review: usage-metering Implementation Plan

- **Plan**: context/changes/usage-metering/plan.md
- **Mode**: Deep (claims checked inline against the code and the pinned SDK types; no sub-agent)
- **Date**: 2026-11-17
- **Verdict**: REVISE, then SOUND after the fixes below were applied to plan.md
- **Findings**: 1 critical, 7 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING |
| Blind Spots | WARNING |
| Plan Completeness | FAIL (F1), PASS after the fix |

## Grounding

Paths: 17/17 that the plan modifies exist (`summarise/agent.ts`, `run-summarise.ts`, `chat/agent.ts`,
`settings/preview-agent.ts`, `chat/e2e-query.ts`, `engine-seed.ts`, `run-settings.ts`, `portal/readiness.ts`,
`settings/page.tsx|actions.ts|copy.ts`, `chat/status-copy.ts`, `app/page.tsx`, `status/runs.ts`,
`home/ai-digest-pull.sh`, `deploy/README.md`, `cli.ts`).

Symbols: 12/12 found (`restRefusal`, `warsawMidnight`, `chatAvailability`, `runAvailability`, `readSettingsState`,
`setModelRow`, `FILTER_BOUNDS`, `readRunStatus`, `optionalStoreLines`, `logTurn`, `logShare`, `logPreview`). One missing
symbol is assumed by the plan: `nextWarsawMidnight` (F5). brief↔plan consistent. The Phase 3 row of the brief was
updated with F1.

Checked holding:
- `openDatabase` sets WAL and `busy_timeout = 5000`.
- Engine and portal both run as `USER node` (uid 1000; Dockerfile, wrapper tmpfs `uid=1000`) on the same bind-mounted
  `root/data`.
- The backup `step backup no no 300 backup` has no env today, so the (ii′) opt-in is needed and sufficient.
- No deploy script parses `meta`. `ad-backup` has no file list. The `ad-ops-root` readiness parser's `db=*` case does not
  match `usage_db=…`.
- `SDKResultSuccess` and `SDKResultError` both carry `usage`, `modelUsage` and `total_cost_usd` (0.3.322).
- `chat/agent.ts` uses `maxTurns: 1`.
- Seed and project chain are as the plan says.

## Findings

### F1 — Phase 3 is not independently green, and its E2E flag is wrong

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Phase 3 / Phase 4 §2, decision 3
- **Detail**:
  - Phase 3 adds `pool_day | pool_thread` to `Refusal`/`Availability`, but the view type and copy were in Phase 4.
  - `src/app/items/[id]/chat-props.ts` `availabilityView` ends `return { state: avail.state }`, typed `AvailabilityView`.
    `AvailabilityView` (`chat/types.ts`) has no pool states, so `tsc` fails in Phase 3.
  - `availability-copy.ts` `stateBlock` is an exhaustive switch with no default.
  - `chatProps` (chat-props.ts) and `share-props.ts` call `chatAvailability` at render time, so a `restRefusal` change
    alters what the item page and share page render. Phase 3 therefore needs `Full e2e in phase gate: yes`.
- **Fix**: Phase 3 gains §5 "View state and refusal copy": `types.ts`, `availabilityView`/`chatProps` folding
  `pool_thread` over an ok availability, and `stateBlock`, `pausedText`, `REFUSAL_TEXT` and `previewEndText`. Phase 3
  becomes `Full e2e: yes`, and Phase 4 keeps the meter, cards, CLI and readiness. Progress 3.1, 3.3 and 4.1 were
  retitled, decision 3 is annotated, and the brief is updated.
- **Decision**: FIXED

### F2 — "log by error origin" has no mechanism

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 3 §2
- **Detail**:
  - Every catch around the guards logs one fixed word today: `chat_db=error` in `turn.ts`, `share.ts` and
    `chat-props.ts`, and `settings_db=error` in `preview.ts`.
  - The plan's success case "`usage.db` too_new → `usage_db=error`" therefore cannot pass without an origin tag, and the
    implementer would have to invent one.
- **Fix**: the pool readers throw `StoreFault{store}`. `faultWord(e, fallback)` is used at all five catch sites, with a
  case per word.
- **Decision**: FIXED

### F3 — Zeroed SDK error results would read as measured 0

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 §3
- **Detail**:
  - `sdk.d.ts` types `modelUsage`/`usage`/`total_cost_usd` as required on both result variants. It says crash and
    startup-error results "may carry zeroed values".
  - The plan's only "none" case is "neither field", which exists only for the E2E fake.
  - A real crash result (`error_during_execution`, both fields present, all 0, or `modelUsage: {}`) would be stored as
    `measured=full` with tokens 0. That is the "0 shown as measured" risk the brief names.
- **Fix**:
  - An empty `modelUsage` falls back to `usage`.
  - `is_error` with all four counts 0 gives `measured: "none"` with null counts and null cost.
  - Case built from the type's shape.
- **Decision**: FIXED

### F4 — The partial stream sample can lose the input count

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 §3 `usageOfStream`
- **Detail**:
  - "The last `message_start`/`message_delta` usage" is underspecified.
  - `BetaMessageDeltaUsage` types `input_tokens` and the cache fields as `number | null`, so a stopped turn's "last
    delta" can carry only output tokens.
- **Fix**: accumulate per message. Start from `message_start` usage and overlay the non-null delta fields. Case added.
- **Decision**: FIXED

### F5 — `nextWarsawMidnight` does not exist; "no new Warsaw helper"

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 §2
- **Detail**:
  - Only `warsawMidnight` (the latest midnight at or before) exists in `guards.ts`.
  - A naive `+24 h` is wrong on DST days.
- **Fix**: `until = warsawMidnight(warsawMidnight(now) + 36 h)`, with cases on both DST switch days.
- **Decision**: FIXED

### F6 — First-writer race on `usage.db` migration

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 §1
- **Detail**:
  - `open.ts` `migrate` reads `user_version` outside the (deferred) migration transaction.
  - `usage.db` is the first file that two containers can create. A chat turn's `finally` can straddle the wrapper's
    `run-active` marker while `summarise` makes its first write.
  - The loser gets "table calls already exists" → `MIGRATION_FAILED`. In the engine that is harmless (`record_failed`).
    In the portal it is a one-off fail-closed `unavailable`.
- **Fix**: `CREATE TABLE/INDEX IF NOT EXISTS` in `0001_usage.sql`, plus a case for a second apply at `user_version` 0.
  `at` is defined as write time, compared as ISO text, so a call straddling midnight counts in the new day.
- **Decision**: FIXED

### F7 — The E2E pool spec can be split by `fullyParallel` or masked by the chat pause

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 6 §1
- **Detail**:
  - `playwright.config.ts` has `fullyParallel: true`, so the dependent UM-E1 to UM-E4 tests need
    `describe.configure({ mode: "serial" })`.
  - `item-chat.spec.ts`'s `[e2e:limit]` leaves the chat-wide pause. `paused` (and `budget`) come before `pool_day`, and
    `share`/`settings` already call `clearChatPause()`.
  - Leak check: the `usage` project ends the chain. No project depends on it, and `anon` runs beside it but makes no
    turn. A lowered day pool therefore cannot reach another spec, and each run has its own `mkdtemp` dir.
- **Fix**: serial mode and `clearChatPause()` in `beforeAll`, and reviewer row 6.3 extended. Budget headroom is recorded
  in `## Known risks`.
- **Decision**: FIXED

### F8 — The image-smoke edit sits in Phase 1, which builds no image

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 §4 / Phase 5
- **Detail**: Phase 1 changes `scripts/image-smoke.sh`, but only Phase 5 runs the image build and smoke.
- **Fix**: the image-smoke line moves to Phase 5 §1. Phase 1 keeps `next.config.ts` only.
- **Decision**: FIXED

### F9 — Thread pool keyed by a reusable id

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 §2 `sumThreadTokens`
- **Detail**:
  - `threads.id` is `INTEGER PRIMARY KEY` without AUTOINCREMENT.
  - If `chat.db` is recreated while `usage.db` survives, a new thread can inherit an old sum.
  - No product path deletes a thread.
- **Fix**: recorded in `## Known risks`, with an optional `at >= thread.created_at` guard.
- **Decision**: ACCEPTED

### F10 — Follow-ups fired but not listed; busy waits in the nightly batch

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5 §3, Critical Implementation Details
- **Detail**:
  - `2026-11-10-video-verdict-summary` #8 (its trigger is "the next edit of `src/core/summarise/`") fires. It is the
    same open set as filters-prompts-model #5.
  - `2026-11-13-portal-backup-watch` #4 (its trigger is "the next edit of `cmd_runs`") fires on the `usage_db=` edit.
    It is already met, because the allow-list has `run: mode=portal `.
  - Every other firing trigger is covered by change.md's table and Phase 5. The "Revisit the usage API" deferral holds:
    no SDK bump, and no `rate_limit_event` edit.
  - Each engine write can block 5 s (`busy_timeout`). Chat is refused during scheduled runs, so the worst case stays far
    below the 3600 s step timeout.
- **Fix**: both follow-ups are added to the Phase 5 list. The busy-wait bound is recorded in `## Known risks`.
- **Decision**: FIXED (follow-ups), ACCEPTED (busy waits)

## Focus checks with no finding

- **Nightly safety.**
  - The recorder is optional and try/caught at the adapter and caller, and it is the first statement of the result
    branch.
  - The summarise classification is untouched (`attempt`'s branches only gain a call).
  - The exit-code case compares against the same batch without a fault.
  - The engine imports no guard, and a case proves summarise is never pooled.
  - Same uid, WAL, one synchronous INSERT, never across an await.
- **Pool correctness.**
  - The check happens before the call (`threadPoolRefusal` after `readThread`, before `startAssistantMessage`), and the
    case counts fake `query` calls.
  - It fails closed via throw → `unavailable`, and `absent` gives the defaults.
  - Share and preview are day-pool only. The crossing turn finishes, and `refuse()` maps the words to `paused`.
  - Refused turns write no message, so `CHAT_DAILY_TURNS` is not inflated.
  - Unmetered `none` rows count 0 tokens and are counted in `unmeasured`.
- **Data honesty.**
  - Every attempt is recorded, including init-auth returns through the per-call `finally`.
  - `summaries.cost_usd` is read as "ostatnia udana próba" beside `usage.db`'s all-attempts total, with no backfill and
    no migration.
- **Rollout.**
  - The old installed wrapper never passes the flag. Without it the file set and SHA256SUMS are unchanged, and
    `meta` is unparsed by the deploy scripts. So the first 05:00 `summarise` that creates `usage.db` cannot break the
    03:30 backup.
  - The Pi `pull-stamp` case and the rollback (the old image never opens `usage.db` and ignores the keys and the flag)
    are correct.
- **E2E flags.**
  - Phase 5 truly changes no rendered UI, route, seed or fake: the seed is in Phase 2 and readiness in Phase 4. `no` is
    right.
  - Phase 1 `no` is right: packaging only, and the first portal write is in Phase 2.
  - Phases 2, 3 (after F1), 4 and 6 are `yes`, and the `e2e` phase comes after the seam sweep.
- **Progress.** One `## Progress` heading. Criteria bullets and rows agree per phase: 4/5/4/4/6/7. There are no
  checkboxes outside Progress.

VERDICT: PROCEED — the approach is sound; one critical phase-boundary defect (F1) and seven narrow warnings were fixed in plan.md, and two observations went to Known risks.
