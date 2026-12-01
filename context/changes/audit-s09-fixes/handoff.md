# Handoff — `audit-s09-fixes` (slice fix:audit-s09-fixes)

Written by the `/10x-tdd audit-s09-fixes phase 3` step: phase 3 is implemented test-first and committed (`2397f57`); phase 4 untouched.
Phases 1 (`a98a33c`) and 2 (`3b8a475`) are unchanged. Keep both copies of every ERE (fixture + wrapper) in the same phase; do not change visitor-facing copy (H-254) nor the snapshot file set (H-220).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-s09-fixes`, cut from `main` at `350d342` |
| Commits | p1 `a98a33c`, p2 `3b8a475`, p3 `2397f57` (+ this docs commit) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 3.8, 3.9 reviewer, 3.10 human; 2.4, 2.5 human; phase 1 rows 1.8-1.11; all of phase 4 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/digest/edition.ts` | `orphanedEditions(week, rows, files, weekSentAt = null)`, `ORPHAN_WEEKDAYS` [1,2,3,4] (Warsaw ISO weekday, `isoWeek` for the week) |
| `src/core/run-build-digest.ts`, `run-send.ts`, `run-check-sent.ts` | callers pass the week row's `sentAt` |
| `deploy/systemd/ai-digest-run.sh` | `check_alerts` (called in `step` for `MODE == check`, flag `CHECK_ORPHANED`), `mode_check` and `check_previous` record `edition-orphaned`, `previous=orphaned` |
| `deploy/engine-line-fixtures.ts` | `CHECK_ORPHANED_ERE`; `FRIDAY_OUTCOME_LINES["edition-orphaned"].current` is now the real untagged send line |
| `src/core/run-notify-failure.ts` | `FRIDAY_SENTENCE["edition-orphaned"]` rewritten (DESIGN-GAP, F1) |
| `deploy/README.md` § 7 | Wydania paragraph: sent_at rule, F2 recovery, false negative/positives, no "odtwarza się z plików" |
| `src/core/run-backup.test.ts` | restore proof seeds `sent_at` on the week's Saturday (see §6) |

## 3. Verification

| Command | Result |
|---|---|
| RED (tests first) | `edition.test.ts`: `AssertionError: expected +0 to be 1` (Mon-Thu send; Warsaw boundary). Callers: Tuesday-sent week with no file expected `orphaned=1`, got the plain line / exit 0. Wrapper: `expected 'run: mode=check alert=yes reasons=che…' to be '…reasons=edi…'`, `expected … to contain 'run: mode=check previous=orphaned\n'`, `expected '#!/usr/bin/env bash…' to contain '^check: week=…'`. 3.7 sentence row was written together with the text (its red not observed separately; the old text would fail `not.toContain("Tydzień ma plik wtorkowego wydania")`) |
| GREEN | edition 33, wrapper 528, callers green |
| Lint | `pnpm lint` still fails only from gitignored `playwright-report/` (known trap); `pnpm exec eslint --ignore-pattern 'playwright-report/**'` clean; `pnpm format:check` OK |
| `tsc --noEmit` (after typegen) | OK |
| Vitest full (sandbox off) | 246 files / 4936 tests (baseline 246 / 4905; p2 left 4922; this phase +14 tests, +0 files) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| shellcheck (AGENTS.md command) | clean; installer container test `ALL PASSED` |
| Playwright | skipped (`Full e2e in phase gate: no`) |
| Break 1: `ORPHAN_WEEKDAYS` gets 5 | red: `is 0 for a Friday to Sunday send…`, `reads the Warsaw day…`, and `check-sent` legacy-line rows; restored. Meta-check: the Friday and 23:30 UTC rows prove the weekday set and the Warsaw conversion, the check-sent rows prove callers pass `sentAt` |
| Break 2: `check_alerts` call removed from `step` | red: both `OB-389` wrapper rows (`reasons=check-sent-exit1` instead of `edition-orphaned`, no `previous=orphaned`); restored, 528 green. Meta-check: the plain-exit-1 row stays green on purpose (proves the fallback), the red rows prove the hook |

## 4. Next command

`/10x-implement audit-s09-fixes phase 4`

## 5. Open

- Human checklist: 3.10 owner accepts the `edition-orphaned` sentence rewrite; 2.4, 2.5, 1.8-1.11 as before. Reviewer rows 3.8 (ci-local ops-check), 3.9 (post-ship check line).
- Phase 4: docs/seam sweep; `deploy/README.md` still says thirteen fields for the daily line; AGENTS.md `Editions`/orphan bullets still describe the file-only rule (mention the `sent_at` rule, `check_alerts`, `previous=orphaned`, `CHECK_ORPHANED_ERE`); the `friday_alerts` comment in the wrapper for `edition-orphaned` still says "a Tuesday edition file survives".
- Known flaky E2E: `tests/e2e/team-summary-share.spec.ts:39` (issue #143); run with `CI=true`.

## 6. Autonomous decisions

- TDD gate: implementation absent, driver stays `tdd`; no redirect. Commit set: the phase's files plus plan.md; message from the plan title in Polish.
- `weekSentAt` is an optional 4th parameter (default null) rather than required, so other callers/tests keep compiling; all three real callers pass it.
- `FRIDAY_OUTCOME_LINES` holds one `current` line per reason, so the plan's second (build) line is not added there; the existing wrapper test "orphaned week on the build line" already covers the real build line.
- ADAPT: existing legacy-week rows in `run-build-digest.test.ts` (sent on a Tuesday) moved to a Friday sent_at, since a Tuesday sent_at is exactly what the new rule flags; `run-backup.test.ts` restore proof used the real clock and failed on a Tuesday run (today), so its seeded `sent_at` is now the week's Saturday. Would change: if the owner wants Monday-Thursday legacy restores to stay silent (then the rule needs another signal).
- Lint gate: ignore-pattern run as instructed; eslint config untouched.
