<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: engine-store-faults Implementation Plan

- **Plan**: context/changes/engine-store-faults/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-11-23
- **Verdict**: APPROVED (after the fixes in `6eaeb17`; REJECTED before them: the engine image did not build)
- **Findings**: 1 critical, 1 warning, 3 observations (critical and warning fixed)

Range reviewed: `git diff c37fc20..1420ba4` (phases `799be5e`, `9687e76`, `137a931`), fixes in `6eaeb17`.
No lessons file exists (checked), none applied.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS (FAIL before `6eaeb17`, F1) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Findings

### F1 — Engine image does not build: src/core tests import a deploy/ file the build stage lacks

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `Dockerfile` stage `portal-build`, `.dockerignore`; importers `src/core/run-send.test.ts`, `src/core/run-summarise.test.ts` (`RECIPIENTS_STORE_ERE`, `SUMMARISE_SETTINGS_ERE` from `deploy/engine-line-fixtures.ts`)
- **Detail**: `docker build --platform linux/amd64 -t ai-digest:review .` failed in `pnpm exec next build`: `src/core/run-send.test.ts(2,38): error TS2307: Cannot find module '../../deploy/engine-line-fixtures'` (and the same for `run-summarise.test.ts`). `next build` type-checks every included `.ts`, and `.dockerignore` excludes `deploy/` except `manual-fixtures.ts`. No phase gate builds the image, so the `ci-local` `image` job (and the deploy) would have failed at ship. The plan's import-direction rule (plan review F1) covered runtime imports only, not test imports in the build stage.
- **Fix**: copy `deploy/engine-line-fixtures.ts` into the `portal-build` stage and un-ignore it, exactly like `deploy/manual-fixtures.ts` (the runtime stage still ships no `deploy/`). Rebuilt: build exit 0, `scripts/image-smoke.sh ai-digest:review` ALL PASSED.
- **Decision**: FIXED in `6eaeb17`

### F2 — `cmd_runs` prints a blank line when the portal journal is empty

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `deploy/ops/ad-ops-root` `cmd_runs` (split portal tail)
- **Detail**: `grep -v '^portal: client_error' <<<"$pl"` with an empty `$pl` feeds one empty line, which `grep -v` prints: `ssh ad-ops runs` gained a blank line before the `ad-backup` lines whenever the portal tag is silent (portal not enabled). The previous single pipeline printed nothing. New row „an empty portal journal adds no blank line to the split tail” in `deploy/ops/ad-ops.test.ts` was red (`expected … not to match /\n\n/`), then green.
- **Fix**: guard both greps with `[[ -n "$pl" ]]`.
- **Decision**: FIXED in `6eaeb17`

### F3 — Follow-ups file described F4 as the regex and Friday line

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `context/changes/engine-store-faults/follow-ups/review-fixes.md` „Closed here”
- **Detail**: F4 is follow-up 7 of `2026-11-23-portal-client-errors` (client_error crowding of `cmd_runs`), not OB-223/OB-215.
- **Fix**: entry reworded (docs commit of this review).
- **Decision**: FIXED

### F4 — `describeDbError` never yields an empty tail

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/core/portal/log.ts` `describeDbError`, callers `runSend`, `settingsFaultTail`, `runTestMail`
- **Detail**: The plan says „empty for nothing usable → no tail”; in fact a non-`Error` thrown value gives ` | Error`. Harmless (fixed word, no message), and the existing `portalLog` rule behaves the same. No change.
- **Decision**: ACCEPTED

### F5 — Split portal tail loses the relative order of the two groups

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: `deploy/ops/ad-ops-root` `cmd_runs`
- **Detail**: Known risk recorded in the plan (plan review F3) and in the header comment; no new information.
- **Decision**: ACCEPTED (plan Known risks)

## Verification observed in this review

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 183 files / 3391 tests passed = baseline 183 / 3331 + 60 (59 phase rows, +1 review row F2); files +0 |
| `pnpm build` | OK |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| `pnpm exec playwright test` | 109 passed = baseline 109 + 0 (no flake this time) |
| shellcheck v0.11.0 over the AGENTS.md set (21 files) | exit 0 |
| `install-ops.test.sh` container test | ALL PASSED |
| `docker build --platform linux/amd64 -t ai-digest:review .` | before `6eaeb17`: FAIL (TS2307, F1); after: exit 0 |
| `scripts/image-smoke.sh ai-digest:review` | ALL PASSED (incl. notify-failure fails closed, summarise starts, record-run) |
| import guard `grep -rn 'from "…deploy/' src/core src/lib` (non-test) | only `src/core/manual/status.ts` (pre-existing) |

Deliberate breaks re-executed: (1) `friday_alerts` regex reverted to `sent .* rejected=` in the real script → 2 red („a `sent rejected=1` line … records recipients-rejected”, „the old image's sent line still matches the new pattern, and the script spells it verbatim”), restored by `git checkout`. Meta-check: the rows run the real wrapper and read the ERE from the script text, so they prove the wrapper. (2) F2 row red on the unfixed `cmd_runs`, green after the guard — it runs the real `ad-ops-root` with a stubbed `journalctl`.

## Rollback safety (image × wrapper)

| Combination | Outcome | Evidence |
|---|---|---|
| new image + previous wrapper | wrapper EREs unchanged for `settings=`/`store=`, tailed lines match; notify-failure reads the daily alert line both wrappers print; no Friday line → today's intro; `sent rejected=1` miss pre-existing (no regression) | `ai-digest-run.test.ts` `OLD_IMAGE_LINES`/`NEW_IMAGE_LINES` rows, `SENT_REJECTED_ERE_PREVIOUS` row; `run-notify-failure.test.ts` previous-wrapper rows |
| previous image + new wrapper | same reasons from untailed lines; new Friday line printed; previous notify-failure ignores it (error subject as today) | fixture rows over `OLD_IMAGE_LINES` |
| new image + new wrapper | reasons recorded and printed, line matches `FRIDAY_REASONS_LINE_RE`; advisory mail on exit 2 | fixture rows + notify-failure matrix |
| new `ad-ops-root` with either image | only reads journal lines; split tail, no blank line (F2) | `ad-ops.test.ts` runs rows |

No false or lost alarm found: the Friday alert still follows the exit code alone; the advisory subject only replaces the subject when every token is advisory and the status is exactly `2`.

## Privacy

New tails are `describeDbError` only (name + upper-case code, never a message); `missing=` is `readTransportConfig` `problems` (variable names only, documented in `src/core/mail/smtp.ts`); the notify-failure subject is built from `[a-z0-9-]` tokens and the validated status, then `redact`; `cmd_runs` keeps the ` | Name CODE` filter unchanged. Added-line scan for addresses/IPs/tailnet: only the test fixture `a@x.invalid`.

## Manual rows

- 1.7 [reviewer] — PASS, ticked: no `describeError` on the new tails; `missing=` names only; `sendTestMailAction` return switch unchanged (only the log line changed).
- 2.7 [reviewer] — PASS, ticked: subject from `DAILY_ALERT_LINE_RE` tokens checked against `ADVISORY_REASONS`, status from `parseArgs`, `redact` last.
- 3.9 [reviewer] — PASS, ticked: AGENTS.md and runbook words match the code (daily 30, friday 12, split tail, Friday line, test-mail not counted, tails); comments of `TEST_MAILS_PER_DAY`, `runTestMail`, `friday_alerts`, `cmd_runs` updated; follow-ups each with `Trigger:` (F3 reworded); no address or host.
- 3.8 [reviewer] (CI at ship) — open for the ship step: CI job `ops-check` of `scripts/ci-local.sh`, log lines `::: shellcheck (21 files)` and `ALL PASSED` (`scripts/ci-local.sh --log <sha> ops-check`). Locally observed: 21 files, shellcheck exit 0, install-ops ALL PASSED. Also check the `image` job is green (F1).
- 2.6, 3.10 [human] — open.

MERGE: CLEAR — the only critical finding (engine image build, F1) is fixed in 6eaeb17 and proven by a rebuilt image with image-smoke ALL PASSED; every suite re-run green.
