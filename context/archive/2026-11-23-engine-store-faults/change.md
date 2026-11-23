---
change_id: engine-store-faults
title: Kody błędów magazynu i SMTP w liniach silnika, powody piątkowe i maile doradcze
status: archived
created: 2026-11-23
updated: 2026-11-23
archived_at: 2026-11-23T18:01:20Z
---

## Notes

NON-ROADMAP change `fix:engine-store-faults` (run `2026-11-23-audit-fixes`, second of two changes, after
`fix:portal-client-errors`), branch `feat/engine-store-faults`, cut from `main` at `c37fc20` (merge of PR #109). No
roadmap item, so no roadmap lookup and no roadmap status edit.

### Source

Owner request 2026-11-23 („jedź z poprawkami audytu”): the batch review of the open observability audits (maintainer's
batching rule: one fix slice per periodic review, every finding checked against the code now). Source report:
`context/audits/observability/2026-11-18_2307-recipients-test-mail-silent-fallback-alarms.md` (audit closing run
`2026-11-18-silent-fallbacks-s09`, PR #101, merged), § 5 rows, § 6 order (items 1, 2, 4 and the regex), § 7 carry-overs.
Findings named for this change: OB-210, OB-211, OB-212, OB-216, OB-217, OB-224 and the rest of OB-166 (store/transport
fault codes as ` | Name CODE`), OB-218 (CLI test-mail free of the daily cap), OB-215 + OB-221 (Friday reasons line,
advisory-reason mail subject), OB-223 (regex) — all **(2026-11-18)**; OB-166 is from the earlier report
`2026-11-18_1759-settings-usage-manual-run-landing.md`. Audit ids repeat across reports (the 2026-11-23 report also has
OB-210..OB-231), so every id here carries its report date. Plus follow-up F4 of `2026-11-23-portal-client-errors`
(anon `client_error` lines crowding the last-20 portal lines of `cmd_runs`), whose trigger names this change.

Binding privacy rule of the run: a new or widened line carries ` | Name CODE` only (`describeDbError` of
`src/core/portal/log.ts`: error name plus a well-formed code, never the message), never a message, an address or a
recipient list. The audit's suggestion „`describeError` with the redactor” for the CLI (OB-210) is **not** taken:
`src/core/fatal.ts` `describeError` prints `name: message` and the deepest cause message, and an SMTP message can carry
an address.

### Findings checked against the repo now (`feat/engine-store-faults` at `c37fc20`, 2026-11-23)

| Finding | Repo now | Scope |
|---|---|---|
| OB-210 (2026-11-18) test mail: ECONNECTION/ESOCKET/ETIMEDOUT without `responseCode` → `test_mail=uncertain recipients=<n>`, no name or code | holds: `src/core/settings/test-mail.ts` `sendTestMail` catch around `transport.sendMail` keeps only `smtpCode(e)` (`smtp=` when a reply code exists) and drops the error; `src/app/settings/actions.ts` `sendTestMailAction` logs `portalLog("test_mail=…", { detail })` with no `error:`; `src/core/run-test-mail.ts` `runTestMail` line has no tail; `src/core/mail/smtp.ts` `CERTAIN_CODES` has no ECONNECTION/ESOCKET | **in scope** (carry the error object in the result, ` \| Name CODE` on both lines) |
| OB-211 (2026-11-18) `effectiveRecipients` store fault → `send: recipients=env … store=unreadable` without code | holds: `src/core/settings/recipients.ts` `effectiveRecipients` catch returns `fallback(env, "too_new" \| "unreadable")` and drops `e`; `src/core/run-send.ts` `runSend` prints `send: recipients=… store=<word>` only | **in scope** (`fault` in the result, ` \| Name CODE` on the `send: recipients=` line; the wrapper's `friday_alerts` grep `^send: recipients=env .*store=(too_new\|unreadable\|invalid)( \|$)` tolerates a trailing ` \| …`; research proves it with a fixture) |
| OB-212 (2026-11-18) `effectiveSummariseConfig` drops `state.fault`; `summarise:` header says `settings=unreadable` only | holds: `src/core/settings/effective.ts` `effectiveSummariseConfig` returns `store: state.state` and no fault; `src/core/run-summarise.ts` header ends `settings=${deps.settings.store}` | **in scope** (fault through to a `settings_fault=`/tail; the wrapper's `daily_alerts` grep `settings=(too_new\|unreadable)( \|$)` tolerates a following field or tail; the header's last-field position is a research item) |
| OB-216 (2026-11-18) `recipientsView` bare `catch {}`, no line | **fixed** by `portal-client-errors` (merged as OB-229 2026-11-23): `src/app/settings/settings-props.ts` `recipientsView` now `catch (e) { portalLog("settings_db=recipients", { error: e }, log); … }` | **dropped** (already fixed, PR #109) |
| OB-217 (2026-11-18) test mail store refusals without code (effective list fault; non-BUSY `claimTestMailSlot` fault) | holds: `sendTestMail` returns `{ result: "refused", reason: "store" }` both after `eff.store` and in the `claimTestMailSlot` catch, error dropped | **in scope** (same `fault` carry as OB-210/OB-211) |
| OB-224 (2026-11-18) `sendTestMailAction` catch logs false `recipients=0`; `smtp_config` refusal names no variable | holds: `actions.ts` `sendTestMailAction` catch `detail: "recipients=0"`; `sendTestMail` `readTransportConfig` failure returns `reason: "smtp_config"` only | **in scope** (no count when unknown; `missing=<NAMES>` from `readTransportConfig` — names only, the same as readiness) |
| OB-166 (2026-11-18 17:59), rest: `guardStore` invents `SETTINGS_UNREADABLE`/`DB_TOO_NEW` | holds: `src/core/settings/operations.ts` `guardStore` builds `new Error("settings.db is unreadable")` with code `SETTINGS_UNREADABLE` (and `DB_TOO_NEW`) instead of passing `readSettingsState`'s `fault`; used by every settings operation incl. recipients | **in scope** (pass `state.fault`, so `settings_save=failed … \| SqliteError SQLITE_…`) |
| OB-218 (2026-11-18) test-mail cap shared by portal and CLI, counts failed sends | holds: `sendTestMail` calls `claimTestMailSlot(… TEST_MAILS_PER_DAY …)` for both `source: "portal"` and `"cli"` before the send | **in scope** (CLI exempt from the cap — the cap bounds portal-triggered mail; see decision 3) |
| OB-215 (2026-11-18) Friday reasons only in `runs.db`, no `run: mode=friday` reasons line | holds: `deploy/systemd/ai-digest-run.sh` `mode_friday` ends `finish "$WORST"`; `finish` prints `run: mode=$MODE exit=` only; `friday_alerts` → `check_fail` → `RUN_REASONS` → `record_run` | **in scope** (`run: mode=friday alert=… reasons=<list>` before `finish`, like daily) |
| OB-221 (2026-11-18) advisory reasons (`settings-store`, `pull-stamp`) mail the same „błąd: ai-digest-daily.service” every morning | holds: `only_advisory_reasons` in the wrapper keeps the stamp, but `src/core/run-notify-failure.ts` builds one subject per unit; only `ai-digest-check.service` has its own subject/intro | **in scope** (advisory-reason subject/intro read from the journal's `run: mode=daily … reasons=` line; the Friday-check escalation on a repeated token is research's call, see decision 4) |
| OB-223 (2026-11-18) `friday_alerts` regex `sent .* rejected=` misses `sent rejected=<n>` | holds: `friday_alerts` `grep -qE '^send: week=… sent .* rejected=[1-9][0-9]*$'` | **in scope** (`sent( .*)? rejected=`) |

Count: **10 in scope** (OB-210, OB-211, OB-212, OB-217, OB-224, OB-166 rest, OB-218, OB-215, OB-221, OB-223), **1 dropped**
(OB-216 2026-11-18, fixed by PR #109), plus follow-up F4 (below).

### Deferred (recorded, not dropped)

Per the run contract these stay for a later batch: audit 2026-11-18 OB-213 (rollback narrows recipients silently;
belongs with the queued „older production image” alarm), OB-214 (`list_missed=`), OB-219 (`settings=` allow-list and
`absent` after configured), OB-220 (`orphan=yes` while active), OB-222 (`rejected_idx=`), OB-225..OB-230 and the § 7
carry-overs (OB-177, OB-185, OB-172, OB-184, OB-190, OB-192, OB-193, OB-196, OB-197, OB-163, OB-205, OB-209, OB-146).
Note: OB-229 (2026-11-18, `cmd_runs` `daily:20`) sits in the same function F4 edits; it stays deferred unless research
finds the F4 edit changes the same line anyway (then it may be folded in and recorded).

### Migration

**None expected.** No engine schema change (`src/core/db/migrations/` untouched) and no change to a separate track
(`settings-migrations` stays at its current length). OB-218 changes who calls `claimTestMailSlot`, not the stored
`test_mail_day` value. Rollback to the previous image stays safe: it ignores the new tail and words.

### `deploy/` changes and reinstall

**Yes.** `deploy/systemd/ai-digest-run.sh` (`mode_friday` reasons line OB-215, `friday_alerts` regex OB-223, any grep
that must tolerate the new ` | Name CODE` tails of OB-211/OB-212), `deploy/ops/ad-ops-root` `cmd_runs` (F4; and the
`run: mode=friday` reasons line must pass its `run:` filter), their tests (`deploy/**/*.test.ts`, shared fixtures) and
runbook `deploy/README.md` notes. `src/core/run-notify-failure.ts` (OB-221) ships in the image. A change under
`deploy/systemd/` or `deploy/ops/` reaches the server only by a reinstall (runbook § 15): per the standing owner rule
the orchestrator reinstalls `deploy/` after the verified deploy of this change. No home-device script change expected.

### Open follow-ups whose trigger names this change (scan of `context/archive/*/follow-ups/review-fixes.md`)

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-23-portal-client-errors` 7 (F4, ops view crowding by anon `client_error`) | `fix:engine-store-faults` | **fires, in scope**: a separate `client_error` tail (or anon lines as a count) in `cmd_runs`; research picks the shape, keeping fixed heads and the 300-char cut |
| `2026-11-23-portal-client-errors` 8 (F5, hand word lists `SETTINGS_REFUSALS`, `TEST_MAIL_CODES`) | the next change adding a settings or test-mail result word | fires **only if** the plan adds a test-mail result word (OB-218/OB-224 should not need one: a tail and `missing=` are not result words); then derive the type from the list in the same phase |
| `2026-11-23-portal-client-errors` 4 / `2026-11-17-audit-fixes-ob158` „db-offsite-backup #4: backup keys in `ssh ad-ops status`” | the periodic audit batch / this change | **already met**: `deploy/ops/ad-ops-root` `cmd_status` prints `backup_timer=`, `backup_ok_age=`, `pull_ok_age=`; plan records it closed |
| `2026-11-13-portal-backup-watch` 1 (check-alarm intro digest-oriented, OB-33) | the next edit of `notify-failure` | **fires** (OB-221 edits `run-notify-failure.ts`); in substance met: the `ai-digest-check.service` intro already names backup, portal, engine DB and older image; plan records it closed |
| `2026-11-16-chat-share-obs-fixes` deferred table (OB-118..OB-146, 2026-11-16) | periodic review, or the first slice editing the named file | stays deferred (run contract names only the 2026-11-18 findings); research checks whether a row targets `test-mail.ts`, `recipients.ts`, `run-send.ts` or the wrapper and folds it in only if it is the same edit |
| `2026-11-11-audit-fixes-batch`, `2026-11-11-automatic-friday-run` Friday items (late start, uncertain week, downtime) | conditions about a Friday run | not fired (conditions, not this change) |

### Target (from the audit § 6, refined by research and plan)

1. **One fault pattern (OB-210, OB-211, OB-212, OB-217, OB-224, OB-166 rest).** Results carry the error object (`fault`)
   instead of a bare word; each line adds ` | Name CODE` (`describeDbError`): `test_mail=…` (portal) and `test-mail:`
   (CLI), `send: recipients=… store=…`, the `summarise:` settings field, `settings_save=failed`. Grep-compatible with the
   wrapper and `cmd_runs` filters (research proves each regex).
2. **CLI test mail without the cap (OB-218).**
3. **Friday reasons and advisory mail (OB-215, OB-221, OB-223).** `run: mode=friday alert=yes|no reasons=<list>`;
   notify-failure subject/intro for advisory-only daily alarms; regex fix.
4. **Ops view (F4).** `cmd_runs` keeps `client_error` lines from crowding the portal tail.

### Suggested phase cut (coarse, for `/10x-plan`)

1. Core faults: `recipients.ts`, `effective.ts`, `operations.ts` `guardStore`, `test-mail.ts` (+OB-218), lines in
   `run-send.ts`, `run-summarise.ts`, `run-test-mail.ts`, `actions.ts` — `tdd`.
2. `run-notify-failure.ts` advisory subject/intro — `tdd`.
3. Wrapper (`mode_friday` reasons line, regex, greps vs the new tails) and `ad-ops-root` `cmd_runs` (F4) with their
   tests, runbook, AGENTS.md — `impl`/`tdd`. No E2E (no UI change expected; `/settings` test-mail copy unchanged).

## Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Next step after `/10x-new` | `/10x-research engine-store-faults` | `/10x-plan` (skill default), `/10x-frame` | step prompt fixes research next; the wrapper greps, `cmd_runs` filters and header positions must be proven against the new tails before planning | none: fixed by the run |
| 2 | Roadmap lookup | skipped | searching `roadmap.md` | non-roadmap audit fix; step prompt says skip | the owner turning it into a roadmap slice |
| 3 | OB-218 direction | exempt the CLI from the cap | count only sends that left the client | the cap exists to bound portal-triggered mail (S-09 plan); the CLI is the maintainer's diagnosis tool and needs a shell on the server; counting only successful sends still lets a broken SMTP lock the portal tool out after a fix | research finding that the CLI path is reachable without a server shell, or the owner preferring the counting variant |
| 4 | OB-221 escalation half („reason in the Friday check when a token repeats in the week”) | candidate, research decides; the subject/intro half is in scope | dropping it outright | the check reads `runs.db` only through `record-run`'s own store; a weekly repeat count may need a new reader — if research shows it is more than a small read, it is deferred and recorded | research showing a cheap existing reader (then in scope) |
| 5 | Error description in the CLI (OB-210) | `describeDbError` (name + code) | `fatal.ts` `describeError` (audit's suggestion) | run privacy rule: never a message or an address; SMTP messages can carry addresses | none within this run |
| 6 | OB-216 (2026-11-18) | dropped as fixed | re-fixing | `recipientsView` already logs `{ error: e }` (PR #109) | a regression test missing for that catch (research checks `settings-props.test.ts`; if absent, a test only) |
