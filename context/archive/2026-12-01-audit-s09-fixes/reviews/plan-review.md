<!-- PLAN-REVIEW-REPORT -->
# Plan Review: audit-s09-fixes Implementation Plan

- **Plan**: context/changes/audit-s09-fixes/plan.md
- **Mode**: Deep (code checked directly by the reviewer, no sub-agent: the risky claims were a handful of greps)
- **Date**: 2026-12-01
- **Verdict**: REVISE → SOUND after the in-plan fixes below
- **Findings**: 1 critical, 3 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING (F1, F2; fixed) |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F3, F4; fixed / Known risks) |
| Plan Completeness | PASS (F5 observation fixed) |

## Grounding

Grounding: 9/9 paths ✓ (`public-form.ts`, both `door.ts`, `engine-line-fixtures.ts`, `ai-digest-run.sh`, `ai-digest-run.test.ts`,
`journal-seam.test.ts`, `run-notify-failure.ts`, `edition.ts`), 10/10 symbols ✓ (`originAllowed`, `PORTAL_ERROR_EREs.doorFailed`,
`portal_errors_line` / `PORTAL_DOOR_FAILED_MAX`, `orphanedEditions` + its three callers, `createWeekMirror.sent`, `check_previous`,
`mode_check`, `step`/`OUT_FILE`, `friday_alerts` orphan grep, duplicated `NO_STORE`/`JSON_TYPE`/`answer`); new symbols
(`originCause`, `origin_mismatch`, `CHECK_ORPHANED_ERE`, `ORPHAN_WEEKDAYS`, `check_alerts`) absent ✓ (tdd drivers valid); brief↔plan ✓.

Checks requested by the step prompt:
- **Daily-line seam (`origin_mismatch=`, 14th field)**: every reader found by `grep -rln 'portal_errors=\|PORTAL_ERROR_EREs' src deploy scripts tests`
  — wrapper `portal_errors_line` (p1), `deploy/engine-line-fixtures.ts` (p1), `ai-digest-run.test.ts` incl. the verbatim-ERE check (p1),
  `journal-seam.test.ts` (p1), `journal-emitters-scan.test.ts` (reads the EREs; new key harmless), `run-notify-failure.ts` clause reader (p2;
  `ADVISORY_REASONS` unchanged, no new reason, so the wrapper case list stays equal), `deploy/README.md` § 16 (p4, incl. the „nigdy … busy”
  sentence at the newsletter bullet), `AGENTS.md` (p4). `deploy/ops/ad-ops-root` `cmd_runs` prints `run: mode=daily` lines whole, cut at 330;
  the 14-field line is ~200 characters plus a 25-character time prefix — no change needed. No copy missed.
- **`Full e2e in phase gate:`**: p1 `yes` (edits both public route cores) ✓; p2, p3, p4 `no` (CLI, wrapper, docs) ✓.
- **`Driver:`**: p1–p3 `tdd` (behaviour absent, verified by grep) ✓; p4 `impl` (docs/sweep) ✓; no `e2e` phase, no browser-only risk ✓.
- **Follow-ups**: tester-request-form #2 (fires: both doors edited) included in p1; summarise-failure-visibility #4 (Trigger: next audit/alarm
  fix slice) included in p2; tester-request-form #1 / newsletter-signup #1 not fired (owner routes untouched); audit-m3-fixes' re-armed
  „next change to `public-form.ts`” literally fires — deferral judged convincing (F6). Other recent triggers (`send: recipients=`,
  `write_stamp`, `portal_state`, `login.ts`, agent error classification) are not touched.
- **Owner decisions**: H-254 (alarm side = `faults=`) is overridden toward threshold 1 under `[human-review]` decision 1 with `[human]` row 1.9 ✓;
  H-253 respected (no `capped` alarm) ✓; H-228 REVERSED → p2 new ending with `[human]` row 2.5 ✓; H-220 open → no snapshot change ✓;
  H-280…H-292 (accepted Friday sentences) — one of them had to change (F1), now with `[human]` row 3.10.
- **Phase sizing / Progress**: four phases, each green alone; 31 rows (29 + 3.7, 3.10), one-to-one with the criteria bullets.

## Findings

### F1 — `FRIDAY_SENTENCE["edition-orphaned"]` becomes false in the restore case

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 3 § 2; What We're NOT Doing („no new Friday sentence”)
- **Detail**: `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["edition-orphaned"]` says „Tydzień ma plik wtorkowego wydania, ale brak jego
  wierszy …”. Phase 3 makes `by=week orphaned=1` fire from the week row's `sent_at` with no file — exactly the restore case OB-389 is about —
  so the Friday alarm mail would tell the owner a file exists that does not. A word whose meaning changes without its sentence is a missed seam.
- **Fix**: rewrite the sentence in phase 3 under a DESIGN-GAP comment (Tuesday send or Tuesday file, restore, Friday edition not built, check
  the inbox, runbook § 7), test row 3.7, `[human]` row 3.10 (it replaces owner-accepted text), decision 10.
- **Decision**: FIXED in plan.md

### F2 — Runbook recovery tells the owner to run commands that refuse

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Phase 3 § 3 (runbook § 7 contract)
- **Detail**: The contract said „manual recovery: `build-digest`/`send` by hand after checking the inbox”. With no edition rows and a sent week
  row, `run-build-digest.ts` (closed state) prints `already sent; nothing added` and `run-send.ts` `refuse` refuses — there is no manual path to
  build the lost Friday edition. Verified in `src/core/db/digests.ts` `createDigestStore` `candidates`/`postCandidates`: membership is
  `NOT EXISTS digest_items` with no time cutoff, so the items after the Tuesday claim are not lost; the next edition's build claims them.
- **Fix**: runbook contract now says: check the inbox for the „· piątek” mail; if it did not go out, the items go into the next edition; a
  `run-build-digest.test.ts` row proves it on a restored root (criterion and row 3.2 extended). A real rebuild command is out of scope
  (decision 10, „would change”).
- **Decision**: FIXED in plan.md

### F3 — Both-editions-sent week reads orphaned after a restore

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3 § 1; research § 1 false-positive list
- **Detail**: `createWeekMirror.sent` keeps the Tuesday `sent_at` on the Friday send, so in the normal two-edition week nothing in
  `ai-digest.db` records the Friday send. After a restore (no `editions.db`) such a week reads `orphaned=1` and the check alarms
  `edition-orphaned` while it is the current/previous week, though nothing was lost. Research listed only the previous-image manual send.
- **Fix**: accepted as a Known risk (restores are rare; the alarm asks for an inbox check; a `digest_items.added_at > sent_at` suppression
  misses an empty Friday edition) and named in the runbook § 7 contract.
- **Decision**: ACCEPTED (Known risks + runbook contract)

### F4 — `originCause` / `originAllowed` derivation unspecified for an unparsable `publicUrl`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 § 1 contract
- **Detail**: Today `originAllowed` returns `false` for an unparsable `publicUrl` before looking at the header, so an absent header with
  `required: false` is refused. A naive derivation from a four-valued `originCause` (`absent` → allowed when not required) would flip that.
- **Fix**: the contract now spells the derivation: unparsable URL → `false` first; `originCause` answers `mismatch` for a present non-`"null"`
  header then; `originAllowed` = `ok` or (not required and `absent|null`).
- **Decision**: FIXED in plan.md

### F5 — Existing rows asserting the old `doorFailed` meaning not named

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 § 2
- **Detail**: `journal-seam.test.ts` „`doorFailed` matches only a failed unsubscribe” has `newsletter_unsubscribe=busy` as a negative, and
  `ai-digest-run.test.ts` „door_failed … never a confirm, busy or unknown line” asserts busy uncounted; about ten exact `tail(...)` strings end
  `door_failed=0`.
- **Fix**: named in the phase 1 contract as rows that flip / gain ` origin_mismatch=0`.
- **Decision**: FIXED in plan.md

### F6 — audit-m3-fixes' `readBoundedBody` trigger literally fires

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Decision 6
- **Detail**: `context/archive/2026-11-29-audit-m3-fixes/follow-ups/review-fixes.md` re-armed it as „the next change to
  `src/core/portal/public-form.ts`”; this change edits that file. The newer tester-request-form #1 narrows the trigger to the four owner routes,
  whose consolidation is a separate owner-route change with its own E2E. Deferral convincing; recorded in Known risks; phase 4 re-arms it.
- **Decision**: ACCEPTED

VERDICT: PROCEED — approach sound; one missed sentence seam (F1) and the runbook recovery path (F2) fixed in plan.md, the restore false positive recorded as a Known risk, Progress now 31 rows.
