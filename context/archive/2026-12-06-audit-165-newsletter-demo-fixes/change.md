---
change_id: audit-165-newsletter-demo-fixes
title: Poprawki audytu #165 (lista po potwierdzonej wysyłce, częściowa lista, demo_db w kontroli, zgubiony link demo)
status: archived
created: 2026-12-06
updated: 2026-12-06
archived_at: 2026-12-06T17:34:53Z
---

## Notes

Non-roadmap fix change of run `2026-12-06-audit-165-fixes` (no roadmap block; no roadmap status edit).

### Source

Closing audit of run `2026-12-04-audit-batch`: `context/audits/observability/2026-12-05_manual-send-and-list-demo-account.md`
on the head branch of PR #165 (not merged; read with `git show origin/docs/observability-audit-2026-12-04-audit-batch:<path>`).
Findings in scope (fixed by the run's step prompt): **OB-433 high**, **OB-434 medium**, **OB-436 medium**, **OB-437 medium**.
Owner 2026-12-06: „jedziemy z poprawką” — ship before the owner opens the demo door (`PORTAL_DEMO=1` in `portal.env`).

- Worked examples: `context/archive/2026-12-04-audit-batch-2026-12/` (the `send --confirm` and `newsletter check` it added are
  what OB-433/OB-434 audit), `context/archive/2026-12-04-demo-account/` (the `demo.db` store, door and words OB-436/OB-437 audit).
- Lessons (`context/foundation/lessons.md`): one rule (retry-only pass) — binds the impl/ship gates, not this step.

### Timing fact

Today, 2026-12-06, is a Sunday. `scripts/prod-reinstall-local.sh`/`prod-deploy-local.sh` refuse Tuesday 05:00–09:15 and Friday
windows and 15 min before 03:30/05:00/09:15. Every in-scope finding has a `deploy/` half (wrapper check mode, `ad-ops-root`,
`prod-verify.sh`, the `door_failed=` ERE copy), so the ship is deploy **and** reinstall in one sitting. Between deploy and
reinstall an old wrapper reads a new image: any new word on an anchored engine line (e.g. `newsletter: check … result=partial`
against `NEWSLETTER_CHECK_ERE` `result=(ok|missing|skipped)`) reads `unknown` on the old wrapper — never an alarm, so
compatible, but the plan must keep existing words' meaning.

### Audit claims against the repo now

Code tree = the audited one: branch `feat/audit-165-newsletter-demo-fixes` is `f185e03` (prod) plus `cd5de9d` (an AGENTS.md
doc-path fix only). Each claim was re-read at its cited symbol, not inherited.

| Finding claim | Repo now | Correction |
|---|---|---|
| OB-433: `runConfirm` writes `sent_at` = the send start, not the confirm time | `src/core/run-send.ts` `runConfirm`: `at = ed.sendStartedAt ?? weekRow?.sendStartedAt`, then `mirror.sent(week, new Date(at), …)` and `editions.markSent(label, new Date(at))` (legacy path `store.markSent(week, new Date(at))`) | confirmed |
| OB-433: `newsletter check` and the list run skip an edition whose `sent_at` is over 36 h old, exit 0 | `src/core/newsletter/check.ts` `runCheck` `now - Date.parse(sentAt) > LIST_STALE_MS` → `result=skipped reason=stale`, return 0; `src/core/newsletter/deliver.ts` `LIST_STALE_MS = 36 h`, `newsletter: send skipped reason=stale`, exit 0 | confirmed |
| OB-433: after an uncertain send nobody starts the list for that edition | `deploy/systemd/ai-digest-run.sh` `mode_friday` starts `ai-digest-newsletter.service` whenever `send_ran == 1`, i.e. also right after the uncertain send — that run reads `latestSent()` = the PREVIOUS edition (stale or already delivered). `runConfirm` starts nothing | confirmed, sharpened: the list IS started, but before the edition counts as sent. A confirm within 36 h is caught by the 09:15 check (`missing`, alarm); only a confirm past 36 h is silent |
| OB-433: `FRIDAY_SENTENCE["edition-uncertain"]` does not say „then start the list” | `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["edition-uncertain"]` names `send --confirm`/`send` only; `send-error`/`send-not-built` name `systemctl start ai-digest-newsletter.service` | confirmed |
| OB-434: `newsletter check` tests only `rows === 0` | `check.ts` `runCheck`: `if (rows === 0) … "missing"` else `"ok"` | confirmed |
| OB-434: `deliveryRowCount` counts `started` and `rejected` too | `src/core/db/newsletter-sends.ts` `deliveryRowCount`: `SELECT COUNT(*) FROM deliveries WHERE edition = ?` (states `started|sent|rejected`, `newsletter-sends-migrations/0001_deliveries.sql`) | confirmed |
| OB-434: the list failure intro promises a 07:30 retry that does not exist after 07:30 | `run-notify-failure.ts` `INTRO["ai-digest-newsletter.service"]` „ponowienie 07:30 albo `systemctl start …`”; `ai-digest-friday.timer`/`ai-digest-tuesday.timer` have 06:00 and 07:30 | confirmed, sharpened: the 07:30 Friday/Tuesday run does restart the list (`send_ran=1`), so the promise holds for a failure of the 06:00 list; it is false for a failure of the 07:30 list or a later manual one |
| OB-436: `withDemoRead` returns `unavailable`/`too_new` without a line | `src/core/db/demo.ts` `withDemoRead`: `readOnlyHandle` failure → `{ state }` with no log; `src/core/db/read-only.ts` `withReadPass` logs `head` only for an unclassifiable error | confirmed |
| OB-436: owner views say „Niedostępne” with no journal line | `src/app/guests/guests-props.ts` `listDemoContacts(env)`, `src/app/dashboard/demo-tile.tsx` `demoCounts(env, …)` — neither logs a store word | confirmed |
| OB-436: `demo_db` missing from the wrapper parser, the check line, `ad-ops-root` status and `prod-verify.sh` | wrapper readiness parser case `chat_db=* | … | editions_db=*` and `echo "run: mode=check plan_db=… editions_db=…"`; `deploy/ops/ad-ops-root` `cmd_status` ends `portal_editions_db=`; `scripts/prod-verify.sh` `mkeys=(portal_plan_db portal_guests_db portal_newsletter_db portal_editions_db)`; `src/core/portal/readiness.ts` already prints `demo_db=` | confirmed |
| OB-436: `deploy/readiness-fixtures.ts` freezes `demo_db=SQLITE_CORRUPT` → no check reason | fixture „demo-account: the new image's demo_db= and last demo= lines are ignored by the parsers (rollback proof of an old deploy/)” | confirmed; correction: it is a rollback proof of an OLD `deploy/` and must stay as such; the new parsers need their own row |
| OB-436: the fault ERE alternative `demo_db=unavailable` has no emitter | wrapper `faults=` ERE names `demo_db=unavailable`; `grep 'demo_db='` over `src/` finds only `demo_db=busy`/`demo_db=error` (`src/core/demo/door.ts`, `src/core/portal/login.ts` `demoFailed`, `withDemoRead` `head`) | confirmed (also follow-up #8 of `2026-12-04-demo-account`) |
| OB-437: `demo_request=failed` comes after the 202, in `after()` | `src/core/demo/door.ts` `handleDemoRequest`: `demoLog("accepted")`, `accepted()` returned, the send in the scheduled `task` logs `failed stage=… | Name CODE` or `rejected` | confirmed |
| OB-437: `door_failed=` does not count `demo_request=failed` | `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.doorFailed` `newsletter_unsubscribe=(failed|busy)|tester_request=(failed|uncertain)`; wrapper `portal_errors_line` copy identical; `run-notify-failure.ts` `DOOR_FAILED_CLAUSE` names unsubscribe and tester only | confirmed (the `faults=` ERE does count it, threshold 3) |

Summary: all claims confirmed; two sharpened (OB-433 list start timing, OB-434 07:30 retry), one fixture claim corrected
(the frozen row is an old-`deploy/` rollback proof, kept). **Already fixed:** none.

### Other findings of the report sharing a root cause

The report's § 4 groups them; one line each:

- **OB-443** (low, root cause 1 with OB-433: `runConfirm` leaves no trace, `sent_at = send_started_at`) — **conditional in**:
  in if the OB-433 design records the confirm time anyway (then it is free); its journal-line part (`logger -t ai-digest-run`)
  out — `send --confirm` is an operator command, its stdout line is the trace.
- **OB-435** (medium, root cause 2: `newsletter_check=unknown|busy|unavailable` never alarms, no age stamp) — **out**: the audit
  batches it with OB-442 as one „since” stamp mechanism (its fix order item 3); not named by the owner; OB-434's new word must
  not widen it (a new `partial` word is parsed explicitly, never left in `unknown`).
- **OB-442, OB-448** (low, root cause 2) — **out**: other surfaces (`portal_url_line`, `demo-prune`), same stamp batch as OB-435.
- **OB-446** (low, `demo_db=error op=session` for a busy store) — **out**, but the owner-side `demo_db=` line added for OB-436
  must log busy as the state word `demo_db=busy` (as `door.ts` `onStoreFault` does), never `error`.
- **OB-440** (low, root cause 5: `check_alerts` drops `db=` and the code) — **out**: identity of an already-alarming word, not a
  lost alarm.
- **OB-439, OB-449** (demo cap burst, `pending=` count) — **out**: different root cause; the audit's fix order wants them
  „before opening demo” but the owner named four findings. Recorded so the owner can pull them in (Step 6).
- OB-438, OB-441, OB-444, OB-445, OB-447, OB-450 — different root causes, out.

### Open follow-ups whose `Trigger:` names this change, a fix batch, the demo door or these findings

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-12-04-demo-account` #7 (`demo_sample=refused reason=config|file|compose` not counted) | owner's go-live (row 5.14), or the next edit of `PORTAL_ERROR_EREs` | **fires** (OB-437 edits `PORTAL_ERROR_EREs.doorFailed`) and the go-live is what this change precedes; **in**: same ERE file, same wrapper copy, same seam test; rename to `failed` or add the ERE alternative (plan picks) |
| `2026-12-04-demo-account` #8 (owner ops miss `dropDemoHandle`; `run-demo` list/remove no tail; dead `demo_db=unavailable` ERE) | next edit of `src/core/demo/operations.ts`, `sample.ts` or `src/app/guests/guests-view.tsx` | **conditional**: fires only if OB-436's owner-side logging lands in `operations.ts`; then take the `dropDemoHandle` and dead-ERE parts (the new owner line gives `demo_db=unavailable` an emitter or the ERE drops it); the FK-race and `GuestsView` parts stay out |
| `2026-12-04-demo-account` #2 (backup of `demo.db`, D16) | owner asking | not fired; **out**. Note: OB-436's lost-store stamp (`demo-configured`) is the visibility half the audit asks for and needs no backup |
| `2026-12-04-audit-batch-2026-12` #7 (`send --confirm` during an in-flight send) | next change touching `runConfirm` | **fires if** the OB-433 design edits `runConfirm` (likely); **in** then: refuse while `data/run-active` is present (`src/core/status/run-active.ts`) — one guard, same function |
| `2026-12-04-audit-batch-2026-12` #8 (`newsletter_sends_db=error` word uncounted; `portal_url_line` silence; AGENTS `<label|none>`) | next change touching `newsletter-sends.ts`, `portal_url_line` or the AGENTS bullet „Audit batch 2026-12” | **fires if** OB-434 edits `newsletter-sends.ts` (a state-aware count) or the AGENTS bullet; **in** then for the `newsletter_sends_db=error` word (ERE or `STATE_WORDS` entry) and the AGENTS `<label|none>` fix; `portal_url_line` part out |
| `2026-12-04-audit-batch-2026-12` #2 (OB-401: lost stores, stamp ages, `prod-verify` on `absent`) | next edit of `deploy/ops/ad-ops-root` `status` | **fires** (OB-436 adds `portal_demo_db=`); **partly in**: the `demo-configured` stamp of OB-436 is the demo part of OB-401; stamp ages in status and `absent` in verify for other stores stay out (agent visibility only) |
| `2026-11-29-two-weekly-editions` #9 (`unsentBefore` re-lists an edition sent by the week row) | next edit of `src/core/run-send.ts` | already closed by `audit-batch-2026-12` (its change.md: `run-send.ts` filters `sentByTheWeekRow`); no work |
| `2026-12-02-newsletter-delivery` #2 / `2026-11-29-newsletter-signup` #4 (quiet window) | a `newsletter-migrations` file | not fired (no migration planned) |
| `2026-11-17-audit-fixes-ob158` (backup keys in `ssh ad-ops status`) | the periodic audit batch, or the next `cmd_status` edit | **fires** (OB-436 edits `cmd_status`); **already met**: `deploy/ops/ad-ops-root` `cmd_status` prints `backup_timer=`, `backup_ok_age=`, `pull_ok_age=` (checked 2026-12-06); the plan closes it with that evidence |
| `2026-11-26-summarise-failure-visibility` #4 (`verdict-skew` sentence still „jest planowana”) | fix:<next audit or alarm fix slice> | **fires**; **already met**: `run-notify-failure.ts` `ADVISORY_SENTENCE["verdict-skew"]` now ends with „⭐ Wybór automatyczny” (checked 2026-12-06); no work |
| Older `the batched audit-fix slice` / `next portal-supervision fix slice` triggers (2026-11-11…2026-11-16 archives) | earlier fix batches | fired and handled by earlier batches (`2026-11-11-audit-fixes-batch`, `2026-11-17-audit-fixes-ob158`, `2026-12-04-audit-batch-2026-12`); not re-opened here |

### Migration

**None expected** (profile § 4: `ai-digest.db` track stays at 8). A column such as `editions.confirmed_at` (OB-443's
suggestion) would be `editions-migrations/0002`; the previous image opens `editions.db` with `openDatabase`, which throws
`DB_TOO_NEW` on a newer track (`src/core/db/open.ts`), so after a rollback the Friday/Tuesday `build-digest`/`send` would
fail — a rollback hazard this fix must not add. The same holds for `newsletter-sends-migrations`. OB-433 must be solved from
existing columns (`send_started_at`, `sent_at`, `deliveries` rows) or a non-database marker; if research finds no such design,
the choice goes to the owner `[human-review]` rather than adding a migration silently. OB-434 reads existing `deliveries.state`.

### UI and copy

No kit view expected: OB-436 adds journal lines behind the existing „Niedostępne” states of „Kontakty demo” and the demo tile;
no rendered change. Copy this change touches — no source in `designs/signal/` covers the alarm mails, so each is a DESIGN-GAP
proposal the owner accepts in a `[human]` row:

- `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["edition-uncertain"]` (OB-433: „po `send --confirm`/`send` uruchom listę”).
- `INTRO["ai-digest-newsletter.service"]` (OB-434: the 07:30 promise only where it holds) and a `CHECK_SENTENCE` for a new
  partial-list reason, if the plan adds one.
- `CHECK_SENTENCE` for a new `demo-db` check reason (and `demo-lost`, if the stamp gets a reason) (OB-436).
- `DOOR_FAILED_CLAUSE` (OB-437: the demo link may not have arrived).
- Runbook `deploy/README.md` §§ 7, 15, 16 — documentation, not user-facing copy.

## Autonomous decisions

1. **Next step `/10x-research`, not `/10x-plan` or `/10x-frame`.** Chosen: research (the step prompt fixes it). Why: OB-433
   needs a design without a migration and facts about how `sent_at` feeds `since` of the next build and
   `confirmedCountAtOrBefore`; OB-434 needs the `deliveries` states against `gone`/`held`; OB-436 crosses readiness, wrapper,
   `ad-ops-root`, `prod-verify.sh` and fixtures. Rejected: frame (owner framed the four findings). Would change: none — the
   prompt fixes it.
2. **Scope = the four named findings + cheap same-file follow-ups; root-cause siblings out.** Chosen: OB-433, OB-434,
   OB-436, OB-437 in; OB-443 conditional; demo-account #7 in; audit-batch #7/#8 and demo-account #8 conditional on the files
   the design edits. Rejected: pulling OB-435/OB-442 (a separate „since” stamp mechanism, the audit's own fix item 3) and
   OB-439/OB-449 (different root cause, not named). Why: the owner wants this out before opening the demo door; each extra
   item widens the `deploy/` reinstall surface. Would change: the owner naming OB-439/OB-449 at Step 6 as a go-live condition,
   or the plan estimating the in-scope set as small enough to absorb OB-435.
3. **OB-433 direction: no migration; preferred shape decided by research.** Candidates recorded for research: (a) `runConfirm`
   writes `sent_at` = the confirm time (one column, existing; checks what else reads `sent_at`: `since` of the next build, the
   week mirror, `confirmedCountAtOrBefore`, `orphanedEditions` `ORPHAN_WEEKDAYS` by `sent_at` weekday); (b) the list window
   measured from a later anchor the engine already has; (c) `newsletter send <label>` with an explicit label that ignores the
   36 h bound, plus `runConfirm` printing the exact list command and the `edition-uncertain` sentence naming it. Rejected now:
   an `editions.confirmed_at` column (rollback hazard above). Why defer the pick: (a) is the smallest but may move an edition
   into another weekday for `orphanedEditions` and shift `since`; research must prove it harmless. Would change: research
   showing (a) safe → (a); otherwise (c). `[human-review]` if the result changes what `sent_at` means.
4. **OB-434 alarms on a partial list, not only on `rows === 0`.** Chosen: count `sent+rejected` (finished) rows against the
   subscribers the edition was meant for, and a distinct word for `started`/missing rows. Rejected: keeping `ok` and fixing
   only the intro. Why: a list interrupted after 07:30 is never retried and reads `ok` daily — the silent loss the guard was
   built for. Would change: research showing `confirmed` (current state) cannot be compared to rows without false alarms
   (unsubscribes after the run, `gone`) — then alarm only on `started` rows. New check alarm reason → `[human-review]`.
5. **OB-436 mirrors `newsletter_db` exactly.** Chosen: `portal_demo_db=` in `ad-ops-root`, `demo_db=` on the check line with
   reason `demo-db` (same word rule as `newsletter-db`), `demo-configured` stamp with `demo-lost` (contacts with consent;
   `absent` after a stamped `ok` is a loss — the file is created only by the first link request, as for newsletter), group in
   `prod-verify.sh`, owner-side `demo_db=<busy|unavailable|…>` line, a new fixture row beside the frozen old-`deploy/` one.
   Rejected: readiness-only (already there, nobody reads it). Why: one pattern for every store; the audit names it. Would
   change: research finding a structural enumerating test is cheap — then add it (the audit's root cause 3) in the same phase.
   New check alarm reasons → `[human-review]`.
6. **OB-437: count `demo_request=failed` in `door_failed=`, threshold unchanged (1).** Chosen: same class as
   `tester_request=failed` (visitor told „sent”, mail lost). `rejected` stays out (a relay refusal of a bad address, not a
   fault), as in the `faults=` rule. Would change: the owner wanting demo at a higher threshold. Clause copy DESIGN-GAP.
7. **Deploy timing.** Ship deploy + reinstall together outside Tuesday 2026-12-08 05:00–09:15 and Friday windows; before the
   owner sets `PORTAL_DEMO=1`. Would change: the owner opening the door earlier (then OB-436/OB-437 phases first).
