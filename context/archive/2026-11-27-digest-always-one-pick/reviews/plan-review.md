<!-- PLAN-REVIEW-REPORT -->
# Plan Review: digest-always-one-pick Implementation Plan

- **Plan**: context/changes/digest-always-one-pick/plan.md
- **Mode**: Deep (code checked inline, no sub-agent: the blast radius is four modules)
- **Date**: 2026-11-27
- **Verdict**: SOUND (after the triage below)
- **Findings**: 0 critical, 2 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Paths 6/6 ✓ (`src/core/digest/render.ts`, `src/core/mail/compose.ts`, `src/core/run-build-digest.ts`,
`deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh`, `deploy/ops/ad-ops-root`; `auto-pick.ts` new);
symbols ✓ (`renderDigest`, `fullEntry`, `POST_VERDICT`, `verdictOf`, `RenderCounts`, `SUMMARY_LINE`,
`composeDigestMail`, `runBuildDigest` closed-week branch, `BUILD_SKIPPED_ERE`, `DigestEntry.textComplete`,
`summarySchema.whats_new`/`highlights`); brief↔plan ✓.

## Claims checked against the code

- **Owner scope (contract line 4)**: condition on readable `watch+skim+postWatch+postSkim === 0` with ≥ 1 readable skip
  entry, pool = videos and posts together, exactly one pick, every other week byte-identical, empty week stays empty
  (`listed.length === 0` branch untouched; no candidate → no pick). No-transcript-, summary-failed- and
  unreadable-only weeks give no pick. Matches the owner's rule.
- **Rollback**: the summary line keeps its prefix (`compose.ts` `SUMMARY_LINE = /^\d+ nowych · (\d+) warto obejrzeć · /m`
  is the only parser, grep over `src deploy scripts tests`); the suffix is appended after the optional ` · blogi:`.
  Nothing is stored (no schema, column, migration); the previous image re-renders an unsent week without a pick.
  `BUILD_SKIPPED_ERE` is position-free (`.* skipped=[1-9]`) and unchanged; `ad-ops-root` reads no `build-digest:` line
  (only `MANUAL_REQ_RE`). No portal module reads the digest file (callers of `renderDigest`/`composeDigestMail`:
  `run-build-digest.ts`, `run-send.ts`); the E2E string „nowych / … warto obejrzeć” in
  `tests/e2e/run-and-source-status.spec.ts` is the dashboard sentence, not the digest.
- **Stability**: the pick is a pure function of `store.entries(week)`; `runBuildDigest` returns before rendering for a
  sent or sending week, so a mailed file is never rewritten; an unsent week's rebuild recomputes it (intended, rows
  in 1.2). Ties: `items.id` is the `digest_items` primary key → unique → total order (comparator tightened, F3).
- **Follow-ups whose Trigger names this change or `render.ts`**: summarise-failure-visibility #3 closed by this change;
  #2 needs a `digest_items` migration (none) → not fired; digest-email-delivery #1 / failed-item-retries #7 /
  source-health #4 (same by-id `weekEntries` suffix) fire on a `render.ts` edit but the fix lives in `weekEntries`
  with a stored claim cause (migration) → deferral justified and carried; verdict-skim-narrowing #1 (`verdictOf` skim
  fallback) already closed by summarise-failure-visibility (OB-339/OB-341).
- **Product decisions vs PRD**: stored verdict unchanged (honest portal and `verdict-skew`), the pick shown outside its
  verdict group departs from FR-009's literal grouping → `[human-review]` decision and `[human]` row 2.10 present;
  copy → 2.8; ranking → 2.9. None clearly wrong.
- **Drivers / E2E lines**: both phases `Driver: tdd` (no `autoPick`, no suffix, no `auto_pick=` exist; a failing
  Vitest row can lead) ✓; `Full e2e in phase gate: no` in both (no rendered UI, no route; the digest is mail/Markdown,
  not a portal view) ✓. Progress: 2 phases, 4+1 and 5+5 rows map one-to-one to Success Criteria ✓.

## Findings

### F1 — Subject suffix pattern could match an item line

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 — change 1 (Mail subject)
- **Detail**: `compose.ts` parses the Markdown with a multiline regex. A bare `/ · wybór automatyczny: (\d+)$/m` would
  also match a „⏭ Pomiń” line `- [..] — who · <verdict_reason>` whose model-written reason ends that way, giving a
  pick subject on a no-pick week.
- **Fix**: the second pattern is anchored to the summary line (`^\d+ nowych · \d+ warto obejrzeć · [^\n]* · wybór automatyczny: (\d+)$`), plus a compose row for the decoy line.
- **Decision**: FIXED (plan Phase 2 change 1 contract and its Automated bullet)

### F2 — "deploy/systemd diff empty" contradicts editing the wrapper test

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 — Success Criteria, Automated bullet 2
- **Detail**: the criterion required `git diff --stat deploy/systemd deploy/ops` empty while Testing Strategy lists
  `deploy/systemd/ai-digest-run.test.ts` for Phase 2 (its two hand-written build lines may gain ` auto_pick=`).
- **Fix**: narrowed to `git diff --stat main -- deploy/systemd/ai-digest-run.sh deploy/ops`; the test file may change.
- **Decision**: FIXED

### F3 — Id tie-break comparator unspecified

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — ranking key
- **Detail**: `render.ts` sorts with `localeCompare` (ICU-dependent); the last key of a total order should not be.
- **Fix**: code-unit `a < b` named in the plan.
- **Decision**: FIXED

### F4 — Pick line beside unreadable items in „Warto obejrzeć”

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 1 — change 2 copy
- **Detail**: an unreadable entry whose column says `watch` still renders a one-line item under „🎯 Warto obejrzeć”
  while the pick's line says no item passed the bar. Behaviour is right (readable only); wording is the owner's call.
- **Fix**: recorded in plan `## Known risks`; covered by `[human]` row 2.8.
- **Decision**: ACCEPTED

### F5 — Deploy-disabled clause has no on-disk source

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 2 — change 4 (AGENTS.md `deploy.yml` bullet)
- **Detail**: the clause „GitHub `Deploy` disabled since 2026-11-27 (owner, billing)” is outside the change's scope
  and is sourced only from the plan step's prompt/handoff; the profile's Deploy provider row still says enabled.
- **Fix**: kept (orchestrator-owed); recorded in `## Known risks` for impl-review to check against the run log.
- **Decision**: ACCEPTED

VERDICT: PROCEED — the render-time deterministic pick matches the owner's scope exactly, stores nothing and keeps every parser of the previous image matching; two small plan gaps fixed in place.
