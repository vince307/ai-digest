<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: portal-error-alarms Implementation Plan

- **Plan**: context/changes/portal-error-alarms/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-24
- **Verdict**: NEEDS ATTENTION before triage; every WARNING was fixed in `7f8cfd5`, so the change now stands as APPROVED
- **Findings**: 0 critical, 3 warnings, 7 observations

Run `2026-11-23-audit-fixes-2`, unattended. Triage was done in place under the run contract (no questions asked). The review is against `aa58b2d..7f8cfd5`.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS. Every planned item exists. The share skew test moved file, which is recorded as Phase 6 decision 1 |
| Scope Discipline | PASS. Extra files are the plan's allowed helpers and test files |
| Safety & Quality | WARNING. F1 was a Stop regression; it is fixed |
| Architecture | PASS |
| Pattern Consistency | WARNING. F2 and F3 were stale docs; both are fixed |
| Success Criteria | PASS. Every automated check was re-run green, see Evidence |

## Evidence (observed in this step)

- **Lint, format and type check**: `pnpm lint && pnpm format:check`, then `next typegen` and `tsc --noEmit`. All clean, before and after the fixes.
- **Vitest** (sandbox disabled):
  - Before the fixes: 191 files / 3557 tests. That is the baseline of 183 / 3451 at `aa58b2d` plus 8 files and 106 tests.
  - After the fixes: 191 / 3558, i.e. baseline plus 8 files and 107 tests. The extra test is the new `performStop` row.
- **Playwright full suite**: 112 passed, i.e. baseline 109 plus 3. Ports 3100–3103 were free afterwards.
- **`pnpm build` and `scripts/portal-local.sh smoke 3100`** (after the fixes): `portal-local: ok`.
- **Image built without the build arg** (`docker build --platform linux/amd64 -t ai-digest:local .`), then `scripts/image-smoke.sh`: `ALL PASSED`, including:
  - `PASS: portal bundle carries the client error reporter`
  - `PASS: build id none in env and start line`
  - `PASS: client bundle build id none (image built without AI_DIGEST_BUILD_SHA)`
  - `PASS: usage track in the image`
- **Image built with `--build-arg AI_DIGEST_BUILD_SHA=7f8cfd5e13cf9959a0923a73b162103d13a46c36`**, then `image-smoke.sh`: `ALL PASSED`, including:
  - `PASS: portal bundle carries the client error reporter`
  - `PASS: build id 7f8cfd5e13cf in env and start line`
  - `PASS: client bundle carries the build id`
- **Break for row 1.7**: an image built from the `aa58b2d` tree (`git archive`), checked with the current smoke script, gives `FAIL: the portal client bundle lacks the client error reporter (instrumentation-client.ts not in the image build?)` and exit 1. All three images were removed afterwards.
- **Shell and workflow lint**: shellcheck over the `AGENTS.md` file set gives exit 0. actionlint over `ci.yml`, `deploy.yml` and `image.yml` gives exit 0.
- **`install-ops.test.sh` container test**: `ALL PASSED`.
- **Deliberate breaks re-run in this step**:
  - tdd: `sent.add(k)` was placed back before the first attempt in `src/lib/client-error.ts` `reportClientError`. `report-client-error.test.ts` went red: 2 failed, „leaves the key unmarked after two lost sends…” and „counts attempts toward the cap of 10”. Restored, 9/9 green.
  - e2e: `share-composer.tsx` was made to render `{false && stale && <StalePageNotice />}`. `team-summary-share.spec.ts` went red: „a skewed share action keeps the draft…” failed with `toBeVisible` and „element(s) not found”, 1 failed, 49 passed. Restored with a byte-identical copy.
  - Meta-check: both breaks revert a product line (the marking order, and the notice render), not a fixture. So each proves its spec guards that line.
- **Hooks**: no bypass. The PostToolUse `related-tests.sh` reported the new `performStop` row red before the fix, which was expected (test first), and green after it.

## Findings

### F1 — Stop skips the abort when the report rethrows Next control flow

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/app/items/[id]/chat/stop-turn.ts` `performStop`
- **Detail**:
  - The report is `reportActionFailure`, which calls `unstable_rethrow` first. When `stopTurnAction` throws Next control flow (`requireSession` redirecting after the session expired), `performStop` threw before `abort.abort()`. The stream was then left running in all three hooks (chat, share, preview).
  - The old hook code swallowed every throw and always aborted, so this was a regression introduced by Phase 3.
- **Fix**: `abort.abort()` in a `finally`, plus a test row where the report rethrows.
- **Decision**: FIXED in `7f8cfd5`. The new row in `stop-turn.test.ts`, „still aborts when the report rethrows Next control flow”, was seen red first.

### F2 — Runbook § 15 advisory list missed `portal-errors`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `deploy/README.md` § 15 (the daily alarm policy bullet and the `last-daily-ok` stamp bullet)
- **Detail**:
  - Both bullets listed five advisory reasons.
  - The code has six, in sync: `only_advisory_reasons`, `ADVISORY_REASONS` and the keys of `ADVISORY_SENTENCE`.
- **Fix**: add `portal-errors`, with a pointer to § 16.
- **Decision**: FIXED in `7f8cfd5`.

### F3 — AGENTS.md Client errors bullet missed `network`, `cut` and the `poll` kind

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `AGENTS.md` Project Structure, the Client errors bullet (`runStream`)
- **Detail**: the bullet still said `reason=http_<n>|bad_frame|client`. It did not mention the Stop window or `poll-report.ts`.
- **Fix**: list the new words, `performStop`/`isStopping`, and `kind=poll reason=http_<n>|network` once per page load.
- **Decision**: FIXED in `7f8cfd5`.

### F4 — 413/415 refusal lines always log `caller=anon`

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: `src/app/api/client-error/route.ts` `POST` (`refuseClientError("bad_type"|"too_large", "anon")`)
- **Detail**:
  - The refusals come before the session read on purpose: `hasSession` opens `portal.db`, and the cheap refusals must open no store for a public caller. So an owner's 413/415 is logged as anon and charged to the anon bucket.
  - The owner-only counter in `deploy/systemd/ai-digest-run.sh` `portal_errors_line` therefore never sees it.
  - Our reporter always sends `application/json` and a body of about 200 bytes (fixed words, under the 1 KiB cap). An owner 413/415 can only come from a client bug or a body-rewriting proxy.
- **Decision**: ACCEPTED. This is the orchestrator's question, answered in handoff §6 #1. The anon label keeps the flood bound and opens no store.
  - It would change if a `client_error=refused` line ever appears in `ssh ad-ops runs` while only the owner uses the portal. The follow-up in `follow-ups/review-fixes.md` carries a `Trigger:` line for that, and also proposes a cookie-presence word `caller=unknown`.

### F5 — Refusal lines never reach the daily counter

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architecture
- **Location**: `deploy/systemd/ai-digest-run.sh` `portal_errors_line`; `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`
- **Detail**:
  - `client_error=refused … caller=owner` (`bad_body`, a version skew between reporter and validator) is not counted.
  - `bad_body` refusals are bounded only by the `portalLog` 60 s dedup, not by the window bucket that the 413/415 refusals use.
- **Decision**: DEFERRED to `follow-ups/review-fixes.md`, with a `Trigger:` line.

### F6 — Stale comments

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: the `src/app/items/[id]/chat/run-stream.ts` header; the `deploy/systemd/ai-digest-run.sh` `portal_errors_line` comment
- **Detail**:
  - The header listed only `http_<n>|bad_frame|client`.
  - The wrapper comment said „Anon lines are never counted”. But `request_error` has no caller and counts for everyone, which is correct (a server fault matters whoever hit it).
- **Fix**: update both comments.
- **Decision**: FIXED in `7f8cfd5`.

### F7 — `runStream` labels any non-`onFrame` throw `network`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/app/items/[id]/chat/run-stream.ts` `runStream`
- **Detail**: a bug in `takeFrames` or a failure in `getReader` also reads as `network`. Only the word is affected; nothing leaks.
- **Decision**: ACCEPTED. It is recorded under F6 noise of plan Known risks, the same month-of-lines review.

### F8 — `suppressed=` can be lost; the counter undercounts bursts

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/core/portal/log.ts` `portalLog`
- **Detail**:
  - A count prints only on the next emission of the same line.
  - The wrapper counts lines, so it sees at most one identical line per 60 s per process.
- **Decision**: ACCEPTED. Runbook § 16 states these semantics, and the plan records `dropped=`/`suppressed=` as lazy.

### F9 — `.dockerignore` excludes only the root `node_modules`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `.dockerignore`
- **Detail**:
  - This predates the change. With `COPY src ./src`, a local working-tree build would also copy any nested `src/**/node_modules` into the build stage only; the runtime stage stays selective.
  - `ci-local` and `prod-deploy-local` build from `git archive`, so they are unaffected.
- **Decision**: DEFERRED to `follow-ups/review-fixes.md` (add `**/node_modules`), with a `Trigger:` line.

### F10 — Small duplications and plan wording

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `src/core/portal/release.ts` `SHA` vs `src/lib/client-error.ts` `BUILD_SHA`; `src/lib/guard-action.ts` `reportActionFailure`
- **Detail**:
  - The 40-hex regex exists once on the server and once on the client. This is deliberate: the client module never imports `src/core`.
  - `reportActionFailure` returns the existing `ActionFailure` (`skew|failed`), not `action_skew|action_reject` as the plan wrote. The meaning is the same.
  - `[reviewer]` rows ticked: 1.7, 2.7, 3.6, 5.11, 6.4. Each was performed in this step.
  - 5.12 stays open, `[reviewer] (CI at ship)`. It names the ci-local `image` job (built with `--build-arg AI_DIGEST_BUILD_SHA=<sha>`, PASS lines for the reporter, the 12-hex build id, the client bundle build id and the usage track) and the `ops-check` job ending `ALL PASSED`. The log command is `scripts/ci-local.sh --log <40-hex sha> image|ops-check`.
- **Decision**: ACCEPTED.

MERGE: CLEAR — no CRITICAL finding; the three WARNINGs are fixed in 7f8cfd5; unit 3558 (baseline 3451 + 107), e2e 112 (109 + 3), both images ALL PASSED, shellcheck, actionlint and install-ops green
