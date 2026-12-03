<!-- PLAN-REVIEW-REPORT -->
# Plan Review: newsletter-delivery-audit-fixes Implementation Plan

- **Plan**: context/changes/newsletter-delivery-audit-fixes/plan.md
- **Mode**: Deep (claims checked inline against the code; no sub-agent: every risky claim was a direct grep)
- **Date**: 2026-12-03
- **Verdict**: SOUND
- **Findings**: 0 critical, 2 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F1, F2; both fixed in plan.md) |
| Plan Completeness | PASS (F5 wording fixed) |

## Grounding

12/12 paths ✓ (`deploy/systemd/ai-digest-run.test.ts`, `deploy/engine-line-fixtures.ts`, `src/core/run-notify-failure.test.ts`,
`src/core/db/newsletter-sends.test.ts`, `src/core/newsletter/deliver.test.ts`, `src/core/db/newsletter.test.ts`,
`src/core/newsletter/door.test.ts`, `src/core/mail/list-mail.test.ts`, `src/core/mail/compose.test.ts`,
`src/core/digest/render.test.ts`, `tests/e2e/action-skew.spec.ts`, `src/core/portal/journal-seam.test.ts`);
symbols ✓ (`mode_friday` start block after the alert echo; `mode_newsletter`; `step` newsletter branch with
`NEWSLETTER_SEND_ERE`; `check_fail` only appends `RUN_REASONS`; `deliverEdition` `Error("read")`, empty `forget` catch,
`held++`; `DeliveryStore.begin` → `"begun" | "exists"`, one caller; `withNewsletterRead` drops `OpenFailure.code`;
`handleDoor` `if (oneClick) return answer(200)`; `doorLog` reason-only; `renderDigest` `section` = `## <title>`, the two
owner sections last, full re-render per build (no append); `PORTAL_ERROR_EREs.doorFailed|fault|originMismatch` end with
`( |$)`; `prompt-editor.tsx` „niezapisane zmiany”; `signal-portal-settings.spec.ts` `toPass` idiom); brief↔plan ✓
(3 phases, same decisions). Progress↔Phase ✓ (9 + 10 + 10 = 29 rows, one-to-one with Success Criteria; no checkboxes in
phase bodies).

## Verified claims (code, not the plan's word)

- Step output: `step` pipes `2>&1 | tee "$OUT_FILE"`, so the stderr `refused reason=` line reaches the new outcome ERE.
- `ai-digest-newsletter.service` has `OnFailure=` and no `SuccessExitStatus`: `result=none` exit 1 mails.
- Rollback, old wrapper + new image: counts line unchanged → old anchored `NEWSLETTER_SEND_ERE` matches; `held` and
  `store=` lines ignored; ` via=` after `newsletter_unsubscribe=<w>` keeps `doorFailed`/`fault` (`( |$)`) matching;
  `ad-ops-root` `cmd_runs` keeps `run: mode=newsletter ` and the `portal: newsletter_unsubscribe=` prefix; no ` | ` tail added.
- Rollback, old image + new wrapper: the old `deliverEdition` prints the same `skipped|refused reason=` lines; every
  exit-0 path prints a line, so `result=none` is unreachable; `record-run` grammar accepts `newsletter-start`.
- `FRIDAY_SENTENCE` key test lives in `deploy/systemd/ai-digest-run.test.ts` and reads `friday_alerts` + `mode_friday`
  bodies; the moved block stays inside `mode_friday`, so the new `check_fail newsletter-start` is picked up.
- `notify-failure` picks Friday sentences from the last `FRIDAY_REASONS_LINE_RE` line and filters unknown tokens.
- Gate lines: phase 1 `no` (wrapper + notify copy), phase 2 `yes` (route `POST /api/newsletter/unsubscribe` + e2e spec),
  phase 3 `no` (mail Markdown + docs) — all right. Drivers: all `tdd` on absent behaviour — right; no `e2e` phase is
  right (no new browser risk; a busy store is not producible from the browser).
- Product decisions: decision 1 (reverses the S-08 „list outcome never touches the alert”) carries `[human-review]` and
  `[human]` row 1.8; H-328 strip and OB-420 503 are owner-scoped (H-328, H-335). Nothing against PRD v4 FR-025.
- Follow-ups whose trigger names this fix or its files: `2026-12-02-newsletter-delivery` #3, #5 included;
  `2026-11-30-tester-request-form` #2 closed with evidence; the rest justified out (change.md table) plus F3 below.

## Findings

### F1 — Rollout matrix silent on notify-failure image skew; misleading Friday intro

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Implementation Approach (rollout table), Phase 1 § 3
- **Detail**: With the old image's `notify-failure` and the new wrapper, `newsletter-start` has no sentence; the code
  filters it (`t in FRIDAY_SENTENCE`), so the mail still goes out with the generic intro — safe, but unstated. Also the
  unit intro „Piątkowy run (build-digest → send) zakończył się błędem.” stays first even when the only reason is the
  list start and the owner's mail went out.
- **Fix**: rollout row added; Known risks entry added pointing the owner's wording choice to row 1.8.
- **Decision**: FIXED

### F2 — `begin` tie case for an unexpected `state` unspecified

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 § 1
- **Detail**: The contract lists `sent|rejected|started` but not what a value outside them answers; the implementer
  would guess. The safe side is "started" (held, never re-mailed).
- **Fix**: contract now says any state outside `sent|rejected` answers `"started"`.
- **Decision**: FIXED

### F3 — `render.ts` follow-up trigger not addressed

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: What We're NOT Doing
- **Detail**: `2026-11-26-summarise-failure-visibility` #2 (carried from `digest-email-delivery` #1 / `failed-item-retries`
  #7) triggers on a `render.ts` edit **together with** a `digest_items` migration; phase 3 edits `render.ts` without a
  migration, so it does not fire — but the plan did not say so.
- **Fix**: added to the out-of-scope follow-ups bullet with the reason.
- **Decision**: FIXED

### F4 — Edition empty after the strip still mailed

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 § 1
- **Detail**: An edition whose only items are in „⚠️ Bez transkryptu” reaches subscribers as header + summary line +
  footer; `deliverEdition` does not skip it. Rare and outside H-328.
- **Fix**: recorded under Known risks.
- **Decision**: ACCEPTED

### F5 — Row 1.4 names the key test without its file

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 Success Criteria / Progress 1.4
- **Detail**: The `check_fail`↔`FRIDAY_SENTENCE` key test is in `deploy/systemd/ai-digest-run.test.ts`, while the row
  sits next to `run-notify-failure.test.ts`.
- **Fix**: both the criterion and row 1.4 now name the file (title text otherwise unchanged).
- **Decision**: FIXED

VERDICT: PROCEED — every risky claim holds in the code, both wrapper×image mixes stay safe, gate and driver lines are right; two low-impact gaps fixed in plan.md.
