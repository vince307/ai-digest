<!-- PLAN-REVIEW-REPORT -->
# Plan Review: portal-error-counting Implementation Plan

- **Plan**: context/changes/portal-error-counting/plan.md
- **Mode**: Deep (code checked inline by symbol, no sub-agent: the risky claims were few and each a direct read)
- **Date**: 2026-11-25
- **Verdict**: REVISE → SOUND after the in-plan fixes below
- **Findings**: 2 critical, 2 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING (F1, fixed) |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F1, fixed) |
| Blind Spots | WARNING (F3, F5) |
| Plan Completeness | WARNING (F2, F4, fixed) |

## Grounding

16/16 paths ✓ (`log.ts`, `client-error.ts`, `client-error/route.ts` + `route.test.ts`, `instrumentation.ts`,
`request-error.ts`, `record.ts`, `guards.ts`, `readiness.ts`, `engine-line-fixtures.ts`, `readiness-fixtures.ts`,
`ad-ops-root`, `prod-verify.sh`, `journal-seam.test.ts`, `usage-capture.test.ts`, `ai-digest-run.test.ts`,
`ad-ops.test.ts`, `prod-verify.test.ts`); symbols ✓ (`portalLog` `seen`/`suppressed`/`SEEN_MAX`, `rollWindow`,
`acceptClientError` `bad_body` before `rollWindow`, `ROUTE_TYPES`, `bindUsage` swallow, `restRefusal`/`StoreFault`/
`faultWord`, `optionalStoreLines` `version}/${version`, `portal_errors_line` five `grep -c`, `PORTAL_*_MAX`,
`mode_check` `chat-db`/`share-db`, `prod-verify.sh` `keys=(…)`, `portal_state` `portal_share_db=`,
`mode_portal_stopped` `exit=$code`, wrapper `portal: start tag=`, `settingsDbPath`/`settingsMigrationsDir`); every
allow-listed fault word exists in a call site (`chat_turn=error`, `*_db=error`, `db=unavailable`, four `db error`
heads, `share_send=${outcome}`, `test_mail=failed`, `settings_save=${word}`, `share_generate|settings_preview=failed
reason=error`, `manual_request kind=- result=io`); `Dockerfile` copies `src` and `src/core` whole and the two `deploy/`
fixtures, so no phase needs a `Dockerfile` edit ✓; brief↔plan ✓ (6 phases, same decisions); Progress↔Phase ✓
(43 rows, criteria 1:1, no checkbox outside Progress); Driver and `Full e2e in phase gate:` lines present and right
in all 6 phases (P1/P2/P4/P5 touch routes → yes; P3 deploy-only, P6 docs → no; P1–P5 `tdd`, behaviour absent; P6
`impl`; no `e2e` phase justified: no new browser-level risk). `context/foundation/lessons.md` absent.

Follow-ups whose `Trigger:` names this change (`fix:portal-error-counting`, `portal_errors_line`,
`acceptClientError`, `timer_line`): daily-guardian „OB-258 counting half”, „F4/F5”, „OOM read” → in scope (Phases 1–3);
`portal-error-alarms` F4/F5 → in scope; daily-guardian impl-review F4 (`timer_line`) → not fired (no `timer_line`
edit), now recorded in Phase 6 (F7). Product decisions checked against the contract policy: the four accepted
thresholds and anon `client_error` untouched, no new reason or mail sentence; every new counter/threshold/class, the
breaker numbers and the reused copy have `[human]` rows (1.7, 2.5, 3.5–3.10, 4.6, 4.7, 5.6, 5.7). Nothing overturned.

## Findings

### F1 — Exit flush cannot reach the route graphs' pending counts

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architectural Fitness / End-State Alignment
- **Location**: Critical Implementation Details; Phases 1–2
- **Detail**: `log.ts` keeps `seen`/`suppressed` and `client-error.ts` keeps `windows` as module variables. The repo
  itself records (`src/core/chat/active-turn.ts` comment, research § OB-178) that Next bundles route handlers and
  Server Actions as separate module graphs of one process; `instrumentation.ts` is a third. The `exit` listener
  `register()` installs would call the instrumentation graph's `flushPortalLog`/`flushClientErrorDrops`, which hold
  none of the route graphs' `chat_turn=…`, `client_error` or `db error` pending counts, so the „process exit flushes
  the rest” promise of the Desired End State (OB-261) would silently not hold. The plan applied `globalThis` only to
  the breaker.
- **Fix (applied)**: Phase 1 moves both states onto `globalThis[Symbol.for(…)]` slots (the `active-turn.ts`
  pattern); new Critical Implementation Details bullet; test rows 1.1/1.2 prove sharing across two module instances.
- **Decision**: FIXED

### F2 — „Sweep first” contradicts the unchanged `suppressed=` row

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Critical Implementation Details „`portalLog` flush words”; Phase 1 row 1.1
- **Detail**: The contract flushed every expired key at the start of each call; the current call's own key, once
  its window has expired, would therefore always be flushed as `repeats=n` and its new occurrence printed plain —
  `suppressed=` would never print again, while row 1.1 requires it unchanged. An implementer would meet two
  contradicting red rows. Also unspecified: whether `dedup: false` calls sweep.
- **Fix (applied)**: the sweep skips the current call's key (it keeps today's `suppressed=` path) and runs on every
  call, `dedup: false` included.
- **Decision**: FIXED

### F3 — `usage_db=write_fault` outlives a fixed fault

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 4/5, Critical Implementation Details „Readiness store words”
- **Detail**: readiness prints `write_fault` while the count is ≥ 3 (closed or half-open); only a successful write or
  a restart resets it. With no chat use, the daily check alarms `usage-db` each morning after the disk was fixed.
- **Fix (applied)**: recorded in `## Known risks` with the alternative; the owner decides through row 5.7.
- **Decision**: ACCEPTED (Known risks)

### F4 — `faults=` also counts turn-level `chat_turn=error`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 § 1
- **Detail**: the ERE `chat_turn=error( |$)` matches not only the route's catch but every turn `turn.ts` `logTurn`
  finishes with status `error` (`reason=auth`, `cause=timeout|deadline`, `reason=<Error name>`). The plan described
  only the route catch; seam rows and the owner's row 3.5 did not name the wider set.
- **Fix (applied)**: Phase 3 contract names both writers and the excluded statuses; row 3.5 text names `reason=auth`.
- **Decision**: FIXED

### F5 — A stop with a failed inspect is no restart

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 `restart` ERE
- **Detail**: `mode_portal_stopped` prints `exit=unknown|running` when `docker inspect` fails; the digit-only ERE skips
  it. `OnFailure=` still mails a failed run.
- **Fix**: recorded in `## Known risks`.
- **Decision**: ACCEPTED

### F6 — Phase 3 „Engine image affected: no” is loose

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 Overview
- **Detail**: `deploy/engine-line-fixtures.ts` is `COPY`ed into the image (`Dockerfile`), so its content changes the
  image; no import changes, so the binding lesson needs no `Dockerfile` edit, and impl-review's image smoke covers it.
- **Fix**: none needed.
- **Decision**: RECORDED

### F7 — Not-fired follow-ups not recorded

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 6 § 2
- **Detail**: the daily-guardian impl-review F4 (`Trigger:` next edit of `timer_line`) and four conditional items were
  judged only in `change.md`; the plan's follow-up file would not say why they stay open.
- **Fix (applied)**: Phase 6 § 2 lists them as not fired, each with its reason.
- **Decision**: FIXED

### F8 — Phase 5 is the heaviest phase

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 5
- **Detail**: four harnesses (readiness, wrapper, `ad-ops`, verify) plus shared fixtures. Each change is small and
  pattern-following (`chat_db`/`share_db` precedent), so one fresh agent can finish it; folding Phase 6 into it (the
  plan's own „would change”) would overload it. Six phases kept.
- **Fix**: none.
- **Decision**: RECORDED

VERDICT: PROCEED — the approach holds against the code; the two critical gaps (cross-graph log/limiter state, sweep vs `suppressed=`) are fixed in plan.md and the rest is recorded.
