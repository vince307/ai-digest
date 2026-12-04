# wrapper-alarm-gaps Implementation Plan

## Overview

First change of run `2026-11-23-audit-fixes-2` (owner request 2026-11-23 „scal #111 i #112, potem kolejny run z
poprawkami”), non-roadmap, change `fix:wrapper-alarm-gaps`. Audit ids carry their report date: **(11-18)** =
`context/audits/observability/2026-11-18_2307-recipients-test-mail-silent-fallback-alarms.md`, **(11-23e)** =
`context/audits/observability/2026-11-23_1923-portal-client-errors-engine-store-faults.md`.

Fifteen of the sixteen findings close here; OB-230 (11-18, LOW) is deferred (Autonomous decisions, `change.md`).

- **Recipients** — OB-213 (11-18, HIGH: a rollback to a pre-S-09 image mails `MAIL_TO` only, exit 0, no alarm),
  OB-214 (11-18), OB-222 (11-18), OB-244 (11-23e), OB-245 (11-23e).
- **Settings store** — OB-219, OB-225, OB-226 (11-18); OB-235, OB-238, OB-241 (11-23e).
- **Ops units and backups** — OB-220, OB-227, OB-228 (11-18); OB-243 (11-23e).

Binding privacy rule: every new or widened line carries fixed words, counts, positions and ` | Name CODE` only
(`src/core/portal/log.ts` `describeDbError`); never an address, a message, a query string or user text.

## Current State Analysis

From `research.md` (commit `8f607f5`), spot-checked in this step at `d51349a`:

- `deploy/systemd/ai-digest-run.sh` is the alarm brain. `daily_alerts` returns at `rc >= 2` before its settings grep
  (OB-226) and greps a deny-list `settings=(too_new|unreadable)` (OB-219). `friday_alerts` greps
  `RECIPIENTS_STORE_ERE` (`store=(too_new|unreadable|invalid)`) and `SENT_REJECTED_ERE`; its comment says an old image
  „stays quiet” (OB-213). `mode_friday` prints `run: mode=friday alert=yes|no[ reasons=…]` and mails only when
  `WORST > 0` (the unit has no `SuccessExitStatus`); `mode_check` already raises `WORST` to 1 when `RUN_REASONS` is
  non-empty. `manual_path_line` returns `active`-only when enabled, ignoring `orphan` (OB-220) and mapping an empty
  `systemctl` answer to `unknown` (OB-227). `mode_daily` probes only `pull_ok` (OB-228). `only_advisory_reasons` =
  `settings-store | pull-stamp`. Stamps: `stamp_line <file> <label> <max h> <owner>`, `record_failed_line`.
- `deploy/systemd/ai-digest-check.timer` fires Fridays 09:15 only; daily 05:00; backup 03:30; friday 06:00 / 07:30.
- `deploy/ops/ad-ops-root` `cmd_runs` passes every `^run: mode=<m> ` line (per-mode tails), never engine lines
  (OB-238).
- `src/core/run-send.ts`: `runSend` prints `send: recipients=<data|env> count=<n>[ store=<w>][ | Name CODE]`,
  `floor = storeFault ? 1 : 0` (so `alert=no reasons=recipients-store` cannot happen: OB-243); `sendOneWeek` prints
  `send: week=<w> sent[ message_id=…][ response="…"][ rejected=<n>]` (no `list_missed`, no positions: OB-214, OB-222).
- `src/core/settings/recipients.ts` `effectiveRecipients`: no root → `fallback(env, "unreadable")` (OB-245).
  `src/core/settings/test-mail.ts` `sendTestMail` refuses `store` for both sources (OB-244).
- `src/core/settings/effective.ts` `BUSY_RETRIES = 2`, silent (OB-225); `src/core/run-summarise.ts` header ends
  ` settings=<w>[ | Name CODE]` (`settingsFaultTail`).
- `src/core/portal/log.ts` `describeOne`/`describeDbError`: one `cause` level, no `AggregateError`, a non-Error throw
  reads `Error` (OB-241).
- `src/core/run-notify-failure.ts`: `ADVISORY_REASONS`, `ADVISORY_SENTENCE`, `FRIDAY_SENTENCE`, `INTRO`,
  `DAILY_ALERT_LINE_RE`, `FRIDAY_REASONS_LINE_RE`; the test „the bash advisory set equals ADVISORY_REASONS” reads the
  real script.
- `deploy/engine-line-fixtures.ts` holds the wrapper EREs and `OLD_IMAGE_LINES` / `NEW_IMAGE_LINES`; the `portal-build`
  stage of `Dockerfile` already copies it and `.dockerignore` whitelists it.

## Desired End State

- A Friday after a rollback to a pre-S-09 image whose `send` printed a `sent` line but no `send: recipients=` line,
  while a list may be stored, prints `run: mode=friday alert=yes reasons=recipients-ignored` and mails, with one
  sentence saying why.
- `send: week=2026-W48 sent message_id=<id> response="250 ok" list_missed=yes rejected_idx=2 rejected=1` (fields
  between `response=` and ` rejected=` only when they apply); every Friday reason mails (`WORST ≥ 1`).
- A store fault reaches `ssh ad-ops runs`: `run: mode=daily settings_fault=SQLITE_NOTADB`,
  `run: mode=friday store_fault=SQLITE_NOTADB`.
- The daily run alarms `settings-store` for any `settings=` word but `ok|absent`, also when summarise exited ≥ 2 after
  its header; `settings-lost` (advisory) when `absent` follows a configured store; the Friday check alarms
  `settings-store-repeat` after 72 h of repeated store reasons; the header carries ` settings_retry=<n>` when a BUSY
  retry happened.
- `manual_path_line` alarms an orphan older than 1800 s even while the path unit is active; an empty `systemctl` answer
  is `systemctl-unknown` (check alarm, daily advisory); the daily run reads `backup_ok` (30 h, advisory `backup-stamp`).
- `describeDbError` walks `cause` (≤ 5) and `AggregateError.errors[0]` to the first coded error; a non-Error throw is
  `NonError`. `store=no_root` replaces `unreadable` for a missing root. CLI `test-mail` falls back to `MAIL_TO` on a
  store fault and prints `store=<w> | Name CODE`; the portal keeps refusing.
- Runbook §§ 15, 17, 18 and `AGENTS.md` describe the new words, stamps and the „send <week> after the store repair”
  step; no `alert=no reasons=recipients-store` claim remains.

### Key Discoveries:

- No `runs.db` reader exists in the wrapper (`record_run` only writes), so markers are wrapper stamp files under
  `$APP_DIR` (precedent `last-record-failed`); no migration on any track.
- An old image's `send` exits 0, so a Friday reason mails only if `mode_friday` raises `WORST` (research Summary 2).
- `DAILY_ALERT_LINE_RE` / `FRIDAY_REASONS_LINE_RE` are `$`-anchored: new fields go on separate `run:` lines, never on
  the reasons lines.
- `ai-digest-check.timer` runs weekly, so the repeat escalation of OB-235 is a stamp age read on Friday (≥ 72 h).
- `src/core/portal/log.ts` already imports `src/lib/client-error.ts`; no phase adds a new `src/core` import edge, so
  no `Dockerfile`/`.dockerignore` change (guard row in each core phase).

## What We're NOT Doing

- **OB-230 (11-18, LOW) deferred**: masking the stored recipient list in the failure mail needs the alert container to
  read `settings.db`; a read-write mount is forbidden by the run orchestrator, a `:ro` mount cannot open a WAL store
  through `openDatabase`, and SQLite `immutable=1` would ignore un-checkpointed `-wal` pages (a just-saved list would
  be missed). Every `send:` line is already address-free (audit: no leak found). Recorded in `change.md` with a
  `Trigger:` and in `follow-ups/review-fixes.md` (Phase 5).
- No retry count on `send: recipients=` (`recipients.ts` `BUSY_RETRIES`; research Open Question 2, not named by the
  audit).
- No change to already-accepted copy: `INTRO`, `ADVISORY_INTRO`, existing `ADVISORY_SENTENCE` / `FRIDAY_SENTENCE`
  entries stay byte-identical; no check-mail sentence for `settings-store-repeat` (its `run: mode=check` stamp line is
  in the journal the intro points at).
- No Pi script change (`deploy/home/ai-digest-pull.sh`), no `ad-ops-root` code change, no systemd unit change, no
  migration, no roadmap item, no UI or route change (no E2E).
- Follow-up 13(d) of `2026-11-11-automatic-friday-run` (per-step env files) stays deferred.

## Implementation Approach

Five phases, image before wrapper inside each vertical: P1 changes engine words and the shared fault describer; P2,
P3, P4 each take one alarm family end to end (engine line → `deploy/engine-line-fixtures.ts` → wrapper grep → reason
token → advisory/sentence parity in `run-notify-failure.ts`), proven by the wrapper's Vitest harness running the real
script over old and new image lines; P5 sweeps the runbook, `AGENTS.md`, comments and follow-ups. The image changes in
P1–P4; `deploy/` changes in P2–P4 and reaches the server only by the post-ship reinstall (runbook § 15).

## Critical Implementation Details

- **Field order on `sent`** (OB-214, OB-222): `send: week=<w> sent[ message_id=…][ response="…"][ list_missed=yes][
  rejected_idx=<i>(,<i>)*][ rejected=<n>]`. `SENT_REJECTED_ERE` (`… sent( .*)? rejected=[1-9][0-9]*$`) needs
  ` rejected=` last; `rejected_idx` is 1-based in the effective list order, compared lower-case, an address not in the
  list is skipped (the count stays authoritative), at most 10 positions (the list cap).
- **Header order on `summarise:`** (OB-225): ` settings_retry=<n>` (only when > 0) immediately before ` settings=`, so
  ` settings=<w>[ | Name CODE]` stays last; `settings_retry=` never matches ` settings=`.
- **Allow-list EREs** (in `deploy/engine-line-fixtures.ts`, spelled exactly as the script, POSIX-and-JS identical):
  `SUMMARISE_SETTINGS_WORD_ERE` = `^summarise: .* settings=([a-z_]{1,20})( |$)` (the wrapper reads `BASH_REMATCH[1]`
  and adds `settings-store` for anything but `ok|absent`); `RECIPIENTS_STORE_ERE` becomes
  `^send: recipients=env .*store=[a-z_]{1,20}( |$)`. The previous EREs stay exported as `*_PREVIOUS` for rollback rows.
- **Fault word for OB-238**: the text after the last ` | ` of the header (or `send: recipients=` line) must match
  `^[A-Za-z][A-Za-z0-9_]{0,40}( [A-Z][A-Z0-9_]{0,40})?$`; the word printed is the code when present, else the name,
  else `none`. Separate lines `run: mode=daily settings_fault=<w>` / `run: mode=friday store_fault=<w>`.
- **Markers** (root-owned files in `$APP_DIR`, mode 600, tmp + mv like `last-daily-ok`, never followed when a symlink):
  `recipients-configured` (written when the `send` output has `^send: recipients=data `; removed on
  `^send: recipients=env ` without `store=`), `settings-configured` (written on header `settings=ok`; never removed by
  the wrapper), `settings-store-since` (epoch of the first night with `settings-store` or `settings-lost`; removed on a
  night whose header says `ok|absent` without either reason; untouched when no header was printed).
- **OB-213 rule**: in `friday_alerts`, `^send: week=… sent` present AND no `^send: recipients=` line AND
  (`recipients-configured` OR `$APP_DIR/root/data/settings.db` exists, not a symlink) → `check_fail recipients-ignored`.
  `mode_friday` raises `WORST` to 1 when `RUN_REASONS` is non-empty (as `mode_check`), before the alert line.
- **Advisory parity**: every advisory token (`settings-lost` P3; `systemctl-unknown`, `backup-stamp` P4) is added to
  `only_advisory_reasons` and `ADVISORY_REASONS` + `ADVISORY_SENTENCE` in the same phase (sync row).
- **Import direction**: `deploy/engine-line-fixtures.ts` is imported by tests only; runtime constants stay in
  `src/core/run-notify-failure.ts` and are re-exported by the fixture module.

## Phase 1: Fault describer and recipient words (OB-241, OB-245, OB-244)

Driver: tdd
Driver why: the cause walk, the `no_root` word and the CLI fallback are absent and each has an existing unit test home where a failing row comes first.
Full e2e in phase gate: no

### Overview

Engine and portal tails only; no wrapper change. **Engine image affected: yes** (`src/core/portal/log.ts`,
`settings/recipients.ts`, `settings/test-mail.ts`, `run-test-mail.ts`); no new import edge, no `Dockerfile` change.

### Changes Required:

#### 1. Bounded cause walk (OB-241)

**File**: `src/core/portal/log.ts` `describeOne`, `describeDbError` (+ `log.test.ts`)

**Intent**: Name the first coded error in a wrapped chain, and never call a non-Error throw `Error`.

**Contract**: top coded → top; else follow `cause` and, for an `AggregateError`, `errors[0]`, at most 5 links, to the
first error with a code and return its ` | Name CODE`; none coded → today's rule unchanged (a generic `Error` top is
described by its first non-generic link, e.g. `Error` wrapping an uncoded `TypeError` still reads `TypeError`); a
non-`Error` value (top, or the link that would be described) is `NonError`. Output shape unchanged (`Name[ CODE]`); `NonError` fits `src/lib/client-error.ts` `NAME`
and the `cmd_runs` tail regex. Tests asserting `Error` for a non-Error throw change in this phase.

#### 2. `no_root` store word (OB-245)

**File**: `src/core/settings/recipients.ts` `effectiveRecipients`, `EffectiveRecipients["store"]` (+ tests;
`run-send.test.ts`, `run-settings.test.ts` where they assert the word)

**Intent**: A missing root is not an unreadable store.

**Contract**: `settingsDbPath(env) === null` → `fallback(env, "no_root")` with no `fault`; `run-send.ts` treats it as a
store fault (`store=no_root`, exit floor 1); `run-settings.ts` `show` prints it with no code change (it prints any non-`ok|absent` word, `show` branch); if the
implementer does edit `run-settings.ts`, the archived `2026-11-23-engine-store-faults` follow-up „`show` prints no fault
tail” fires and is folded in (one ` | Name CODE` from `describeDbError`).

#### 3. CLI test mail falls back (OB-244)

**File**: `src/core/settings/test-mail.ts` `sendTestMail`, `TestMailResult`; `src/core/run-test-mail.ts`
`runTestMail` (+ tests)

**Intent**: The CLI twin proves the path `send` takes when the store is broken.

**Contract**: `source: "cli"` with a store fault continues with the effective list (`[MAIL_TO]`) and the result
carries `store` + `fault`; `test-mail: <r> recipients=<n> source=env store=<w>[ …][ | Name CODE]` (`store=` before
the optional fields, tail last). `source: "portal"` keeps `refused/store`; `TEST_MAIL_CODES` unchanged.

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: `describeDbError` for a 3-level cause chain, an `AggregateError` with a coded first error, a 6-level chain (bound), a string throw (`NonError`), a coded top (unchanged); `effectiveRecipients` with no root → `no_root`; `send` with no root prints `store=no_root` and exits 1; CLI test mail with a corrupt store sends to `MAIL_TO` and prints `store=unreadable | SqliteError SQLITE_NOTADB`; portal test mail with the same store still `refused/store`
- Privacy rows: a cause chain whose messages carry an address and a path → only `Name CODE` on the line
- Deliberate breaks, each red then restored: (a) walk stops after one level → 3-level row red; (b) `no_root` back to `unreadable` → no-root row red; (c) CLI refuses again → CLI fallback row red. Meta-check: (a) the chain row builds real `Error` objects with `cause`, as nodemailer and better-sqlite3 do, so it proves the walk, not a fixture string
- Import guard: `grep -rlE "from ['\"](\.\./)+deploy/" src/core src/lib | grep -v '\.test\.ts$'` lists only `src/core/manual/status.ts` (an import, not a comment: a bare `grep 'deploy/'` also hits comments in four other files at baseline); `git diff --stat main -- Dockerfile .dockerignore` empty
- Gate: lint, typecheck, Vitest = baseline 183 files / 3391 tests + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] No tail built from a message or `fatal.ts` `describeError`; the portal's test-mail form state is unchanged for every result

**Implementation Note**: phase commit only on the local gate. Rollback: image-only; the previous wrapper does not match
`store=no_root` (production root is never null: image `ENV AI_DIGEST_ROOT`), documented by a rollback row in Phase 2.

---

## Phase 2: Friday recipients alarms (OB-213, OB-214, OB-222, OB-243 code, OB-238 Friday half)

Driver: tdd
Driver why: the `sent` fields, the old-image rule, the raised exit and the `store_fault=` line are absent and the wrapper's Vitest harness runs the real script red first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`run-send.ts`, `run-notify-failure.ts` sentence); **`deploy/` affected: yes**
(`ai-digest-run.sh`, `engine-line-fixtures.ts`).

### Changes Required:

#### 1. `sent` line fields (OB-214, OB-222)

**File**: `src/core/run-send.ts` `sendOneWeek`, `runSend` (+ `run-send.test.ts`)

**Intent**: Say that the week missed the list, and which list positions the server refused.

**Contract**: field order in Critical Implementation Details; `list_missed=yes` when `storeFault` (any store word but
`ok|absent`); `rejected_idx=` only when `rejected > 0` and a position is found.

#### 2. Old-image rule, markers, raised exit, fault line (OB-213, OB-243, OB-238)

**File**: `deploy/systemd/ai-digest-run.sh` `friday_alerts`, `mode_friday` (+ `deploy/systemd/ai-digest-run.test.ts`)

**Intent**: A rollback that narrows the recipients mails the owner; every Friday reason mails; the store fault code
reaches `ssh ad-ops runs`.

**Contract**: OB-213 rule and `recipients-configured` marker as in Critical Implementation Details;
`RECIPIENTS_STORE_ERE` allow-list (learns `no_root`); on `recipients-store` print `run: mode=friday store_fault=<w>`;
`mode_friday` raises `WORST` to 1 when `RUN_REASONS` is non-empty; the comment above the alert line no longer
describes `alert=no reasons=recipients-store` (the branch stays, `FRIDAY_REASONS_LINE_RE` stays tolerant for older
journals); the `friday_alerts` header comment lists `recipients-ignored`.

#### 3. Mail sentence (DESIGN-GAP)

**File**: `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE` (+ test)

**Contract**: new key `recipients-ignored`: „send nie wypisał listy odbiorców (obraz sprzed listy adresów?) — digest
mógł pójść tylko na MAIL_TO; sprawdź `deploy=` w kontroli i wyślij `send <tydzień>` po powrocie na bieżący obraz.”
(`// DESIGN-GAP` comment; existing entries unchanged).

#### 4. Fixtures

**File**: `deploy/engine-line-fixtures.ts`

**Contract**: `RECIPIENTS_STORE_ERE` (new) + `RECIPIENTS_STORE_ERE_PREVIOUS`; `sent` lines with `list_missed=` and
`rejected_idx=`; `PRE_S09_SEND_LINES` (a `sent` line, no `recipients=` line); `send: recipients=env … store=no_root`.

### Rollback-safety rows (image × wrapper, over the fixtures)

| Combination | Row |
|---|---|
| new image + previous wrapper | new `sent` lines still match `SENT_REJECTED_ERE`; `store=unreadable | …` matches `RECIPIENTS_STORE_ERE_PREVIOUS`; `store=no_root` does not (documented, production root never null) |
| pre-S-09 image + new wrapper | `PRE_S09_SEND_LINES` with `settings.db` present → `recipients-ignored`, exit ≥ 1, `alert=yes`; without `settings.db` and marker → quiet, exit 0 |
| S-09 image (no new fields) + new wrapper | `OLD_IMAGE_LINES` → same reasons as today, now `alert=yes` with exit ≥ 1 |
| new image + new wrapper | `NEW_IMAGE_LINES` → `recipients-store` + `store_fault=SQLITE_NOTADB` line; reasons line matches `FRIDAY_REASONS_LINE_RE` |

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: `list_missed=yes` on a store fault, absent otherwise; `rejected_idx=2` for a refused second address, skipped for an unknown address, line still matches `SENT_REJECTED_ERE`; `recipients-ignored` with `settings.db`, with the marker only, not with neither, not when no `sent` line ("already sent"); marker written on `recipients=data`, removed on clean `recipients=env`, kept on `store=`; `store_fault=` line with code, with name only, `none` for a malformed tail; Friday exit ≥ 1 and `alert=yes` for any reason; `FRIDAY_SENTENCE` for `recipients-ignored`
- Rollback-safety rows of the table above
- Privacy row: a `send` output whose free text carries an address → no address on any `run:` line
- Deliberate breaks, each red then restored: (a) drop the `WORST` raise → pre-S-09 row red (exit 0); (b) put `list_missed=` after `rejected=` → `SENT_REJECTED_ERE` row red; (c) revert to the deny-list ERE in a temp script copy → `no_root` row red. Meta-check: (a) and (c) run the real script on captured `send` output, so they prove the wrapper, not the fixture string
- `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/ad-deploy deploy/ops/ad-deploy-root deploy/ops/ad-backup | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` clean (sandbox disabled)
- Import guard as in Phase 1
- Gate: lint, typecheck, Vitest = baseline + Phase 1 delta + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [human] Owner accepts the DESIGN-GAP sentence `FRIDAY_SENTENCE["recipients-ignored"]` („send nie wypisał listy odbiorców (obraz sprzed listy adresów?) — digest mógł pójść tylko na MAIL_TO; sprawdź `deploy=` w kontroli i wyślij `send <tydzień>` po powrocie na bieżący obraz.”)
- [reviewer] Markers never follow a symlink and carry no content but a fixed word or an epoch; `rejected_idx=` carries positions only

**Implementation Note**: phase commit only on the local gate plus shellcheck. Rollback: rows above.

---

## Phase 3: Daily settings-store alarms (OB-219, OB-225, OB-226, OB-235, OB-238 daily half)

Driver: tdd
Driver why: the allow-list, the configured and since stamps, the retry field and the `settings_fault=` line are absent and the wrapper harness and `run-summarise.test.ts` drive them red first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`settings/effective.ts`, `run-summarise.ts`, `run-notify-failure.ts`
`ADVISORY_REASONS`/`ADVISORY_SENTENCE`); **`deploy/` affected: yes**.

### Changes Required:

#### 1. Retry count (OB-225)

**File**: `src/core/settings/effective.ts` `effectiveSummariseConfig`, `EffectiveSummariseConfig`;
`src/core/run-summarise.ts` header (+ tests)

**Contract**: `retries: number` (BUSY re-reads done); header field order in Critical Implementation Details; the
`BUSY_RETRIES` comment states the real worst case (≈ 3 × `busy_timeout` 5 s).

#### 2. Daily grep, stamps, fault line (OB-219, OB-226, OB-235, OB-238)

**File**: `deploy/systemd/ai-digest-run.sh` `daily_alerts`, `mode_daily`, `mode_check`,
`only_advisory_reasons` (+ `ai-digest-run.test.ts`)

**Intent**: Any unexpected store word alarms, also after a crash past the header; a lost configured store advises; a
store fault lasting three nights alarms the Friday check; the fault code reaches `ssh ad-ops runs`.

**Contract**: the summarise settings block moves above the `rc >= 2` return and uses `SUMMARISE_SETTINGS_WORD_ERE`;
`settings=ok` writes `settings-configured`; `settings=absent` with that marker adds `settings-lost`; on
`settings-store` print `run: mode=daily settings_fault=<w>`; `settings-store-since` per Critical Implementation
Details; `mode_check`, when that stamp exists: `stamp_line "$APP_DIR/settings-store-since" settings_store_since 72 0
|| check_fail settings-store-repeat`. `only_advisory_reasons` gains `settings-lost`. A header without `settings=`
(pre-S-07 image) adds nothing.

#### 3. Advisory parity and sentence (DESIGN-GAP)

**File**: `src/core/run-notify-failure.ts` `ADVISORY_REASONS`, `ADVISORY_SENTENCE` (+ test)

**Contract**: `ADVISORY_REASONS` gains `settings-lost`; sentence „summarise wrócił do promptu i modelu z obrazu, bo
root/data/settings.db zniknął po wcześniejszej konfiguracji (stempel /opt/ai-digest/settings-configured); runbook
§ 15.” (`// DESIGN-GAP`).

#### 4. Fixtures

**File**: `deploy/engine-line-fixtures.ts`

**Contract**: `SUMMARISE_SETTINGS_WORD_ERE` + `SUMMARISE_SETTINGS_ERE_PREVIOUS`; headers with `settings_retry=1`, with
an unknown word (`settings=weird`), with `settings=absent`, with no `settings=`; the fault-tail shape.

### Rollback-safety rows

| Combination | Row |
|---|---|
| new image + previous wrapper | header with `settings_retry=1 settings=unreadable | …` matches `SUMMARISE_SETTINGS_ERE_PREVIOUS` |
| previous image + new wrapper | `OLD_IMAGE_LINES` → same `settings-store` as today; pre-S-07 header → nothing |
| new image + new wrapper | `NEW_IMAGE_LINES` → `settings-store` + `settings_fault=` line; daily alert line matches `DAILY_ALERT_LINE_RE`, advisory subject for `settings-lost` alone |

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: `settings=weird` → `settings-store`; summarise exit 2 after a `settings=unreadable` header → `summarise-exit2` and `settings-store`; `settings=ok` writes the configured marker; `absent` + marker → `settings-lost` (advisory, stamp `last-daily-ok` written), `absent` without → nothing; `settings_fault=SQLITE_NOTADB`, name-only, `none`; since-stamp written on the first night, kept on the second, removed on a clean night, untouched when no header; check with a since-stamp 80 h old → `settings-store-repeat`, 20 h old → nothing, absent → no line; `settings_retry=1` when one BUSY retry happened, absent at 0; advisory sync row
- Rollback-safety rows of the table above
- Deliberate breaks, each red then restored: (a) grep back after the `rc >= 2` return → exit-2 row red; (b) `settings_retry=` after `settings=` → fixture ERE row red; (c) add `settings-lost` only to the bash `case` → sync row red. Meta-check: (c) edits the script text the sync row parses, proving it reads the real file
- shellcheck as in Phase 2 clean; import guard as in Phase 1
- Gate: lint, typecheck, Vitest = baseline + Phases 1–2 delta + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [human] Owner accepts the DESIGN-GAP sentence `ADVISORY_SENTENCE["settings-lost"]` („summarise wrócił do promptu i modelu z obrazu, bo root/data/settings.db zniknął po wcześniejszej konfiguracji (stempel /opt/ai-digest/settings-configured); runbook § 15.”)
- [reviewer] `settings_fault=` carries one validated word; no header text other than the matched tail reaches a `run:` line

**Implementation Note**: phase commit only on the local gate plus shellcheck. Rollback: rows above.

---

## Phase 4: Ops units and backup freshness (OB-220, OB-227, OB-228)

Driver: tdd
Driver why: the active-orphan bound, the `systemctl-unknown` token and the daily `backup_ok` probe are absent and the wrapper's DRY_RUN harness with a stubbed `systemctl` drives them red first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (only `run-notify-failure.ts` `ADVISORY_REASONS`/`ADVISORY_SENTENCE`); **`deploy/`
affected: yes** (`ai-digest-run.sh`).

### Changes Required:

#### 1. Orphan while active (OB-220)

**File**: `deploy/systemd/ai-digest-run.sh` `manual_path_line`, new constant `ACTIVE_ORPHAN_SECONDS=1800` beside
`NOT_PICKED_UP_SECONDS` (+ test)

**Contract**: the printed line is unchanged (`orphan=` keeps the 60 s bound, so `ad-ops-root` `cmd_status` parity
holds); enabled + active returns non-zero when a request is older than 1800 s (a running manual service holds a second
request up to `TimeoutStartSec=25min`).

#### 2. `systemctl` unknown (OB-227)

**File**: `ai-digest-run.sh` `manual_path_line`, `mode_check`, `mode_daily`, `only_advisory_reasons` (+ test)

**Contract**: an empty `is-enabled` answer for `ai-digest-manual.path` or `ai-digest-backup.timer` → `check_fail
systemctl-unknown` in `mode_check` (once per run) and advisory `add_reason systemctl-unknown` in `mode_daily`; the
not-enabled branches no longer treat empty output as „disabled” for the alarm decision. `mode_daily` reads only the
backup timer's `is-enabled` (its existing query; no new manual-path query in the daily run). Test stub: the
`is-enabled` answers for `ai-digest-backup.timer` take `${STUB_BACKUP_ENABLED-disabled}` (set but empty = nothing
printed, like the `STUB_MP_*` knobs), existing rows unchanged.

#### 3. Daily backup freshness (OB-228)

**File**: `ai-digest-run.sh` `mode_daily` (+ test)

**Contract**: beside the `pull_ok` probe (same `is-enabled == enabled` guard): `stamp_line "$APP_DIR/last-backup-ok"
backup_ok 30 0 || add_reason backup-stamp` (advisory).

#### 4. Advisory parity and sentences (DESIGN-GAP)

**File**: `src/core/run-notify-failure.ts` (+ test)

**Contract**: `ADVISORY_REASONS` gains `systemctl-unknown`, `backup-stamp`; sentences: `systemctl-unknown` „systemctl
nie odpowiedział o stanie timera kopii lub jednostki ai-digest-manual.path — stan kopii i ręcznego przebiegu nieznany.”;
`backup-stamp` „Serwer nie zrobił nowej kopii od ponad 30 h (linia `run: mode=daily backup_ok=`); runbook § 17.”
(`// DESIGN-GAP`).

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: active + request 1900 s old → `manual-path`, active + 120 s old → no alarm but `orphan=yes` printed; empty `systemctl` in check → `systemctl-unknown`, in daily → advisory `systemctl-unknown` and stamp written; backup timer enabled + `last-backup-ok` 31 h old → advisory `backup-stamp`, 2 h → `backup_ok=2h` and nothing; timer disabled → no `backup_ok` line; advisory sync row
- Deliberate breaks, each red then restored: (a) drop the active-orphan return → 1900 s row red; (b) treat empty as disabled again → `systemctl-unknown` rows red; (c) remove `backup-stamp` from `ADVISORY_REASONS` → sync row red. Meta-check: (b) the stub `systemctl` prints nothing and exits non-zero, as a failed systemd bus does, so it proves the empty-answer path
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` green (sandbox disabled)
- shellcheck as in Phase 2 clean; import guard as in Phase 1
- Gate: lint, typecheck, Vitest = baseline + Phases 1–3 delta + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [human] Owner accepts the DESIGN-GAP sentence `ADVISORY_SENTENCE["systemctl-unknown"]` („systemctl nie odpowiedział o stanie timera kopii lub jednostki ai-digest-manual.path — stan kopii i ręcznego przebiegu nieznany.”)
- [human] Owner accepts the DESIGN-GAP sentence `ADVISORY_SENTENCE["backup-stamp"]` („Serwer nie zrobił nowej kopii od ponad 30 h (linia `run: mode=daily backup_ok=`); runbook § 17.”)

**Implementation Note**: phase commit only on the local gate plus the two Docker checks. Rollback: image-only parity;
an older image under the new wrapper gives a „błąd” subject for the new advisory tokens (safe degrade).

---

## Phase 5: Runbook, guides and the seam sweep (OB-214 step, OB-243 docs)

Driver: impl
Driver why: documentation and comments only, nothing a failing test can drive.
Full e2e in phase gate: no

### Overview

**Engine image affected: no**; `deploy/README.md` only (no reinstall needed by itself).

### Changes Required:

#### 1. Runbook

**File**: `deploy/README.md` §§ 7, 15, 17, 18

**Contract**: § 15 Adresy digestu: the „po naprawie magazynu wyślij tydzień do listy: `pnpm run send <tydzień>`” step
keyed on `list_missed=yes`; drop „`alert=no reasons=recipients-store` … bez maila”; new tokens
(`recipients-ignored`, `settings-lost`, `settings-store-repeat`, `systemctl-unknown`, `backup-stamp`), lines
(`settings_fault=`, `store_fault=`, `settings_retry=`, `rejected_idx=`, `list_missed=`, `backup_ok=`), stamps
(`recipients-configured`, `settings-configured`, `settings-store-since`) and the owner's step to remove
`settings-configured` on a deliberate store reset; § 17 daily `backup_ok` 30 h; § 18 active-orphan 1800 s.

#### 2. Guides and comments

**File**: `AGENTS.md` (Commands and Project Structure lines naming the changed words: wrapper daily/Friday/check
reasons and stamps, `send` `sent` grammar, `summarise` header, `test-mail` CLI fallback, `store=no_root`), the
`ai-digest-run.sh` header comment, `context/changes/wrapper-alarm-gaps/follow-ups/review-fixes.md`.

**Contract**: every word in the docs matches the code; follow-ups file has OB-230 (deferred, `Trigger:`), the
`send: recipients=` retry count (not done, `Trigger:`), and closes the archived `2026-11-23-engine-store-faults`
follow-ups „OB-221 escalation half” and „`alert=no reasons=recipients-store`”.

### Success Criteria:

#### Automated Verification:

- Seam-sweep greps: `grep -n "alert=no reasons=recipients-store" deploy/README.md deploy/systemd/ai-digest-run.sh` empty; each new token, line word and stamp name above hits both `deploy/README.md` and `ai-digest-run.sh` (or the engine file that prints it); every backticked path in `AGENTS.md` exists (`.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` PASS); `grep -c Trigger: context/changes/wrapper-alarm-gaps/follow-ups/review-fixes.md` ≥ 2
- Gate: lint, typecheck, Vitest = baseline + Phases 1–4 delta (no new rows), build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] Seam sweep: runbook, AGENTS.md, script comments, `change.md` and follow-ups match the code of Phases 1–4; no address, host or tailnet name in the diff
- [reviewer] (CI at ship) ci-local on the PR head: `image` job green with `scripts/image-smoke.sh` PASS lines (incl. `PASS: usage track in the image`) and ops-check shellcheck with no SC finding for `ai-digest-run.sh`, ending `ALL PASSED` (`scripts/ci-local.sh --log <40-hex sha> image|ops-check`)
- [human] Post-ship (orchestrator): reinstall `deploy/` after the verified deploy (runbook § 15), outside Friday 05:00–09:15 Warsaw
- [human] Post-ship: the first daily run after the reinstall shows `run: mode=daily backup_ok=<N>h` with N < 30 and `alert=no` in `ssh ad-ops runs`; Friday 2026-11-27 shows `run: mode=friday alert=` without `recipients-ignored`; any `settings_fault=`, `store_fault=` or `settings-store-repeat` seen later is a real fault to act on
- [human] Owner accepts the alarm policy chosen by the plan: `recipients-ignored` alarms (Friday exit ≥ 1), `settings-store-repeat` and `systemctl-unknown` alarm the check, `settings-lost`, `systemctl-unknown` (daily) and `backup-stamp` are advisory; bounds 72 h (repeat), 1800 s (active orphan), 30 h (daily backup); `settings-lost` also starts `settings-store-since`, so a deliberate store reset without removing `/opt/ai-digest/settings-configured` alarms the Friday check after 72 h (Known risks)

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- `describeDbError` chain matrix; `effectiveRecipients` `no_root`; CLI/portal test-mail split; `sent` fields;
  summarise header order; notify-failure sentences and the advisory sync row.

### Integration Tests:

- `deploy/systemd/ai-digest-run.test.ts` runs the real wrapper (DRY_RUN, stubbed `docker`/`systemctl`) over
  `deploy/engine-line-fixtures.ts` old and new image lines; `install-ops.test.sh` in Docker (Phase 4).

### Manual Testing Steps:

1. After the deploy and reinstall: `ssh ad-ops runs` on the next morning and on Friday 2026-11-27 (rows above).

## Performance Considerations

None: a few `grep`/stat calls per run; the 1800 s bound adds no wait.

## Migration Notes

None on any track. New state is three root-owned stamp files under `/opt/ai-digest/`, created by the reinstalled
wrapper on its first run.

## References

- Research: `context/changes/wrapper-alarm-gaps/research.md`; identity: `context/changes/wrapper-alarm-gaps/change.md`
- Audits: (11-18) and (11-23e) reports named in the Overview
- Format example: `context/archive/2026-11-23-engine-store-faults/plan.md`
- Precedents: `deploy/engine-line-fixtures.ts`, `deploy/readiness-fixtures.ts`, `record_failed_line`, `stamp_line`
- No `context/foundation/lessons.md` exists (checked); the run contract's binding lesson (image copies, impl-review
  image build) is applied per phase („Engine image affected”, import guard, CI-at-ship row).

## Open Risks & Assumptions

- OB-213 over-approximation: `settings.db` exists after any `/settings` save (also the test-mail cap row), so a
  rollback to a pre-S-09 image alarms even when no list was stored; the cost is one explained mail after a rollback.
- A server restored without `/opt/ai-digest` stamps starts unmarked: `settings-lost` stays quiet until the next
  `settings=ok`.
- The Friday check is weekly: `settings-store-repeat` can surface up to a week after the third night (the daily
  advisory mail fires every morning meanwhile).
- Between deploy and reinstall the new image runs under the previous wrapper (rollback rows); the new tokens appear only
  after the reinstall.

## Known risks

From the plan review (`reviews/plan-review.md`):

- **`settings-lost` escalates.** `settings-lost` starts `settings-store-since` like `settings-store`, so a configured
  store that disappears (also a deliberate reset when the owner forgets to remove `settings-configured`) mails an
  advisory every morning and alarms the Friday check after 72 h until the marker goes or the store returns. Intended
  (OB-235 escalation), owner row 5.7; runbook § 15 names the removal step (Phase 5).
- **`systemctl is-enabled` on a missing unit file** may print nothing on stdout (the message goes to stderr; systemd
  version-dependent), which now reads as `systemctl-unknown`. Both units are installed by `install-ops.sh`, so production
  is unaffected; a server without the reinstall stays on the previous wrapper.
- **`ssh ad-ops runs` daily tail is 30 lines.** `backup_ok=` (every night once the backup timer is enabled) and
  `settings_fault=` (on a fault) add lines, so the tail covers about one night less; `journalctl` on the server keeps the
  rest.
- **Fixture rename.** `SUMMARISE_SETTINGS_ERE` becomes `SUMMARISE_SETTINGS_ERE_PREVIOUS` beside the new
  `SUMMARISE_SETTINGS_WORD_ERE` (Phase 3); every importer of the old name (wrapper test, `run-summarise.test.ts`) is
  updated in the same phase or the phase is not green.

## Autonomous decisions

- **OB-230 deferred.** Rejected: read-write engine-root mount on the alert container (forbidden by the orchestrator);
  `:ro` mount (WAL open through `openDatabase` fails, masks nothing); SQLite `immutable=1` (ignores `-wal` pages, so a
  just-saved list is missed; would need a new opener and a WAL test for a LOW second line of defence); the wrapper
  passing the list (it never knows an address). Why: no clean read-only route; no address reaches any line today.
  Would change: a read-only engine mount given to the alert container for another reason, or any engine line that can
  carry recipient text.
- **Five phases (P5 of research merged away by the deferral)**, drivers tdd/tdd/tdd/tdd/impl, all `Full e2e in phase
  gate: no` (no UI, route or form state change). Rejected: one wrapper phase (too large to review), a separate
  notify-failure phase (parity forces token + sentence into the phase that adds the token).
- **Token set**: `recipients-ignored` (Friday alarm), `settings-store-repeat` (check alarm), `systemctl-unknown`
  (check alarm, daily advisory), `settings-lost`, `backup-stamp` (daily advisory). Research recommendations, taken.
  Would change: owner wanting `settings-lost` to alarm (then not advisory, the stamp withheld).
- **Markers as wrapper stamp files; OB-235 via `settings-store-since` age ≥ 72 h on the Friday check; OB-238 via
  separate `run:` lines; OB-220 bound 1800 s; OB-228 server-side 30 h** — research decisions 1–5, carried.
- **No new check-mail sentence for `settings-store-repeat`, no change to `INTRO` or any accepted sentence; OB-214 step
  in the runbook only, not in the mail.** Why: already-accepted copy stays (run contract); the check intro points at the
  `run: mode=check` lines. Would change: owner asking for a sentence.
- **No retry count on `send: recipients=`.** Not named by the audit; follow-up with a `Trigger:`.
- Skill's interactive steps (complexity, questions, phase approval, clipboard, brief review) skipped: unattended run;
  answers from research, `change.md`, the handoff and the step prompt. Roadmap untouched (non-roadmap change).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Fault describer and recipient words (OB-241, OB-245, OB-244)

#### Automated

- [x] 1.1 New rows (describeDbError chain/Aggregate/bound/NonError/coded top, no_root word and send exit 1, CLI test mail fallback with tail, portal still refused) written first, seen red, green after — 83dbebe
- [x] 1.2 Privacy rows: address- and path-bearing cause messages never reach a line — 83dbebe
- [x] 1.3 Deliberate breaks: one-level walk, no_root reverted, CLI refuses — each red then restored, meta-check recorded — 83dbebe
- [x] 1.4 Import guard: only src/core/manual/status.ts imports deploy/; no Dockerfile/.dockerignore diff — 83dbebe
- [x] 1.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green; E2E skipped — 83dbebe

#### Manual

- [x] 1.6 [reviewer] No tail from a message or describeError; portal test-mail form state unchanged — 0942c1a (impl-review)

### Phase 2: Friday recipients alarms (OB-213, OB-214, OB-222, OB-243 code, OB-238 Friday half)

#### Automated

- [x] 2.1 New rows (list_missed, rejected_idx, recipients-ignored cases, recipients-configured marker, store_fault line, Friday exit ≥ 1 and alert=yes, FRIDAY_SENTENCE) written first, seen red, green after — 9b081eb
- [x] 2.2 Rollback-safety rows of the image × wrapper table — 9b081eb
- [x] 2.3 Privacy row: address in send free text never on a run: line — 9b081eb
- [x] 2.4 Deliberate breaks: WORST raise dropped, list_missed after rejected=, deny-list ERE in a temp copy — each red then restored, meta-check recorded — 9b081eb
- [x] 2.5 shellcheck over the AGENTS.md file set clean (Docker, sandbox disabled) — 9b081eb
- [x] 2.6 Import guard as in Phase 1 — 9b081eb
- [x] 2.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green; E2E skipped — 9b081eb

#### Manual

- [x] 2.8 [human] Owner accepts the DESIGN-GAP sentence FRIDAY_SENTENCE["recipients-ignored"] — decyzja właściciela 2026-11-24: akceptuję bez zmian
- [x] 2.9 [reviewer] Markers never follow a symlink and hold only a word or an epoch; rejected_idx= carries positions only — 0942c1a (impl-review)

### Phase 3: Daily settings-store alarms (OB-219, OB-225, OB-226, OB-235, OB-238 daily half)

#### Automated

- [x] 3.1 New rows (unknown word, exit 2 after header, configured marker and settings-lost, settings_fault line, since-stamp lifecycle, check settings-store-repeat at 80 h / not at 20 h, settings_retry, advisory sync) written first, seen red, green after — eec15cc
- [x] 3.2 Rollback-safety rows of the image × wrapper table — eec15cc
- [x] 3.3 Deliberate breaks: grep after the rc>=2 return, settings_retry after settings=, settings-lost only in bash — each red then restored, meta-check recorded — eec15cc
- [x] 3.4 shellcheck clean; import guard as in Phase 1 — eec15cc
- [x] 3.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green; E2E skipped — eec15cc

#### Manual

- [x] 3.6 [human] Owner accepts the DESIGN-GAP sentence ADVISORY_SENTENCE["settings-lost"] — decyzja właściciela 2026-11-24: akceptuję bez zmian
- [x] 3.7 [reviewer] settings_fault= carries one validated word; no other header text reaches a run: line — 0942c1a (impl-review)

### Phase 4: Ops units and backup freshness (OB-220, OB-227, OB-228)

#### Automated

- [x] 4.1 New rows (active orphan 1900 s / 120 s, systemctl-unknown in check and daily, backup_ok 31 h / 2 h / timer disabled, advisory sync) written first, seen red, green after — 829337c
- [x] 4.2 Deliberate breaks: active-orphan return dropped, empty treated as disabled, backup-stamp removed from ADVISORY_REASONS — each red then restored, meta-check recorded — 829337c
- [x] 4.3 install-ops.test.sh container test green (Docker, sandbox disabled) — 829337c
- [x] 4.4 shellcheck clean; import guard as in Phase 1 — 829337c
- [x] 4.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green; E2E skipped — 829337c

#### Manual

- [x] 4.6 [human] Owner accepts the DESIGN-GAP sentence ADVISORY_SENTENCE["systemctl-unknown"] — decyzja właściciela 2026-11-24: akceptuję bez zmian
- [x] 4.7 [human] Owner accepts the DESIGN-GAP sentence ADVISORY_SENTENCE["backup-stamp"] — decyzja właściciela 2026-11-24: akceptuję bez zmian

### Phase 5: Runbook, guides and the seam sweep (OB-214 step, OB-243 docs)

#### Automated

- [x] 5.1 Seam-sweep greps: no alert=no reasons=recipients-store claim; every new token, line word and stamp in README and the printing file; validate-rule-files.sh PASS; ≥ 2 Trigger: lines in follow-ups — fdb9917
- [x] 5.2 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green; E2E skipped — fdb9917

#### Manual

- [x] 5.3 [reviewer] Seam sweep: runbook, AGENTS.md, comments, change.md and follow-ups match Phases 1–4; no address, host or tailnet name — 0942c1a (impl-review)
- [x] 5.4 [reviewer] (CI at ship) ci-local image job green with scripts/image-smoke.sh PASS lines and ops-check shellcheck clean ending ALL PASSED — CI ci-local@a73a536
- [x] 5.5 [human] Post-ship: reinstall deploy/ after the verified deploy (orchestrator, runbook § 15), outside Friday 05:00–09:15 Warsaw — 2026-11-24: zrobione (deploy/ przeinstalowany; ssh ad-ops runs 04:01Z: run: mode=daily backup_ok=1h, portal_errors=0, alert=no)
- [x] 5.6 [human] Post-ship: first daily after the reinstall shows run: mode=daily backup_ok=<N>h (N < 30) and alert=no; Friday 2026-11-27 run: mode=friday alert= without recipients-ignored — zweryfikowane 2026-12-04: dzienne 02–04.12 `backup_ok=1h` i `alert=no`; piątek 04.12 `alert=no` bez `recipients-ignored`
- [x] 5.7 [human] Owner accepts the alarm policy: alarm vs advisory tokens, bounds 72 h / 1800 s / 30 h, settings-lost escalating via settings-store-since — decyzja właściciela 2026-11-24: akceptuję bez zmian
