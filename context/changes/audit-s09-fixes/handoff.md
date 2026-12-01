# Handoff — `audit-s09-fixes` (slice fix:audit-s09-fixes)

Written by the `/10x-impl-review audit-s09-fixes` step: the full plan (phases 1–4) is reviewed, every suite re-run on the branch head, `MERGE: CLEAR`. Next is archive, then ship; the four `(CI at ship)` rows and the post-ship/owner rows stay open and must not be ticked before their evidence exists.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-s09-fixes`, cut from `main` at `350d342` |
| Commits | `dd20cdd`…`61b9841` (p1 `a98a33c`, p2 `3b8a475`, p3 `2397f57`, p4 `b54c17e` + docs) + this step's docs commit; no fix commit (no CRITICAL/WARNING) |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-12-01-audit-s09-fixes/run-log.md |
| `change.md` status | `archived` (archive + ship step) |
| `## Progress` rows remaining | 10: (CI at ship) 1.8, 3.8, 4.4, 4.5; human 1.9, 1.10, 1.11, 2.4, 2.5, 3.9 (retagged post-ship), 3.10 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-s09-fixes/reviews/impl-review.md` | the review: APPROVED, 0 critical, 0 warnings, 4 observations, real-run evidence, `MERGE: CLEAR` |
| `context/changes/audit-s09-fixes/plan.md` | row 4.3 ticked; row 3.9 (and its phase-3 body line) retagged `[human]` post-ship |
| `context/changes/audit-s09-fixes/change.md` | status `impl_reviewed` |
| `context/changes/audit-s09-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK (baseline OK) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 246 files / 4936 tests passed = baseline 246 / 4905 + 0 files / +31 tests |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; `portal-local: ok` |
| `CI=true pnpm exec playwright test` (ports 3102/3103 free first) | 140 passed (2.7m), exit 0, no flaky, no retry = baseline 140 + 0; `portal-boundary.anon.spec.ts:35` passed (did not recur) |
| Migrations | none under `src/core/db/*migrations*` in `git diff --name-only 350d342...HEAD` |
| Hook bypass | none (no `.claude/` or settings path in the diff, no `--no-verify`) |
| Deliberate break | `src/core/digest/edition.ts` `orphanedEditions`: `sent_at` branch disabled → 6 red (`edition.test.ts` Mon–Thu and Warsaw-boundary rows, restore rows of `run-build-digest` ×2, `run-check-sent`, `run-send`); restored, `git diff --quiet`. Meta-check: only the production rule removed, every caller's restore row red → callers pass `sentAt`, the tdd RED `expected +0 to be 1` reproduces |
| Real door handlers (tsx, scratch root) | lines `tester_request=refused reason=origin cause=absent|null|mismatch` and the same for `newsletter_signup=`, `tester_request=uncertain stage=conn | Error ETIMEDOUT`; statuses 403×3 each, lost reply `202 {}`; no address/note/Origin value in a line |
| Real `portal_errors_line` (extracted verbatim from the wrapper) on those lines | `run: mode=daily portal_errors=0 client_owner=0 skew=0 capped=0 thumb=0 faults=1 anon_errors=0 refused=0 restarts=0 oom=0 starts=0 dropped=0 door_failed=1 origin_mismatch=2` + `portal-errors`; absent/null only → zeros, no reason; failed read → exactly `run: mode=daily portal_errors=unknown` |
| Restore simulation (scratch root, real CLI) | after `build-digest --tuesday`, week row sent Tue, `editions.db*` and `-2.md` removed: `check: week=2026-W49 sent at 2026-12-01T05:00:05.000Z by=week orphaned=1` (exit 1), automatic `send` `… already sent at …; nothing sent by=week orphaned=1` (exit 1), `build-digest: week=2026-W49 edition=2026-W49-5 already sent; nothing added by=week orphaned=1` (exit 1); real `check_alerts` → `CHECK_ORPHANED=yes` (plain line → `no`); `friday_alerts` ERE matches the send and build lines |
| (CI at ship) reference lines | present in `.ci-local/9cf14d8fd0c0b1854ab71e437ae2e24db188dae1/`: ops-check `ALL PASSED`, `PASS: timers not enabled by the installer`; gate `Test Files … 246 passed (246)`; e2e `140 passed (2.9m)` |

## 4. Next command

`none — shipped` (archived by the ship step; the `(CI at ship)` rows are ticked in the archived plan from the ci-local logs)

## 5. Open

- Ship rows `[reviewer] (CI at ship)`: 1.8 and 3.8 (ci-local ops-check `^ALL PASSED$`, `^PASS: timers not enabled by the installer$`), 4.4 (gate, expected `Test Files  246 passed (246)`), 4.5 (e2e, expected 140 + 0, no flaky: lesson).
- Human checklist: 1.9 `door_failed=` widened at threshold 1 (`deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.doorFailed`); 1.10 `origin_mismatch=` field (`PORTAL_ORIGIN_MISMATCH_MAX`); 1.11 post-ship first fourteen-field daily line; 2.4 clauses D/O (`src/core/run-notify-failure.ts` `DOOR_FAILED_CLAUSE`, `ORIGIN_MISMATCH_CLAUSE`); 2.5 `ADVISORY_SENTENCE["verdict-skew"]`; 3.9 post-ship check line without `edition-orphaned`; 3.10 `FRIDAY_SENTENCE["edition-orphaned"]`.
- Observations F1–F4 (impl-review.md): stacked DESIGN-GAP comment on `FRIDAY_SENTENCE["edition-orphaned"]`, build orphan line as a test literal, optional `weekSentAt` of `orphanedEditions`, double blank line in `src/core/tester/door.ts`; none blocks.
- Follow-ups: `context/changes/audit-s09-fixes/follow-ups/review-fixes.md` (#1 `readBoundedBody` re-armed, #4 Tuesday-resend false negative).
- Known flaky E2E: `tests/e2e/team-summary-share.spec.ts:39` (issue #143).

## 6. Autonomous decisions

- Drift and safety scans done in this session instead of two subagents: the production diff is about 200 lines and was read whole; would change: a larger diff.
- Observations F1–F4 recorded, not fixed (cosmetic or deliberate; a fix commit would only churn reviewed lines); would change: an owner wish to tidy before merge.
- Row 3.9 retagged `[human]` post-ship as the step prompt directs (only production shows the next check line); would change: nothing.
- No visual gate: `src/app`, `src/components`, `src/lib`, `src/proxy.ts`, `tests/e2e` absent from the diff.
