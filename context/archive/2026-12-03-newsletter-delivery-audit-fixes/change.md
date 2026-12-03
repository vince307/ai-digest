---
change_id: newsletter-delivery-audit-fixes
title: Poprawki audytu wysyłki listy (alarm startu listy, jednoklik 503, stan started, lista bez sekcji technicznych)
status: archived
created: 2026-12-03
updated: 2026-12-03
archived_at: 2026-12-03T21:29:42Z
---

## Notes

Non-roadmap fix change of run `2026-12-03-newsletter-audit-fixes` (no roadmap block; no roadmap status edit).

### Source

- Audit report `context/audits/observability/2026-12-03_newsletter-delivery-list-run-one-click-unsubscribe.md`
  (merged in PR #157, commit dba2468 audited): OB-419 (high), OB-420 (medium), OB-421 (low) in scope; OB-422..OB-425 (low)
  decided per row below.
- Owner decisions, `context/foundation/human-ledger.md` `## Session 2026-12-03`: H-328 (the list mail leaves out
  „⚠️ Bez transkryptu” and „⚠️ Źródła z błędami”; the owner's own mail stays byte-identical), H-334 (#155 action-skew
  flaky: fix only if the cause is simple), H-335 (run this fix now, before the first confirmed subscriber).
- Follow-ups 3 and 5 of `context/archive/2026-12-02-newsletter-delivery/follow-ups/review-fixes.md`.
- Worked examples: `context/archive/2026-12-02-newsletter-delivery`, `context/archive/2026-12-02-origin-mismatch-threshold`.

### Timing fact

The Friday run of **2026-12-04** (06:00 Warsaw, retry 07:30) starts `ai-digest-newsletter.service` automatically after the
owner's mail (`deploy/systemd/ai-digest-run.sh` `mode_friday`, `send_ran`). Today (2026-12-03) there are **0 confirmed
subscribers** (run fact given by the orchestrator; H-335 „before the first confirmed subscriber”), so the list run will
print `newsletter: send skipped reason=no_subscribers` and send nothing. The wrapper half of this change (OB-419, OB-423)
reaches the server only with `scripts/prod-reinstall-local.sh <sha>` after the deploy, and that script refuses the
Friday window, so wrapper changes not reinstalled by Thursday evening land after this Friday's run. Harmless at 0
subscribers; the engine half (OB-420, OB-421, H-328) reaches production with the image deploy alone.

### Audit claims against the repo now (branch at efd5874, code tree = dba2468)

| Audit claim | Repo now | Correction |
|---|---|---|
| OB-419: `mode_friday` starts the list with `systemctl start --no-block ai-digest-newsletter.service` after the `alert=` line; `start_failed` touches neither `WORST`, `RUN_REASONS` nor the alert; no check question | Confirmed: `deploy/systemd/ai-digest-run.sh` `mode_friday`, block `if ((send_ran == 1))` after the `alert=yes|no` echo; the comment says „Its outcome never touches WORST, RUN_REASONS or the alert line above”; no `newsletter` in `check_*` | None. Note: the start block sits AFTER the alert computation, so a fix must move it before (or recompute). The second half („list run started but printed no counts line”) lives in `mode_newsletter`, which prints only `NEWSLETTER_COUNTS` when present and otherwise finishes with `WORST` of the step |
| OB-420: `handleDoor` answers `200` in the one-click branch for every result after `doorLog` | Confirmed: `src/core/newsletter/door.ts` `handleDoor`, `doorLog(kind, result, reason); if (oneClick) return answer(200);` — busy/failed included; `doorLog` carries no `via=` word | None. `door_failed=` ERE in the wrapper (`portal_count '^portal: (newsletter_unsubscribe=(failed|busy)|…)( |$)'`) tolerates an added ` via=` tail |
| OB-421: empty `catch` around `store.forget` in `deliverEdition`; the row stays `started`, counted nowhere (lands in `left`) | Confirmed: `src/core/newsletter/deliver.ts` `deliverEdition`, `try { store.forget(...) } catch { // the row stays started: uncertain, the safe side }`; `uncertain` not incremented | None |
| OB-422: `begin` → `exists` hides the row state; rerun sums into `held`; nothing reads `newsletter-sends.db` besides the run | Confirmed: `src/core/db/newsletter-sends.ts` `createDeliveryStore` `begin` (`INSERT … ON CONFLICT DO NOTHING`, returns `"begun" | "exists"`); `deliverEdition` `held++`; `src/core/run-newsletter.ts` `counts` reads only `newsletter.db`. The `deliveries.state` column (`started|sent|rejected`, migration `newsletter-sends-migrations/0001_deliveries.sql`) already holds what a split needs | None; a split needs no migration |
| OB-423: `skipped reason=` / `refused reason=` not copied into a `run: mode=newsletter` line | Confirmed: `mode_newsletter` copies only `NEWSLETTER_SEND_ERE` (and the usage-predates text) via `step`'s `MODE == newsletter` branch; `deliverEdition` prints `newsletter: send skipped reason=…` (stdout) and `newsletter: send refused reason=…` (stderr); `deploy/engine-line-fixtures.ts` has no ERE for either | None |
| OB-424: a 550–554 recipient is marked `rejected`, exit unchanged, no signal across editions | Confirmed: `deliverEdition` `rcpt` branch `markRejected` … `continue`; `code()` ignores `rejected` | None |
| OB-425: `if (!still.ok) throw new Error("read")` loses busy vs unavailable and the SQLite code | Confirmed: `deliverEdition`, the `withNewsletterRead(...isConfirmed...)` read; the catch prints `store=unavailable | <describeDbError(Error("read"))>` | None |
| Follow-up 5 / H-328: `composeListMail` sends the edition unchanged | Confirmed: `src/core/mail/list-mail.ts` `composeListMail` passes `input.markdown` to `composeDigestMail` untouched; the two headings are rendered by `src/core/digest/render.ts` (`section("⚠️ Bez transkryptu", …)`, `section("⚠️ Źródła z błędami", …)`) as the last two sections | None |
| Follow-up 3 / H-334: `tests/e2e/action-skew.spec.ts` „a skewed prompt save keeps the draft…” fills the editor before its initial value is set | Spec unchanged on `main`: `editor.fill(draft)` right after `page.goto("/settings")` and `skewActions`, no hydration wait; `src/app/settings/prompt-editor.tsx` is a controlled textarea (`useState(view.text)`) | Cause still a hypothesis (fill before hydration); research decides whether a cheap readiness signal exists |

### Scope decisions per finding

| Item | Scope | Why |
|---|---|---|
| OB-419 | in | High; owner H-335. `start_failed` becomes a Friday/Tuesday reason that raises the exit and mails; plus `mode_newsletter` raises its exit when the step printed neither the counts line nor a `skipped`/`refused` word (the „started but silent” half) |
| OB-420 | in | One-click `busy|failed` → `503`; ` via=one_click|page` on the `newsletter_confirm|unsubscribe` door lines |
| OB-421 | in | `forget` fault counts as `uncertain` and prints `store=unavailable | Name CODE` |
| OB-422 | in (cheap) | Same function; `begin` can return the existing row's state without a migration; split `held` in the summary line (ERE copy in fixtures and wrapper updated together) |
| OB-423 | in (cheap) | Same wrapper function and fixture file as OB-419; copy `skipped reason=<word>` / `refused reason=<word>` into `run: mode=newsletter …` |
| OB-425 | in (cheap) | One line in the same loop; pass the read state (`busy|unavailable`) like `storeFault` |
| OB-424 | **deferred** | Needs an owner decision (automatic removal vs a signal) and a per-subscriber counter, i.e. a new column or table in a forward-only track (rollback trap); not cheap. Goes to this change's follow-ups with `Trigger:` the first `rejected=` above 0 in a `run: mode=newsletter` line or the owner's answer |
| Follow-up 5 (H-328) | in | Owner decision |
| Follow-up 3 (#155, H-334) | conditional | Fixed only if research finds a simple, deterministic readiness wait; else stays under #155 and is recorded |

### Open follow-ups whose `Trigger:` names this fix or the files it touches

| Follow-up | Take |
|---|---|
| `2026-12-02-newsletter-delivery` #5 (list mail sections, trigger names this fix) | in scope |
| `2026-12-02-newsletter-delivery` #3 (#155 action-skew flaky; owner folded it in when simple) | conditional, see above |
| `2026-12-02-newsletter-delivery` #2 / `2026-11-29-newsletter-signup` #4 („To nie ja — usuń” re-arms the quiet window; trigger: a slice that adds a `newsletter-migrations` file) | out: this change adds no `newsletter-migrations` file and touches neither the sign-up window nor `newsletter.db` |
| `2026-12-02-newsletter-delivery` #1, `2026-11-30-tester-request-form` #1 (four private `readBoundedBody` copies; trigger: an edit of those four owner routes) | out: none of the four routes is touched |
| `2026-12-02-newsletter-delivery` #4 (anon specs race on the SMTP sink; trigger: a new anon spec reading the sink, or a full local suite without `CI=true`) | out unless the plan adds an anon spec reading the sink; impl-review must run the suite with `CI=true` |
| `2026-11-30-tester-request-form` #2 (shared door helpers; trigger: an edit of `src/core/newsletter/door.ts`) | fires, but already met: `src/core/portal/public-form.ts` exports `NO_STORE`, `JSON_TYPE`, `answer`, `accepted` and `door.ts` imports them; the plan closes it with that evidence |
| `2026-11-29-two-weekly-editions` #1 (send-recipients busy-retry; trigger: a wrapper change touching the send step) | out: `mode_friday`'s `step send …` stays unchanged; only the list-start block after it moves |
| `2026-11-23-engine-store-faults` OB-221 escalation (trigger: `mode_daily`/`mode_check` stamps) | out: no stamp is added or changed |
| `2026-11-11-audit-fixes-batch` #8 (trigger: a change to `step`) and #10 (`HARDEN`) | out: neither `step` nor `HARDEN` is touched |

### Copy this change adds (DESIGN-GAP)

No source copy exists in `designs/signal/` or the plan for any of these; each is a DESIGN-GAP proposal the owner accepts
in a `[human]` row, never invented silently:

- `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["newsletter-start"]` — the Polish sentence of the owner's alarm mail
  when the list unit did not start (a test keeps wrapper `check_fail` words equal to the sentence keys, so it is required).
- Possibly a sentence for the newsletter unit's own failure intro when it printed no result line (OB-419 second half), if
  the existing `INTRO["ai-digest-newsletter.service"]` does not fit — research decides.
- Possibly an update of the `door_failed=` clause in `run-notify-failure.ts` to name the one-click path (OB-420) — research
  decides; journal words (`via=`, `held_*`, `skipped`/`refused` copies) are fixed words, not copy.
- H-328 adds no copy (it removes two sections from the list mail).

### Migration

None expected. `newsletter-sends.db` already stores `state` per row (OB-422 reads it), `newsletter.db` and
`ai-digest.db` are untouched (track length 8 stays). If research finds a split needs a column, that is a new forward-only
file in `src/core/db/newsletter-sends-migrations/` that the previous image never opens (separate file, created by the
first send) — but the current answer is no migration.

## Autonomous decisions

1. **Next step `/10x-research`, not `/10x-plan` or `/10x-frame`.** Chosen: research (the orchestrator fixes it; the
   change spans the wrapper, fixtures, notify-failure copy, the door, deliver and the mail path, and #155 needs a cause).
   Rejected: frame (the owner already framed the scope in H-328/H-334/H-335). Would change: a finding in research that
   OB-419's alarm conflicts with the S-08 decision „list outcome never touches the Friday alert” beyond what H-335 settled.
2. **OB-419 as a mail-raising Friday/Tuesday reason, not a check question.** Chosen: `start_failed` → `check_fail
   newsletter-start` in `mode_friday` (the start block moves before the alert computation). Rejected: a 09:15 check
   question (needs the check to know the edition sent today and the list outcome; larger, more stamps). Why: the audit's
   order-of-fixes names the one-line wrapper reason first, and the Friday mail is the owner's existing channel. Would
   change: research showing `systemctl start --no-block` can return 0 for a unit that never runs (then the check question
   is needed). `[human-review]`: the S-08 plan said the list outcome never changes the Friday alert; H-335 asked to fix
   OB-419, read here as consent to this alarm.
3. **OB-422, OB-423, OB-425 in, OB-424 deferred.** Cheap and in the same functions vs. needs an owner decision and a
   schema change. Would change: the owner asking for automatic removal of dead addresses now.
4. **OB-420 answers `503` on one-click `busy|failed` only.** `ok|expired|unknown|full` stay `200` (the provider must not
   retry those); `refused` paths keep their current status. Would change: research showing a major provider treats `503`
   worse than `200` (e.g. drops the header for the sender).
5. **#155 conditional.** Fixed only with a deterministic wait (no `waitForTimeout`, no retry bump). Would change: the
   cause turning out to be in `prompt-editor.tsx` itself (then a product fix, still small).
