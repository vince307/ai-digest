---
date: 2026-11-23T18:09:46+0100
researcher: Claude (autonomous run 2026-11-23-audit-fixes, research step)
git_commit: 639907b390c6d85505a6877e3f201304dd6ef619
branch: feat/engine-store-faults
repository: ai-digest
topic: "engine-store-faults: store/SMTP fault codes on engine lines, CLI test mail off the cap, Friday reasons line, advisory alarm mail, Friday regex, cmd_runs client_error crowding"
tags: [research, settings, recipients, test-mail, send, summarise, notify-failure, ai-digest-run, ad-ops-root, observability]
status: complete
last_updated: 2026-11-23
last_updated_by: Claude (autonomous run 2026-11-23-audit-fixes)
---

# Research: engine-store-faults

**Date**: 2026-11-23T18:09:46+0100 · **Git Commit**: `639907b` · **Branch**: `feat/engine-store-faults` · **Repository**: ai-digest

Anchors are `file` + `symbol` (project rule: never line numbers). Audit ids carry their report date: every OB-id below
is from `context/audits/observability/2026-11-18_2307-recipients-test-mail-silent-fallback-alarms.md` (2026-11-18)
unless stated otherwise.

## Research Question

From `change.md`: design concretely, and prove against the current code, (1) one `fault` pattern for OB-210, OB-211,
OB-212, OB-217, OB-224 and the rest of OB-166 (2026-11-18 17:59) with the exact line grammar per command; (2) the CLI
test-mail exemption from the daily cap (OB-218); (3) the `run: mode=friday … reasons=` line (OB-215), the advisory-reason
mail (OB-221, and whether its escalation half is in scope), the Friday regex (OB-223); (4) follow-up F4 of
`2026-11-23-portal-client-errors` (anon `client_error` lines crowding the last 20 portal lines of `cmd_runs`); (5) which
tests carry each grammar and how old/new image × old/new wrapper behave; (6) a coarse phase cut.

## Summary

- Every finding named in scope still holds at `639907b` (re-read in this step; `change.md` table confirmed), and OB-216
  (2026-11-18) is fixed with a regression test (`src/app/settings/settings-props.test.ts` asserts
  `portal: settings_db=recipients | Error DB_TOO_NEW` and a `| <Name> SQLITE_…` line).
- **Fault shape**: results carry the thrown object as `fault?: unknown` (the same field name `SettingsState` already
  uses in `src/core/db/settings.ts`), and the line printer turns it into ` | <Name>[ <CODE>]` with `describeDbError`
  (`src/core/portal/log.ts`). The engine may import it: `src/core/settings/operations.ts` already does and is reached by
  the CLI (`src/core/run-settings.ts`), and the image copies `src/lib` since `ef4a9bf` (needed by `portal/log.ts` →
  `src/lib/client-error.ts` `NAME`). Note: the step prompt's `src/core/log.ts` does not exist; the function lives in
  `src/core/portal/log.ts`.
- **Every wrapper grep tolerates a trailing ` | Name CODE`**: `daily_alerts` `settings=(too_new|unreadable)( |$)` and
  `friday_alerts` `store=(too_new|unreadable|invalid)( |$)` both accept the space before `|`. The `cmd_runs` portal
  filter already keeps ` | <Name>( <CODE>)?` and cuts anything else. So the new tails are safe for the installed
  (previous) wrapper and `ad-ops-root`.
- **OB-218**: `sendTestMail` calls `claimTestMailSlot` for both sources; skipping it for `source: "cli"` also stops the CLI
  from creating `settings.db` (`claimTestMailSlot` → `writeHandle` creates the file). The CLI is reachable only with a
  root shell on the server (runbook § 16 recipients paragraph: `docker run --rm --env-file /opt/ai-digest/secrets.env
  <obraz> test-mail`), so decision 3 (exempt the CLI) stands.
- **OB-215**: `mode_friday` ends in `finish "$WORST"` with no reasons line; adding
  `run: mode=friday alert=<yes|no>[ reasons=<list>]` before `finish` passes `cmd_runs` (`^run: mode=friday `). It makes
  a Friday run 6 journal lines (start, 2 steps, new line, record, exit), so `cmd_runs`'s `friday:6` would show one
  run only → the `for spec in …` line must change, which is the line OB-229 (`daily:20`) asks to change: fold OB-229 in
  (`change.md` decision 7's own reversal condition).
- **OB-221**: the subject/intro half needs no wrapper change: the image reads the journal line
  `run: mode=daily alert=yes reasons=<list>` the installed wrapper already prints (`mode_daily`), so it works with the
  old wrapper. The escalation half is **deferred**: `pull-stamp` already escalates in the Friday check
  (`mode_check` `stamp_line "$PULL_STAMP" pull_ok 72 ad-backup || check_fail pull-stamp`); only `settings-store` lacks
  one, and that needs a new wrapper stamp — recorded, not dropped.
- **OB-223**: `run-send.ts` `sendOneWeek` can print `send: week=<w> sent rejected=<n>` (no `message_id`, no `response`),
  which `friday_alerts` `sent .* rejected=` misses; `sent( .*)? rejected=` fixes it.
- **F4**: split the portal block of `cmd_runs` into the last 20 non-`client_error` lines plus a separate last-10
  `client_error` tail, both from the one existing `sed` filter (same heads, same ` |` cut, same 300-character cut).
- **Phases**: 3 (core faults + CLI cap — `tdd`; notify-failure reasons mail — `tdd`; wrapper + `ad-ops-root` + docs —
  `tdd`). None touches rendered UI or a route's response; `Full e2e in phase gate: no` for all three.

## Detailed Findings

### 1. Current state of each in-scope finding (re-verified)

| Finding | Code now | Verdict |
|---|---|---|
| OB-210 | `src/core/settings/test-mail.ts` `sendTestMail`: the catch around `transport.sendMail` keeps only `smtpCode(e)`; `src/core/mail/smtp.ts` `CERTAIN_CODES` = {ECONFIG, EDNS, ETLS, EAUTH, ENOAUTH, EENVELOPE}, so ECONNECTION/ESOCKET/ETIMEDOUT end `uncertain` with no `smtp=`; `src/app/settings/actions.ts` `sendTestMailAction` logs `test_mail=<result>` with `detail` only; `src/core/run-test-mail.ts` `runTestMail` has no tail | holds |
| OB-211 | `src/core/settings/recipients.ts` `effectiveRecipients` catch → `fallback(env, "too_new"|"unreadable")`, `e` dropped; `src/core/run-send.ts` `runSend` prints `send: recipients=<data|env> count=<n>[ store=<word>]` | holds |
| OB-212 | `src/core/settings/effective.ts` `effectiveSummariseConfig` returns `store: state.state`, drops `state.fault`; `src/core/run-summarise.ts` header ends `settings=${deps.settings.store}`; `defaultSummariseDeps`-style builder copies `store: effective.store` only | holds |
| OB-217 | `sendTestMail`: `eff.store` fault → `{ result: "refused", reason: "store" }`; the `claimTestMailSlot` catch → `busy` for `isBusyFault`, else `refused/store`, error dropped | holds |
| OB-224 | `sendTestMailAction` catch logs `detail: "recipients=0"` (false count); `readTransportConfig` returns `problems` (names only) but `sendTestMail` returns `reason: "smtp_config"` without them | holds |
| OB-166 rest (2026-11-18 17:59) | `src/core/settings/operations.ts` `guardStore` returns `failed(new Error(... code "DB_TOO_NEW"))` / `code "SETTINGS_UNREADABLE"`, ignoring `readSettingsState`'s `fault`; every operation incl. `setRecipients`/`resetRecipients`/`setPool` calls it | holds |
| OB-218 | `sendTestMail` calls `claimTestMailSlot(env, warsawDate(...), TEST_MAILS_PER_DAY, now)` for `source: "portal"` and `"cli"` alike, before the send (so failed sends count) | holds |
| OB-215 | `deploy/systemd/ai-digest-run.sh` `mode_friday` → `finish "$WORST"`; `finish` prints `run: mode=$MODE exit=$1`; `friday_alerts` → `check_fail` → `RUN_REASONS` → `record_run` only | holds |
| OB-221 | `only_advisory_reasons` (set `settings-store | pull-stamp`) keeps the stamp; `src/core/run-notify-failure.ts` `INTRO` + subject: `ai-digest-check.service` → „alarm kontroli”, every other unit → `AI Digest — błąd: <unit> (exit <status>)` | holds |
| OB-223 | `friday_alerts` `grep -qE '^send: week=[0-9]{4}-W[0-9]{2} sent .* rejected=[1-9][0-9]*$'`; `run-send.ts` `sendOneWeek` builds `sent${id ? " message_id=…" : ""}${reply ? " response=…" : ""}${rejected > 0 ? " rejected=<n>" : ""}` | holds |
| OB-216 | `src/app/settings/settings-props.ts` `recipientsView` logs `{ error: e }`; `settings-props.test.ts` covers DB_TOO_NEW and a `SQLITE_*` throw | **fixed + tested** (dropped; decision 6's reversal condition not met) |

### 2. The fault pattern — shapes and line grammar

`describeDbError(e)` (`src/core/portal/log.ts`): `<name> <code>` when `e.name` matches `NAME`
(`/^[A-Za-z][A-Za-z0-9_]{0,40}$/`, `src/lib/client-error.ts`) and `e.code` matches `/^[A-Z][A-Z0-9_]{0,40}$/`; a generic
`Error` without code is described by its `Error` cause, one level; never the message. Nodemailer transport errors are
`Error` with `code` `ECONNECTION`/`ESOCKET`/`ETIMEDOUT`/`EAUTH`… → `Error ECONNECTION`; SQLite faults →
`SqliteError SQLITE_CORRUPT`; `openDatabase` newer track → `Error DB_TOO_NEW` (`src/core/db/open.ts` `coded`).

Proposed shapes (field name `fault`, as `SettingsState` in `src/core/db/settings.ts`):

- `EffectiveRecipients` (`src/core/settings/recipients.ts`): add `fault?: unknown`, set from the caught `e` on
  `too_new|unreadable`; absent for `ok|absent|invalid` and for the no-root case (`settingsDbPath(env) === null`, which has
  no thrown object — the line then has no tail; unreachable from `runSend`, which always passes `AI_DIGEST_ROOT`).
- `EffectiveSummariseConfig` (`src/core/settings/effective.ts`): add `fault?: unknown` = `state.fault` when
  `state.state` is `too_new|unreadable` (after the BUSY retries); `run-summarise.ts` deps `settings` gains `fault?`.
- `TestMailResult` (`src/core/settings/test-mail.ts`): `failed|uncertain` gain `fault?: unknown` (the send error);
  `refused` splits into `reason: "store"` with `fault?: unknown` (from `eff.fault` or the non-BUSY `claimTestMailSlot`
  throw), `reason: "smtp_config"` with `missing: string[]` (= `readTransportConfig(...).problems`, names only), and
  `reason: "no_list"`. No new result or reason **word** → `TEST_MAIL_CODES` unchanged → follow-up F5 does not fire.
- `guardStore` (`src/core/settings/operations.ts`): `failed(state.fault)` for `too_new|unreadable` (keeps the
  `no engine root configured` Error, described as `Error`). `SettingsResult.failed.cause` stays a described string.

Line grammar (new parts in **bold**; ` | <Name>[ <CODE>]` = `describeDbError`):

| Command / line | Grammar |
|---|---|
| `send` | `send: recipients=<data|env> count=<n>[ store=<too_new|unreadable|invalid>]`**`[ | <Name>[ <CODE>]]`** (tail only with `store=too_new|unreadable` and a fault) |
| `summarise` header | `… model=<id> prompt=<data|image>/<sha8> post_prompt=<data|image>/<sha8> settings=<absent|ok|too_new|unreadable>`**`[ | <Name>[ <CODE>]]`** |
| portal `test_mail=` | `portal: test_mail=<word> recipients=<n>[ reason=<w>]`**`[ missing=<NAMES>]`**`[ accepted=<a> rejected=<r>][ smtp=<code>]`**`[ | <Name>[ <CODE>]]`**; the action's own catch: **`portal: test_mail=failed | <Name>[ <CODE>]`** (no `recipients=`: the count is unknown, never a false 0) |
| CLI `test-mail` | `test-mail: <word> recipients=<n> source=<data|env|none>[ reason=<w>]`**`[ missing=<NAMES>]`**`[ rejected=<n>][ smtp=<code>]`**`[ | <Name>[ <CODE>]]`** |
| portal `settings_save=failed` | unchanged grammar; the tail becomes the real fault (`| SqliteError SQLITE_CORRUPT`) instead of the invented `| Error SETTINGS_UNREADABLE` |

`<NAMES>` = variable names joined by `,` (the `logConfigProblems` convention in `src/core/portal/log.ts`); names only,
never a value. The privacy rule of the run holds: no message, no address, no list.

Header-position choice for OB-212: a ` | Name CODE` tail at the end of the `summarise:` header (rejected: a
`settings_fault=` field — the described fault contains a space, so it would need a second encoding, and the tail is the
project's one pattern). `src/core/run-summarise.test.ts` assertions ending in `settings=too_new$` /
`settings=unreadable$` change with it; `AGENTS.md` and runbook § 15 (S-07 paragraph) describe the header ending.

### 3. Grep compatibility (wrapper, `ad-ops-root`)

- `daily_alerts` (`ai-digest-run.sh`): `^summarise: .* settings=(too_new|unreadable)( |$)` — the new
  `settings=unreadable | SqliteError SQLITE_CORRUPT` matches through `( |$)`'s space. `(record|count)=failed` grep does not
  look at the header. Existing wrapper tests `settings=too_new with exit 0 …` / `settings=unreadable with exit 1 …`
  (`deploy/systemd/ai-digest-run.test.ts`, describe of the daily settings-store reason) feed bare headers.
- `friday_alerts`: `^send: recipients=env .*store=(too_new|unreadable|invalid)( |$)` — matches
  `store=unreadable | Error DB_TOO_NEW` the same way. Tests: describe `ai-digest-run friday: recipients reasons`.
- `cmd_runs` portal filter (`deploy/ops/ad-ops-root`): `/^[^|]* \| [A-Za-z][A-Za-z0-9_]{0,40}( [A-Z][A-Z0-9_]{0,40})?$/!s/ \|.*$//`
  keeps `test_mail=uncertain recipients=2 | Error ECONNECTION`; `test_mail=` is already an allowed head;
  `missing=SMTP_HOST,SMTP_PASS` has no `|`. Engine CLI lines (`send:`, `summarise:`) never reach `cmd_runs` (it prints
  only `run: mode=…`, portal heads and `pull:` lines).
- `manual_log` / `manual_mask_cut` (wrapper, manual run log) mask secret values and cut by count/bytes; they do not parse
  ` | ` tails.

Proof device (recommended for the plan): a shared fixture module beside `deploy/readiness-fixtures.ts` /
`deploy/manual-fixtures.ts` — e.g. `deploy/engine-line-fixtures.ts` exporting the three EREs exactly as the wrapper
spells them (`SUMMARISE_SETTINGS_ERE`, `RECIPIENTS_STORE_ERE`, `SENT_REJECTED_ERE`). The wrapper test asserts the script
contains each string verbatim; `run-send.test.ts` / `run-summarise.test.ts` assert the produced lines (with tails, and
`sent rejected=1`) match `new RegExp(ERE)`. These EREs use only `[0-9]`, `.*`, alternation, `( |$)` — identical in
POSIX ERE and JS. Precedent: `READINESS_FIXTURES` shared by `ai-digest-run.test.ts` and `ad-ops.test.ts`.

### 4. OB-218 — CLI test mail off the cap

- `sendTestMail` order: effective list → `readTransportConfig` → `inFlight` → `claimTestMailSlot` → send. For
  `opts.source === "cli"` skip the claim; keep everything else (the in-flight guard is harmless in a one-shot process).
- Side effect proved by code: `claimTestMailSlot` uses `writeHandle` → `handle` → `openDatabase`, which creates
  `settings.db`; the CLI today creates the portal's store on first use. After the change the CLI never writes
  `settings.db`.
- Journal/output line: the CLI's `test-mail:` line keeps its grammar (it can no longer print `cap`); no new word. The
  portal's `test_mail=` line and the cap counter are unchanged. Comments to update: `TEST_MAILS_PER_DAY` doc comment
  („the portal's cap”), `runTestMail` doc, `AGENTS.md` `pnpm run test-mail` („counted against the daily cap” → not
  counted), runbook § 16 recipients paragraph.
- Test touchpoint: `src/core/settings/test-mail.test.ts` uses `const cli = { fallback: "env", source: "cli" }`; the cap
  tests use `portal`. New test: after `TEST_MAILS_PER_DAY` portal sends, a `cli` send is `sent` and the counter row is
  unchanged; a CLI send with no `settings.db` leaves no file.

### 5. Friday reasons line (OB-215) and the ops view

- New line in `mode_friday`, after the `send` step (or its skip line) and before `finish "$WORST"`:
  `run: mode=friday alert=<yes|no>[ reasons=<list>]`, `alert=yes` iff `WORST > 0` (the Friday unit alerts on any non-zero
  exit; reasons never decide it, as the header comment of the wrapper says), `reasons=` only when `RUN_REASONS` is
  non-empty. Tokens come from `check_fail` (fixed vocabulary, `^[a-z0-9-]{1,40}$`).
- `record_run`: keep as is (Friday passes no `--alert`; the wrapper test „friday records build-digest and send … no
  --alert” pins it). The record's reasons were already right.
- Ordering vs existing tests: the line precedes `record_run`'s `record=…` line and `run: mode=friday exit=`, so the test
  „a failing record in friday and check keeps their exits” (`outLines(f).slice(-2)`) stays valid.
- Weekday gate: a Mon–Thu start exits in `weekday_gate` before the steps; no reasons line there (correct: no steps ran).
- `cmd_runs`: `^run: mode=friday ` passes. Per-run Friday lines become 6 (start, `step=build-digest`, `step=send`, new
  line, `record=`, `exit=`), so `friday:6` shows one run → change the spec to `friday:12`. Daily runs print ~9 lines
  (start, 4 steps, optional `pull_ok=`, alert line, record, exit), so `daily:20` covers ~2 nights; OB-229 asks for
  `daily:30` and sits on the same `for spec in daily:20 check:14 friday:6 backup:8 alert:6 manual:10` line → fold in.

### 6. Advisory-reason mail (OB-221) and reason-aware intros

- Data source: the alert unit's stdin is the failed invocation's journal (`mode_alert`: `journalctl
  _SYSTEMD_INVOCATION_ID=<id> -o cat`, or the last 6 h of the unit as fallback), so it contains the wrapper's
  `run: mode=daily alert=yes reasons=<list>` line (printed by `mode_daily` in the installed and the new wrapper).
- Rule in `run-notify-failure.ts`: for `--unit ai-digest-daily.service`, take the **last** line matching
  `^run: mode=daily alert=yes reasons=([a-z0-9-]{1,40}(,[a-z0-9-]{1,40})*)$` (after redaction); when `--status` is exactly
  `2` and every token is in `ADVISORY_REASONS = ["settings-store", "pull-stamp"]`, use the advisory subject and intro.
  `status === "2"` matters: advisory-only runs end at `WORST=2` (step exits are capped at 2 and a step exit 2 adds a
  non-advisory `<name>-exit2` reason), while a later `die` (stamp write failure) ends 3 and must keep the error subject.
- Proposed copy (Polish, tool names English; plan may refine):
  subject `AI Digest — ostrzeżenie: <token>[, <token>] (dzienny run wykonany)`; intro „Codzienny run się wykonał i
  stempel last-daily-ok jest świeży; ten alarm jest doradczy.” plus one sentence per token —
  `settings-store`: „summarise użył promptu i modelu z obrazu, bo root/data/settings.db jest nieczytelny albo nowszy niż
  kod; przyczyna na końcu nagłówka `summarise:` (` | Name CODE`).”; `pull-stamp`: „urządzenie domowe nie pobrało kopii
  od ponad 30 h (linia `run: mode=daily pull_ok=`); runbook § 17.”
- Unchanged: the check subject „alarm kontroli”, the daily subject for any non-advisory or mixed reason set, every other
  unit's subject, the journal body, redaction and line caps.
- Friday (OB-215's mail half, cheap): for `ai-digest-friday.service`, the last `run: mode=friday alert=yes reasons=<list>`
  line adds one sentence per known token (`recipients-store`: „send wysłał digest na MAIL_TO, bo zapisana lista adresów
  jest nieczytelna — przyczyna na końcu linii `send: recipients=`”; `recipients-rejected`: „serwer odrzucił adres
  tygodnia wysłanego (`rejected=<n>`)”); subject unchanged. With the previous wrapper the line is absent → intro as today.
- Sync of the advisory set (bash vs TS): a test in `src/core/run-notify-failure.test.ts` reads
  `deploy/systemd/ai-digest-run.sh`, extracts the `only_advisory_reasons` `case` pattern and asserts it equals
  `ADVISORY_REASONS` (Vitest already includes `deploy/**`).
- Escalation half (decision 4): **deferred**. Evidence: `mode_check` already alarms `pull-stamp` at 72 h; a weekly
  `settings-store` repeat would need either a `runs.db` reader in the check (a new engine command → a previous image
  without it exits 2 → false alarm on rollback) or a new wrapper stamp (`last-record-failed`-style). Not a small existing
  read, so it goes to the deferred list. Reversal: the owner asking for it — the stamp variant is the cheap one.

### 7. F4 — `client_error` crowding in `cmd_runs`

- Now: one pipeline `journalctl -t ai-digest-portal --since -14d | sed -nE '<heads + | cut>' | tr | cut -c1-300 | tail -n 20`.
  `src/core/portal/client-error.ts` `CAPS` allows 20 anon and 60 owner `client_error` lines per 10 min window, so a burst
  can fill all 20 slots.
- Proposal: run the existing `sed`/`tr`/`cut` filter once into a variable, then print
  `grep -v '^portal: client_error' | tail -n 20` and, after it, `grep '^portal: client_error' | tail -n 10` (covers
  `client_error `, `client_error=capped`, `client_error=refused`). Same fixed heads, same ` |` cut, same 300-char cut;
  the two blocks are each in journal order. Rejected: a synthesized `client_error anon_count=<n>` line (it would look like
  a portal line the portal never wrote).
- Tests (`deploy/ops/ad-ops.test.ts`, describe `runs`): the existing „keeps the portal's client_error lines and cuts free
  text after ` |`” and „prints the portal: lines … last 20” stay valid (they filter by prefix / count 20 non-client lines);
  add one: 30 anon `client_error` lines interleaved with 5 `request_error` lines → all 5 `request_error` lines present,
  exactly 10 `client_error` lines.
- `cmd_runs` header comment lists the portal heads incompletely (`start|stopped|…|logout`); update it with the split.

### 8. Old/new image × old/new wrapper (rollback safety)

| Combination | Behaviour |
|---|---|
| new image + previous wrapper/`ad-ops-root` (between deploy and reinstall) | greps match with tails (§ 3); no Friday reasons line (as today); advisory subject works (reads the existing daily alert line); `cmd_runs` crowding persists until reinstall; OB-223 miss persists until reinstall |
| previous image + new wrapper (rollback after reinstall) | no tails (bare words still match); Friday reasons line printed from the old image's `send:` lines (the previous image `c37fc20` prints `send: recipients=`); broader OB-223 regex harmless; notify-failure of the old image ignores the new Friday line → old intro |
| previous image + previous wrapper | today's behaviour |
| data | no migration, no stored-value change (`test_mail_day` format unchanged); `settings.db` track untouched |

### 9. Triggered follow-ups (scan result)

- `2026-11-23-portal-client-errors` 7 (F4): in scope (§ 7).
- `2026-11-23-portal-client-errors` 8 (F5): does **not** fire — no new test-mail or settings result word (§ 2).
- `2026-11-23-portal-client-errors` 4 / `2026-11-17-audit-fixes-ob158` backup keys in `cmd_status`: already met
  (`ad-ops-root` `cmd_status` prints `backup_timer=`, `backup_ok_age=`, `pull_ok_age=`); plan records closed.
- `2026-11-13-portal-backup-watch` 1 (check intro): fires on the `run-notify-failure.ts` edit; in substance met (the
  `INTRO["ai-digest-check.service"]` names backup, portal, engine DB, older image); plan records closed.
- `2026-11-16-chat-share-obs-fixes` deferred rows: none targets `test-mail.ts`, `recipients.ts`, `run-send.ts`, the
  wrapper's Friday path or `notify-failure`; its `cmd_runs` conditionals (OB-119 `run_active=`, F4 `docker:` head) are
  already in the filter. Nothing folded in.
- OB-229 (2026-11-18): folded in (§ 5), recorded as decision.

### 10. Proposed phase cut (for `/10x-plan`)

1. **Core faults and the CLI cap** — `tdd`, `Full e2e in phase gate: no` (the `/settings` test-mail action returns
   the same form codes; no rendered change). `recipients.ts`, `effective.ts`, `operations.ts` `guardStore`,
   `test-mail.ts` (fault, `missing`, CLI skips the claim), lines in `run-send.ts`, `run-summarise.ts`,
   `run-test-mail.ts`, `actions.ts` `sendTestMailAction` (incl. the OB-224 catch); the shared ERE fixture module with
   engine-side matches. Driver tests: the unit files listed under Code References.
2. **Reason-aware failure mail** — `tdd`, e2e no. `run-notify-failure.ts`: `ADVISORY_REASONS`, advisory subject/intro
   for daily (status `2`, advisory-only), Friday reason sentences; the bash/TS advisory-set sync test.
3. **Wrapper and ops view** — `tdd` (bash driven through the existing Vitest harnesses), e2e no. `mode_friday`
   reasons line, `friday_alerts` OB-223 regex, wrapper test asserting the fixture EREs verbatim, `cmd_runs` split tail
   and `daily:30`/`friday:12`; runbook `deploy/README.md` (§ 15 lines, § 16 test-mail, the Friday/daily alert policy
   paragraph), `AGENTS.md` grammar lines; `follow-ups/review-fixes.md` closing ob158 #4 / portal-backup-watch 1 and
   recording the deferred OB-221 escalation. Extra gate: shellcheck + `install-ops.test.sh` container test (Docker,
   sandbox disabled). Ship: reinstall `deploy/` after the verified deploy (runbook § 15).

## Code References

- `src/core/settings/test-mail.ts` — `sendTestMail`, `TEST_MAILS_PER_DAY`, `TEST_MAIL_CODES`, `TestMailResult`
- `src/core/run-test-mail.ts` — `runTestMail` (CLI line)
- `src/app/settings/actions.ts` — `sendTestMailAction`, `journal`, `finish`
- `src/core/settings/recipients.ts` — `effectiveRecipients`, `fallback`, `EffectiveRecipients`
- `src/core/settings/effective.ts` — `effectiveSummariseConfig`, `EffectiveSummariseConfig`
- `src/core/settings/operations.ts` — `guardStore`, `failed`, `SettingsResult`
- `src/core/db/settings.ts` — `readSettingsState` (`fault`), `claimTestMailSlot`, `writeHandle`, `isBusyFault`
- `src/core/run-send.ts` — `runSend` (`send: recipients=` line), `sendOneWeek` (`sent` line)
- `src/core/run-summarise.ts` — header line builder in the run function, deps `settings`
- `src/core/run-notify-failure.ts` — `INTRO`, `runNotifyFailure` subject
- `src/core/portal/log.ts` — `describeDbError`, `logConfigProblems`
- `src/core/mail/smtp.ts` — `readTransportConfig` (`problems`), `CERTAIN_CODES`, `isCertainlyUndelivered`, `smtpCode`
- `src/core/portal/client-error.ts` — `CAPS`, `acceptClientError`
- `deploy/systemd/ai-digest-run.sh` — `mode_daily`, `mode_friday`, `finish`, `record_run`, `daily_alerts`,
  `friday_alerts`, `only_advisory_reasons`, `check_fail`, `mode_check`, `mode_alert`
- `deploy/ops/ad-ops-root` — `cmd_runs`, `cmd_status`
- Tests: `deploy/systemd/ai-digest-run.test.ts` (describes `ai-digest-run friday`, `… friday: recipients reasons`, the
  daily settings-store cases, record-run argv cases), `deploy/ops/ad-ops.test.ts` (describe `runs`),
  `src/core/settings/test-mail.test.ts`, `src/app/settings/actions.test.ts` (test-mail table and catch case),
  `src/core/run-send.test.ts`, `src/core/run-summarise.test.ts`, `src/core/settings/operations.test.ts`
  („a store newer than the track fails every write with DB_TOO_NEW”), `src/core/run-notify-failure.test.ts`,
  `src/app/settings/settings-props.test.ts` (OB-216 regression)

## Architecture Insights

- One description function for every journal tail (`describeDbError`), never `fatal.ts` `describeError` on a line that
  can carry an SMTP message (privacy rule of the run).
- The wrapper parses engine output with fixed EREs; compatibility is kept by appending only after a space-terminated
  field and proven by tests; a shared fixture module (`deploy/*-fixtures.ts`) is the established way to keep both sides
  in step.
- Advisory semantics live twice (bash `only_advisory_reasons`, TS notify-failure); a cross-file test keeps them equal.

## Historical Context (from prior changes)

- `context/archive/2026-11-23-portal-client-errors/follow-ups/review-fixes.md` items 4, 7, 8 — F4 trigger names this
  change; F5 conditional.
- `context/archive/2026-11-16-chat-share-obs-fixes/change.md` — deferred table and `cmd_runs` conditionals (already met).
- Audit 2026-11-18 23:07 § 6 order items 1, 2, 4 and the regex; § 7 carry-overs stay deferred per the run contract.

## Related Research

Not applicable (no earlier research on these exact lines beyond the archived changes above).

## Open Questions

None blocking. Copy of the advisory and Friday intros is a proposal for `/10x-plan` to fix (Polish, fixed tokens only).
