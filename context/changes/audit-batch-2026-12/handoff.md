# Handoff — `audit-batch-2026-12` (slice fix:audit-batch-2026-12)

The `/10x-plan-review` step wrote this handoff: verdict PROCEED, four warnings fixed in `plan.md`, `change.md` is `plan_reviewed`. The next agent must not get wrong Phase 1 §3: the `newsletter-check` step's exit must never reach `WORST` (save/restore around `step`, parse inside `step` via `check_alerts`), or a rollback mails a false check alarm every day; phase 1 must ship and be reinstalled before Tuesday 2026-12-08 05:00 (H-179).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-batch-2026-12`, cut from `main` at `0c33ee0` |
| Commits | 4 on this branch: change identity, research, plan, and this step's `docs(audit-batch-2026-12): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 55 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-batch-2026-12/reviews/plan-review.md` | the plan review: 0 critical, 4 warnings (F1–F4, fixed), 3 observations (F5, F6 fixed/recorded, F7 accepted); `VERDICT: PROCEED` |
| `context/changes/audit-batch-2026-12/plan.md` | edited in place: Phase 1 §2 (confirmed-by-`sent_at` bound), §3 (WORST save/restore, parse inside `step`), rows 1.2/1.3; Phase 2 §1 (`T` from `View.sendStartedAt`, immediate transaction, one label), § 7 runbook note, row 2.1; Phase 4 §1 (address-list parser, `unknown cause=`), row 4.1; What We're NOT Doing (two fired follow-ups deferred with reason); Phase 6 §3 bookkeeping; Known risks (+2); Autonomous decision 12 |
| `context/changes/audit-batch-2026-12/change.md` | `status: planned → plan_reviewed` |
| `context/changes/audit-batch-2026-12/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-batch-2026-12` |
| `ls -l` of 15 plan paths | all exist |
| Code reads (`step`, `check_alerts`, `mode_check`, `finish`, `ai-digest-check.service`; `editionSendState`, `startedByTheWeek`, `sendOne` `view()`/`refuse`/sent branch, `createWeekMirror`, `EditionStore.beginSend`/`markSent`; `deliverEdition`, `newsletter.ts` `confirm`; `door.ts` `doorLog`/`oneClick`; `PORTAL_ERROR_EREs`; runbook § 16 Variant A/B; repo Caddy site file) | confirm F1–F4 as described in the review |
| Archived follow-up `Trigger:` grep over `context/archive/*/follow-ups/` | two fired triggers missing from research (F5), now deferred with reason |
| Success Criteria ↔ Progress mapping (python check) | one-to-one after the edits: 13/7/7/7/10/11 |
| Lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed |

## 4. Next command

`/10x-tdd audit-batch-2026-12 phase 1`

## 5. Open

**Phases** (unchanged): 1 List after a manual send (tdd, e2e no) · 2 Uncertain editions (tdd, no) · 3 List-run words (tdd, no) · 4 Served-URL check (tdd, no) · 5 Doors and counters (tdd, yes) · 6 Test, docs and seam sweep (impl, no). Phases 1, 2 and 4 edit `mode_check`, `src/core/run-notify-failure.ts` and `deploy/systemd/ai-digest-run.test.ts`: strictly in order.

**`[human]` rows for the Step 6 session (all `blocks: none`)**

- `[human-review]` decisions: rows 1.10, 2.6, 3.7, 4.6, 5.8, 5.9.
- DESIGN-GAP sentences in `src/core/run-notify-failure.ts`: rows 1.11, 1.12, 2.7, 4.7, 5.10 (`FRIDAY_SENTENCE["send-error"|"send-not-built"|"edition-uncertain"]`, `CHECK_SENTENCE["newsletter-missing"|"edition-orphaned"|"portal-url"]`, `DOOR_FAILED_CLAUSE`, `ORIGIN_MISMATCH_CLAUSE`).
- Post-ship: row 6.9 (reinstall, then the owner enables `ai-digest-tuesday.timer`), 6.10 (first 09:15 check shows `newsletter_check=skipped|ok` and `portal_url=ok`), 6.11 (first Tuesday/Friday lines).

**Carried risks** (plan `## Known risks`): Caddy paths unobserved (`portal_url=unknown cause=…`, caught by row 6.10); `send --confirm` during an in-flight send; `newsletter-missing` when every subscriber went `gone` mid-run.

**Unverified details the implementing phases settle**: phase 5 whether `reason=no_one_click_field` needs a `src/core/portal/journal-emitters-scan.test.ts` row.

**Follow-ups**: phase 6 creates `follow-ups/review-fixes.md` (OB-414, OB-401, OB-409, OB-410, plus wrapper-alarm-gaps retry count and portal-backup-watch #1 with reasons) and marks closed `2026-12-03-newsletter-delivery-audit-fixes` #1, `2026-11-27-digest-always-one-pick` #2, `2026-11-29-two-weekly-editions` #9.

No `QUESTION:` lines.

## 6. Autonomous decisions

1. **Skill triage decided in place** (contract rule 1): every WARNING had an obvious fix, applied to `plan.md` (F1–F4); OBSERVATIONs F5/F6 recorded in the plan, F7 accepted. No `AskUserQuestion`. Would change: none.
2. **F2 narrows `newsletter-missing` to subscribers confirmed by the edition's `sent_at`.** Rejected: leaving late confirmers in (a false alarm the first time anyone subscribes, which production is about to see). Would change: the owner wanting the alarm to also push late confirmers to the list — then decision 1 of the plan covers it via row 1.10.
3. **F3 confirms a week-inferred uncertain edition at the week row's marker** rather than refusing it. Rejected: refusing (leaves the owner no way out but a duplicate send, the problem OB-392 names). Would change: the owner preferring a refusal — covered by `[human]` row 2.6.
4. **No phase split, no driver or e2e-flag change**: all six headers checked and right; phase 1 stays first and whole for the deadline.
5. **No product decision overturned**; the OB-418 reversal of an owner decision already has `[human-review]` row 5.9.
