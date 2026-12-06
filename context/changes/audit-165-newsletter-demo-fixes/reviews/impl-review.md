<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: audit-165-newsletter-demo-fixes

- **Plan**: context/changes/audit-165-newsletter-demo-fixes/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-12-06
- **Verdict**: APPROVED (after the fixes below)
- **Findings**: 0 critical, 3 warnings, 4 observations
- **Reviewed head**: `93d395d0` (diff `f185e03...93d395d0`); fixes in the commit `fix(audit-165-newsletter-demo-fixes): poprawki z przeglądu implementacji`

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | WARNING (F2 before the fix: full E2E red on the known flaky #143; F7: production-only proofs) |

## Evidence (observed in this step)

| Command | Result |
|---|---|
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled, nothing else running) | 270 files / 5513 tests passed — baseline 267 / 5372 at `f185e03` + 3 files (`deploy/readiness-names.test.ts`, `src/app/dashboard/demo-tile.test.ts`, `src/app/guests/demo-contacts.journal.test.ts`) and +141 tests; re-run after the review fixes: 270 / 5513 (F1 adds an assertion, not a test) |
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `pnpm build` / `scripts/portal-local.sh smoke 3100` | OK / `portal-local: ok` |
| `CI=true pnpm exec playwright test` (run 1 and run 2, ports 3102/3103 free) | `1 failed / 50 did not run / 102 passed` both times: `team-summary-share.spec.ts:39` (issue #143) failed all three attempts (timeout on the „Zatrzymaj” click), and the 50 tests of every project chained after `share` (settings, usage, manual, guests, demo, feedback, subscribers, list-delivery, demo-sample) never ran |
| same spec alone | `1 failed / 6 did not run / 53 passed` |
| full suite with the #143 de-flake (F2) | `153 passed (2.9m)` — baseline 153 at `f185e03`, delta 0, no `flaky` line; the spec alone after the final edit `60 passed` |
| `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` | `ALL PASSED` |
| shellcheck (AGENTS.md command, v0.11.0) | clean, exit 0 |
| Migration tracks | `git diff --name-only f185e03...HEAD -- 'src/core/db/*-migrations/'` empty: no migration |
| Hooks | `.claude/settings.json` and `.claude/hooks/*` mtimes predate the run (Oct/Nov); no `--no-verify` trace; no bypass |
| Deliberate break re-executed | `src/core/newsletter/check.ts` `runCheck`: the `started` test replaced by a never-true compare → `check.test.ts` „every expected subscriber has a row but one is still started: partial reason=started, exit 1” red (`AssertionError: expected +0 to be 1`); restored, 16/16 green. Meta-check: the break removes only the `started` branch and the row that names it goes red, so the row proves the branch, not the totals |

Seams checked across phases: p1's run-active refusal (`runConfirm` → `runActiveMarker`, the same reader as the chat guard; the wrapper writes `$APP_DIR/root/data/run-active`, the manual run writes none) does not conflict with p2's per-subscriber check (no shared state) or p3's readiness fields; `NEWSLETTER_CHECK_ERE` and both `PORTAL_ERROR_EREs` copies equal (equality tests green); `PORTAL_DEMO_DB=unknown` beside each of the 3 `PORTAL_EDITIONS_DB=unknown` resets; `ad-ops-root` `portal_ready` arm and `portal_state` key order match the wrapper (`readiness-names.test.ts`); `portal_editions_db` has no other reader than `ad-ops-root` and `prod-verify.sh`; every `CHECK_SENTENCE` key is a literal `check_fail`; `deliveries` has `PRIMARY KEY (edition, subscriber_key)`, so `rows = states.size` equals the old `COUNT(*)`. No write endpoint changed (the two props builders only gain an owner-only log line).

## Findings

### F1 — Duplicated words in the newsletter failure mail intro

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/core/run-notify-failure.ts` `INTRO["ai-digest-newsletter.service"]`
- **Detail**: Phase 2 wrote „— następne uruchomienie następne uruchomienie wznowi wysyłkę: …” into owner-facing mail copy; the test only checked the two tail fragments, so the doubled phrase passed.
- **Fix**: Remove the duplicate and pin the joined phrase in `src/core/run-notify-failure.test.ts` (newsletter failure mail row).
- **Decision**: FIXED (review commit)

### F2 — Full E2E red on the known flaky #143, hiding 50 tests (guests, demo among them)

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Success Criteria
- **Location**: `tests/e2e/team-summary-share.spec.ts` test „no entry link before a complete answer…”
- **Detail**: Issue #143 (open) failed 3/3 attempts in two full runs and alone; the trace ends on the „Zatrzymaj” click (30 s timeout): the 3 s scripted answer finishes, or the follow scroll keeps the button unstable, before the click lands. Because the projects are chained, the 50 tests after `share` never ran — including `guest-access` and `demo-readonly`, which exercise this slice's `contactsProps`/`demoTileFor` pages. The slice does not touch the chat or share code (no file under `src/app/items` or `src/core/chat` in the diff).
- **Fix**: The issue's own direction: the stop question carries `[e2e:long]` (40 lines, ~6 s) and waits for „Linia 1”, and the Stop click uses `force: true`; the stopped-state assertion that follows is unchanged and remains the proof.
  - Strength: Full suite then 153 passed with no flaky line; unblocks the ship's ci-local `e2e` job.
  - Tradeoff: A test-only change outside the plan's file list.
  - Confidence: HIGH — observed green in a full run and alone.
  - Blind spot: `force` would not catch a Stop button hidden behind an overlay; the status line „Generowanie zatrzymane.” still has to appear.
- **Decision**: FIXED (review commit, `Refs: #143`; the issue can be closed after the ship's ci-local `e2e` run is green)

### F7 — Wrapper and `ad-ops-root` changes proved only by fakes until the reinstall

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: `deploy/systemd/ai-digest-run.sh` `mode_check`, `portal_ready`, `portal_errors_line`; `deploy/ops/ad-ops-root` `portal_state`, `portal_ready`; `scripts/prod-verify.sh` demo group
- **Detail**: The fake-docker rows, the installer container test and shellcheck pass, but `run: mode=check demo_db=`, `newsletter-partial`, `demo-db`/`demo-lost` and `portal_demo_db=` run for real only after `scripts/prod-reinstall-local.sh <sha>`. This review cannot reach production (no ssh, no `scripts/prod-*.sh`).
- **Fix**: Keep plan rows 4.12–4.14 open for the ship and the first 09:15 check; recorded in `follow-ups/review-fixes.md`.
- **Decision**: ACCEPTED (production-only)

### F3 — Follow-up closure attributed OB-437 to demo-account #7

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `context/changes/audit-165-newsletter-demo-fixes/follow-ups/review-fixes.md` § Closed
- **Detail**: demo-account #7 is „a server-side sample refusal raises no daily alarm” (`demo_sample=refused reason=config|file|compose` → `fault`), not the lost demo link (OB-437 → `doorFailed`).
- **Fix**: Split into two correct closure lines.
- **Decision**: FIXED (review commit)

### F4 — Runbook § 7 still read as if the week-row marker were written

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `deploy/README.md` § 7 „Niepotwierdzona wysyłka”
- **Detail**: „… bierze znacznik wiersza tygodnia)” suggested the week row's `send_started_at` becomes `sent_at`; since phase 1 it only decides uncertainty and `sent_at` is the confirm time (row 1.9).
- **Fix**: Reworded: the week-row marker marks the edition uncertain, `sent_at` still gets the confirm time.
- **Decision**: FIXED (review commit)

### F5 — Two store helpers left without a production caller

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `src/core/db/newsletter.ts` `confirmedCountAtOrBefore`, `src/core/db/newsletter-sends.ts` `deliveryRowCount`
- **Detail**: `runCheck` now uses `confirmedTokensAtOrBefore` and `deliveryStates`; the old helpers are used only by their tests.
- **Fix**: Remove on the next edit of either store (follow-up with `Trigger:`).
- **Decision**: DEFERRED (follow-ups/review-fixes.md)

### F6 — The confirm's list hint also prints when the list cannot mail that edition

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/core/run-send.ts` `runConfirm`
- **Detail**: For a legacy week (no edition row) or an older edition behind a newer sent one, `systemctl start ai-digest-newsletter.service` mails the newest edition or skips; the plan accepts this (Known risks, plan-review F5).
- **Fix**: None now; follow-up with `Trigger:`.
- **Decision**: DEFERRED (follow-ups/review-fixes.md)

## Success criteria

- Phases 1–4 Automated rows: all re-observed through the full Vitest run, the installer test, shellcheck and the full E2E (with F2). Row 1.5 is honestly marked partial by the implementer (the `check.test.ts` missing row seeds `sent_at` directly); the confirm-time behaviour is still pinned by four `run-send.test.ts` rows, and the `runActive` default reader has a row with a real marker file.
- `[reviewer]` rows ticked: 1.9 (runbook § 7, after F4), 3.12 (runbook § 16 demo store paragraph: check line, `portal_demo_db=`, `demo-db`, `demo-lost`, stamp, `prod-verify.sh` notice), 4.8 (seam sweep above, after F1/F3).
- `[reviewer] (CI at ship)` rows left open: 4.9 names job `gate`, regex `Test Files .*[0-9]+ passed`, expected now 270; 4.10 job `ops-check`, line `ALL PASSED`; 4.11 job `e2e`, regex `[0-9]+ passed \(`, expected 153 and no `flaky` line.
- `[human]` rows untouched: 1.7, 1.8, 2.9, 2.10, 3.10, 3.11, 4.7, 4.12–4.14.

MERGE: CLEAR — no open CRITICAL, every planned criterion met, Vitest 270/5513, E2E 153 passed after the #143 test fix, installer test and shellcheck green; production-only proofs stay in rows 4.12–4.14.
