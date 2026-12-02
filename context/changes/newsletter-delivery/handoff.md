# Handoff — `newsletter-delivery` (slice S-08)

Written by the `/10x-plan-review` step: verdict PROCEED; one critical gap and four warnings were fixed in `plan.md`,
nothing is built. The next agent must not get wrong: the list send order per subscriber is fixed (deadline →
`isConfirmed` → `begin` → pause only after a mail of this run → send), every transport throw is caught in
`deliverEdition` with no error text printed (nodemailer puts the address in it), and no step ever mails the real list.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery`, cut from `main` at `fbd0e48` |
| Commits | 4 on the branch: change identity, research, plan, `docs(newsletter-delivery): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`; the plan step's „35” was a miscount: 5+6+6+12+5) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/newsletter-delivery/reviews/plan-review.md` | the review: 1 critical, 4 warnings, 5 observations, all triaged; `VERDICT: PROCEED` |
| `context/changes/newsletter-delivery/plan.md` | fixes applied: Phase 2 §2 order + no-leak rule, row 2.2, row 2.6 wording; Phase 4 §1 summary echo + capture in `step`, §3 `mode_alert` case and `STALE_AGE_MS`, rows 4.1, 4.2, 4.5, 4.9; „What We're NOT Doing” follow-up reasons; four Known risks |
| `context/changes/newsletter-delivery/change.md` | `status: plan_reviewed` |
| `context/changes/newsletter-delivery/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-delivery` (observed) |
| `ls` of 20 plan paths | all present |
| Criteria ↔ Progress (python over `plan.md`, after the edits) | phases 1–5: 5/6/6/12/5 bullets equal to rows one-to-one, no checkbox in a phase body |
| Code read in this step | `mode_alert` (unit `case` → `unknown unit`, exit 2: finding F1), `cmd_runs` (only `run: mode=` lines: F2), `lock`/`write_marker` + `src/core/status/run-active.ts` `STALE_AGE_MS` (F5), `step` (`OUT_FILE` deleted, `BACKUP_SKIPPED` pattern), `mode_friday`, manual refusal loop, `runNewsletter` `USAGE` (old image exits 2 with the usage line), `recordSignup` (token kept on an existing row), `EditionStore` `sent_at`, `newsletterOpen` (pathname match), `handleDoor` `FORM_TYPE`, `MailTransport.sendMail`, lock waits of every mode |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed |

## 4. Next command

`/10x-tdd newsletter-delivery phase 1`

## 5. Open

- Manual-only Progress rows (human checklist):
  - 1.5 `[reviewer] (CI at ship)` image line `PASS: newsletter-sends track in the image`.
  - 2.6 `[human]` footer copy (DESIGN-GAP 1, `src/core/mail/list-mail.ts` `composeListMail`), the edition body sent unchanged incl. „⚠️ Źródła z błędami”, decisions 3, 5, 6 `[human-review]`.
  - 3.6 `[reviewer]` door E2E spec edits limited to the GET row.
  - 4.7 `[human]` failure-mail intro (DESIGN-GAP 3, `src/core/run-notify-failure.ts` `INTRO`) + decisions 1, 2 `[human-review]`.
  - 4.8 `[human]` people backup (H-221, `/opt/ai-digest/backup-people`) before the first real list send — blocks: none.
  - 4.9 `[human]` post-ship: first real list send seen as `run: mode=newsletter edition=… sent=…` in `ssh ad-ops runs`, footer + provider unsubscribe — blocks: none.
  - 4.10 `[reviewer]` seam sweep; 4.11, 4.12, 5.5 `[reviewer] (CI at ship)`; 5.4 `[reviewer]` spec isolation.
- DESIGN-GAPs: 1 subscriber footer (`composeListMail`), 3 list failure intro (`INTRO["ai-digest-newsletter.service"]`).
- Risks (plan `## Known risks`): provider handling of a 200 one-click and DKIM coverage of the headers unverified; H-179 Tuesday timer → Friday only until enabled; a throttle on both Friday runs leaves the rest unsent past 36 h; re-subscribe within 36 h may duplicate one edition; the list run pauses chat and holds the lock (a manual start near 09:15 can make the check lock-busy).
- Follow-ups `2026-11-29-newsletter-signup` #1 and #4 deferred with reasons in the plan; re-armed by phase 4's seam sweep in `follow-ups/review-fixes.md`.
- No `QUESTION:` lines.

## 6. Autonomous decisions

1. **Triage done in place, no `AskUserQuestion`** (contract rule 1): CRITICAL F1 and WARNINGs F2–F5 fixed in `plan.md`; OBSERVATIONs F6–F8 fixed (one-line edits), F9–F10 accepted. Would change: none.
2. **F2 fixed by a wrapper echo, not by widening `cmd_runs`.** Chosen: `mode_newsletter` prints `run: mode=newsletter edition= sent= rejected= uncertain= left=[ stopped=]` from a fixed ERE. Rejected: letting `cmd_runs` pass `newsletter: send` engine lines (breaks its „no engine text” rule). Would change: a reason to show engine lines remotely.
3. **F7 (subscribers get „⚠️ Źródła z błędami”) left to the owner's row 2.6**, no code. Rejected: a subscriber renderer that strips sections (a second renderer, scope creep). Would change: the owner asking to strip them.
4. **Phase 4 not split (F9)** despite 12 rows: mechanical, mirrored on existing modes; contract says split only when clearly too big. Would change: the phase-4 agent returning NEEDS_CONTINUATION.
5. **Deep review without a sub-agent:** the riskiest claims were a handful of greps; checked inline. Would change: none.
