<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: audit-s09-fixes Implementation Plan

- **Plan**: context/changes/audit-s09-fixes/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-12-01
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 4 observations

Diff reviewed: `git diff 350d342...HEAD` (31 files; code: `src/core/portal/public-form.ts`, both doors,
`src/core/digest/edition.ts` and its three callers, `src/core/run-notify-failure.ts`, `deploy/engine-line-fixtures.ts`,
`deploy/systemd/ai-digest-run.sh`, `eslint.config.mjs`; docs `AGENTS.md`, `deploy/README.md`). Drift and the safety and
pattern scans were done in this session against the production diff and the test diff, not by subagents (the code diff
is small: about 200 production lines).

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Verification (re-run in this step, branch head `61b9841`)

| Suite | Result | Against the contract baseline (`350d342`) |
|---|---|---|
| `pnpm lint && pnpm format:check` | OK | = |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | OK | = |
| Vitest full (sandbox off) | 246 files / 4936 tests passed | 246 + 0 files, 4905 + 31 tests (31 = new rows of phases 1–3; no file added) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` | = |
| Full Playwright, `CI=true` | 140 passed (2.7m), no flaky, no retry | 140 + 0 |
| Migrations | none: `git diff --name-only 350d342...HEAD` has no path under `src/core/db/*migrations*` | = |
| Hook bypass | none: no `.claude/` path, no `settings.json` in the diff; no `--no-verify` in the log | — |

Deliberate break re-executed: `orphanedEditions` with the `sent_at` branch disabled (`if (weekSentAt == null || true)
return 0;` in `src/core/digest/edition.ts`) → 6 red: two `edition.test.ts` rows (Monday–Thursday send, Warsaw
boundary), the restore rows of `run-build-digest.test.ts` (2), `run-check-sent.test.ts` and `run-send.test.ts`;
restored, `git diff --quiet` clean. Meta-check: only the production rule was removed and every caller's restore row went
red, so the callers really pass `sentAt` and the phase-3 tests cannot pass without the production code (the handoff's
RED `expected +0 to be 1` reproduces).

Real wrapper and CLI, not fixtures (scratch paths under the session scratchpad, never `data/`, `AI_DIGEST_ROOT` always a
non-empty absolute path):

1. The real door handlers (`handleTesterRequest`, `handleSubscribe`, through `tsx`) with no Origin, `null`,
   `https://www.portal.invalid` and a lost SMTP reply printed exactly
   `portal: tester_request=refused reason=origin cause=absent|null|mismatch`, the same three for
   `newsletter_signup=`, and `portal: tester_request=uncertain stage=conn | Error ETIMEDOUT`; statuses 403/403/403 and
   `202 {}` (visitor behaviour unchanged); no address, note or Origin value in any line.
2. Those seven lines fed as the journal to the real `portal_count` + `portal_errors_line` (extracted verbatim from
   `deploy/systemd/ai-digest-run.sh`, only `run`/`unit_enabled`/`add_reason` stubbed):
   `run: mode=daily portal_errors=0 client_owner=0 skew=0 capped=0 thumb=0 faults=1 anon_errors=0 refused=0 restarts=0 oom=0 starts=0 dropped=0 door_failed=1 origin_mismatch=2`
   and reason `portal-errors`; only the `absent`/`null` lines → all zeros, no reason; a failed journal read →
   exactly `run: mode=daily portal_errors=unknown`.
3. Restore simulation on a scratch root: real `build-digest --tuesday` (W49, Tuesday 2026-12-01), week row marked sent
   Tuesday 05:00:05Z, `editions.db*` and `digest/2026-W49-2.md` deleted. Real CLI output:
   `check: week=2026-W49 sent at 2026-12-01T05:00:05.000Z by=week orphaned=1` (exit 1),
   `send: week=2026-W49 already sent at 2026-12-01T05:00:05.000Z; nothing sent by=week orphaned=1` (exit 1, automatic
   send), `build-digest: week=2026-W49 edition=2026-W49-5 already sent; nothing added by=week orphaned=1` (exit 1). The
   real `check_alerts` on the check output → `CHECK_ORPHANED=yes` (a plain `sent at` line → `no`); the `friday_alerts`
   ERE matches both the send and the build line.

Public write endpoints: Origin order unchanged (type → size → body → config → Origin), `originAllowed` keeps its result
for every case (derived from `originCause`; an unparsable `publicUrl` still allows nothing), the confirm/unsubscribe pages
(`required: false`) unchanged and uncounted, statuses and bodies byte-identical after the helper move.

Seam sweep (row 4.3): one `NO_STORE`/`JSON_TYPE`/`answer`/`accepted` definition (`public-form.ts`); both ERE copies
verbatim (containment test + the real run above); the fourteenth field in the wrapper, the fixture, the mail reader
(`PORTAL_ERRORS_LINE_RE`, `DOOR_FAILED_RE`, `ORIGIN_MISMATCH_RE`), `AGENTS.md` (2× „fourteen”) and `deploy/README.md`
§ 16 („czternaście pól”); `deploy/ops/ad-ops-root` parses no daily field (prints `run:` lines whole); no „thirteen”
left outside tests except the deliberate „a thirteen-field line” of `portalErrorClauses` (the previous wrapper);
`previous=orphaned` and `CHECK_ORPHANED_ERE` in both docs; follow-ups file written (#1 re-armed, #2 #3 closed, #4 new).

## Findings

### F1 — Two stacked DESIGN-GAP comments on the rewritten Friday sentence

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/run-notify-failure.ts `FRIDAY_SENTENCE["edition-orphaned"]`
- **Detail**: the old „new sentence proposed by the plan” comment stays above the new „rewritten by plan review F1”
  one. Both are true (the owner has not accepted the new text; row 3.10), so nothing misleads.
- **Fix**: drop the older line when the owner accepts row 3.10.
- **Decision**: RECORDED

### F2 — Build orphan line is a test literal, not a fixture entry

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/engine-line-fixtures.ts `FRIDAY_OUTCOME_LINES["edition-orphaned"]`
- **Detail**: the plan named the real send line and the real build line for the fixture; the type allows one `current`,
  so the build line lives as literals in `deploy/systemd/ai-digest-run.test.ts` (rows „an orphaned week on the build
  line…”). Both literal forms equal what the real CLI printed in this review (Verification 3).
- **Fix**: none needed; a second fixture key would only move the literal.
- **Decision**: RECORDED

### F3 — `weekSentAt` is optional with a `null` default

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/core/digest/edition.ts `orphanedEditions`
- **Detail**: a future caller that forgets the argument silently gets the file-only rule. All three real callers pass it
  (the break above proves it); the phase-3 handoff recorded the choice.
- **Fix**: make the parameter required in the next change that touches `orphanedEditions`.
- **Decision**: RECORDED

### F4 — Double blank line left by the helper move

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/tester/door.ts (after `FORBIDDEN_IN_NOTE`)
- **Detail**: cosmetic; Prettier's gate covers `src/app` only.
- **Fix**: remove one blank line on the next edit of the file.
- **Decision**: RECORDED

## Rows

- 4.3 [reviewer] seam sweep: performed above, passes → ticked.
- 1.8, 3.8, 4.4, 4.5 [reviewer] (CI at ship): stay open for the ship step. Each names its `ci-local` job and a line seen
  in `.ci-local/9cf14d8fd0c0b1854ab71e437ae2e24db188dae1/`: ops-check `ALL PASSED` and `PASS: timers not enabled by the
  installer`, gate `Test Files … 246 passed (246)`, e2e `140 passed (2.9m)` (all confirmed present in this step).
- 3.9 [reviewer] post-ship check line: only production can prove it → retagged `[human]` (post-ship) in plan.md.
- [human] rows 1.9–1.11, 2.4, 2.5, 3.10 untouched.

No rendered UI changed (`src/app`, `src/components`, `src/lib`, `src/proxy.ts`, `tests/e2e` absent from the diff): no
visual gate.

MERGE: CLEAR — no CRITICAL or WARNING; every automated criterion re-run green on the branch head; the open rows are CI-at-ship, post-ship or owner rows.
