---
date: 2026-12-06T13:59:14+01:00
researcher: Claude (autonomous run 2026-12-06-audit-165-fixes, research step)
git_commit: 05daf8cc
branch: feat/audit-165-newsletter-demo-fixes
repository: ai-digest
topic: "Designs for OB-433, OB-434, OB-436, OB-437 (audit #165) without a migration, with every copy and seam they must keep in step"
tags: [research, newsletter, send-confirm, newsletter-check, demo, readiness, wrapper, ad-ops-root, prod-verify, door_failed]
status: complete
last_updated: 2026-12-06
last_updated_by: Claude (research step)
---

# Research: audit #165 fixes — list after a confirmed send, partial list, `demo_db` in the ops triple, lost demo link

**Date**: 2026-12-06T13:59:14+01:00 · **Git Commit**: `05daf8cc` · **Branch**: `feat/audit-165-newsletter-demo-fixes`

## Research Question

From `change.md` (§ Autonomous decisions 3–6, § Open follow-ups): (1) what reads `editions.sent_at` / the week row's
`sent_at`, so OB-433 can pick between (a) `runConfirm` writes `sent_at` = confirm time, (b) another anchor, (c) a
`newsletter send <label>` override — without a migration; (2) how `deliveries` rows compare with the confirmed
subscribers so OB-434 can alarm on a partial list without false alarms; (3) every surface `demo_db` must join (OB-436)
and whether a structural enumerating test is cheap; (4) the `door_failed=` copies for OB-437 and the demo-account
follow-up #7; (5) a phase shape for the plan.

## Summary

- **OB-433 → option (a), no migration.** Every reader of `sent_at` was traced (list below). None uses it for `since`
  (that is `built_at`: `run-build-digest.ts` `previousBuiltAt`), the mirror compares equal strings written from the same
  `Date`, and `orphanedEditions` cannot be pushed into a false positive by a later time for a Friday-started send. A
  normal send already writes `sent_at = deps.now()` after the SMTP reply (`run-send.ts` `begun.markSent(deps.now())`),
  so „confirm time” gives `sent_at` the same meaning it has for every other send: *the moment the engine learned the
  mail was delivered*. With `sent_at` = confirm time, both `newsletter check` and the list window count from the
  confirm, and a daily 09:15 check falls inside any 36 h window, so a forgotten list start is caught as `missing`.
  It reverses decision 4 of `audit-batch-2026-12` (rejected `now` because it „could push an old edition to the list on
  a later start”; owner row 2.6 of that plan is still unticked) → `[human-review]`. Option (c) alone does not fix the
  silent `skipped reason=stale` of the check; rejected.
- **OB-434 → per-subscriber comparison, no migration.** `deliveries` is keyed by `subscriber_key` = sha256 of the
  unsubscribe token (`newsletter-sends.ts` `subscriberKey`), so the check can hash the tokens of subscribers that are
  confirmed now and confirmed at or before `sent_at` and look up each one's row state. Unsubscribed/removed people drop
  out by `state = 'confirmed'`; later confirmers by `confirmed_at <= sent_at`. New result `partial` (alarm), `missing`
  and `ok` keep their meaning.
- **OB-436 → mirror `newsletter_db` with two deliberate differences**: a separate check line and a separate
  `prod-verify.sh` group (so an un-reinstalled `ad-ops-root` does not mute the four M-3 keys). The frozen fixture row
  cannot stay as is (correction to change.md): fixtures run against the *current* parsers. A cheap (~20 line)
  enumerating test is feasible and recommended (audit root cause 3).
- **OB-437 → add `demo_request=failed` to `PORTAL_ERROR_EREs.doorFailed` and the wrapper copy**; demo-account
  follow-up #7 (`demo_sample=refused reason=config|file|compose`) → `fault` ERE, not `door_failed` (the visitor saw the
  refusal; nothing was lost silently).
- **Migration: none** for any finding.

## Detailed Findings

### 1. OB-433 — who reads `sent_at`

Writers: `src/core/run-send.ts` `runConfirm` (`mirror.sent(week, new Date(at), ed.sentAt)`, `editions.markSent(label,
new Date(at))`, legacy `store.markSent(week, new Date(at))`, with `at = ed.sendStartedAt ?? weekRow?.sendStartedAt`);
normal send `sendOne` → `begun.markSent(deps.now())` (`editions.markSent` + `mirror.sent`, or `store.markSent` for a
legacy week).

Readers found by `grep -rln "sentAt\|sent_at" src deploy scripts` (non-test files), each checked:

| Reader | Use | Effect of `sent_at` = confirm time |
|---|---|---|
| `src/core/db/editions.ts` `latestSent` | `WHERE sent_at IS NOT NULL ORDER BY label DESC` | none (order is by label) |
| `src/core/newsletter/check.ts` `runCheck`, `src/core/newsletter/deliver.ts` `deliverEdition` | `now - sentAt > LIST_STALE_MS` (36 h) | the intended fix: window counts from the confirm |
| `src/core/db/newsletter.ts` `confirmedCountAtOrBefore(db, sentAt)` | who the edition was „for” | subscribers confirmed between send start and confirm are included; the list run after the confirm mails them too (`confirmedSubscribers` is the current set) — consistent |
| `src/core/digest/edition.ts` `editionSendState` / `sentByTheWeek` | null test; `weekRow.sentAt >= builtAt` and equality with an edition's `sentAt` | none: confirm time is after `built_at`; mirror and edition get the same ISO string from one `Date` |
| `src/core/db/digests.ts` `createWeekMirror.sent` | writes only when null or equal to `ownPrevious` | unchanged rule |
| `src/core/digest/edition.ts` `orphanedEditions(…, weekSentAt)` | counts 1 when a week with **no** edition rows has `sent_at` Mon–Thu (`ORPHAN_WEEKDAYS`) of its own ISO week | Friday-started send: a confirm Fri–Sun is weekday 5–7 (0), a confirm Mon+ is another ISO week (0) → no false positive. Tuesday edition confirmed Fri–Sun of its week, then a restore that loses `editions.db` **and** `digest/<w>-2.md`: a new false negative in a class the rule already documents („known false negative”) |
| `src/core/run-build-digest.ts` `since` | `editions.previousBuiltAt` / `store.previousBuiltAt` | not a reader of `sent_at` (built_at) |
| `src/core/run-check-sent.ts`, `run-send.ts` refusal lines, `src/core/status/dashboard.ts` | print/show the time | show the confirm time instead of the send start |
| `deploy/systemd/ai-digest-run.sh` | a comment above the orphan check only | none |

The previous decision (`context/archive/2026-12-04-audit-batch-2026-12/plan.md` decision 4) rejected `now` because an
old edition could reach the list on a later start. Checked: the list only ever mails `latestSent()` (newest *label*), so
an old edition reaches it only when no newer edition was sent — exactly the case where FR-025 (`prd-v4.md`: „subskrybent
dostaje oba wydania … wysyłka do niej idzie po digeście właściciela”) wants it sent, late rather than never. The PRD is
silent on the 36 h bound and on what `sent_at` means; the 36 h is `deliver.ts` `LIST_STALE_MS`. Runbook
`deploy/README.md` § 7 states the current rule („Wydanie potwierdzone liczy się od `send_started_at`…”) and must change.

Check-after-confirm guarantee: `ai-digest-check.timer` runs daily at 09:15, so any 36 h interval after a confirm contains
at least one check; within it `runCheck` sees the confirmed edition as newest-in-window and prints `missing` when no list
ran → `newsletter-missing` alarm. This holds only while the confirmed edition is the newest sent label.

Also in the same function (follow-up `audit-batch-2026-12` #7 fires): refuse `--confirm` while the wrapper's
`data/run-active` marker is live — `src/core/status/run-active.ts` `runActiveMarker(env, now, log?)` reads
`<engine root>/data/run-active` via `engineRoot(env)` (pass `{ AI_DIGEST_ROOT: deps.root }`); it calls `portalLog` only
for a stale marker. OB-443 becomes free: `send_started_at` stays, so the gap `sent_at − send_started_at` (seconds for a
normal send, hours for a confirm) is the trace; the confirm stdout line can add the list command hint
(`systemctl start ai-digest-newsletter.service`). No parser reads the `confirmed sent_at=` line (grep over `deploy`,
`scripts`, `src`: only `run-send.ts` and the runbook).

`FRIDAY_SENTENCE["edition-uncertain"]` (`src/core/run-notify-failure.ts`) should add „po `send --confirm`/`send` uruchom
listę” like `send-error`/`send-not-built` do (DESIGN-GAP). The wrapper's Friday/Tuesday run starts the list after an
uncertain send anyway (`mode_friday`, `send_ran == 1`); that run reads the previous edition — harmless, out of scope.

### 2. OB-434 — a partial list

- `deliveries (edition, subscriber_key, state IN ('started','sent','rejected'), started_at, ended_at, smtp)`
  (`newsletter-sends-migrations/0001_deliveries.sql`); `deliveryRowCount` counts all states.
- `deliverEdition` outcomes per subscriber: `gone` (not confirmed any more: no row), `begin` → `started`, then
  `sent`/`rejected`, `forget` (certain failure: row deleted → counted `left`), uncertain (row stays `started`; a rerun
  *holds* it and never mails again, OB-421), stopped (`deadline|conn|throttle|refused|auth|store`) → rest `left`.
- Design: new read `confirmedTokensAtOrBefore(db, atIso)` in `src/core/db/newsletter.ts` (same predicate as
  `confirmedCountAtOrBefore`), hash with `subscriberKey`, new read `deliveryStates(db, edition)` in
  `src/core/db/newsletter-sends.ts`; per expected key: finished (`sent|rejected`), `started`, or none.
  `rows === 0` stays `missing`; any expected key with no row → `partial` (rerun helps: `left`); only `started` → `partial`
  with a distinct reason (rerun cannot help: uncertain). Tokens are hashed in memory only, never printed.
- False-alarm check: unsubscribe/removal (state ≠ confirmed) → excluded; confirm after `sent_at` → excluded; confirmed
  between `sent_at` and the list run → mailed, extra row, harmless; `rejected` counts as finished; pruning (35 days)
  is outside the 36 h window. Residual: a manual list run in progress during 09:15 shows transient `started` rows;
  an uncertain `started` row alarms at most for the checks inside 36 h (the window bounds it).
- Line grammar: keep `edition= confirmed= rows= result=` and `rows=` meaning (all rows). Proposed
  `result=partial reason=<left|started>`, which fits the current ERE tail `( reason=[a-z_]{1,20})?$`; counts, if wanted,
  as an extra informational field the plan adds with the ERE. Copies: `deploy/engine-line-fixtures.ts`
  `NEWSLETTER_CHECK_ERE` = wrapper `NEWSLETTER_CHECK_ERE` (`ai-digest-run.test.ts` asserts `toContain`); wrapper
  `check_alerts` takes `BASH_REMATCH[2]` — keep the result group second; `mode_check` adds
  `check_fail newsletter-partial` beside `newsletter-missing`; `CHECK_SENTENCE["newsletter-partial"]` (DESIGN-GAP; key
  must be a literal `check_fail` word, `ai-digest-run.test.ts` „every CHECK_SENTENCE key is a literal check_fail word”).
  Old wrapper + new image: `partial` fails the old ERE → `unknown`, no alarm (compatible); new wrapper + old image: never
  printed.
- `INTRO["ai-digest-newsletter.service"]`: the unit cannot tell 06:00 from 07:30; reword to „uruchom `systemctl start …`
  w ciągu 36 h (po przebiegu 06:00 ponowi go 07:30)” (DESIGN-GAP).
- Follow-up `audit-batch-2026-12` #8 fires (edit of `newsletter-sends.ts`): the head `newsletter_sends_db=error`
  (`withNewsletterSendsRead`) is on no ERE — add it to `PORTAL_ERROR_EREs.fault`? It is an engine CLI stderr line, not a
  `portal:` line, so `journal-emitters-scan.test.ts` (portalLog only) does not see it; plan decides; the AGENTS `<label|none>` fix rides along.

### 3. OB-436 — `demo_db` surfaces (agent-mapped, spot-checked)

- `src/core/portal/readiness.ts` `optionalStoreLines` already prints `demo_db=` (last store line, before `demo=`).
- `deploy/systemd/ai-digest-run.sh`: `portal_ready` outer and inner case (`… editions_db=*` → add `demo_db=*` before the
  `*)` usage fallback); `PORTAL_DEMO_DB=unknown` resets in `portal_line` (both branches) and `mode_check`; check line —
  recommend a **separate** `run: mode=check demo_db=<w>` line, because `ai-digest-run.test.ts` pins the four-field line
  and AGENTS calls its siblings byte-identical; alarm `case … ok|absent|unknown|DB_TOO_OLD) ;; *) check_fail demo-db`;
  `portal_lost_store demo "$PORTAL_DEMO_DB"` → stamp `demo-configured`, reason `demo-lost` (built as
  `check_fail "$1-lost"`, so a `CHECK_SENTENCE["demo-lost"]` key would fail the literal-word test — no sentence, or a
  literal word).
- `deploy/ops/ad-ops-root` `portal_state`/`portal_ready`: add `portal_demo_db=`; `ad-ops.test.ts` asserts
  `portal_landing=` directly after `portal_editions_db=` and an `m3Keys` regex — update. No byte-equal copy of the
  parser exists; the two parsers are kept in step by `deploy/readiness-fixtures.ts`.
- `scripts/prod-verify.sh` `mkeys`: a **separate one-key group** for `portal_demo_db` with its own missing notice
  (adding it to `mkeys` would turn the whole M-3 group into „missing” on an un-reinstalled `ad-ops-root`);
  `scripts/prod-verify.test.ts` `M3_KEYS`/`M3_MISSING_NOTICE` stay.
- `deploy/readiness-fixtures.ts`: the row „demo-account: … ignored by the parsers (rollback proof of an old deploy/)”
  (`demo_db=SQLITE_CORRUPT`, `checkReasons: []`) is consumed by the current wrapper and `ad-ops-root` tests, so it must
  flip to `checkReasons: ["demo-db"]`. **Correction to change.md**: it cannot stay as an old-`deploy/` proof; the
  rollback proof now inverts — new `deploy/` + old image (no `demo_db=` line) → `unknown`, quiet — and needs its own row.
  `M3Words`/`NO_M3` gain a demo word or a separate field.
- Owner side: `withDemoRead` → `none|busy|unavailable` silent; `src/app/dashboard/demo-tile.tsx` `demoTileProps` and
  `src/app/guests/guests-props.ts` `contactsProps` pass it silently. Pattern: `src/app/settings/settings-props.ts`
  `subscribersView` logs `portalLog(\`newsletter_db=${c.state}\`)`. Mirror in the two props builders → `demo_db=busy`
  (state word) / `demo_db=unavailable` (already in `fault`, gives the dead ERE alternative its emitter);
  `journal-emitters-scan.test.ts` `TEMPLATES` row needed. Logging in props, not in `src/core/demo/operations.ts`, keeps
  demo-account follow-up #8 unfired.
- Enumerating test (root cause 3): `matchAll(/line\("([a-z]+_db)"/g)` over `readiness.ts` yields the nine names; assert
  each appears in both `portal_ready` cases, as `portal_<n>=` in `ad-ops-root`, as `PORTAL_<N>` in the wrapper, and in a
  `prod-verify.sh` key list. ~20 lines, e.g. `deploy/readiness-names.test.ts`. No such test exists today.

### 4. OB-437 and demo-account follow-up #7

- `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.doorFailed` =
  `^portal: (newsletter_unsubscribe=(failed|busy)|tester_request=(failed|uncertain))( |$)`; wrapper `portal_errors_line`
  copy verbatim (`ai-digest-run.test.ts` requires every `PORTAL_ERROR_EREs` value in the script). Add
  `demo_request=failed`; `rejected` stays out. Seam rows: `src/core/portal/journal-seam.test.ts` „`doorFailed` matches a
  lost visitor request” (+ `demo_request=failed stage=conn | Error ECONNREFUSED`; − `rejected`, `capped`, `unavailable`).
  `DOOR_FAILED_CLAUSE` (DESIGN-GAP) gains the demo case; its test only checks the „`door_failed=` powyżej 0” prefix.
  Emitter: `src/core/demo/door.ts` `handleDemoRequest` (after the 202, in the scheduled task).
- `demo_sample=refused reason=config|file|compose` (`src/core/demo/sample.ts` `sendDemoSample`): the visitor gets a
  refusal (not a silent loss), the cause is an owner configuration or image fault → add to `PORTAL_ERROR_EREs.fault`
  (and the wrapper copy) rather than `door_failed`. `fault` already counts `demo_request=failed`, `demo_db=error|unavailable`.
- `ad-ops-root` `cmd_runs` already keeps `demo_request=|demo_sample=|demo_admin=|demo_db=` — no change.

## Code References

- `src/core/run-send.ts` `runConfirm`, `sendOne` (`begun.markSent(deps.now())`) — writers of `sent_at`
- `src/core/newsletter/check.ts` `runCheck`; `src/core/newsletter/deliver.ts` `deliverEdition`, `LIST_STALE_MS`
- `src/core/db/newsletter.ts` `confirmedCountAtOrBefore`, `confirmedSubscribers`, `isConfirmed`
- `src/core/db/newsletter-sends.ts` `subscriberKey`, `deliveryRowCount`, `withNewsletterSendsRead`, `createDeliveryStore`
- `src/core/digest/edition.ts` `editionSendState`, `orphanedEditions`, `ORPHAN_WEEKDAYS`; `src/core/db/digests.ts` `createWeekMirror`
- `src/core/status/run-active.ts` `runActiveMarker`
- `src/core/run-notify-failure.ts` `INTRO`, `FRIDAY_SENTENCE`, `CHECK_SENTENCE`, `DOOR_FAILED_CLAUSE`
- `deploy/engine-line-fixtures.ts` `NEWSLETTER_CHECK_ERE`, `PORTAL_ERROR_EREs`; `deploy/readiness-fixtures.ts`
- `deploy/systemd/ai-digest-run.sh` `check_alerts`, `mode_check`, `portal_ready`, `portal_line`, `portal_lost_store`, `portal_errors_line`
- `deploy/ops/ad-ops-root` `portal_state`, `portal_ready`; `scripts/prod-verify.sh` `mkeys`
- `src/app/settings/settings-props.ts` `subscribersView` (pattern); `src/app/guests/guests-props.ts` `contactsProps`; `src/app/dashboard/demo-tile.tsx` `demoTileProps`

## Architecture Insights

- A store joins the ops „triple” in five hand-kept places (readiness, wrapper parser + check line, `ad-ops-root`,
  `prod-verify.sh`, fixtures); only fixtures and a few `toContain` asserts bind them. The enumerating test closes this.
- Wrapper EREs are copies of `deploy/engine-line-fixtures.ts`, enforced by `toContain`; every change edits both.
- Every `deploy/` change reaches the server only through `scripts/prod-reinstall-local.sh <sha>` after the deploy; between
  deploy and reinstall the old wrapper reads new words as `unknown` (never an alarm).

## Historical Context (from prior changes)

- `context/archive/2026-12-04-audit-batch-2026-12/plan.md` decision 4 and row 2.6 (`sent_at = send_started_at`,
  `[human-review]`, unticked) — reversed here.
- `context/archive/2026-12-04-demo-account/` follow-ups #7 and #8 — #7 in (fault ERE), #8 not fired by the props design.
- `context/archive/2026-12-04-audit-batch-2026-12/follow-ups/review-fixes.md` #7 (confirm during a run) in; #8 partly in.

## Related Research

- `context/archive/2026-12-04-audit-batch-2026-12/research.md`, `context/archive/2026-12-04-demo-account/research.md` (if present).

## Proposed phase shape (for `/10x-plan`)

1. **OB-433 + OB-443 + audit-batch #7** — `runConfirm` writes `deps.now()`, refuses on a live `run-active`, prints the list
   hint; `FRIDAY_SENTENCE["edition-uncertain"]`; tests in `run-send.test.ts`, `run-check-sent.test.ts` (the „after send
   --confirm” block expects the confirm time), a check/deliver window test from the confirm; runbook § 7. Driver `tdd`.
   No UI, no `deploy/` shell change.
2. **OB-434 (+ audit-batch #8)** — reads in `newsletter.ts`/`newsletter-sends.ts`, `runCheck` `partial`,
   `NEWSLETTER_CHECK_ERE` fixture + wrapper copy, `check_fail newsletter-partial`, `CHECK_SENTENCE`, `INTRO` rewrite,
   wrapper tests. Driver `tdd`. `deploy/` → reinstall.
3. **OB-436** — props logging (`demo-tile.tsx`, `guests-props.ts`, `TEMPLATES` row), wrapper parser/check line/alarm/
   lost stamp, `ad-ops-root` status, `prod-verify.sh` demo group, fixtures (flipped row + old-image row), enumerating
   test, runbook § 16. Driver `tdd` (shell via fixtures) — touches server props of `/` and `/guests` (no rendered change):
   `Full e2e in phase gate: yes` recommended. `deploy/` → reinstall.
4. **OB-437 + demo-account #7** — `doorFailed` and `fault` EREs + wrapper copies, seam rows, `DOOR_FAILED_CLAUSE`. Driver
   `tdd`. `deploy/` → reinstall.
5. **Docs and closures** — AGENTS.md bullets (Demo account, Observability words, Audit batch 2026-12 `<label|none>`),
   `deploy/README.md` §§ 7, 15, 16, follow-up closures with evidence (`2026-11-17-audit-fixes-ob158`, verdict-skew). Driver
   `impl`. Could be folded into phases 1–4.

Only phase 3 touches route/page code (props builders); no phase changes rendered UI.

## Open Questions

- `[human-review]` OB-433: owner accepts `sent_at` = confirm time (late list delivery instead of silent skip), reversing
  audit-batch decision 4.
- `[human-review]` new check reasons `newsletter-partial`, `demo-db`, `demo-lost` and their sentences (DESIGN-GAP).
- Plan choice: whether the partial line carries counts (ERE change) or only a reason word.
