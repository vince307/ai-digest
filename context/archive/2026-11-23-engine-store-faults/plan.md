# engine-store-faults Implementation Plan

## Overview

Second change of run `2026-11-23-audit-fixes` (owner request 2026-11-23 „jedź z poprawkami audytu”), non-roadmap.
Source: `context/audits/observability/2026-11-18_2307-recipients-test-mail-silent-fallback-alarms.md` (PR #101). Every
OB-id below is from that report (2026-11-18 23:07) unless dated otherwise; OB-166 is from
`2026-11-18_1759-settings-usage-manual-run-landing.md`.

- **One fault pattern** — OB-210, OB-211, OB-212, OB-217, OB-224 and the rest of OB-166: store and SMTP faults are
  dropped on the way to the line, so `test_mail=uncertain`, `send: recipients=env … store=unreadable`, the `summarise:`
  header and `settings_save=failed` name no cause (or an invented one). Results carry the thrown object (`fault`), every
  line ends ` | <Name>[ <CODE>]` from `describeDbError` (`src/core/portal/log.ts`).
- **OB-218** — the CLI `test-mail` shares the portal's daily cap and creates `settings.db`; the CLI is exempted.
- **OB-215 + OB-221 + OB-223** — the Friday run prints no reasons line; an advisory-only daily alarm (`settings-store`,
  `pull-stamp`) mails the same „błąd:” subject every morning; `friday_alerts` misses `sent rejected=<n>`.
- **F4** (follow-up 7 of `2026-11-23-portal-client-errors`) — anon `client_error` lines can fill the last-20 portal
  lines of `ssh ad-ops runs`; OB-229 (`daily:20`) is folded in on the same `cmd_runs` line.

Binding privacy rule: a new or widened line carries ` | Name CODE` only (never a message, an address, a recipient
list); `missing=` carries variable names only. `fatal.ts` `describeError` is never used for these tails.

## Current State Analysis

From `research.md` (re-verified at `639907b`) and spot-checked in this step at `ceda813`:

- `src/core/settings/test-mail.ts` `sendTestMail`: the send catch keeps only `smtpCode(e)`; `refused/store` drops both
  the effective-list fault and the non-BUSY `claimTestMailSlot` throw; `refused/smtp_config` drops
  `readTransportConfig(...).problems`; `claimTestMailSlot` runs for `source: "cli"` too (and creates `settings.db`
  through `writeHandle`).
- `src/core/run-test-mail.ts` `runTestMail`: `test-mail: <result> recipients=<n> source=<s>[ reason=][ rejected=][ smtp=]`,
  no tail.
- `src/app/settings/actions.ts` `sendTestMailAction`: success line `test_mail=<r>` with `detail` only; its catch logs
  `detail: "recipients=0"` (a false count) with the error.
- `src/core/settings/recipients.ts` `effectiveRecipients`: the catch returns `fallback(env, "too_new"|"unreadable")`
  and drops `e`; `src/core/run-send.ts` `runSend` prints `send: recipients=<data|env> count=<n>[ store=<w>]`.
- `src/core/settings/effective.ts` `effectiveSummariseConfig` returns `store: state.state` and drops `state.fault`;
  `src/core/run-summarise.ts` header ends `settings=${deps.settings.store}`.
- `src/core/settings/operations.ts` `guardStore` returns `failed(new Error(…))` with invented codes `DB_TOO_NEW` /
  `SETTINGS_UNREADABLE`, although `readSettingsState` (`src/core/db/settings.ts`) already returns `fault` for both
  states.
- `src/core/run-notify-failure.ts`: `INTRO` per unit; subject „alarm kontroli” for `ai-digest-check.service`, else
  `AI Digest — błąd: <unit> (exit <status>)`; journal on stdin contains the wrapper's `run: mode=daily alert=yes
  reasons=<list>` line (printed by `mode_daily` of the installed wrapper).
- `deploy/systemd/ai-digest-run.sh`: `mode_friday` ends `finish "$WORST"` with no reasons line (reasons only in
  `RUN_REASONS` → `record_run`); `only_advisory_reasons` holds the set `settings-store | pull-stamp`; `friday_alerts`
  greps `sent .* rejected=[1-9][0-9]*$`, which misses `sent rejected=1` (the `sendOneWeek` line without
  `message_id`/`response`). `daily_alerts` `settings=(too_new|unreadable)( |$)` and `friday_alerts`
  `store=(too_new|unreadable|invalid)( |$)` already tolerate a ` | …` tail.
- `deploy/ops/ad-ops-root` `cmd_runs`: `for spec in daily:20 check:14 friday:6 backup:8 alert:6 manual:10`; one portal
  pipeline `sed | tr | cut -c1-300 | tail -n 20`; the ` | Name( CODE)?` tail is kept, any other tail cut.
- `src/core/portal/client-error.ts` `CAPS`: anon 20 / owner 60 lines per 10 min — enough to fill the last 20.

## Desired End State

- `portal: test_mail=uncertain recipients=2 | Error ECONNECTION`, `portal: test_mail=refused recipients=0
  reason=smtp_config missing=SMTP_HOST,SMTP_PASS`, `portal: test_mail=refused recipients=0 reason=store | SqliteError
  SQLITE_CORRUPT`, and from the action's own catch `portal: test_mail=failed | <Name CODE>` (no `recipients=`).
- CLI: `test-mail: uncertain recipients=1 source=env | Error ETIMEDOUT`; the CLI never claims the cap and never writes
  `settings.db`.
- `send: recipients=env count=1 store=unreadable | SqliteError SQLITE_NOTADB`; `summarise: … settings=too_new | Error
  DB_TOO_NEW`; `portal: settings_save=failed kind=model | SqliteError SQLITE_CORRUPT` (no invented
  `SETTINGS_UNREADABLE`).
- The Friday journal has `run: mode=friday alert=<yes|no>[ reasons=<list>]` before `run: mode=friday exit=`;
  `recipients-rejected` also fires on `sent rejected=<n>`.
- An advisory-only daily alarm (exit 2, every token advisory) mails „AI Digest — ostrzeżenie: <tokens> (dzienny run
  wykonany)” with an intro that says the run completed; a Friday alarm adds one sentence per known reason token.
- `ssh ad-ops runs` shows daily 30, friday 12 lines, the last 20 non-`client_error` portal lines, then the last 10
  `client_error` lines.

### Key Discoveries:

- `describeDbError` is engine-importable (`src/core/settings/operations.ts` already imports `portal/log.ts`; the image
  copies `src/lib` since `ef4a9bf`).
- `readSettingsState` already carries `fault` for `too_new|unreadable`, so `guardStore` and `effectiveSummariseConfig`
  need no new read.
- The daily alert line the advisory mail needs is already printed by the installed wrapper → the mail half of OB-221
  works before the reinstall.
- Earlier CI log (`scripts/ci-local.sh --log c37fc20300e0fd61f9006f9812d39916a15a5f42 ops-check`, reused from
  `ef4a9bf`) prints `::: shellcheck (21 files)` and ends `ALL PASSED` — the lines the `(CI at ship)` row looks for.

## What We're NOT Doing

- Deferred by the run contract (recorded in `change.md`): OB-213, OB-214, OB-219, OB-220, OB-222, OB-225..OB-230
  (OB-229 folded in, see decisions), the § 7 carry-overs.
- OB-216 (2026-11-18): dropped, fixed and tested by PR #109 (`settings-props.test.ts`).
- OB-221 escalation half (a Friday-check alarm on a repeated `settings-store`): deferred to
  `follow-ups/review-fixes.md` (needs a new wrapper stamp; `pull-stamp` already escalates at 72 h in `mode_check`).
- No new test-mail or settings result/reason **word** (`TEST_MAIL_CODES` unchanged) → follow-up F5 of
  `2026-11-23-portal-client-errors` does not fire. No `/settings` copy or rendered change.
- No migration on any track; `test_mail_day` stays as stored. No `--alert` in the Friday record (pinned by the wrapper
  test „friday records build-digest and send … no --alert”).
- No `run-settings.ts` `show` tail and no `settings_save=busy` mapping of a BUSY `guardStore` fault (recorded as
  follow-ups, no finding names them).
- No subject change for a mixed or non-advisory daily alarm, for the check or any other unit.
- No synthesized `client_error` count line in `cmd_runs` (only lines the portal wrote).

## Implementation Approach

Three phases, each green alone, image before ops: Phase 1 makes the engine and portal lines carry the fault (and frees
the CLI from the cap), and creates the shared fixture module that pins the wrapper's EREs against the new lines.
Phase 2 makes notify-failure reason-aware, reading lines the installed wrapper already prints plus the new Friday line
(its format pinned in the same fixture). Phase 3 changes the wrapper and `ad-ops-root`, proves them against the same
fixtures, and sweeps the docs. Rollback safety is test rows over the shared fixtures (old/new image lines × old/new
wrapper EREs), not prose.

## Critical Implementation Details

- **Shared fixtures, one definition.** New `deploy/engine-line-fixtures.ts` (precedent `deploy/readiness-fixtures.ts`)
  exports: the wrapper EREs exactly as `ai-digest-run.sh` spells them — `SUMMARISE_SETTINGS_ERE`
  (`^summarise: .* settings=(too_new|unreadable)( |$)`), `RECIPIENTS_STORE_ERE`
  (`^send: recipients=env .*store=(too_new|unreadable|invalid)( |$)`), `SENT_REJECTED_ERE` (Phase 3:
  `^send: week=[0-9]{4}-W[0-9]{2} sent( .*)? rejected=[1-9][0-9]*$`) and the previous one `SENT_REJECTED_ERE_PREVIOUS`;
  `FRIDAY_REASONS_LINE_RE` / `DAILY_ALERT_LINE_RE` for the wrapper's alert lines; sample lines `OLD_IMAGE_LINES` (no
  tail, as `c37fc20` prints) and `NEW_IMAGE_LINES` (with tails). These EREs use only POSIX-and-JS-identical syntax.
  Engine tests assert produced lines match `new RegExp(ERE)`; the wrapper test asserts the script contains each ERE
  verbatim and feeds both line sets through the real script.
- **Import direction (plan review F1).** `deploy/engine-line-fixtures.ts` is imported by `*.test.ts` files only. The
  engine runtime image copies `src/core` and `src/lib`, never `deploy/` (`Dockerfile` runtime stage), and the phase
  gates never build the image, so a runtime import of `deploy/` from `src/core/run-notify-failure.ts` would break the
  alert mail in production unnoticed. Everything `notify-failure` needs at run time — `ADVISORY_REASONS`,
  `DAILY_ALERT_LINE_RE`, `FRIDAY_REASONS_LINE_RE` — is defined and exported in `src/core/run-notify-failure.ts`; the
  fixture module imports and re-exports them (`deploy/` → `src/core` is the allowed direction).
- **Tail only with a fault object.** `fault` absent → no ` | `; `describeDbError` returns empty for nothing usable → no
  tail (the existing `portalLog` rule). The tail is always last on the line.
- **Advisory mail condition.** `--unit ai-digest-daily.service`, `--status` exactly `2`, and the **last** journal line
  matching `^run: mode=daily alert=yes reasons=([a-z0-9-]{1,40}(,[a-z0-9-]{1,40})*)$` has only tokens in
  `ADVISORY_REASONS = ["settings-store", "pull-stamp"]`. A later `die` ends 3 and keeps the error subject.
- **CLI exemption order.** `sendTestMail` order stays list → SMTP config → in-flight → (portal only) cap claim → send.

## Phase 1: Fault tails on engine and portal lines, CLI test mail off the cap

Driver: tdd
Driver why: every `fault` carry, tail and the CLI skip is absent and each has an existing unit test home where a failing row comes first.
Full e2e in phase gate: no

### Overview

OB-210, OB-211, OB-212, OB-217, OB-224, OB-166 rest, OB-218, and the fixture module's engine half. The Server Action's
returned form state is unchanged (same `code` words), so no rendered output or route response changes.

### Changes Required:

#### 1. Recipients and summarise config carry the fault (OB-211, OB-212)

**File**: `src/core/settings/recipients.ts` `effectiveRecipients`, `src/core/settings/effective.ts`
`effectiveSummariseConfig` (+ their tests)

**Intent**: Keep the caught object on the `too_new|unreadable` paths.

**Contract**: `EffectiveRecipients` and `EffectiveSummariseConfig` gain `fault?: unknown`, set only when the store is
`too_new|unreadable` and a thrown object exists (after the BUSY retries for the summarise config); `ok|absent|invalid`
and the no-root case carry none.

#### 2. `guardStore` passes the real fault (OB-166 rest)

**File**: `src/core/settings/operations.ts` `guardStore` (+ `operations.test.ts`)

**Intent**: `settings_save=failed` names the store's own fault.

**Contract**: `too_new|unreadable` → `failed(state.fault)`; the invented `SETTINGS_UNREADABLE` code disappears from
`src/`; the no-root `Error` stays. The existing row „a store newer than the track fails every write with DB_TOO_NEW”
stays green (the real fault is `Error DB_TOO_NEW` from `openDatabase`).

#### 3. Test mail result and the CLI skip (OB-210, OB-217, OB-224, OB-218)

**File**: `src/core/settings/test-mail.ts` `sendTestMail`, `TestMailResult` (+ `test-mail.test.ts`)

**Intent**: Every non-success arm keeps its cause; the CLI never touches the cap or the store file.

**Contract**: `failed|uncertain` gain `fault?: unknown` (the send error); `refused` becomes
`{ reason: "store"; fault?: unknown } | { reason: "smtp_config"; missing: string[] } | { reason: "no_list" }`
(`missing` = `readTransportConfig(env).problems`, names only); `source: "cli"` skips `claimTestMailSlot`.
`TEST_MAIL_CODES`, `TEST_MAILS_PER_DAY` value unchanged; its doc comment says the cap is the portal's only.

#### 4. Lines (OB-210, OB-211, OB-212, OB-224)

**File**: `src/core/run-send.ts` `runSend`, `src/core/run-summarise.ts` header builder and deps `settings`,
`src/core/run-test-mail.ts` `runTestMail`, `src/app/settings/actions.ts` `sendTestMailAction` (+ their tests)

**Intent**: Print the fault as the project's one tail, and never print an unknown count.

**Contract**: `send: recipients=…[ store=<w>][ | <Name CODE>]`; `summarise: … settings=<w>[ | <Name CODE>]`;
CLI `test-mail: <r> recipients=<n> source=<s>[ reason=<w>][ missing=<NAMES>][ rejected=<n>][ smtp=<c>][ | <Name CODE>]`;
portal `test_mail=<r> recipients=<n>[ reason=<w>][ missing=<NAMES>][ accepted=<a> rejected=<r>][ smtp=<c>][ | <Name CODE>]`
through `portalLog`'s `error:` option; the action's catch logs `test_mail=failed` with `error: e` and no `detail`.
`<NAMES>` joined by `,` as `logConfigProblems`. `runTestMail` doc no longer says „counted against the cap”.

#### 5. Shared fixture module, engine half

**File**: `deploy/engine-line-fixtures.ts` (new), `src/core/run-send.test.ts`, `src/core/run-summarise.test.ts`,
`deploy/systemd/ai-digest-run.test.ts`

**Intent**: Prove the tailed lines still trigger the installed wrapper's reasons, and the old image's lines the new one's.

**Contract**: as in Critical Implementation Details, without the Phase 3 entries. Rows: produced tailed lines match
`SUMMARISE_SETTINGS_ERE` / `RECIPIENTS_STORE_ERE`; the wrapper script contains both EREs verbatim (they are unchanged,
so the previous wrapper is the same); `NEW_IMAGE_LINES` fed through the real wrapper (existing harness of the daily
settings-store and `friday: recipients reasons` describes) record `settings-store` / `recipients-store`, exactly as
`OLD_IMAGE_LINES` do.

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: recipients/summarise fault carry; `guardStore` real fault (a `SQLITE_CORRUPT` store gives `| SqliteError SQLITE_CORRUPT`); test-mail fault on `ECONNECTION`/`ETIMEDOUT`, store fault on both refusal paths, `missing=` names; CLI after `TEST_MAILS_PER_DAY` portal sends is `sent` with the counter row unchanged; CLI with no `settings.db` leaves no file; each line's tail; action catch line has no `recipients=`
- Rollback rows (shared fixtures): new image lines × current (= previous) wrapper EREs match and record the same reasons as old image lines
- Privacy rows: an SMTP error whose message carries an e-mail address and a store error with a path message → neither reaches any line (only name and code)
- Deliberate breaks, each red then restored: (a) `effectiveRecipients` drops `e` again → recipients tail row red; (b) `guardStore` back to the invented code → `SQLITE_CORRUPT` row red; (c) CLI claims the slot → cap row red; (d) tail placed before `settings=` → fixture ERE row red. Meta-check: (d) runs the produced line against the ERE string the wrapper test reads verbatim from the script, so it proves the wrapper grep, not a copy
- `grep -rn SETTINGS_UNREADABLE src/` empty
- Gate: lint, typecheck, Vitest = baseline 183 files / 3331 tests + delta (new rows; files +0), build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] No tail built with `fatal.ts` `describeError` or from a message; `missing=` carries names only; the action's returned form state is byte-identical to before for every result

**Implementation Note**: phase commit only on the local gate. Rollback: image-only; the previous wrapper parses the
tailed lines (fixture rows).

---

## Phase 2: Reason-aware failure mail (OB-221, OB-215 mail half)

Driver: tdd
Driver why: the advisory subject/intro and the Friday reason sentences are absent and a journal fixture on stdin drives them red first.
Full e2e in phase gate: no

### Overview

`notify-failure` reads the wrapper's own alert line from the journal it already receives.

### Changes Required:

#### 1. Advisory daily subject and intro

**File**: `src/core/run-notify-failure.ts` `runNotifyFailure`, `INTRO` (+ `run-notify-failure.test.ts`)

**Intent**: An alarm that only advises does not look like a failed run.

**Contract**: exported `ADVISORY_REASONS`; under the condition in Critical Implementation Details the subject is
`AI Digest — ostrzeżenie: <tokens joined by ", "> (dzienny run wykonany)` and the intro is
„Codzienny run się wykonał i stempel last-daily-ok jest świeży; ten alarm jest doradczy.” plus one sentence per token:
`settings-store` „summarise użył promptu i modelu z obrazu, bo root/data/settings.db jest nieczytelny albo nowszy niż
kod; przyczyna na końcu nagłówka `summarise:` (` | Name CODE`).”; `pull-stamp` „Urządzenie domowe nie pobrało kopii od
ponad 30 h (linia `run: mode=daily pull_ok=`); runbook § 17.” Redaction, line caps and the body are unchanged.

#### 2. Friday reason sentences

**File**: same

**Intent**: The Friday mail says why, when the new wrapper says it.

**Contract**: `--unit ai-digest-friday.service`: the last line matching `FRIDAY_REASONS_LINE_RE` adds one sentence per
known token after the existing intro — `recipients-store` „send wysłał digest na MAIL_TO, bo zapisana lista adresów jest
nieczytelna — przyczyna na końcu linii `send: recipients=`.”; `recipients-rejected` „Serwer odrzucił adres tygodnia
wysłanego (`rejected=<n>` na końcu linii `sent`).” Unknown tokens add nothing; subject unchanged; no line (previous
wrapper) → today's intro.

#### 3. Advisory set sync and fixtures

**File**: `src/core/run-notify-failure.test.ts`, `deploy/engine-line-fixtures.ts`

**Intent**: The bash and TS advisory sets can never drift.

**Contract**: a row reads `deploy/systemd/ai-digest-run.sh`, extracts the `only_advisory_reasons` `case` pattern and
asserts it equals `ADVISORY_REASONS`; `DAILY_ALERT_LINE_RE` and `FRIDAY_REASONS_LINE_RE` are defined in
`src/core/run-notify-failure.ts` and re-exported by the fixture module (never the other way round, see Critical
Implementation Details „Import direction”). `FRIDAY_REASONS_LINE_RE` accepts `alert=yes|no` with or without
` reasons=<list>` (an exit-0 Friday with `recipients-store` prints `alert=no reasons=recipients-store`).

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: advisory subject/intro for `settings-store`, `pull-stamp`, both; error subject kept for a mixed set, status `3`, status `1`, no alert line, a non-daily unit; last alert line wins; Friday sentences per token, none for an unknown token or a missing line; check subject unchanged
- Rollback rows (shared fixtures): journal from the previous wrapper (daily alert line present, no Friday line) → advisory mail works and Friday intro is today's; journal of the new wrapper → Friday sentences
- Sync row: bash `only_advisory_reasons` set equals `ADVISORY_REASONS`; import guard: `grep -rln 'deploy/' src/core src/lib | grep -v '\.test\.ts$'` lists only `src/core/manual/status.ts` (portal-only, pre-existing)
- Deliberate breaks, each red then restored: (a) ignore `--status` → status-3 row red; (b) first alert line instead of the last → last-wins row red; (c) add a token to the bash `case` in a temp copy → sync row red. Meta-check: (c) edits the script text the test parses, proving the row reads the real file and not a constant
- Gate: lint, typecheck, Vitest = baseline + Phase 1 delta + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [human] Owner accepts the advisory subject „AI Digest — ostrzeżenie: <tokeny> (dzienny run wykonany)”, the intro „Codzienny run się wykonał i stempel last-daily-ok jest świeży; ten alarm jest doradczy.” and the four reason sentences (settings-store, pull-stamp, recipients-store, recipients-rejected)
- [reviewer] Subject built only from regex-matched tokens and the redacted status; no journal text reaches the subject

**Implementation Note**: phase commit only on the local gate. Rollback: image-only; reads a line both wrappers print
(daily) or only the new one (Friday, absent → today's intro).

---

## Phase 3: Friday reasons line, regex, ops view and the seam sweep (OB-215, OB-223, F4, OB-229)

Driver: tdd
Driver why: the Friday line, the widened regex and the split portal tail are absent and the existing Vitest harnesses run the real bash scripts red first.
Full e2e in phase gate: no

### Overview

The wrapper and `ad-ops-root` changes, their fixtures, the docs and the follow-ups file. Reaches the server only by the
reinstall of `deploy/` after the verified deploy (runbook § 15).

### Changes Required:

#### 1. Friday reasons line and regex

**File**: `deploy/systemd/ai-digest-run.sh` `mode_friday`, `friday_alerts` (+ `deploy/systemd/ai-digest-run.test.ts`)

**Intent**: The Friday journal says why; a `sent rejected=<n>` line is caught.

**Contract**: before `finish "$WORST"`: `run: mode=friday alert=<yes iff WORST>0, else no>[ reasons=$RUN_REASONS]`
(reasons only when non-empty); `record_run` unchanged (no `--alert`); `friday_alerts` uses `SENT_REJECTED_ERE`. The
header comment of `friday_alerts` and of the alert policy names the new line. Existing rows (`outLines(f).slice(-2)`,
no `--alert`) stay green.

#### 2. `cmd_runs` split tail and counts

**File**: `deploy/ops/ad-ops-root` `cmd_runs` (+ `deploy/ops/ad-ops.test.ts`)

**Intent**: `client_error` bursts cannot hide other portal lines; a Friday run (now 6 lines) and two days of daily runs
fit.

**Contract**: `for spec in daily:30 check:14 friday:12 backup:8 alert:6 manual:10`; the existing portal filter runs once
into a variable, then the last 20 lines not starting `portal: client_error`, then the last 10 that do (covers
`client_error `, `=capped`, `=refused`); same heads, ` |` cut and 300-char cut; header comment lists the split.

#### 3. Fixtures, wrapper half

**File**: `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.test.ts`, `deploy/ops/ad-ops.test.ts`

**Contract**: add `SENT_REJECTED_ERE`, `SENT_REJECTED_ERE_PREVIOUS`; rows per the rollback table below.

#### 4. Seam sweep

**File**: `AGENTS.md` (`pnpm run test-mail` „counted against the daily cap” → not counted, CLI only; `test_mail=` grammar
with `missing=` and the tail; the `summarise` header ending with the tail; `send: recipients=` tail; the Friday line;
`ssh ad-ops runs` tail per mode „daily 30, friday 12” and the `client_error` tail), `deploy/README.md` §§ 7, 15, 16, 17
lines naming the changed words (§ 15 S-07 header ending, § 15/16 test-mail grammar and the CLI not counted, the Friday
reasons and alert-mail paragraph, § 17 `pull-stamp` advisory mail wording), stale comments in edited files
(`TEST_MAILS_PER_DAY`, `runTestMail`, `guardStore`, `friday_alerts`, `cmd_runs`), and
`context/changes/engine-store-faults/follow-ups/review-fixes.md` (each with `Trigger:`): OB-221 escalation half
deferred (stamp variant), `run-settings.ts` `show` tail and BUSY `guardStore` mapping, closed: ob158 #4 (backup keys in
`cmd_status`, met), portal-backup-watch 1 (check intro, met), F4 (done here), F5 not fired.

**Contract**: every backticked path in `AGENTS.md` exists; every word in the docs matches the code.

### Rollback-safety rows (old/new image × old/new wrapper, research § 8)

| Combination | Test row (shared fixtures) |
|---|---|
| new image + previous wrapper | Phase 1 rows (tailed lines × unchanged EREs) + `SENT_REJECTED_ERE_PREVIOUS` does not match `sent rejected=1` (documents the pre-existing miss, no regression) |
| previous image + new wrapper | `OLD_IMAGE_LINES` through the new script → same reasons as today; Friday line printed with `recipients-store`; `SENT_REJECTED_ERE` matches the old image's `sent message_id=… rejected=1` |
| new image + new wrapper | `NEW_IMAGE_LINES` through the new script → reasons recorded and printed on the Friday line, line matches `FRIDAY_REASONS_LINE_RE` |
| previous image + previous wrapper | unchanged (no row) |

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: Friday line `alert=yes reasons=recipients-store`, `alert=yes` without reasons (exit only), `alert=no reasons=recipients-store` (exit 0, fallback send succeeded), `alert=no`; no Friday line on a Mon–Thu gate exit; `sent rejected=1` → `recipients-rejected`; `cmd_runs` 30 anon `client_error` interleaved with 5 `request_error` → all 5 present and exactly 10 `client_error`; daily 30 / friday 12 counts
- Rollback-safety rows of the table above, all over `deploy/engine-line-fixtures.ts`
- Deliberate breaks, each red then restored: (a) revert the regex → `sent rejected=1` row red; (b) drop the Friday line → its rows red; (c) single `tail -n 20` → crowding row red. Meta-check: (a) runs the real script on a captured `send` output, so it proves the wrapper, not the fixture string
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` green (Docker, sandbox disabled)
- `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/ad-deploy deploy/ops/ad-deploy-root deploy/ops/ad-backup | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` clean (Docker, sandbox disabled)
- Seam sweep greps: `grep -n "counted against the daily cap" AGENTS.md` empty; `grep -n "friday:12\|client_error" deploy/ops/ad-ops-root AGENTS.md` hit; every backticked path in AGENTS.md exists (`validate-rule-files.sh` or a path loop)
- Gate: lint, typecheck, Vitest = baseline + Phases 1–2 delta + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] (CI at ship) ci-local ops-check log shows `::: shellcheck (21 files)` with no SC finding for `ai-digest-run.sh` / `ad-ops-root` and ends `ALL PASSED` (as seen in `scripts/ci-local.sh --log c37fc20300e0fd61f9006f9812d39916a15a5f42 ops-check`)
- [reviewer] Seam sweep: AGENTS.md, runbook §§ 7, 15, 16, 17, comments and follow-ups match the code; no address, host or tailnet name in the diff
- [human] Post-ship (orchestrator): reinstall `deploy/` after the verified deploy (runbook § 15); after the next Friday (2026-11-27) `ssh ad-ops runs` shows the `run: mode=friday alert=` line

**Implementation Note**: phase commit only on the local gate plus the two Docker checks. Rollback: the previous image
under the new wrapper is covered by the rollback rows.

---

## Testing Strategy

### Unit Tests:

- Fault carry in `effectiveRecipients`, `effectiveSummariseConfig`, `guardStore`, `sendTestMail`; each line's tail and
  `missing=`; CLI cap skip and no store file; notify-failure subject/intro matrix; advisory set sync.

### Integration Tests:

- The wrapper and `ad-ops-root` run as real scripts in their Vitest harnesses over the shared fixture lines.

### Manual Testing Steps:

1. After the deploy and reinstall: `ssh ad-ops runs` shows the split portal tail; after 2026-11-27 the Friday line.

## Performance Considerations

None: one extra `grep` pass over a variable in `cmd_runs`; notify-failure scans the journal lines it already holds.

## Migration Notes

None on any track. `deploy/` reaches the server only through the post-ship reinstall; until then the new image works
with the previous wrapper (rollback rows).

## References

- Research: `context/changes/engine-store-faults/research.md`; identity: `context/changes/engine-store-faults/change.md`
- Audit: `context/audits/observability/2026-11-18_2307-recipients-test-mail-silent-fallback-alarms.md` (§ 5, § 6)
- Format examples: `context/archive/2026-11-18-silent-fallback-alarms/plan.md`, `context/archive/2026-11-23-portal-client-errors/plan.md`
- Precedents: `deploy/readiness-fixtures.ts` (`READINESS_FIXTURES`), `src/core/portal/log.ts` `describeDbError`, `logConfigProblems`
- No `context/foundation/lessons.md` exists (checked); no lesson applied.

## Open Risks & Assumptions

- A nodemailer error with a non-`Error` name or a lower-case code gets no tail (by `describeDbError`'s rule) — accepted,
  the line still has `smtp=` when a reply code exists.
- Advisory detection relies on the daily alert line staying in the alert unit's journal window (`mode_alert`: the
  invocation id, else the last 6 h); missing line → the error subject (safe default).
- Between deploy and reinstall the OB-223 miss and the `cmd_runs` crowding persist (pre-existing).

## Known risks

- (plan review F3) The split `cmd_runs` portal tail prints the non-`client_error` lines first and the `client_error`
  lines after them, so the relative journal order between the two groups is lost; timestamps are not printed either.
  Accepted: the header comment names the split; a reader correlating a client error with a server line uses
  `journalctl` on the server.
- (plan review F2) A Friday run that fell back to `MAIL_TO` but sent (exit 0) prints `alert=no reasons=recipients-store`
  and mails nothing (the exit code alone decides the Friday alert, unchanged); the reason is visible only in
  `ssh ad-ops runs` and `runs.db`. Escalating it is out of scope (same family as the deferred OB-221 escalation).

## Autonomous decisions

- **Three phases, all `tdd`, all `Full e2e in phase gate: no`.** Rejected: a separate docs phase; an E2E phase. Why:
  no rendered UI, copy or route response changes (the test-mail action returns the same form codes); the seam sweep
  rides the last phase as the contract requires. Would change: plan review finding a form state change (then Phase 1
  gets `yes`).
- **Fixture module `deploy/engine-line-fixtures.ts` with EREs, alert-line patterns and old/new sample lines.** Rejected:
  literals in each test file. Why: one place for both sides, as `READINESS_FIXTURES`. Would change: a simpler
  equivalent proof found in review.
- **Advisory copy and Friday sentences as written in Phase 2.** Rejected: leaving the subject unchanged. Why: research
  proposal, Polish, tool and token names English; no kit source → `[human]` row 2.6. Would change: owner wording.
- **Tail at the end of the `summarise:` header**, **no `recipients=` on the action catch line**, **CLI exempt from the
  cap**, **OB-221 escalation deferred**, **OB-229 folded in (`daily:30`, `friday:12`)**, **split `client_error` tail**,
  **Friday record keeps no `--alert`** — research decisions 2–10 (`research.md` §§ 2–7 and the research step's
  handoff § 6 at commit `ceda813`), carried unchanged; their reversal conditions stand there.
- **Advisory subject only on status `2`** (research decision 10). Would change: an advisory-only run ending with
  another code.
- Skill's interactive steps (complexity confirmation, questions, phase approval, clipboard) skipped: unattended run;
  answers from research, `change.md`, the handoff and the step prompt. Roadmap untouched (non-roadmap change).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Fault tails on engine and portal lines, CLI test mail off the cap

#### Automated

- [x] 1.1 New rows (fault carry, guardStore real fault, test-mail faults and missing=, CLI cap skip and no store file, line tails, action catch without recipients=) written first, seen red, green after — 799be5e
- [x] 1.2 Rollback rows: new image lines × current (= previous) wrapper EREs record the same reasons as old image lines — 799be5e
- [x] 1.3 Privacy rows: address-bearing SMTP message and path-bearing store message never reach a line — 799be5e
- [x] 1.4 Deliberate breaks: recipients drops e, guardStore invented code, CLI claims the slot, tail before settings= — each red then restored — 799be5e
- [x] 1.5 grep SETTINGS_UNREADABLE in src/ empty — 799be5e
- [x] 1.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green; E2E skipped — 799be5e

#### Manual

- [x] 1.7 [reviewer] No tail from describeError or a message; missing= names only; action form state unchanged for every result — impl-review 6eaeb17

### Phase 2: Reason-aware failure mail (OB-221, OB-215 mail half)

#### Automated

- [x] 2.1 New rows (advisory subject/intro per token and both, error subject for mixed/status 3/status 1/no line/other unit, last line wins, Friday sentences, check unchanged) written first, seen red, green after — 9687e76
- [x] 2.2 Rollback rows: previous-wrapper journal → advisory mail works, Friday intro unchanged; new-wrapper journal → Friday sentences — 9687e76
- [x] 2.3 Sync row: bash only_advisory_reasons set equals ADVISORY_REASONS; import guard: no non-test src/core or src/lib file but manual/status.ts imports deploy/ — 9687e76
- [x] 2.4 Deliberate breaks: status ignored, first line instead of last, token added to the bash case in a temp copy — each red then restored — 9687e76
- [x] 2.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green; E2E skipped — 9687e76

#### Manual

- [x] 2.6 [human] Owner accepts the advisory subject „AI Digest — ostrzeżenie: <tokeny> (dzienny run wykonany)”, the intro „Codzienny run się wykonał i stempel last-daily-ok jest świeży; ten alarm jest doradczy.” and the four reason sentences — decyzja właściciela 2026-11-23: akceptuje bez zmian
- [x] 2.7 [reviewer] Subject built only from regex-matched tokens and the redacted status — impl-review 6eaeb17

### Phase 3: Friday reasons line, regex, ops view and the seam sweep (OB-215, OB-223, F4, OB-229)

#### Automated

- [x] 3.1 New rows (Friday line yes with reasons / yes without / no with reasons / no, none on weekday gate, sent rejected=1, cmd_runs crowding 5 + 10, daily 30 / friday 12) written first, seen red, green after — 137a931
- [x] 3.2 Rollback-safety rows of the image × wrapper table over deploy/engine-line-fixtures.ts — 137a931
- [x] 3.3 Deliberate breaks: regex reverted, Friday line dropped, single tail -n 20 — each red then restored — 137a931
- [x] 3.4 install-ops.test.sh container test green (Docker, sandbox disabled) — 137a931
- [x] 3.5 shellcheck over the AGENTS.md file set clean (Docker, sandbox disabled) — 137a931
- [x] 3.6 Seam sweep greps: no „counted against the daily cap”; friday:12 and client_error in ad-ops-root and AGENTS.md; every backticked AGENTS.md path exists — 137a931
- [x] 3.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green; E2E skipped — 137a931

#### Manual

- [x] 3.8 [reviewer] (CI at ship) ci-local ops-check log shows `::: shellcheck (21 files)` with no SC finding for ai-digest-run.sh / ad-ops-root and ends `ALL PASSED` — CI ci-local@c5f543d (ops-check: shellcheck 21 files incl. both, no SC line, ALL PASSED; image job success, image-smoke ALL PASSED)
- [x] 3.9 [reviewer] Seam sweep: AGENTS.md, runbook §§ 7, 15, 16, 17, comments and follow-ups match the code; no address or host name — impl-review 6eaeb17
- [x] 3.10 [human] Post-ship: reinstall deploy/ after the verified deploy (orchestrator, runbook § 15); after Friday 2026-11-27 ssh ad-ops runs shows the run: mode=friday alert= line — zweryfikowane 2026-12-04: `ssh ad-ops runs` 2026-12-04T05:00:06Z `run: mode=friday alert=no` (W48 27.11 też wysłane)
