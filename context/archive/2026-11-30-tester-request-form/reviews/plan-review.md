<!-- PLAN-REVIEW-REPORT -->
# Plan Review: tester-request-form Implementation Plan

- **Plan**: context/changes/tester-request-form/plan.md
- **Mode**: Deep (code checks run inline by the reviewer, run 2026-11-30-s09)
- **Date**: 2026-11-30
- **Verdict**: SOUND (after the in-plan fixes below; REVISE before them)
- **Findings**: 0 critical, 4 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F2, F4, F6, F7) |
| Plan Completeness | WARNING (F1, F3, F5) |

## Grounding

Grounding: 22/22 paths ✓ (every file the plan modifies, incl. `src/app/proxy.test.ts`, `deploy/ops/ad-ops.test.ts`,
`deploy/systemd/ai-digest-run.test.ts`, `tests/e2e/support/mailbox.ts`), symbols ✓ (`windowAllows` pushes the hit only
when it allows, fixed `WINDOW_MS`/`CAPS`, `??=` slot; `operations.ts` private `stageOf` + exported `SmtpStage`;
`smtp.ts` `MailTransport.sendMail` without `replyTo`, `createTransport`, `isCertainlyUndelivered` (`EENVELOPE` and any
4xx/5xx `responseCode` certain, `ETIMEDOUT` without code not), `smtpCode`; `portalLog(event, { dedup?: false })`;
`gate.ts` `newsletterOpen`/`clientErrorOpen`; `role-guard-scan.test.ts` `OPEN_ROUTES`; emitters scan `TEMPLATES`/
`STATE_WORDS`; `ad-ops.test.ts` `newsletter_signup` block), brief↔plan ✓ (4 phases, same drivers and e2e lines).

Structural checks: every `## Phase N:` has `Driver:`, `Driver why:`, `Full e2e in phase gate:`; drivers right
(phase 1 `tdd`: door, mail, tester window absent, contracts fail first in Vitest; phases 2–3 `impl`; phase 4 `e2e`
after the seam-sweep phase 3, E2E=on, feature built in 1–2); e2e lines right (2 and 4 `yes`: route + rendered landing,
e2e phase; 1 and 3 `no`: no route mounted, ops/docs only). Progress ↔ criteria 27 ↔ 27, no checkboxes in phase bodies,
one `## Progress` at the end.

Other checks against code: only `newsletter.tsx`, `signal-landing.anon.spec.ts` and AGENTS.md mention the mailto (the
smoke scripts pin only the „Zaloguj” link and the h1, so removing the mailto breaks no smoke); only
`signal-landing.anon.spec.ts` uses an unfiltered `getByRole("checkbox")` (plan fixes both); Playwright `retries: 2` in
CI keeps the 5/h tester budget (TR-E1 at most 3 sends, TR-E2 fulfilled, TR-E3 honeypot spends nothing);
`portal-local.sh serve` strips `.env`, so no real SMTP can be reached from a gate or visual server.

Follow-ups whose `Trigger:` names this slice or its surfaces: all in change.md's table were rechecked and are handled
(readBoundedBody re-armed in phase 3 with a convincing reason: the four owner routes are outside the slice; F7 of
portal-error-alarms in TR-E2; landing.css O2 and the ≤540 px text already closed). One was missed: F1.

PRD: FR-026 („ukryte pole na boty, limit na godzinę, stały szablon; ten sam mechanizm co zapis”) is met by the honeypot,
the 60-min `tester` kind on the shared `public-form.ts` table and the fixed `tester-mail.ts` template; Access Control
(no self-registration) and the address guardrail (no address in any journal line, leak row in phase 1) hold. Product
choices that go past the PRD text (synchronous send, cap 5/h, mailto removed with no fallback, consent + note fields)
each carry a `[human]` row (4.4–4.8); none is clearly wrong, none overturned.

## Findings

### F1 — Triggered follow-up `portal-landing-page` #4 missing

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 — Route, gate, proxy, role scan; change.md „Triggered follow-ups”
- **Detail**: `context/archive/2026-11-17-portal-landing-page/follow-ups/review-fixes.md` #4 („`gate.ts` is not
  Prettier-formatted, `landingRewrite` signature wrapped at 80 columns”, Trigger: the next change that edits
  `src/core/portal/gate.ts`) is still true in the code and phase 2 edits `gate.ts`; neither change.md nor the plan names it.
- **Fix**: phase 2 item 1 formats `gate.ts` with the repo Prettier config (printWidth 120); change.md table row added.
- **Decision**: FIXED (plan.md phase 2 §1 contract, change.md row)

### F2 — Tester labels could collide with existing landing locators

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 — Client copy (`TESTER_COPY`)
- **Detail**: `signal-landing.anon.spec.ts` and `newsletter.anon.spec.ts` use `getByLabel("Twój adres e-mail")`
  (case-insensitive substring by default) and `getByRole("button", { name: /Zapisz mnie/ })`. The plan only said the
  label is „distinct”; a label like „Twój adres e-mail do kontaktu” would make both specs fail on strict mode.
- **Fix**: contract now requires the tester address label not to contain „Twój adres e-mail” and the submit label not
  to match /Zapisz mnie/.
- **Decision**: FIXED

### F3 — Note control-character rule left open („refused or stripped”)

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Critical Implementation Details — Door order
- **Detail**: the implementer would have to choose; the door tests and the status line depend on it.
- **Fix**: refused with 400 `reason=note` (like `share/rules.ts` refuses CR/LF/NUL), CR normalised to `\n` first.
- **Decision**: FIXED

### F4 — Slot initialiser breaks on a hot-reloaded dev process

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 — Per-kind window; Key Discoveries
- **Detail**: `slot()` is `g[SLOT] ??= { newsletter: [], newsletter_door: [] }`. Under `next dev` the `globalThis`
  slot survives a hot reload, so after the edit `slot().tester` is `undefined` and `windowAllows("tester")` throws.
  The plan claimed an older shape cannot exist in one process (true only in production).
- **Fix**: the initialiser fills each missing kind with `[]`.
- **Decision**: FIXED

### F5 — Migration notes omit the wrapper ERE reinstall

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Migration Notes
- **Detail**: phase 1 changes `deploy/systemd/ai-digest-run.sh` (fault ERE copy); only `ad-ops-root` was named as
  reaching the server by reinstall.
- **Fix**: Migration Notes name both `deploy/` edits and the authorised reinstall at ship.
- **Decision**: FIXED

### F6 — Visual-gate states need fulfilled responses

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 — Manual Verification row 2.5
- **Detail**: the visual server has no SMTP config (the serve script strips `.env`), so every real submit answers 503;
  sent/limit/invalid/error states must be page-fulfilled. Also guarantees no real mail to hello@ariom.cloud.
- **Fix**: recorded in `## Known risks`.
- **Decision**: FIXED (Known risks)

### F7 — Refused lines are not deduplicated

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 — The door
- **Detail**: `dedup: false` on every `tester_request=` line, same as `newsletter_signup=`; a flood of refused calls is
  unbounded journal noise. Same accepted trade-off as S-07.
- **Fix**: recorded in `## Known risks`; no change.
- **Decision**: ACCEPTED

VERDICT: PROCEED — approach sound and PRD-aligned; drivers and e2e lines right; 4 warnings and 2 observations fixed in plan.md, 1 accepted
