# Handoff — `portal-error-counting` (slice fix:portal-error-counting)

Written by `/10x-plan-review portal-error-counting` (run `2026-11-24-audit-fixes-3`). The plan is reviewed
(`VERDICT: PROCEED`), fixed in place (2 CRITICAL, 2 of 2 WARNINGs handled) and nothing is implemented. The next agent
must not get wrong: `portalLog`'s `seen`/`suppressed` and `client-error.ts`'s `windows` move onto `globalThis` slots in
Phase 1 (separate Next module graphs, plan-review F1), and the expired-key sweep never flushes the current call's own
key (so `suppressed=` keeps printing, F2).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-counting`, cut from `main` at `02bd102` |
| Commits | 4 (`89601c0` identity, `01bd73d` research, `5f569cf` plan, this step's `docs(portal-error-counting): plan review`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 43 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-error-counting/reviews/plan-review.md` | review report: 8 findings (2 CRITICAL, 2 WARNING, 4 OBSERVATION), verdict PROCEED |
| `context/changes/portal-error-counting/plan.md` | fixed: Critical Implementation Details (sweep skips current key; new „Process-wide log and limiter state” bullet), Phase 1 contracts + rows 1.1/1.2, Phase 3 `chat_turn=error` writers + row 3.5 text, Phase 6 not-fired follow-ups, new `## Known risks` |
| `context/changes/portal-error-counting/change.md` | `status: plan_reviewed` |
| `context/changes/portal-error-counting/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-error-counting` |
| `ls -l` of 16 plan paths | all exist |
| Symbol reads | `log.ts` module-level `seen`/`suppressed`; `client-error.ts` module-level `windows`, `bad_body` before `rollWindow`; `active-turn.ts` comment on separate module graphs; `request-error.ts` `ROUTE_TYPES`; `record.ts` `bindUsage`; `guards.ts` `restRefusal`/`StoreFault`/`faultWord`; `readiness.ts` `optionalStoreLines` `version}/${version`; wrapper `portal_errors_line`, `portal_ready`, `mode_check`, `mode_portal_stopped`, `portal: start tag=`; `ad-ops-root` `portal_state`; `prod-verify.sh` `keys=(…)`; `turn.ts` `logTurn` |
| Fault words vs call sites (grep over `src`) | every allow-listed word has a writer; `chat_turn=error` has two (route catch + `turn.ts`) → F4 |
| `Dockerfile` `COPY` lines | `src`, `src/core`, `src/lib`, `deploy/manual-fixtures.ts`, `deploy/engine-line-fixtures.ts`: no phase needs a `Dockerfile` edit |
| Progress ↔ criteria | 43 rows, 1:1 per phase after the edits; Driver and `Full e2e in phase gate:` lines right in all 6 phases |
| Gate suites | not run: docs-only step. Baseline from the contract, inherited, unverified: `02bd102` unit 202 files / 3751 tests, e2e 113 passed |
| Deliberate break | none (no test written) |

## 4. Next command

`/10x-tdd portal-error-counting phase 1`

## 5. Open

- `[human]` rows (owner checklist, `plan.md` Progress): 1.7 cookie-presence caller; 2.5 new contents of `portal_errors=`;
  3.5 `faults=` 3 (now incl. every finished `chat_turn=error`, e.g. `reason=auth`); 3.6 `anon_errors=` 5; 3.7
  `refused=` 3; 3.8 `restarts=`/`oom=` 1; 3.9 `starts=`/`dropped=` informational; 3.10 repeats fold into accepted
  counters; 4.6 breaker 3 faults / 15 min; 4.7 reuse of `unavailable` copy; 5.6 `settings-db` alarm; 5.7 `usage-db`
  alarm + `write_fault` external.
- `[reviewer]` rows: 4.5, 5.5, 6.4, 6.5 (image build + `scripts/image-smoke.sh` at impl-review), 6.6 (CI `ops-check`),
  6.7 (after deploy).
- Known risks (`plan.md` `## Known risks`): `usage_db=write_fault` persists until a successful write or restart (F3,
  row 5.7); `exit=unknown` stops uncounted as restarts (F5).
- Assumption to check in Phase 2: `process.on("exit")` fires on the container's SIGTERM path.
- Follow-ups to write in Phase 6 (`follow-ups/review-fixes.md`): as in plan Phase 6 § 2, now including the not-fired
  list (daily-guardian impl-review F4 `timer_line`, etc.).
- No DESIGN-GAP added.

## 6. Autonomous decisions

- **F1 fixed in the plan, not deferred**: log/limiter state onto `globalThis` in Phase 1. Rejected: flushing from
  every graph's own exit listener (one listener per graph, harder to prove, still needs a guard per graph). Would
  change: evidence that instrumentation and routes share one module instance in the standalone build (then the slot is
  harmless but unnecessary).
- **F2 resolved as „sweep skips the current key”**, keeping `suppressed=` meaning unchanged for the wrapper. Rejected:
  dropping `suppressed=` in favour of `repeats=` only (changes an existing line format older wrappers read).
- **F3 accepted as a Known risk**, not changed: `write_fault` while count ≥ 3 is the honest state; the owner decides on
  row 5.7. Would change: owner preferring the word only while the gate is closed.
- **F4 widened the stated scope** rather than narrowing the ERE to `reason=error`: an auth or deadline failure of an
  owner turn is a caught fault the alarm should see. Would change: owner on row 3.5 wanting only the route catch.
- **Six phases kept** (F8): Phase 5 is the heaviest but pattern-following; folding Phase 6 into it would overload it.
- **Verdict PROCEED** (not RETHINK): the approach is sound against the code; all fixes are local edits.
