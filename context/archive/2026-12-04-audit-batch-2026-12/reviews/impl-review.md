<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: audit-batch-2026-12

- **Plan**: context/changes/audit-batch-2026-12/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-12-04
- **Verdict**: APPROVED (after the review fixes; one warning deferred with a trigger)
- **Findings**: 0 critical, 3 warnings, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence (re-run by the reviewer, not inherited)

| Check | Result |
|---|---|
| Vitest full (sandbox off), before fixes | 251 files / 5121 tests passed = baseline 250 / 5041 + 1 file (`src/core/newsletter/check.test.ts`) + 80 tests |
| Vitest full, after fixes | 251 / 5122 (+1: the confirm mirror-failure row in `run-send.test.ts`; two seam strings inside existing rows) |
| Playwright full `pnpm exec playwright test` | 142 passed (2.3m), no flaky/retry line = baseline 142 + 0; ports 3102/3103 free before and after |
| lint + format:check, typegen + tsc, `bash -n` wrapper, shellcheck `deploy/*.sh` | clean / OK / OK / clean (after fixes) |
| Build + smoke | not re-run after the fixes: they touch the engine CLI (`run-send.ts`), tests and docs only, nothing in the portal graph; the E2E webServer built the branch head before the fixes |
| Deliberate break (re-executed) | `deploy/systemd/ai-digest-run.sh` `mode_check`: the `WORST="$worst_before"` restore disabled → 4 rows red (`predates`, `busy`, `unavailable`, `unknown`: „the step's exit never reaches the check's alarm or exit”); restored by `git checkout`. Meta: the break proves the restore, not the word parsing (the word rows stayed green). Second break for the review fix: the old order (`editions.markSent` before `mirror.sent`) turns the new mirror-failure row red (edition `sent_at` written); restored |
| Real CLI on a temp `AI_DIGEST_ROOT` (real SQLite, never `data/`) | `newsletter check`: empty root → `edition=none … result=skipped reason=no_edition` exit 0; after `build-digest` (W49, edition built, not sent) → same; sent edition + only a subscriber confirmed after `sent_at` → `confirmed=0 … skipped reason=no_subscribers` exit 0; + one confirmed before → `confirmed=1 rows=0 result=missing` exit 1, `newsletter-sends.db` NOT created; + one delivery row → `rows=1 result=ok` exit 0; corrupt `newsletter.db` → stderr `newsletter: check store=unavailable db=newsletter | SQLITE_NOTADB` exit 2. `send --confirm` (edition and week row given `send_started_at`, no sent): `check-sent` → `uncertain` exit 1; `--confirm 2026-W49` → `has editions; name one: 2026-W49-5` exit 2; `--confirm 2026-W49-2` → `not uncertain (state=missing)` exit 1; `--confirm` alone → usage exit 2; `--confirm 2026-W49-5` → `confirmed sent_at=2026-12-04T05:01:00.000Z (no mail)` exit 0; again → `not uncertain (state=sent)` exit 1; `check-sent` → `sent at 2026-12-04T05:01:00.000Z` exit 0; both rows `sent_at = send_started_at` |
| Real wrapper, check mode, dry-run seams, docker stub that runs the real CLI | new wrapper + branch code: `newsletter_check=ok`; list rows removed → `newsletter_check=missing`, `reasons=…,newsletter-missing`, record-run accepts the token. New wrapper + the previous image's source (`git archive 3562af8 src`): `usage: newsletter counts | remove <address> | prune | send` exit 2 → `newsletter_check=predates`, no reason, check-sent and record-run unchanged. Old wrapper (`main`) + branch code: no new line, `check-sent` and record unchanged. `portal_url` against the repo's `deploy/caddy/sites/ai-digest-portal.caddy` (Variant B) + a drop-in `Environment="AI_DIGEST_PORTAL_DOMAIN=portal.example"`: `https://Portal.Example/` → `ok`; `https://other.example` → `mismatch` + reason `portal-url`; `not a url` → `unknown cause=exec`; no host in any `run:` line. (`daily_ok=invalid`/`daily-stamp` and the `portal` reason in these runs are harness artefacts: macOS `stat`, no portal image id) |

## Rollback verdict

- **Previous image 3562af8 + new wrapper** (rollback after the reinstall): `newsletter check` → `predates`, no alarm, no exit change (proved with the real old source); `portal_url=` reads only Caddy files and `node` in the portal container, image-independent; the `detail` line finds nothing; `send --confirm` is a CLI the wrapper never calls; the old image's `notify-failure` lists the new tokens under „Powody:” (`CHECK_REASONS_LINE_RE` accepts `[a-z0-9-]`). A week confirmed by the new image is mirrored into `digests.sent_at`, so the old image reads it as sent (no duplicate mail).
- **New image + old wrapper** (between deploy and reinstall): proved by run; counts line byte-equal (`NEWSLETTER_SEND_ERE` untouched); the unsubscribe lines' `via=` / `reason=a+b` tails still match the old `doorFailed`/`fault` EREs (anchored `( |$)` after the status word); the old `originMismatch` still counts confirm/unsubscribe mismatches (old behaviour, no false alarm by the new image).
- **13-min budget**: the code sums 300 + 150 + 60 + 50 + 20 + 15 + 60 + 15 = 670 s of `TimeoutStartSec=13min` (780 s); the unit file and the wrapper ship in the same `deploy/` tree, so the 11-min unit never meets the new wrapper.
- Verdict: **safe both ways**: no false alarm, no broken run, no lost mail.

## Write endpoints

`POST /api/newsletter/unsubscribe` (only `src/core/newsletter/door.ts` changed, the route shell did not): type check, body cap, `originAllowed(required:false)`/`originCause`, the window, no session by design (open door, `newsletterOpen` in `src/core/portal/gate.ts`), a fixed relative `Location` `/newsletter/<kind>?state=<word from a map>` (no open redirect), no token or address in any line; `via=` is a fixed word from the presence of the query token. Same posture as before the change.

## Findings

### F1 — `send --confirm` wrote `editions.db` before the week mirror

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/run-send.ts `runConfirm`
- **Detail**: The `.immediate()` transaction covers only `ai-digest.db`; `editions.markSent` (another file) ran first, so a failed `mirror.sent` left a sent edition behind an unsent week row (the previous image would mail that week again after a rollback), and a rerun answered `not uncertain (state=sent)`, never repairing it. The runbook said „w jednej transakcji”.
- **Fix**: mirror first, edition write last inside the transaction (a failed edition write rolls the mirror back); new row „a failed week mirror leaves the edition uncertain” (SQLite trigger refuses the mirror → exit 2, both rows unchanged; red under the old order); runbook § 7 wording corrected.
- **Decision**: FIXED

### F2 — `send --confirm` during an in-flight send

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/run-send.ts `runConfirm`
- **Detail**: „uncertain” equals the state of a running send; a confirm in that window followed by a certain failure (`restoreSendStarted`) leaves `sent_at` on an undelivered edition. Only the runbook sentence guards it (carried risk in the phase-6 handoff).
- **Fix**: refuse while `data/run-active` is present or the marker is younger than the send's worst case · Strength: closes the window for scheduled sends · Tradeoff: a new refusal word and tests; a manual `send` writes no `run-active` · Confidence: MED — needs the owner's manual path considered · Blind spot: the manual send's timing.
- **Decision**: DEFERRED — `follow-ups/review-fixes.md` § 7 with `Trigger:`

### F3 — AGENTS.md and runbook wording that did not match the code

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: AGENTS.md bullets „Audit batch 2026-12” and `pnpm run newsletter`; deploy/README.md § 7
- **Detail**: „a Friday/Tuesday retry notice now names the `door_failed=`/`origin_mismatch=` clauses” (they are the daily `portal-errors` mail's clauses, reworded); `via=` cited as OB-420 (it is OB-429); `dead=<n> editions=<n>` glossed as „refused in earlier editions” (the code prints `editions=3`, newest 3 rows all `rejected`); `<store line>` instead of `store=<w> db=<d>`; „w jednej transakcji” (F1).
- **Fix**: the five spots rewritten to the emitted words.
- **Decision**: FIXED

### F4 — Stale comments and fixtures left by phases 1–6

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: deploy/engine-line-fixtures.ts `PORTAL_ERROR_EREs.originMismatch` comment and `FRIDAY_OUTCOME` `edition-uncertain` samples; deploy/systemd/ai-digest-run.sh `PORTAL_ORIGIN_MISMATCH_MAX` comment; src/core/newsletter/deliver.ts `LIST_STALE_MS` doc comment; src/core/portal/journal-seam.test.ts
- **Detail**: „on the four doors” (now two); the `uncertain:` samples still ended „then run send <name>”; inserting `DEAD_EDITIONS` orphaned `LIST_STALE_MS`'s doc comment; no seam row carried the phase-6 `reason=a+b` form.
- **Fix**: comments and samples updated; seam rows `newsletter_unsubscribe=failed reason=no_root+no_one_click_field via=one_click` added to the `fault` and `doorFailed` positives (green: the EREs anchor after the status word, so phase 6's join changed no count).
- **Decision**: FIXED

### F5 — Small undocumented words

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/db/newsletter-sends.ts `withNewsletterSendsRead` (`head: "newsletter_sends_db=error"`); deploy/systemd/ai-digest-run.sh `portal_url_line` (no line when `en=unknown`; multi-assignment drop-in → `unknown`); `check_alerts` store fallback is an inline `sed` literal, not a named ERE kept equal to the fixtures
- **Fix**: recorded, `follow-ups/review-fixes.md` § 8 with `Trigger:`.
- **Decision**: DEFERRED

### F6 — `origin_mismatch=` no longer counts a page-button unsubscribe refused for a wrong `PORTAL_PUBLIC_URL`

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `portal_errors_line`
- **Detail**: Intended (Decision 6, row 5.9 `[human-review]`); the root cause is now caught by `portal_url=` and signup mismatches still count.
- **Decision**: ACCEPTED (owner row 5.9)

### F7 — A confirm within 36 h makes the next 09:15 check say `newsletter-missing`

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/run-send.ts `runConfirm` with src/core/newsletter/check.ts
- **Detail**: A true alarm (the list did not get the edition); the runbook names the fix. Decision 4, row 2.6.
- **Decision**: ACCEPTED (owner row 2.6)

### F8 — Reviewer rows

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan.md `## Progress`
- **Detail**: 1.13 performed (runbook § 15 says only a failed start changes exit/alarm; budget 670 s of 780 s) and 6.5 performed (seam sweep incl. F3/F4 fixes) → ticked. 6.6 (`gate`, `Test Files  251 passed (251)`), 6.7 (`ops-check`, `ALL PASSED`), 6.8 (`e2e`, `142 passed`, no `flaky`) stay open for the ship step; each names its job and log line.
- **Decision**: RECORDED

MERGE: CLEAR — no open CRITICAL, every automated criterion met, Vitest 251/5122 and E2E 142 green; warnings fixed or deferred with triggers.
