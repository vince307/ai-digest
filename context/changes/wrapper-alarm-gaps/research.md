---
date: 2026-11-23T21:44:13+01:00
researcher: Claude (autonomous run 2026-11-23-audit-fixes-2, /10x-research step)
git_commit: 8f607f5
branch: feat/wrapper-alarm-gaps
repository: ai-digest
topic: "wrapper-alarm-gaps: mechanisms for 16 observability findings (audits 2026-11-18 and 2026-11-23 evening)"
tags: [research, wrapper, ai-digest-run.sh, ad-ops-root, run-send, run-notify-failure, settings-store, recipients]
status: complete
last_updated: 2026-11-23
last_updated_by: Claude (autonomous run)
---

# Research: wrapper-alarm-gaps

**Date**: 2026-11-23T21:44:13+01:00 · **Git Commit**: 8f607f5 · **Branch**: `feat/wrapper-alarm-gaps` · **Repository**: ai-digest

Anchors are `file` + `symbol` (run rule: never line numbers). Audit ids carry their report date: **(11-18)** =
`context/audits/observability/2026-11-18_2307-recipients-test-mail-silent-fallback-alarms.md`, **(11-23e)** =
`context/audits/observability/2026-11-23_1923-portal-client-errors-engine-store-faults.md`.

## Research Question

From `change.md` (findings table, open unknowns, triggered follow-ups): for each of the 16 in-scope findings, which
mechanism closes it, where new markers live (wrapper stamp files vs `runs.db`), how the Friday/check run can know that
recipients were ignored by a pre-S-09 image (OB-213), which field orders keep the wrapper greps valid, whether the
engine image is affected per phase (binding lesson: `src/core` imports of `src/lib` or `deploy/` need Dockerfile
copies), and a coarse phase grouping with drivers.

## Summary

1. **Markers live in wrapper files under `$APP_DIR` (`/opt/ai-digest/`), not in `runs.db`; no migration.** `mode_check`
   never reads `runs.db` today: `deploy/systemd/ai-digest-run.sh` `record_run` is the only `runs.db` touch (a write,
   through the engine's `record-run` container), and no CLI command reads reasons back. A reader would be a new engine
   command plus one more container inside the check's documented 600 s budget (`mode_check` comment: 580 s already
   spent). The established pattern is a root-owned stamp file: `last-record-failed` (`record_run` writes,
   `record_failed_line` reads with a 7-day window), `last-daily-ok`, `last-backup-ok`, all read by `stamp_line`.
2. **OB-213 (11-18)**: the Friday run cannot know the image is "pre-S-09" by sha, and does not need to. A pre-S-09
   `send` prints no `^send: recipients=` line (comment in `friday_alerts`; `src/core/run-send.ts` `runSend` prints it
   first in every current run). Recommended rule, wrapper-only: in `friday_alerts`, when the `send` output has a
   `^send: week=… sent` line but no `^send: recipients=` line, and either the marker `$APP_DIR/recipients-configured`
   (written by the wrapper whenever a current image printed `recipients=data`, removed on a clean `recipients=env`
   without `store=`) or the file `$APP_DIR/root/data/settings.db` exists, add `check_fail recipients-ignored`. The
   existing older-image alarm (`deploy_line` → `check_fail older-image` in `mode_check`) names the image only, and the
   check timer fires on Fridays at 09:15 (`ai-digest-check.timer` `OnCalendar`), after the 06:00 send. **Critical
   coupling**: an old image's `send` exits 0, and `mode_friday` mails only when `WORST > 0`, so a reason alone would
   give `alert=no reasons=recipients-ignored` and **no mail**. `mode_friday` must raise `WORST` to at least 1 whenever
   `RUN_REASONS` is non-empty (the rule `mode_check` already applies). That also settles OB-243 (11-23e).
3. **Image affected**: yes for the core phases (`src/core/run-send.ts`, `settings/recipients.ts`,
   `settings/test-mail.ts`, `settings/effective.ts`, `run-summarise.ts`, `run-notify-failure.ts`, `portal/log.ts`),
   but **no Dockerfile/.dockerignore change** is needed if the plan adds no new import edge: `src/core/portal/log.ts`
   already imports `src/lib/client-error.ts` (`NAME`), and the runtime stage already copies `src/lib`. New shared grammar
   should extend `deploy/engine-line-fixtures.ts` (already copied into the `portal-build` stage and whitelisted in
   `.dockerignore`); a **new** `deploy/*-fixtures.ts` imported by a `src/core` test would need both a `COPY` in the
   `portal-build` stage and a `!deploy/<file>` line in `.dockerignore` (next build type-checks the tests it includes).
4. **No rendered UI or route changes** in any proposed phase → `Full e2e in phase gate: no` everywhere. Portal-visible
   effect is limited to the ` | Name CODE` tail text of `portal:` lines (OB-241).

## Detailed Findings

### Where the wrapper reads and writes state today

- `deploy/systemd/ai-digest-run.sh` `record_run`: the only `runs.db` path; runs `record-run` in a container, captures
  output, writes `$APP_DIR/last-record-failed` on failure. `record_failed_line` reads that stamp in `mode_check`.
- `stamp_line <file> <label> <max h> <owner>`: prints `run: mode=$MODE <label>=<N>h[ stale]|missing|invalid`, non-zero
  when absent, invalid or older than `<max h>`. Reusable for any epoch stamp (an "age since first warning" stamp reads
  as `stale` exactly when the warning has persisted too long; call it only when the file exists, because `missing`
  returns non-zero).
- `daily_alerts`, `friday_alerts` run inside `step` because the capture file `OUT_FILE` is deleted at the end of `step`;
  any new grep on engine output must live there (or be called from there).
- `deploy/ops/ad-ops-root` `cmd_runs`: passes every `^run: mode=<m> ` line of tag `ai-digest-run` (tails per mode:
  daily 30, check 14, friday 12, backup 8, alert 6, manual 10), printable ASCII, cut at 300 characters. Engine lines
  (`summarise:`, `send:`) never pass. So any value the wrapper prints on its own `run:` line reaches
  `ssh ad-ops runs` without an `ad-ops-root` change, provided the wrapper prints validated words only.
- `src/core/run-record-run.ts`: reason tokens `TOKEN = /^(?!sk-)[a-z0-9-]{1,40}$/`, `MAX_REASONS = 16`. New tokens
  (`recipients-ignored`, `settings-lost`, `settings-store-repeat`, `systemctl-unknown`, `backup-stamp`) fit; the
  portal shows raw tokens (no copy table found under `src/` for `pull-stamp`/`settings-store`: grep over `src`,
  `deploy`, `scripts`, `tests` hits only `run-notify-failure.ts`, its test, `engine-line-fixtures.ts`, the wrapper, its
  test, `ad-ops.test.ts` and the runbook).

### Recipients (OB-213, OB-214, OB-222, OB-230, OB-244, OB-245)

- **OB-213 (11-18)** — see Summary 2. Evidence: `friday_alerts` greps only `RECIPIENTS_STORE_ERE` and
  `SENT_REJECTED_ERE`; `mode_friday` prints `alert=yes` only for `WORST > 0`; `ai-digest-friday.service` has no
  `SuccessExitStatus` (comment in `mode_friday`). The marker condition is preferred to sha knowledge: a rollback
  replaces `APP_TAG` only, the installed wrapper stays current, so the new grep runs against the old image's output.
  `settings.db` existence alone over-approximates (the file exists after any `/settings` save, including the test-mail
  cap row `claimTestMailSlot`); the over-approximation only fires after a rollback to a pre-S-09 image, where the mail
  really went to `MAIL_TO` only, so the false-positive cost is one explained mail. Requiring a `sent` line keeps a
  Friday with "already sent; nothing sent" quiet. Mail sentence: DESIGN-GAP proposal 1 of `change.md`.
- **OB-214 (11-18)** — `run-send.ts` `runSend` knows `storeFault`; `sendOneWeek` builds the `sent` line. Add
  ` list_missed=yes` when `storeFault` (the week went to the `MAIL_TO` fallback). **Field order**: the wrapper ERE
  `SENT_REJECTED_ERE` = `^send: week=[0-9]{4}-W[0-9]{2} sent( .*)? rejected=[1-9][0-9]*$` requires ` rejected=<n>` to
  end the line, so every new field goes **between `response="…"` and ` rejected=`**:
  `send: week=<w> sent[ message_id=…][ response="…"][ list_missed=yes][ rejected_idx=<i,j>][ rejected=<n>]`. Runbook
  step (`deploy/README.md` § 15, Adresy digestu paragraph): after repairing the store run `pnpm run send <week>`
  (explicit send is the only re-send path: `runSend` explicit mode skips `refuse`).
- **OB-222 (11-18)** — `sendOneWeek` counts `info.rejected.length`. Positions: 1-based index in `list` (already
  lower-cased by `src/core/mail/recipients.ts` `parseRecipients`), compared lower-case; an address not found in `list`
  is left out of `rejected_idx` (the count stays authoritative). No address is printed. Test in `run-send.test.ts`
  plus a fixture line in `deploy/engine-line-fixtures.ts` proving `SENT_REJECTED_ERE` still matches.
- **OB-230 (11-18)** — `run-notify-failure.ts` `runNotifyFailure` masks `config.*` and `SECRET_ENV` only. The alert
  container mounts **no engine root**: `ai-digest-run.sh` `alert_container` runs with `--env-file secrets.env` and no
  `-v`, so `/srv/ai-digest` (image `ENV AI_DIGEST_ROOT`) does not exist and `effectiveRecipients` would answer `absent`.
  Closing it needs both: (a) `alert_container` gains `-v "$APP_DIR/root:/srv/ai-digest"` exactly as `step` and
  `record_run` mount it (read-write: `src/core/db/open.ts` `openDatabase` sets `journal_mode = WAL` and
  `src/core/db/settings.ts` `handle` opens through `openDatabase` with migrations, so a `:ro` mount would fail the open
  and mask nothing); (b) `runNotifyFailure` adds the stored list to the masked values via
  `effectiveRecipients({ AI_DIGEST_ROOT: root, MAIL_TO })` (it never throws: every fault returns a fallback). Cost
  bound: at most 3 reads × `busy_timeout` 5 s inside the alert's 120 s `timeout`. `src/core/cli.ts` resolves `root`
  before `notify-failure` and loads `root/.env` (ENOENT ignored), so the mount also makes a server `root/.env` (none is
  expected) visible to the alert. Rejected alternative: masking every address-shaped string (would also hide
  `message_id` values and the `MAIL_FROM` context the owner reads).
- **OB-244 (11-23e)** — `settings/test-mail.ts` `sendTestMail` returns `refused/store` for both sources before the
  send. `effectiveRecipients` already returns `list: [MAIL_TO]`, `source: "env"` with the store word and `fault` on a
  store fault (`settings/recipients.ts` `fallback`). Fix: for `source: "cli"` continue with that list and carry
  `store` + `fault` in the result; `run-test-mail.ts` `runTestMail` prints ` store=<w>` and the existing ` | Name CODE`
  tail. The portal (`fallback: "none"`, `source: "portal"`) keeps refusing; `TEST_MAIL_CODES` unchanged.
- **OB-245 (11-23e)** — `effectiveRecipients`: `settingsDbPath(env) === null` → `fallback(env, "unreadable")`. Add the
  word `no_root` to `EffectiveRecipients["store"]`. Readers of the word: `run-send.ts` (`storeFault` = not `ok|absent`,
  so `no_root` floors exit 1 and prints `store=no_root`), `run-settings.ts` `show` (prints any non-`ok|absent` word),
  `test-mail.ts` (refusal or, after OB-244, CLI fallback), and the wrapper ERE `RECIPIENTS_STORE_ERE`
  (`store=(too_new|unreadable|invalid)`) which must learn it; recommended allow-list spelling:
  `^send: recipients=env .*store=[a-z_]{1,20}( |$)` (a `store=` word appears only on a fault). In production the root
  is never null (image `ENV AI_DIGEST_ROOT=/srv/ai-digest`), so this is a correctness fix for the CLI path.
  `FRIDAY_SENTENCE["recipients-store"]` says "nieczytelna"; it stays acceptable for `no_root` (owner copy unchanged).

### Settings store (OB-219, OB-225, OB-226, OB-235, OB-238, OB-241)

- **OB-219 (11-18)** — `daily_alerts` greps the deny-list `SUMMARISE_SETTINGS_ERE`
  (`^summarise: .* settings=(too_new|unreadable)( |$)`). Allow-list: extract the word after ` settings=` (bash
  `[[ =~ ]]` on the header line, or an ERE `settings=([a-z_]+)`), reason `settings-store` for anything but
  `ok|absent`. A header with no `settings=` at all (pre-S-07 image) adds nothing. Configured marker:
  `$APP_DIR/settings-configured` written when the header says `settings=ok`; a later `settings=absent` with the marker
  present adds an advisory reason. Recommended new token `settings-lost` (the existing `ADVISORY_SENTENCE` speaks of
  "nieczytelny albo nowszy", which does not fit a missing file; DESIGN-GAP proposal 6) rather than reusing
  `settings-store`. No engine change; no portal action deletes `settings.db` (writers only create or update), so
  `absent` after `ok` means the file was lost. Limitation: a server rebuilt from backup without `/opt/ai-digest`
  stamps starts unmarked (quiet until the next `ok`).
- **OB-225 (11-18)** — `settings/effective.ts` `effectiveSummariseConfig`: `BUSY_RETRIES = 2`, re-reads without sleep;
  each read can wait `busy_timeout` 5 s (`open.ts`), so ≈15 s worst case. Add `retries` to
  `EffectiveSummariseConfig` and print ` settings_retry=<n>` (only when > 0) **immediately before ` settings=`** in the
  `run-summarise.ts` header, so `settings=<w>[ | Name CODE]` stays last (`settingsFaultTail`). ` settings_retry=` does
  not match the ` settings=` grep (the character after `settings` is `_`). `settings/recipients.ts` has its own silent
  `BUSY_RETRIES = 2` loop (not named by the audit; the plan may print a retry count on `send: recipients=` too, at the
  same position rule: before ` store=`/tail).
- **OB-226 (11-18)** — in `daily_alerts`, `if ((rc >= 2)); then add_reason "$name-exit$rc"; return 0; fi` precedes the
  settings grep. Move the summarise settings check above that return (it already sits above the `rc == 1` return).
- **OB-235 (11-23e)** — the check timer fires on Fridays only (`ai-digest-check.timer` `OnCalendar=Fri … 09:15`), so a
  "repeat" reader runs weekly. Recommended: the daily run writes `$APP_DIR/settings-store-since` (epoch) the first
  night `settings-store` or `settings-lost` is added and the file is absent, and removes it on a night whose header
  says `settings=ok|absent` with no reason; `mode_check` calls `stamp_line … settings_store_since 72 0` only when the
  file exists and adds `check_fail settings-store-repeat` when it is `stale` (≥ 3 nights, mirroring the `pull_ok` 30 h
  daily → 72 h check escalation). Rejected: `runs.db` N-of-7 (no reader exists; new CLI command + container in the
  check budget). Check-mail wording: DESIGN-GAP proposal 3 (`INTRO["ai-digest-check.service"]`).
- **OB-238 (11-23e)** — wrapper route chosen over `cmd_runs` pass-through: on `settings-store` the wrapper takes the
  text after the last ` | ` of the header, accepts only `^[A-Za-z][A-Za-z0-9_]{0,40}( [A-Z][A-Z0-9_]{0,40})?$`
  (the `cmd_runs` portal tail shape) and prints `run: mode=daily settings_fault=<CODE|Name|none>` (one word: the code
  when present, else the name); the same for `send: recipients=env … store=` → `run: mode=friday store_fault=<…>`.
  These are separate `run:` lines: `DAILY_ALERT_LINE_RE` and `FRIDAY_REASONS_LINE_RE` in `run-notify-failure.ts` are
  `$`-anchored, so extra fields on the reasons lines would break the mail subject parser of the running image. No
  `ad-ops-root` change; `record_run`'s own `cause=` extraction is the precedent for the validation.
- **OB-241 (11-23e)** — `src/core/portal/log.ts` `describeOne`/`describeDbError`: one cause level, only when the top is
  generic `Error` without code; non-Error throws read `Error`; `AggregateError.errors` ignored. Recommended: top coded →
  top; else walk `cause` (bound 5, cycle-safe by the bound) and `errors[0]` of an `AggregateError` to the first coded
  error and return its `Name CODE`; with none coded keep today's name rule; a non-`Error` value (top or link) is
  `NonError`. Callers: `run-send.ts`, `run-summarise.ts` `settingsFaultTail`, `run-test-mail.ts`,
  `settings/operations.ts` `failed`, every `portalLog({ error })`. `NonError` fits both the `cmd_runs` tail regex and
  `src/lib/client-error.ts` `NAME`. Existing tests asserting a bare `Error` tail for a non-Error throw must change in
  the same phase (`settings/test-mail.test.ts` asserts `Error ${code}` for a coded fault — unaffected).

### Ops units and backups (OB-220, OB-227, OB-228, OB-243)

- **OB-220 (11-18)** — `manual_path_line` returns `[[ "$ac" == active ]]` when enabled and ignores `orphan`. The
  premise "the check holds the run lock" does not delay pickup: `mode_manual` refuses at once
  (`scheduled-run-active`) while `ai-digest-check.service` is active, which removes the request. What does delay a
  healthy pickup is a manual run already in progress: `DirectoryNotEmpty=` cannot start the running
  `ai-digest-manual.service` again, so a second request waits up to its `TimeoutStartSec=25min` (1500 s). Recommended:
  orphan threshold while `active` = 1800 s (a second constant beside `NOT_PICKED_UP_SECONDS`), orphan alarms in every
  state; the line format may gain nothing (the threshold is internal) so `ad-ops-root` `cmd_status`
  `manual_path_orphan=` (60 s) is unaffected.
- **OB-227 (11-18)** — empty `systemctl` output maps to `unknown` in `manual_path_line` and to "not enabled" in
  `mode_daily`/`mode_check` (`is-enabled ai-digest-backup.timer == enabled`). `systemctl is-enabled` prints a word
  (`disabled`, `masked`, …) even with a non-zero exit, so empty output means systemctl itself failed. Recommended
  token `systemctl-unknown`: `check_fail` in `mode_check` (from `manual_path_line` `en=unknown` and the backup-timer
  probe), advisory `add_reason` in `mode_daily` (the engine ran; the stamp is still written). `timer_line` already
  fails on `unknown` for the daily/friday timers.
- **OB-228 (11-18)** — server side is sufficient: `mode_backup` writes `$APP_DIR/last-backup-ok` at 03:30
  (`ai-digest-backup.timer`), the daily run starts 05:00, so a healthy night reads ≈1.5 h. In `mode_daily`, beside the
  `pull_ok` probe (same `is-enabled` guard): `stamp_line "$APP_DIR/last-backup-ok" backup_ok 30 0 || add_reason
  backup-stamp` (advisory). One missed night is caught the next morning; the Pi script (`deploy/home/ai-digest-pull.sh`
  ack of `target="${latest:-${newest:-}}"`) stays unchanged, so no device copy is needed. Sentence: DESIGN-GAP 5.
- **Advisory set parity**: `only_advisory_reasons` (bash) must equal `ADVISORY_REASONS` (`run-notify-failure.ts`); the
  test "the bash advisory set equals ADVISORY_REASONS" in `run-notify-failure.test.ts` reads the real script. Every
  advisory token added (`settings-lost`, `systemctl-unknown`, `backup-stamp`) therefore changes the image (TS) and the
  wrapper in the same phase, and needs an `ADVISORY_SENTENCE` entry (a `[human]` DESIGN-GAP row). Running an older
  image after a rollback, a new token makes the daily subject fall back to "błąd" (mixed/unknown tokens), which is a
  safe degrade.
- **OB-243 (11-23e)** — `run-send.ts` `floor = storeFault ? 1 : 0` makes `alert=no reasons=recipients-store`
  unreachable; `recipients-rejected` returns code 1 too. With OB-213's raise-`WORST` rule the `alert=no reasons=`
  branch becomes unreachable for every reason; keep `FRIDAY_REASONS_LINE_RE` tolerant (older journals), simplify the
  `mode_friday` comment and fix `deploy/README.md` (the sentence "`alert=no reasons=recipients-store`: … więc bez
  maila" in the Adresy digestu paragraph of § 15).

### Shared fixtures (deploy/*-fixtures.ts pattern)

- `deploy/engine-line-fixtures.ts`: EREs spelled exactly as the script; `ai-digest-run.test.ts` asserts
  `script` contains `grep -qE '<ERE>'` for `SUMMARISE_SETTINGS_ERE` and `RECIPIENTS_STORE_ERE`; `run-send.test.ts` and
  `run-summarise.test.ts` assert produced lines match. It re-exports `ADVISORY_REASONS`, `DAILY_ALERT_LINE_RE`,
  `FRIDAY_REASONS_LINE_RE` from `src/core/run-notify-failure.ts` (runtime keeps its own copy; the runtime image ships no
  `deploy/`). Extend it with: the allow-list settings ERE (or a header-word extractor pattern), the `no_root`-aware
  recipients ERE, `sent` lines with `list_missed=`/`rejected_idx=`, the "no `recipients=` line" old-image `send`
  output, the `settings_retry=` header, and the tail shape for `settings_fault=`/`store_fault=`.
- `deploy/readiness-fixtures.ts`, `deploy/manual-fixtures.ts` are the other two instances (readiness grammar for
  `ad-ops-root` and the wrapper; manual-run grammar).

## Code References

- `deploy/systemd/ai-digest-run.sh` — `daily_alerts`, `friday_alerts`, `only_advisory_reasons`, `mode_daily`,
  `mode_friday`, `mode_check`, `manual_path_line`, `stamp_line`, `record_run`, `record_failed_line`, `deploy_line`,
  `alert_container`, `mode_alert`, `mode_manual`, `NOT_PICKED_UP_SECONDS`.
- `deploy/ops/ad-ops-root` — `cmd_runs` (per-mode `run:` tails; portal tail regex).
- `deploy/engine-line-fixtures.ts` — `SUMMARISE_SETTINGS_ERE`, `RECIPIENTS_STORE_ERE`, `SENT_REJECTED_ERE`,
  `OLD_IMAGE_LINES`, `NEW_IMAGE_LINES`.
- `deploy/systemd/ai-digest-check.timer`, `ai-digest-manual.path`, `ai-digest-manual.service` (`TimeoutStartSec`).
- `src/core/run-send.ts` — `runSend` (`storeFault`, `floor`, recipients line), `sendOneWeek` (`sent` line).
- `src/core/settings/recipients.ts` — `effectiveRecipients`, `fallback`, `BUSY_RETRIES`.
- `src/core/settings/test-mail.ts` — `sendTestMail`; `src/core/run-test-mail.ts` — `runTestMail`.
- `src/core/settings/effective.ts` — `effectiveSummariseConfig`, `BUSY_RETRIES`; `src/core/run-summarise.ts` —
  `settingsFaultTail`, the `summarise:` header in `runSummarise`.
- `src/core/run-notify-failure.ts` — `ADVISORY_REASONS`, `ADVISORY_SENTENCE`, `FRIDAY_SENTENCE`, `INTRO`,
  `DAILY_ALERT_LINE_RE`, `FRIDAY_REASONS_LINE_RE`, `runNotifyFailure` (redaction values).
- `src/core/portal/log.ts` — `describeOne`, `describeDbError`; `src/lib/client-error.ts` — `NAME`.
- `src/core/db/settings.ts` — `settingsDbPath`, `handle`, `readHandle`, `readRecipientsRow`, `readSettingsState`.
- `src/core/run-record-run.ts` — `TOKEN`, `MAX_REASONS`.
- `Dockerfile` (`portal-build` stage copies `deploy/manual-fixtures.ts`, `deploy/engine-line-fixtures.ts`; runtime stage
  copies `src/core`, `src/lib`), `.dockerignore` (`!deploy/…` whitelist).

## Architecture Insights

- The wrapper is the alarm brain; the engine only prints fixed-word lines. Every new signal follows: engine line →
  shared ERE in a `deploy/*-fixtures.ts` → wrapper grep inside `step` → reason token → `record_run` + mail subject /
  sentence in the image's `run-notify-failure.ts`.
- The wrapper is host-installed (`install-ops.sh`), the engine is per-image; after a rollback a new wrapper reads an old
  image's lines. Designs must hold for both directions (old wrapper + new image until the reinstall; new wrapper + old
  image after a rollback). Field-order rules above keep old greps matching new lines.
- Stamps under `$APP_DIR` survive a lost `root/data` and a rollback; that is exactly what OB-213 and OB-219 need.

## Historical Context (from prior changes)

- `change.md` decision 5 (markers as wrapper files, no migration): **supported** — no `runs.db` reader exists.
- `change.md` decision 3 (OB-213 recipients half in scope): **supported** — `deploy_line` alarms on the image only;
  Friday mail stays silent on exit 0.
- `change.md` decision 4 (OB-228 server side): **supported** — `last-backup-ok` vs the 05:00 daily distinguishes a
  stalled backup from a normal night.
- `change.md` research item "orphan threshold while active vs the check's lock": **partly contradicted** — the check's
  lock does not delay pickup (`mode_manual` refuses immediately); the real bound is a running manual service (1500 s).
- `change.md` OB-243 option "keep or drop the `alert=no reasons=` branch": resolved by the OB-213 coupling (raise
  `WORST`).
- Archived `2026-11-23-engine-store-faults` follow-ups "OB-221 escalation half" (= OB-235) and
  "`alert=no reasons=recipients-store`" (= OB-243): both fire here, per `change.md`.

## Related Research

Not applicable beyond the two audit reports cited above.

## Open Questions (plan decisions, not evidence gaps)

1. Token names (`recipients-ignored`, `settings-lost`, `settings-store-repeat`, `systemctl-unknown`, `backup-stamp`)
   and which are advisory: recommended above; the plan fixes them.
2. Whether `send: recipients=` also gets a retry count (`recipients.ts` `BUSY_RETRIES`) — not required by the audit.
3. The six Polish mail sentences — DESIGN-GAP `[human]` rows (owner).
4. Proposed coarse phases (each vertical and testable; no phase touches rendered UI or routes → `Full e2e in phase
   gate: no`):
   - **P1 `describeDbError` and recipient words** (OB-241, OB-245, OB-244) — `tdd`; image yes, no Dockerfile change.
   - **P2 Friday recipients** (OB-214, OB-222, OB-213, OB-243 code half; `sent` line fields, recipients ERE allow-list,
     `recipients-configured` marker, raise `WORST`, `store_fault=` line of OB-238) — `tdd`; image yes (`run-send.ts`,
     `run-notify-failure.ts` sentence); wrapper + `engine-line-fixtures.ts` in the same phase (parity test).
   - **P3 Daily settings store** (OB-219, OB-225, OB-226, OB-235, `settings_fault=` line of OB-238; advisory
     `settings-lost`) — `tdd`; image yes (`effective.ts`, `run-summarise.ts`, `ADVISORY_REASONS`).
   - **P4 Ops units and backups** (OB-220, OB-227, OB-228; advisory `systemctl-unknown`, `backup-stamp`) — `tdd`
     (wrapper DRY_RUN tests); image yes only for `ADVISORY_REASONS`/sentences.
   - **P5 Failure-mail masking** (OB-230: `alert_container` mount + `runNotifyFailure` stored-list masking) — `tdd`;
     image yes.
   - **P6 Runbook and guides** (`deploy/README.md` §§ 15, 17, 18: OB-214 re-send step, OB-243 drift, new tokens,
     lines and stamps; wrapper header comment; AGENTS.md) — `impl`; image no.
   Every phase touching `deploy/` triggers the post-deploy reinstall (runbook § 15), never Friday 05:00–09:15 Warsaw.
