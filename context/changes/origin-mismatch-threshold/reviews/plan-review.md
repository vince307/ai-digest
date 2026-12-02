<!-- PLAN-REVIEW-REPORT -->
# Plan Review: origin-mismatch-threshold Implementation Plan

- **Plan**: context/changes/origin-mismatch-threshold/plan.md
- **Mode**: Deep (claims verified inline against the code; no subagent — the blast radius is four files and two tests, all read directly)
- **Date**: 2026-12-02
- **Verdict**: SOUND
- **Findings**: 0 critical, 1 warning, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | PASS |

## Grounding

14/14 paths ✓ (both doors and their tests, `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh` + test,
`src/core/run-notify-failure.ts` + test, `journal-seam.test.ts`, `journal-emitters-scan.test.ts`, both anon E2E specs,
`deploy/README.md`); symbols ✓ (`handleTesterRequest`/`handleSubscribe` order config → `originAllowed` → `honeypotFilled`;
`handleDoor` `doorLog(kind, "refused", "origin")` after `readSessionConfig`; `doorLog(kind, word, reason?)` builds
`reason=${reason}` so `origin cause=<w>` yields `reason=origin cause=<w>`; `originCause` in `public-form.ts`;
`PORTAL_ERROR_EREs.originMismatch` and its wrapper literal in `portal_errors_line`; `PORTAL_ORIGIN_MISMATCH_MAX=1`;
`ORIGIN_MISMATCH_RE`/`ORIGIN_MISMATCH_CLAUSE`/`portalErrorClauses`; `FRIDAY_SENTENCE` exported in the same module; check
branch `Powody:` from `CHECK_REASONS_LINE_RE`; named test titles „portal-errors names the failing door (OB-411)”, „the bash
advisory set equals ADVISORY_REASONS…”, „check mail: the reasons line (daily-guardian OB-249)”, „answers 503 on missing
configuration before the origin check”); brief↔plan ✓ (3 phases, same decisions).

Blast radius: `originMismatch`/`origin_mismatch`/`ORIGIN_MISMATCH` appear only in the files the plan names (plus AGENTS.md
and runbook § 16, both in phase 3). `deploy/ops/ad-ops-root` `cmd_runs` already keeps `newsletter_confirm=` and
`newsletter_unsubscribe=` lines; the new tail has no ` | `, so nothing is cut. No other ERE (`fault`, `doorFailed`,
`refusedOwner`) matches a `=refused reason=origin` line, so no daily count shifts besides `origin_mismatch=`.

Follow-ups with `Trigger: fix:origin-mismatch-threshold` (archive audit-s09-fixes #5, #6, #7, #8): all four included; #5's
„every copy” list was corrected in change.md (fixtures hold no threshold). Owner decisions: H-301 (after the honeypot,
threshold 3) and H-303 (clause O follows the threshold) are implemented as decided; H-306/H-318 sentence reused unchanged.
The new clause O wording (names the mailed link, „w ciągu doby”) is `[human-review]` decision 2 with `[human]` row 2.7.

Phase tags: p1 `Driver: tdd` (honeypot-before-Origin and the `cause=` word are absent; door rows can fail first) ✓,
`Full e2e: yes` (route cores) ✓; p2 `tdd` ✓, `no` (no UI/route) ✓; p3 `impl` (docs) ✓, `no` ✓, last impl phase with the
seam sweep ✓; no `e2e` phase (no new browser risk) ✓. Progress↔phase consistent (21 rows, every criterion mirrored).

## Findings

### F1 — Existing clause-O rows flip at the new gate

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 — §3 Clause O gated at the threshold
- **Detail**: `run-notify-failure.test.ts` rows „origin_mismatch above 0 adds clause O only” and „both add D then O” use
  `FIELDS("…", "2")` and expect clause O; with the gate at 3 they go red. The plan's contract implied the rewrite but did
  not name the rows, inviting a deletion instead of a rewrite.
- **Fix**: name both rows in Phase 2 §3 and require rewriting them to 3 plus a „2 → no O” row.
- **Decision**: FIXED (plan.md Phase 2 §3 note)

### O1 — Phase 1 breaks only the tester door's order

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Success Criteria, deliberate breaks
- **Detail**: the Origin-before-honeypot break is specified for `handleTesterRequest` only; `handleSubscribe` gets the same
  move. Not a gap in coverage (row 1.1 covers both doors), only in the proof.
- **Fix**: recommend the same break in `handleSubscribe` (note added under the criterion; row text unchanged).
- **Decision**: FIXED (note)

### O2 — Phase 3's break proves the grep, not the docs

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 — row 3.2
- **Detail**: a docs-only phase has nothing executable to break; reintroducing „próg 1” to see the grep fire is the honest
  maximum. Row 3.4 (reviewer seam sweep) carries the real check.
- **Decision**: ACCEPTED

### O3 — Mixed-version window only alarms less

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Implementation Approach — mixed versions table
- **Detail**: verified: between deploy and reinstall the old wrapper (two doors, threshold 1) sees no confirm/unsubscribe
  counts and fewer sign-up counts (filled honeypots become `reason=bot`); a rollback keeps every parser green. Already in
  `## Known risks`.
- **Decision**: ACCEPTED

VERDICT: PROCEED — every claim checked against the code holds, all four triggered follow-ups and the owner's 2026-12-02 decisions are carried, phase drivers and e2e lines are right; one warning fixed in plan.md.
