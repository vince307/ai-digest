<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Environment failures never spend attempts; send catches up unsent older weeks

- **Plan**: context/changes/env-failures-and-unsent-week/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-11
- **Verdict**: APPROVED (after fixes in `5dee094`)
- **Findings**: 1 critical (fixed), 1 warning (fixed), 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (after F1 fix) |
| Scope Discipline | PASS |
| Safety & Quality | PASS (after F1, F2 fixes) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence observed in this review

- Gate re-run on `63878da` (before fixes): `pnpm lint` 0; typegen + `tsc` 0; Vitest 41 files / 879 tests (baseline 41 / 849, +0 files, +30 tests from P1–P3); `pnpm build` 0.
- Gate re-run on `5dee094` (after fixes): lint 0; tsc 0; Vitest 41 / 881 (849 + 30 + 2 review tests); build 0.
- No migration: `git diff --name-only main...HEAD` lists no `*.sql`, no `src/core/db/migrations/`; `primary.ts`, `fallback.ts`, `chain.ts`, `attempts.ts` untouched. No `.claude/`, `.github/` change; no `--no-verify` in the branch's commit messages.
- Live check (row 1.6), copied database under the scratchpad (`AI_DIGEST_ROOT=<scratchpad>/env-live`, guarded non-empty), `HTTPS_PROXY=HTTP_PROXY=http://127.0.0.1:9`, `NODE_USE_ENV_PROXY=1`, two runs, each:
  `stopped: 3 videos failed in a row (blocked=0 error=3)` /
  `transcripts: ok=0 no_captions=0 unavailable=0 age_restricted=0 blocked=0 error=3 degraded=0 exhausted=0 uncounted=3`, exit 1;
  rows after run 1 and run 2: `NBCM_ZoWZo8|error|0`, `qIWB1yMsqRo|error|0`, `uLGxb4F3SyI|error|0` (attempts unchanged).
  Each line ended `counted=pending`. `data/ai-digest.db` mtime 1794351681 before and after. Note: local `yt-dlp` is absent, so the fallback failed with `spawn yt-dlp ENOENT`; the primary failed with `ECONNREFUSED` through the dead proxy, so the outage is environmental on both mechanisms.
- Deliberate break re-executed (Phase 3 uncertain-week protection, the break that stayed green in its planned form): (A) remove `beginSend`'s auto `uncertain` return only → `digests.test.ts` "auto beginSend on an uncertain week … returns uncertain" red; `run-send` cases stay green (the `refuse` check before compose still blocks). (B) disable `refuse`'s `sendStartedAt` branch only → 4 `run-send.test.ts` cases red, including "an uncertain older week raises an alarm and is never sent" (the alarm line is missing: `beginSend` still refuses, so no mail). (C) both → 5 red, and the older uncertain week is mailed. Meta-check: each of the two guards is pinned by its own test, and the "never sent" behaviour is proven by the run-send case counting the server's received messages (`fake.messages` length 1, subject W46). Restored; `git status` clean.
- Owner decisions checked against code and tests: full outage spends no attempt (transcripts live + "an outage … leaves every row at its previous attempts"; summarise "env, env, env" leaves no `summary_failures` row); a lone video failing among passes still counts (`settle` after `pending.pass()`); `ATTEMPT_LIMIT` = 3 unchanged; an uncertain older week alarms with exit 1 and is never auto-sent (break above); a certain older week is sent oldest first before the current (W44, W45, W46 case); explicit `send <week>` goes through the same `sendOneWeek` body with `mode = "explicit"`, unchanged logic.
- Seams: `pending-failures.ts` changed only in `eb699ab` (P1); P2 reused it without changing its semantics; one rule-R implementation, two runner-specific `settle` closures (`countAttempt` vs `recordFailure`). No stale comment found.

## Findings

### F1 — `error_max_turns` classed as environment for real CLI results

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence / Safety & Quality
- **Location**: src/core/summarise/agent.ts `createAgentSummariser` `attempt` (the `environment` expression)
- **Detail**: The classifier checked `m.is_error` before the subtype. The bundled CLI (`claude-agent-sdk-darwin-arm64@0.3.322` binary) builds `error_max_turns` results with `is_error:!0` (verified by grepping the binary), and those carry no `api_error_status`, so they fell into `status == null` → environment. The plan's Critical Implementation Details class `error_max_turns` as item. The tests used the `result()` fixture without `is_error`, hiding it. Effect: a video hitting max turns alone would never be counted (rule R pending, dropped at a pass-less end).
- **Fix**: classify by subtype first when `m.subtype !== "success"`; added the case "the bundled CLI sets is_error on error subtypes: the subtype still decides the class" (red before the fix: `expected true to be false`).
- **Decision**: FIXED — `5dee094`

### F2 — `record=failed` failure could be counted on an older row

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/run-transcripts.ts `runTranscripts` batch `catch` / `pending.add`
- **Detail**: When the catch's own `recordAttempt` threw (`record=failed`), the id still went to `pending`; a later pass ran `countAttempt` on any older `blocked`/`error` row and could push it to `exhausted` for an attempt never stored. Plan Phase 1: "the `record=failed` case still goes on and is not counted".
- **Fix**: an `unrecorded` flag keeps such a failure out of `pending`; added "record=failed over an older failing row: a later pass does not count the unstored failure" (red without the fix, green with).
- **Decision**: FIXED — `5dee094`

### F3 — `runSend` outer catch drops the worst code

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/run-send.ts `runSend` outer `catch`
- **Detail**: an unexpected throw after older weeks were sent exits 2 with a line naming no week; `sent` lines are already out. Not a safety issue.
- **Fix**: follow-up #6 in `follow-ups/review-fixes.md`.
- **Decision**: DEFERRED (follow-up #6)

### F4 — `unsentOlder(...).sendStartedAt` has no runtime reader

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/db/digests.ts `unsentOlder`; src/core/run-send.ts older-week loop
- **Detail**: the plan said the loop decides on `sendStartedAt`; the code re-reads the row and uses `refuse` (equivalent, and the break above proves it). The widened field is read only by tests.
- **Fix**: follow-up #7.
- **Decision**: DEFERRED (follow-up #7)

### F5 — `uncounted=` can over-report after a throw following an `ok` record

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/run-transcripts.ts `runTranscripts` batch `catch`
- **Detail**: if `attempt()` stored an `ok` row and then threw, the video is pending as `error`; `countAttempt` returns `undefined` for the `ok` row (no double count), but `uncounted=` includes it.
- **Fix**: follow-up #8.
- **Decision**: DEFERRED (follow-up #8)

## Progress rows

- Ticked by this review: 1.6 (live check above), 1.7, 2.6, 3.7.
- Left for ship: 4.6 `[reviewer] (CI at ship)` — proven by `scripts/ci-local.sh --log <PR head sha> gate`, line `Test Files  41 passed (41)` (expected tests 881) and no `Test Files .*failed`.
- Left for the maintainer: 4.7, 4.8, 4.9 `[human]` (product readings; not blocking merge).

MERGE: CLEAR — the one critical (F1) and one warning (F2) are fixed in 5dee094 with red-then-green tests, every suite is green (41 files / 881 tests), the live dead-proxy check spent no attempt over two runs, and only the ship CI row and [human] rows remain.
