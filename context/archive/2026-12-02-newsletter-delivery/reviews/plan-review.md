<!-- PLAN-REVIEW-REPORT -->
# Plan Review: newsletter-delivery Implementation Plan

- **Plan**: context/changes/newsletter-delivery/plan.md
- **Mode**: Deep (claims checked inline against the code, no sub-agent: the riskiest claims were five greps away)
- **Date**: 2026-12-02
- **Verdict**: REVISE → SOUND after the fixes below (applied to plan.md in this step)
- **Findings**: 1 critical, 4 warnings, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | FAIL → PASS after F1, F2 |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING → PASS after F3, F4, F5 |
| Plan Completeness | PASS (observations only) |

## Grounding

Grounding: 20/20 paths ✓ (`ls`), symbols ✓ (`newsletterOpen`, `FORM_TYPE`, `MailTransport.sendMail`, `isCertainlyUndelivered`/`smtpStage`/`smtpCode`, `INTRO`, `record_run` mode guard, `lock`, `write_marker`, `step`, `mode_friday`, manual refusal loop, `cmd_runs` `for spec`, `SERVICES`, `systemctl is-active`, both `UNITS`), brief↔plan ✓ (5 phases, decisions 1–12). Criteria ↔ Progress: 5/6/6/12/5 bullets = rows, titles equal, no checkbox in phase bodies (python check, after the edits).

Checked and confirmed: old image's `runNewsletter` prints `usage: newsletter counts | remove <address> | prune` on stderr and exits 2 for `send` (the `image_predates` guard works, the step tees 2>&1); `recordSignup` keeps the token of an existing row (a key per subscriber is stable); `EditionStore` sets `editions.sent_at` (ISO) on send; `readOnlyHandle` is the newsletter/editions reader; `newsletterOpen` matches the pathname, so a `?token=` POST passes the proxy; lock waits (daily 1800, friday 4800, backup 600, check 300) vs the list's ≤ 30 min.

PRD scrutiny (US-03, FR-025, guardrails): one `to` per mail; confirmed only, re-checked before each mail (removed/unsubscribed never mailed); idempotent `begin` row per edition × subscriber, `started` never re-sent (no double send of one edition, including the 07:30 rerun and a concurrent manual run: the insert is atomic); owner mail and alarms untouched (separate unit started `--no-block` after the Friday alert line, outside `WORST`). Product choices 1, 2, 3, 5, 6 are `[human-review]` and collected by rows 2.6 and 4.7; none is against the PRD's text.

Triggered follow-ups: `newsletter-signup` #1 (= `tester-request-form` #1 = `audit-s09-fixes` #1) and #4 deferred with reasons now written in „What We're NOT Doing”; #2 already closed; the M-1/M-2 „S-08” triggers are the slice-id trap (change.md table).

Phase shape: drivers right (1–3 tdd on absent logic, 4 impl ops glue, 5 e2e after the seam sweep, E2E=on, feature built by 2–3); `Full e2e in phase gate` right (yes only for 3 routes and 5 e2e).

## Findings

### F1 — The list unit's failure mail is refused by `mode_alert`

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 4 §3 (hand-kept lists), decision 5
- **Detail**: `deploy/systemd/ai-digest-run.sh` `mode_alert` accepts only daily, friday, tuesday, check, portal, backup and manual; any other unit prints `run: mode=alert unknown unit` and exits 2. With the plan as written, `OnFailure=ai-digest-alert@ai-digest-newsletter.service` mails nothing, so decision 5 („any non-zero list exit mails the owner”) and the DESIGN-GAP 3 intro never fire; the 36 h restart window is lost silently. The plan's list of hand-kept enumerations missed it.
- **Fix**: add the unit to `mode_alert`'s `case`, a wrapper test row (alert runs `notify-failure`) and a deliberate break (drop it → `unknown unit`).
- **Decision**: FIXED (Phase 4 §3, rows 4.1, 4.5)

### F2 — `ssh ad-ops runs` never shows the `newsletter: send` count line

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Phase 4 §1, row 4.9, „What We're NOT Doing” (journal and `ssh ad-ops runs` show list sends)
- **Detail**: `deploy/ops/ad-ops-root` `cmd_runs` prints only `run: mode=<m> ` lines of the `ai-digest-run` tag („engine output … never matches”). The engine's `newsletter: send edition=… sent=…` line would be invisible to the agent and to row 4.9, the only owner-facing record of a journal-only unit.
- **Fix**: `step` captures the summary line for `MODE == newsletter` (the `BACKUP_SKIPPED` pattern) and `mode_newsletter` echoes `run: mode=newsletter edition=<label> sent= rejected= uncertain= left=[ stopped=]` from a fixed ERE in `deploy/engine-line-fixtures.ts` (wrapper copy, equality test); row 4.9 reads that line.
  - Strength: keeps `cmd_runs`' rule (no engine text passes) and makes the count visible remotely.
  - Tradeoff: one more fixture/ERE pair to keep equal.
  - Confidence: HIGH — the same pattern carries `backup: skipped=` into `run: mode=backup skipped=`.
  - Blind spot: None significant.
- **Decision**: FIXED (Phase 4 §1, rows 4.1, 4.9)

### F3 — Per-subscriber order left open; a `begin` before the pause or deadline loses a mail

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 §2 step (5)
- **Detail**: the contract listed `begin`, `isConfirmed`, `sleep` and the deadline without an order. `begin` before the deadline stop leaves a `started` (never re-sent) row for a subscriber who was not mailed; `isConfirmed` after `begin` writes rows for gone subscribers; sleeping before a `held` row makes the 07:30 rerun sleep 50 × 5 s for nothing while holding the lock.
- **Fix**: fixed order: deadline → `isConfirmed` (gone, no row) → `begin` (exists → held, no pause) → pause only after a mail of this run → send.
- **Decision**: FIXED (Phase 2 §2)

### F4 — An address can leak through an SMTP error text

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 §2, row 2.2
- **Detail**: nodemailer's RCPT errors carry the recipient in `message` and `response` (`550 5.1.1 <x@y>: …`); an uncaught throw reaches `cli.ts`/`fatal.ts`, which prints the message, and the journal goes into the OnFailure mail. The „no `@` in output” test proves nothing unless the fake errors carry the address.
- **Fix**: every throw caught inside `deliverEdition`, only fixed words, `smtp=<code>` and ` | Name CODE` printed; the fake transport's errors carry the address in `message` and `response`.
- **Decision**: FIXED (Phase 2 §2, row 2.2)

### F5 — `run-active` marker with `mode=newsletter` is an unknown mode

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 §1/§3
- **Detail**: `lock` calls `write_marker`, so the list run writes `mode=newsletter` into `data/run-active`; chat, share, preview and the manual request pause on it (acceptable, now stated), but `STALE_AGE_MS` has no `newsletter`, so a SIGKILLed list run would pause chat for `UNKNOWN_STALE_AGE_MS` 4 h instead of ~45 min.
- **Fix**: `STALE_AGE_MS.newsletter = 45 * MIN` with a test row; the chat pause recorded under Known risks.
- **Decision**: FIXED (Phase 4 §3, row 4.2, Known risks)

### F6 — `image_predates` needs the step output after `step` deleted it

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 §1
- **Detail**: `step` removes `OUT_FILE` before returning; the mode cannot grep it afterwards.
- **Fix**: capture inside `step` for `MODE == newsletter` (stated together with F2).
- **Decision**: FIXED

### F7 — Subscribers get the owner's ops sections

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Phase 2 §1, row 2.6
- **Detail**: `src/core/digest/render.ts` writes „⚠️ Bez transkryptu” and „⚠️ Źródła z błędami” into the edition; the list mail reuses the body unchanged. Not private data and within „dostaje oba wydania”, but a product call.
- **Fix**: named in the owner's `[human]` row 2.6 (no code change; stripping sections would be a second renderer).
- **Decision**: FIXED (row 2.6 wording)

### F8 — Deferral reasons for the triggered follow-ups were only in change.md

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: What We're NOT Doing
- **Fix**: reasons written into the plan (premise false for #1, rollback trap for #4, #2 closed).
- **Decision**: FIXED

### F9 — Phase 4 is the heaviest phase

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 4
- **Detail**: wrapper mode, unit, seven hand-kept lists (with F1/F5), intro, runbook, AGENTS.md, seam sweep: 12 rows. Mostly mechanical and mirrored on `mode_manual`/`mode_backup`; one fresh agent can finish it. Not split (contract: split only when clearly too big).
- **Decision**: ACCEPTED

### F10 — Re-subscribe within 36 h and DKIM coverage

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Known risks
- **Detail**: unsubscribe + new sign-up rotates the token (`recordSignup` inserts a new row), so a new key may get the same edition again; RFC 8058 needs the headers DKIM-covered by the relay. Both recorded as Known risks; the second is checked by row 4.9.
- **Decision**: ACCEPTED (Known risks)

VERDICT: PROCEED — the approach (own store, own unit outside WORST, idempotent per-edition rows, one-click on the existing door) is sound; one critical gap (alert allow-list) and four warnings were fixed in plan.md.
