---
change_id: audit-batch-2026-12
title: Zbiorcza poprawka audytów 2026-12 (lista po ręcznej wysyłce, słowa przebiegu listy, jednoklik, niepewne wydanie, zły PORTAL_PUBLIC_URL)
status: archived
created: 2026-12-04
updated: 2026-12-04
archived_at: 2026-12-04T18:50:16Z
---

## Notes

Non-roadmap fix change of run `2026-12-04-audit-batch` (no roadmap block; no roadmap status edit).

### Source

batched audit fix 2026-12 — closing audit of run 2026-12-03 (PR #160): OB-426 medium, OB-427…OB-432 low; still-open
earlier findings OB-424, OB-416 medium, OB-417, OB-418, OB-414, OB-410, OB-392, OB-401, OB-403, OB-409; owner H-339 (fix
in one batch), H-179 (Tuesday timer enabled only after this ship: OB-426's Friday/Tuesday wrapper fix must ship before
Tuesday 2026-12-08 05:00).

- Reports (all in `context/audits/observability/`): `2026-12-03_list-run-start-outcome-one-click-unsubscribe-list-mail-composition.md`
  (OB-426…OB-432), `2026-12-03_verify-newsletter-delivery-list-run-one-click-unsubscribe.md` (still-open list);
  older definitions: OB-424 in `2026-12-03_newsletter-delivery-list-run-one-click-unsubscribe.md`; OB-416, OB-417, OB-418 in
  `2026-12-02_public-doors-origin-order-origin-mismatch-threshold-check-mail-edition-orphaned.md`; OB-414 in
  `2026-12-01_public-doors-portal-errors-mail-editions-after-restore.md`; OB-409, OB-410 in `2026-11-30_tester-request-form.md`;
  OB-392, OB-401, OB-403 in `2026-11-29_newsletter-unsubscribe-public-doors-store-words-readiness-edition-alarm-reasons.md`.
- Owner decisions, `context/foundation/human-ledger.md`: H-339 (merge #160; OB-426 and OB-427…OB-432 to this batch with
  OB-416/417/418/424), H-179 (enable the Tuesday timer after this run's reinstall; first Tuesday 2026-12-08), H-253 /
  ledger entry „OB-409 stays in the audit batch, no new alarm asked for”, follow-up 8 of `2026-12-01-audit-s09-fixes`
  (OB-414 recorded as a runbook known risk, owner 2026-12-02).
- Worked examples: `context/archive/2026-12-03-newsletter-delivery-audit-fixes/`, `context/archive/2026-12-02-newsletter-delivery/`.
- Lessons (`context/foundation/lessons.md`): one rule (retry-only pass) — applies to the impl/ship gates, not to this step.

### Timing fact

Today, 2026-12-04, is a Friday. `scripts/prod-reinstall-local.sh` refuses Friday and Tuesday 05:00–09:15 and 15 min before
03:30/05:00/09:15, so the wrapper half of this change (OB-426 and every other `deploy/` edit) must be deployed AND
reinstalled between Friday 09:15 and Monday 2026-12-07 evening. The owner then enables `ai-digest-tuesday.timer` (H-179);
runbook § 15 says to enable it Friday to Monday (enabling Tue–Thu after 07:30 alarms the 09:15 check). If the ship slips past
Monday, H-179 slips one week — the plan should put the OB-426 wrapper work in the first phase.

### Audit claims against the repo now

Code tree on this branch = `3562af8` (the audited commit): `git diff --stat 3562af8..HEAD -- src deploy scripts tests` is
empty (only docs merged since: #160, #161, #162). Older findings were re-read at their cited symbols, not inherited.

| Finding | Claim (finding time) | Repo now | Still valid? | Proposed scope |
|---|---|---|---|---|
| OB-426 (medium) | The list starts only from `mode_friday`; after a manual `send` nobody starts it and the 09:15 check never asks; `send-error`/`send-not-built` sentences do not mention the list | `deploy/systemd/ai-digest-run.sh` `mode_friday` holds the only `systemctl start --no-block ai-digest-newsletter.service` (block `if ((send_ran == 1))`); no `newsletter` in the check mode; `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["send-error"|"send-not-built"]` name no list | yes | **in**: (a) a check question — the edition sent in the last 36 h has confirmed subscribers but no `newsletter-sends.db` row → check reason `newsletter-missing` (engine read-only subcommand over `editions.db` `latestSent`, `newsletter.db` confirmed count, `newsletter-sends.db` rows; wrapper check mode copies one line); (b) `send-error`/`send-not-built` sentences gain „po ręcznym `send` uruchom `systemctl start ai-digest-newsletter.service`” |
| OB-427 (low) | A rerun with a `started` row prints `run: … uncertain=0`, exit 0; `started=` only in the engine's `held` line | `src/core/newsletter/deliver.ts` `deliverEdition` `heldStarted` not in `code()`; wrapper copies only `NEWSLETTER_SEND_ERE` (anchored with `$`) | yes | **in**: wrapper copies the `newsletter: send held …` line into a `run: mode=newsletter held … started=<n>` line (new ERE pair fixture/wrapper); the counts line and its ERE stay unchanged so an old wrapper keeps matching a new image (deploy precedes reinstall). Exit code unchanged (research may argue for 1) |
| OB-428 (low) | Store fault before the loop prints `store=busy` with no store name; no code for `editions.db`; no `run:` line | `deliverEdition` `storeFault(ed.state)` (no `code`), messages `newsletter: send store=<busy|unavailable>` for all three stores | yes | **in**: name the store (`db=editions|newsletter|sends`) on the engine line, pass the editions read code, wrapper copies a `store=` word into `run: mode=newsletter` |
| OB-429 (low) | One-click refusals carry no `via=`; a one-click POST with an unrecognised body logs `via=page` + `unknown` | `src/core/newsletter/door.ts` `handleDoor`: `doorLog(kind, "refused", …)` without `via`; `oneClick` = `queryToken !== null && oneClickField(…)` | yes | **in**: `via=one_click` for every unsubscribe POST with `token` in the query (refusals too); a distinct reason for „query token, no `List-Unsubscribe=One-Click` field” — research checks what the page form posts so the page path is not misread |
| OB-430 (low) | `door_failed=` counts a one-click `busy` that the provider retried successfully | ERE `doorFailed` `^portal: (newsletter_unsubscribe=(failed|busy)|tester_request=(failed|uncertain))( |$)` in `deploy/engine-line-fixtures.ts` and wrapper `portal_errors_line`; `run-notify-failure.ts` `DOOR_FAILED_CLAUSE` | yes | **in, copy only**: counting stays (owner put `busy` unsubscribe in `door_failed=` at threshold 1, H-300…H-321); `DOOR_FAILED_CLAUSE` tells the owner to look for a later `ok via=one_click` line. `[human-review]` |
| OB-431 (low) | Runbook § 15 says the list start changes neither exit nor alarm | `deploy/README.md` § 15 paragraph „Piętnasta jednostka…” still says „ani kod wyjścia, ani linia alarmu, ani powody piątku się od tego nie zmieniają” | yes | **in** (doc) |
| OB-432 (low) | `stripOwnerSections` silently no-ops if the heading level changes; the test builds its own Markdown | `src/core/mail/list-mail.ts` `stripOwnerSections` `line.startsWith("## ")`; `list-mail.test.ts` never calls `renderDigest` | yes | **in** (test on `renderDigest` output; no journal word) |
| OB-424 (low) | A recipient rejected 550–554 every edition gives no signal | `deliverEdition` `rcpt` branch `markRejected`, `rejected++`, exit unchanged; `src/core/db/newsletter-sends.ts` keeps `deliveries` rows (`edition`, `subscriber_key`, `state`) for `RETAIN_MS` 35 days | yes | **conditional in, signal only**: count subscribers whose last K editions in `deliveries` are all `rejected` (no migration, existing rows) → a fixed word on the counts/held line copied to `run:`; whether it raises the list exit (mail) is a plan decision `[human-review]`. Automatic removal rejected (needs the owner). Deferred if research finds the rows cannot answer it |
| OB-416 (medium) | A wrong `PORTAL_PUBLIC_URL` gives 1–2 `origin_mismatch=` a day, never the threshold 3; the forms and the `List-Unsubscribe` link die silently | `PORTAL_ORIGIN_MISMATCH_MAX=3` in the wrapper, `ORIGIN_MISMATCH_MAX` in `run-notify-failure.ts`; `composeListMail` builds the link from `PORTAL_PUBLIC_URL`; no persistence count | yes | **in**: research picks between (a) a configuration check in the check mode comparing the origin of `PORTAL_PUBLIC_URL` (`portal.env`) with the served domain (`AI_DIGEST_PORTAL_DOMAIN` of the Caddy drop-in) — preferred, catches the mail links too — and (b) a streak stamp `origin-mismatch-since` with a 72 h check reason (the `settings-store-since` pattern) |
| OB-417 (low) | The check mail for `edition-orphaned` reuses the Friday sentence („wydanie piątkowe nie zostanie zbudowane”), late or false on Sat–Thu | `run-notify-failure.ts` check branch appends `FRIDAY_SENTENCE["edition-orphaned"]` when the token is present | yes | **in**: an own check sentence („sprawdź w skrzynce, czy wyszły oba wydania, runbook § 7”) — DESIGN-GAP |
| OB-418 (low) | `origin_mismatch=` also counts confirm/unsubscribe, where a browser sends `Origin: null` (no-referrer), so it only adds script noise | `door.ts` `handleDoor` `originAllowed(…, { required: false })`; ERE `originMismatch` names `newsletter_(signup|confirm|unsubscribe)|tester_request` | yes | **in**: count only the doors that require `Origin` (signup, tester); keep the `cause=` word in the journal. Reverses follow-up 6 of `2026-12-01-audit-s09-fixes` (owner 2026-12-02) — consent read from H-339 `[human-review]` |
| OB-392 (medium) | An uncertain edition stays in `unsentBefore` forever; every Tue/Fri mails `edition-uncertain`; the only way out is a duplicate send | `src/core/run-send.ts` `refuse` uncertain line „check the inbox, then run send <name>”; `src/core/db/editions.ts` `unsentBefore` has no date bound; no confirm path | yes (Tuesday enabling doubles the repeats) | **in**: `send --confirm <YYYY-Www-d>` marks the edition (and its week mirror) sent without mailing, through the existing `markSent`/`createWeekMirror`; one fixed result line; runbook § 7 |
| OB-403 (low) | `FRIDAY_SENTENCE["edition-uncertain"]` says „Wcześniejsze wydanie”, also for the current one | sentence unchanged | yes | **in** with OB-392: sentence names „wydanie (bieżące lub wcześniejsze)” and the `send --confirm` path — DESIGN-GAP |
| OB-414 (low) | A restore after both editions went out alarms the check up to 6 times; Friday sentence false | `src/core/digest/edition.ts` `ORPHAN_WEEKDAYS` unchanged; runbook § 7 records it as „Znane fałszywe alarmy (a)” (follow-up 8 of `2026-12-01-audit-s09-fixes`, owner 2026-12-02) | yes, accepted risk | **deferred**: owner accepted the Mon–Thu rule as a known risk; a code fix needs the surviving signal of `2026-12-01-audit-s09-fixes` follow-up 4. OB-417's check sentence removes the false Friday claim from the check mail |
| OB-401 (low) | Stores created and lost between checks do not alarm; no stamp ages in `ad-ops status`; `prod-verify` quiet on `absent`; no `editions-configured` | `portal_lost_store` covers guests and newsletter only; AGENTS records „plan, editions … have no lost reason, because their file is created by the first write and a bare `absent` is normal” | partly (editions part is a design decision) | **deferred**: the editions part is deliberate; stamp ages need `deploy/ops/ad-ops-root` `status` and `prod-verify.sh` edits — agent visibility, no lost mail. Trigger: the next edit of `ad-ops-root` `status` or a lost store seen in production |
| OB-409 (low) | `tester_request=capped` not counted; no dedup on refusals | `src/core/tester/door.ts` `testerLog` `dedup: false`; no `capped` field in the daily line | yes | **deferred**: owner asked for no new alarm (H-253 entry); an informational field widens the fourteen-field daily line read by the wrapper, fixtures, seam rows and `run-notify-failure.ts`. Trigger: a real `capped` burst in `ssh ad-ops runs` or the owner asking |
| OB-410 (low) | No daily `accepted` count for the tester form | unchanged | yes | **deferred** with OB-409 (same daily-line widening). OB-416 option (a) does not need it. Trigger: as OB-409, or OB-416 falling back to option (b) with an `accepted` term |

Summary: **in** OB-426, OB-427, OB-428, OB-429, OB-430 (copy), OB-431, OB-432, OB-416, OB-417, OB-418, OB-392, OB-403;
**conditional** OB-424 (signal only); **deferred** OB-414, OB-401, OB-409, OB-410. **Already fixed:** none (code tree
unchanged since the audit).

### Open follow-ups whose `Trigger:` this batch fires

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-12-03-newsletter-delivery-audit-fixes` #1 (OB-424) | the owner's answer / first `rejected=` | fires through H-339; handled as OB-424 above (signal only, no removal) |
| `2026-11-27-digest-always-one-pick` #2 (runbook still calls `Deploy` live: header, file-table row `.github/workflows/deploy.yml`, „Normalnie obraz wypycha i wdraża workflow `Deploy`”, § 13 title) | the next change touching `deploy/README.md` | fires (OB-431, OB-392, OB-416 edit the runbook); **in**, doc-only: § 13 already says it is disabled, the three other spots still do not |
| `2026-11-30-tester-request-form` #2 (door helpers; trigger: an edit of `src/core/newsletter/door.ts`) | fires (OB-429) | already closed by `2026-12-03-newsletter-delivery-audit-fixes` #2 (helpers in `public-form.ts`); no code |
| `2026-11-29-two-weekly-editions` #9 (`unsentBefore` re-lists an edition sent by the week row; trigger: next edit of `src/core/run-send.ts`) | fires (OB-392) | already met: `run-send.ts` filters `sentByTheWeekRow`; the plan closes it with that evidence |
| `2026-11-29-two-weekly-editions` #1 (send-recipients busy-retry; trigger: a wrapper change touching the send step) | fires only if the plan edits `step send …` in `mode_friday` | out unless the plan touches that line; OB-426 adds a check question, not a send-step edit |
| `2026-11-29-audit-m3-fixes` `readBoundedBody` (trigger: next change to `src/core/portal/public-form.ts`) and the four-route copies (`2026-12-02-newsletter-delivery` #1) | fires only if `public-form.ts` or an owner route is edited | out: OB-418 edits EREs, OB-429 edits `door.ts`; if the plan edits `public-form.ts` (`originCause`), it fires and stays out by scope (owner routes untouched) |
| `2026-11-29-audit-m3-fixes` wrapper-alarm-gaps (`mv -fT` for stamps; trigger: `write_stamp`) | fires only with OB-416 option (b) if it edits `write_stamp` | conditional: if (b) is chosen and `write_stamp` is edited, take the `mv -fT` fix in (one line) |
| `2026-12-02-newsletter-delivery` #2 / `2026-11-29-newsletter-signup` #4 (quiet window; trigger: a `newsletter-migrations` file) | not fired | no migration planned |
| `2026-12-02-newsletter-delivery` #4 (anon specs race; trigger: a new anon spec reading the sink) | not fired unless the plan adds one | impl-review runs the suite with `CI=true` |
| `2026-12-01-audit-s09-fixes` #4 (Tuesday-resend false negative; trigger: an owner report) | not fired | out (also gates OB-414) |

### Copy this change touches (DESIGN-GAP)

No source in `designs/signal/` covers the owner's alarm mails; each new or changed Polish sentence is a DESIGN-GAP proposal
the owner accepts in a `[human]` row, never invented silently:

- `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["send-error"]`, `["send-not-built"]` (OB-426: start the list after a
  manual send), `["edition-uncertain"]` (OB-403/OB-392: current or earlier edition, `send --confirm`).
- A sentence for the new check reason `newsletter-missing` (OB-426) and, with OB-416 option (a), for its config reason.
- An own check-mail sentence for `edition-orphaned` (OB-417).
- `DOOR_FAILED_CLAUSE` (OB-430) and `ORIGIN_MISMATCH_CLAUSE` (OB-418: drop the confirm/unsubscribe wording).
- OB-424: an intro or sentence only if the plan raises the list exit for dead addresses.
- Journal words (`via=`, `db=`, `held … started=`, `store=`, `newsletter-missing`, `send: … confirmed`) are fixed words, not copy.
- Runbook `deploy/README.md` §§ 7, 13, 15, 16 text is documentation (OB-431 and the follow-up), not user-facing copy.

### Migration

None expected (profile § 4: `ai-digest.db` track stays at 8). OB-392 uses existing `editions.sent_at` and the week mirror;
OB-424 and OB-426 read existing `newsletter-sends.db` `deliveries` rows and `editions.db`; no `newsletter-migrations` file.
If research finds OB-424 needs a column, OB-424 is deferred rather than adding a migration in this batch.

## Autonomous decisions

1. **Next step `/10x-research`, not `/10x-plan` or `/10x-frame`.** Chosen: research (step prompt fixes it; the batch spans
   the wrapper check and newsletter modes, fixtures, `run-notify-failure.ts`, `deliver.ts`, `door.ts`, `run-send.ts`,
   `list-mail.test.ts` and the runbook, and OB-416/OB-429 need facts before a plan). Rejected: frame (the owner framed the
   batch in H-339). Would change: research finding that OB-426's check question needs a new store.
2. **OB-426 as a check question plus sentences, not sentences only.** Chosen: a 09:15 check reason `newsletter-missing`
   over existing stores, plus the `send-error`/`send-not-built` sentence hint. Rejected: sentence only (relies on the owner
   reading it during a manual repair; misses every future start path outside `mode_friday`). Why: the audit ranks the check
   question first, H-179 makes Tuesday real, and no migration is needed. Would change: research showing the check cannot
   read `newsletter-sends.db` without `portal.env` or within its time budget — then sentence only, recorded
   `[human-review]`. `[human-review]`: a new alarm reason of the daily check.
3. **Twelve findings in, one conditional, four deferred.** Chosen: both MEDIUM open findings left besides OB-426 (OB-416,
   OB-392) and every Friday/Tuesday-path item in; OB-414 (owner-accepted known risk), OB-401 (partly deliberate,
   agent-visibility only), OB-409/OB-410 (owner asked for no new alarm; widening the fourteen-field daily line is the
   costliest seam in the repo) deferred. Rejected: all seventeen (one run, Monday deadline). Would change: the plan
   estimating the in-scope set beyond one run — then drop OB-424, OB-418, OB-417 first (low, no lost mail), never OB-426.
4. **OB-427 without changing the counts line or the exit.** Chosen: a separate `held` copy line, counts ERE unchanged.
   Why: deploy lands before reinstall, so an old wrapper reads a new image for minutes to days; changing the anchored
   `NEWSLETTER_SEND_ERE` would make the old wrapper print `result=none` (exit 1). Would change: research showing the deploy
   and reinstall are atomic, or the owner wanting a `started` row to mail.
5. **OB-430 copy only, counting unchanged.** Chosen: `DOOR_FAILED_CLAUSE` names `via=one_click` retries. Rejected:
   excluding `busy via=one_click` from `door_failed=` (reverses the owner's H-300…H-321 threshold-1 decision; provider
   retry after `503` is unproven, audit § 8). Would change: production evidence of providers retrying. `[human-review]`.
6. **OB-418 in, reversing follow-up 6 of `2026-12-01-audit-s09-fixes`.** Chosen: count only doors that require `Origin`.
   Why: H-339 names OB-418 for this batch; browsers send `Origin: null` there, so the count is only script noise. Would
   change: the owner keeping the confirm/unsubscribe count. `[human-review]`.
7. **OB-392 by an explicit confirm command, not a date bound.** Chosen: `send --confirm <label>`. Rejected: dropping
   uncertain editions after N weeks (silently forgets a maybe-unsent edition). Why: mirrors `confirmUncertain` of the
   share flow; the owner decides after looking at the inbox. Would change: the owner preferring an automatic bound.
8. **OB-424 signal only, conditional.** Automatic removal rejected (owner decision missing, follow-up #1 asks exactly
   that). Would change: the owner answering „remove automatically”.
9. **Deploy timing.** The plan should order the OB-426 wrapper work first and the ship must deploy and reinstall Friday
   after 09:15 to Monday 2026-12-07, outside the reinstall refusal windows. Would change: the owner moving H-179.
