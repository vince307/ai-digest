<!-- PLAN-REVIEW-REPORT -->
# Plan Review: audit-fixes-ob158 Implementation Plan

- **Plan**: context/changes/audit-fixes-ob158/plan.md
- **Mode**: Deep (claims checked in code by this step directly; local Node 22 probes of the error shapes; read-only `ssh ad-ops runs`)
- **Date**: 2026-11-17
- **Verdict**: SOUND (after the fixes below)
- **Findings**: 0 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F1, fixed in plan) |
| Plan Completeness | WARNING (F2, F3, fixed in plan) |

## Grounding

10/11 paths ✓ (`src/core/blogs/http.test.ts` does not exist: the plan already says "or the existing test file"; no
test file covers `transportTags`/`getBounded` today, so it is a new file — fine), symbols ✓ (`transportTags`,
`causeChain`, `describeError` level-0 precedent, `sourceCause`, `checkFeed`, `createGuardedFetch` `hop` reject, `turn.ts`/
`share.ts` `execute` `maxTimer`/`withDeadline`/`words.cause`/`turn.end` branch, `endTurn` first-wins, `stopTurn`,
`ad-ops-root` `portal_state`/`portal_ready`/`cmd_status`, wrapper `portal_ready` chat parsing, `READINESS_FIXTURES`,
`install-ops.test.sh` key loop, `prod-verify.sh` token loop, `prod-deploy-local.sh` exit pass-through), brief↔plan ✓,
Progress↔Phase ✓ (4 phases, 5/5/7/9 rows, 1:1 with success criteria; Driver and Full e2e lines present and right).

## Focus checks (step prompt)

- **OB-158 leak:** `transportTags` will emit only `name` + string `code`/`syscall` from `causeChain` (never a message);
  the Node error message carrying the host (`getaddrinfo ENOTFOUND h`) cannot reach a tag. `source_add` journal words
  stay `cause=<fixed word>`. Channel path: `YouTubeError` has no `code`, undici `TypeError` none → unchanged.
- **Collector byte identity:** `getBounded` runs on global `fetch` only (`collect-blogs.ts`, `page.ts`); probed: undici
  level 0 `TypeError` has no `code`, a timeout is a `TimeoutError` DOMException with a numeric `code` (dropped) →
  lines unchanged. Only `run-add-source.ts`/`operations.ts` use `createGuardedFetch`.
- **Real error shapes (probed, Node 22.22):** guarded refused `Error ECONNREFUSED connect`, reset `Error ECONNRESET read`,
  TLS-to-plain `Error EPROTO write`, guarded timeout `AbortError` with string `code: "ABORT_ERR"` (cause TimeoutError).
  Two differ from the plan → F1.
- **OB-147:** the words fit the `ad-ops-root` `cmd_runs` filter (prefix `chat_turn=`/`share_generate=`, fixed words);
  the Friday check reads no `chat_turn` line; `reason=` and stored values untouched by contract and pinned by rows.
  Stop vs disconnect: `use-chat-stream.ts`/`use-share-stream.ts` `await stopTurnAction(turnId)` before `abort.abort()`
  and `endTurn` is first-wins → `stopped` is told apart. `turn.end.reason === "error"` only from the timer and the
  `withDeadline` callback; the timer always fires first, so keeping `deadline` from `outcome.cause` is right.
- **OB-149 rollout safety:** new sha verified against the old `ad-ops-root` → keys missing → notice, exit unchanged ✓;
  `sed -n 's/^portal=//p'` does not match `portal_chat=` ✓; no new exit code, `prod-deploy-local.sh` passes 1/3/4/5
  through ✓; exit table consistent with the `db=` EXTERNAL list (only `DB_TOO_NEW` deliberately differs, justified);
  dark chat / token choices never exit 1 (`no_token` quiet, `api_key`/`fake` external, `error` notice). `bin=missing` →
  exit 1 is right: production history shows a binary-less image (`cause=msg_native_cli_binary_for`, fixed by a later
  image). Parsers kept in step by `READINESS_FIXTURES`; `ad-ops-root` output stays fixed words (regex `[A-Za-z_]{1,32}`
  or `none|unknown|other`); `cmd_status`, `cmd_runs` and the wrapper not edited.
- **Follow-ups with a firing Trigger:** `db-offsite-backup` #4 / `portal-readiness-classify` (`cmd_status`) — not
  fired (only `portal_state` is edited), re-deferred with a live trigger in Phase 4 ✓; `portal-login-readiness` "two
  parsers" — honoured by the shared fixtures ✓; `chat-share-obs-fixes` `execute` duplication — fires, deferral justified
  (two-line change, both pinned) ✓; `automatic-friday-run` #13 (ad-ops-root) already closed ✓; `db=version_mismatch`
  ride-along conditional ✓.

## Findings

### F1 — Two guarded-path error shapes differ from the plan's assumption

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 1 — Tests; Key Discoveries
- **Detail**: (a) The planned TLS row (`https://` to the local plain-HTTP server → `tls`) cannot go green: Node rejects
  with `Error EPROTO write`, and `EPROTO` is not in `sourceCause`'s `tls` regex → `other`. (b) The Key Discovery "timeouts
  keep their tags" holds only for undici; on the guarded `node:http` path the abort error is Node's `AbortError` with a
  string `code: "ABORT_ERR"`, so the `add-source` detail becomes `feed request failed (AbortError ABORT_ERR)` (cause
  still `timeout`). No row pinned it.
- **Fix**: TLS row through `addSource` with a `feedFetch` rejecting with the raw level-0 `CERT_HAS_EXPIRED` shape (no
  cert fixture exists); add a guarded-timeout row (`AbortError ABORT_ERR` → `timeout`); correct the Key Discovery;
  `EPROTO` recorded in `## Known risks` (a classification change, out of scope like OB-129).
- **Decision**: FIXED (plan.md Phase 1 contract, success bullet 2, Key Discoveries, Desired End State, Known risks; brief risk line)

### F2 — Per-key classification of the chat keys left implicit

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 — Verify rule
- **Detail**: The contract says "each key is classified independently" but the table mixes combined states
  (`disabled` + `no_token`), leaving e.g. `portal_chat=disabled` alone or `portal_chat_reason=none` to guesswork.
- **Fix**: Added per-key word lists (quiet / external / image / notice) above the table.
- **Decision**: FIXED

### F3 — Stale expected production values in the `[human]` row

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 — Manual Verification (row 4.9)
- **Detail**: The row expected `disabled`/`no_token`; `ssh ad-ops runs` shows `chat_turn=complete` and
  `share_generate=draft` on 2026-11-16, so the token is set and the expected state is `enabled none found ok ok`.
- **Fix**: Expected values corrected in the Phase 4 bullet (Progress title unchanged).
- **Decision**: FIXED

### F4 — `portal_chat_db=busy` gives EXTERNAL (exit 3)

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 — exit table
- **Detail**: Same rule as `db=busy`; right after a deploy no turn writes, so unlikely. Recorded in `## Known risks`.
- **Decision**: ACCEPTED

### F5 — Friday check and verify disagree on `DB_TOO_NEW` by design

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 4 — Autonomous decisions
- **Detail**: Wrapper alarms `chat-db`; verify gives a notice. Justified (a second rollback cannot fix it). Recorded.
- **Decision**: ACCEPTED

### F6 — Phase sizing

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phases 1–4
- **Detail**: Each phase is green alone and fits one agent; Phase 3 (parser + fixtures + installer test) and Phase 4
  (verify rule, ~20 table rows, runbook, follow-ups) are separate review surfaces; merging would make Phase 4 too wide.
  No change.
- **Decision**: DISMISSED (no change needed)

VERDICT: PROCEED — the approach is sound and grounded in code; three warnings (guarded-path error shapes, per-key verify lists, stale expected values) are fixed in plan.md, the rest recorded in Known risks.
