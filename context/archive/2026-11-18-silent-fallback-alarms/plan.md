# silent-fallback-alarms Implementation Plan

## Overview

Close four silent failure paths found by the 2026-11-18 observability audit (PR #97) and the 2026-11-18 home-device
incident, scope fixed by the owner on 2026-11-18 („Slice poprawek przed S-09”, `change.md` § Source):

- **OB-165 (critical)** — a `settings.db` that is `too_new` or `unreadable` (including a transient `SQLITE_BUSY`) makes
  the nightly `summarise` run on the image prompt and model; only the header word `settings=` shows it and the daily
  wrapper never reads it on exit 0.
- **OB-189 (high; S-08 follow-ups 5–6)** — with `ai-digest-manual.path` disabled or stopped by its trigger limit, the
  first manual request is orphaned and every later click answers `busy` forever; nothing on the server reports the
  path unit.
- **OB-176 (high)** — pool-gate store faults log `usage_db=error | Error` / `settings_db=error | Error`: `StoreFault`
  keeps the code only in `cause`. OB-166 (the `settings.db` code dropped by `readSettingsState`) folds in.
- **Pull alarm (new)** — a failed home-device pull (2026-11-18 04:15, DNS) is seen only by the Friday check after 72 h.

## Current State Analysis

All claims re-checked in source in this step (anchors are symbols; `research.md` has the full trail).

- `readSettingsState` (`src/core/db/settings.ts`) returns `absent | too_new | unreadable | ok` and discards the caught
  error in both `catch` blocks. `effectiveSummariseConfig` (`src/core/settings/effective.ts`) copies the word into
  `store`; `runSummarise` prints it as the last header word `settings=<word>` (pinned by `run-summarise.test.ts`
  `/ settings=too_new$/`). `openDatabase` already sets `busy_timeout = 5000`.
- `daily_alerts` (`deploy/systemd/ai-digest-run.sh`) returns early with `((rc == 1)) || return 0` before every grep, so
  a fallback night (exit 0) is never classified. `mode_daily` writes `last-daily-ok` only when `ALERT_REASONS` is empty.
- `stamp_line` hard-codes `run: mode=check <label>=…`. `mode_check` reads the pull stamp at 72 h, only when
  `ai-digest-backup.timer` is enabled; the check runs on Friday only.
- `requestManualRun` (`src/core/manual/request.ts`) answers `busy` when any listed run has `requestPresent &&
  !hasStateFile`, with no age bound. `view` (`src/core/manual/status.ts`) already ages such a request into
  `not_picked_up` after `NOT_PICKED_UP_MS` (60 000). `actionsDisabled` (`src/app/dashboard/manual-copy.ts`) disables
  both buttons on `pending`, `not_picked_up` and `running`. The E2E test „manual-run-state-visible: a request nobody
  picks up in time … blocks a second one” (`tests/e2e/manual-run.spec.ts`) pins the dead end.
- `mode_manual` keeps the oldest valid request and deletes the others as duplicates; it refuses a request older than
  `MANUAL_STALE_PAST` (120 s) as `stale`. The fake pickup `tests/e2e/support/manual-pickup.ts` sorts oldest first too.
- `mode_check` and `ad-ops-root` `cmd_status` say nothing about `ai-digest-manual.path`.
- `StoreFault` (`src/core/chat/guards.ts`) is `super(msg, { cause })`; `describeDbError` (`src/core/portal/log.ts`)
  reads only the top `name`/`code`.

## Desired End State

- `summarise` retries a `SQLITE_BUSY*` settings read up to two more times before degrading; a night that still ends on
  `settings=too_new|unreadable` mails (`run: mode=daily alert=yes reasons=settings-store`, exit 2) while the stamp
  `last-daily-ok` is still written.
- Every daily run with the backup timer enabled prints `run: mode=daily pull_ok=<N>h[ stale]|missing|invalid`; a stamp
  older than 30 h mails with reason `pull-stamp` (stamp still written). The Friday check keeps its 72 h line.
- A portal line for a pool-gate or settings fault ends `| SqliteError SQLITE_BUSY` (the cause's identity), and
  `/settings` logs `settings_db=unreadable | <Name CODE>`.
- An orphaned manual request older than 60 s no longer blocks: both buttons are enabled under „Serwer nie podjął
  żądania.”, a click writes a new request, and the wrapper (and the E2E fake pickup) picks the newest valid request.
- `ssh ad-ops status` prints `manual_path=`, `manual_path_active=`, `manual_path_result=`, `manual_path_orphan=`; the
  check prints `run: mode=check manual_path=<w> active=<w> result=<w> orphan=<yes|no>` and alarms `manual-path` when the
  unit is enabled but not active, or not enabled while an orphan sits in `requests/`.

### Key Discoveries:

- In WAL mode readers rarely see BUSY; realistic holders are a portal first-open migration or a settings write racing
  the 05:00 open. Each extra attempt gets SQLite's own 5 s wait again, so no sleep is needed (worst case ~15 s).
- `readSettingsState` serves synchronous portal request paths (`settingsProps`, `guardStore`, `settings/operations.ts`),
  so the retry belongs in the engine-only `effectiveSummariseConfig`.
- `MANUAL_STALE_PAST` (120 s) means an orphan picked later is refused `stale`; with oldest-first pick, a revived unit
  would refuse the orphan and delete the owner's fresh request with no state. Newest-first avoids that.
- `cmd_runs` files `run:` lines by mode prefix, so a daily `pull_ok=` line must say `mode=daily`.
- `prod-verify.sh` reads status keys by name, so new keys are ignored there; `install-ops.test.sh` loops over status keys
  and must learn the new ones.
- Earlier CI log (`scripts/ci-local.sh --log 4eebd995a3f3e0287b4a23228ab66aaa386a9b8a ops-check`) prints
  `::: shellcheck (21 files)` and `ALL PASSED`; those are the lines the `(CI at ship)` rows look for.

## What We're NOT Doing

- OB-178 (`bindUsage` fail-open on write-only failure): a gate-policy mechanism, not an identity edit; stays in the audit
  for the periodic batch. Every other finding of the 2026-11-18 audit (OB-167, OB-177, OB-179, OB-190 …) stays there too.
- No change to the `summarise` header words (the tests pin `settings=` as the last word); no new cause line on the CLI.
- No change to `deploy/home/ai-digest-pull.sh`, `deploy/ops/ad-backup` or the stamp format (nothing to copy to the
  device; the old wrapper's `stamp_line` keeps validating the stamp).
- Friday pull threshold stays 72 h (a 30 h Friday line would mail twice on the same morning).
- No daily `manual_path=` line (check and status only); no portal mount gated on the path unit.
- The run never installs, enables, starts or resets a unit; enabling `ai-digest-manual.path` stays the maintainer's step.
- No migration on any track (engine stays at `0008`; `settings.db`, `usage.db` and the rest unchanged).
- No new UI copy: „Serwer nie podjął żądania.” and both buttons stay as they are; only their enabled state changes.

## Implementation Approach

Five coarse phases, each green on its own. Phase 1 is the engine and portal side of the identity and the settings read
(image-only). Phase 2 is the daily wrapper (both new daily reasons, one stamp rule). Phase 3 opens the manual way out in
the portal and aligns the wrapper's pick (image + wrapper, rendered UI, so its gate runs the full E2E). Phase 4 makes the
path unit visible on the server and carries the seam sweep. Phase 5 is the browser journey of the way out, built on
Phase 3. Docs ride with the phase that changes the behaviour.

Rollback safety, per surface: image changes (Phases 1, 3) are read by the old wrapper unchanged; wrapper and `ad-ops-root`
changes (Phases 2–4) reach production only with the `[human]` reinstall of `deploy/` (runbook § 15) and run against the
old image without harm (spelled out per phase).

## Critical Implementation Details

- **The settings grep must sit before the rc-1 early return** in `daily_alerts`, and only for `summarise` with rc 0 or 1
  (rc ≥ 2 already alarms as `summarise-exit<rc>` and has no header).
- **Advisory reasons and the stamp.** `mode_daily` writes `last-daily-ok` when `ALERT_REASONS` is empty OR every reason is
  in the fixed advisory set `settings-store pull-stamp`; `alert=yes` and the exit ≥ 2 stay. The wrapper header and
  runbook § 15 sentence „stamp only on `alert=no`” change with it.
- **Pick order is a shared contract**: the wrapper (`mode_manual`) and the E2E fake pickup must agree (newest by id).
  `NOT_PICKED_UP_MS` and the wrapper's orphan bound must be the same 60 s, pinned through `deploy/manual-fixtures.ts`.

## Phase 1: Error identity and the settings read (OB-176, OB-166, OB-165 engine side)

Driver: tdd
Driver why: `describeDbError` ignores `cause`, `readSettingsState` drops the error and nothing retries BUSY; each has a failing row first.
Full e2e in phase gate: no

### Overview

`describeDbError` describes one `cause` level; `readSettingsState` keeps the caught fault; `effectiveSummariseConfig`
retries a BUSY read; the two `/settings` log sites pass the fault on.

### Changes Required:

#### 1. `describeDbError`

**File**: `src/core/portal/log.ts`

**Intent**: A `StoreFault` (or any wrapper error) logs its cause's identity instead of `Error`; covers all seven
`faultWord` call sites at once.

**Contract**: when the top error's `name` is exactly `Error` (a generic wrapper such as `StoreFault`), it has no
well-formed string `code` (`CODE` pattern) and its `cause` is an `Error`, return the description of the cause (same
`NAME`/`CODE` patterns, one level only, never a message). A top error with a valid `code` (e.g. `coded(…
MIGRATION_FAILED)` with a cause) keeps its own description, and so does a top error with a specific name (e.g. undici's
`TypeError: fetch failed` with an `Error` cause stays `TypeError`): `describeDbError` is the tail of every
`portalLog({ error })` site and of `failed()` in `settings/operations.ts` (about 25 files), not only the seven
`faultWord` sites, so the walk is limited to the generic name. Signature unchanged.

#### 2. `readSettingsState` keeps the fault

**File**: `src/core/db/settings.ts`

**Intent**: The callers can tell BUSY from CORRUPT and log the identity (OB-166).

**Contract**: `SettingsState` non-ok variants `too_new` and `unreadable` gain `fault: unknown` (the caught value, never
serialised by the store itself); `absent` and `ok` unchanged. Mapping of words unchanged (`DB_TOO_NEW` → `too_new`, any
other throw → `unreadable`).

#### 3. BUSY retry

**File**: `src/core/settings/effective.ts`

**Intent**: A transient lock does not degrade the night's prompt and model.

**Contract**: `effectiveSummariseConfig(env, deps?: { read?: (env) => SettingsState })`; while the state is `unreadable`
with a fault whose string `code` starts with `SQLITE_BUSY`, read again, at most 2 extra reads (3 in all), no sleep. The
returned `store` word is the last read's. Callers (`defaultRunSummariseDeps`, `run-settings.ts` `show`) unchanged.

#### 4. `/settings` log sites

**File**: `src/app/settings/settings-props.ts` (`settingsProps`)

**Intent**: The journal says why the store is unreadable.

**Contract**: the one existing `settings_db=too_new|unreadable` line (`settingsProps`) passes `{ error: state.fault }` to
`portalLog`, giving ` | <Name CODE>` (the tail `cmd_runs` already keeps). No copy, prop or status change.
`guardStore` (`src/core/settings/operations.ts`) is NOT a log site: it returns `failed()` with its own fixed codes
`DB_TOO_NEW`/`SETTINGS_UNREADABLE`, which reach the `settings_save=failed … | Error SETTINGS_UNREADABLE` tail; it stays
unchanged (the same page load's `settings_db=` line carries the fault's identity; plan review F1).

#### 5. Tests and docs

**File**: `src/core/portal/log.test.ts`, `src/core/db/settings.test.ts`, `src/core/settings/effective.test.ts` (or the
existing test homes), `src/core/chat/guards.test.ts`, `src/app/settings/settings-props.test.ts`; `AGENTS.md` (Settings
paragraph `settings_db=` words)

**Intent**: Pin identity, the fault carry, the retry and what must not move.

**Contract**:
- `describeDbError(new StoreFault("usage", Object.assign(new Error("x"), { name: "SqliteError", code: "SQLITE_BUSY" })))`
  = `SqliteError SQLITE_BUSY`; a cause with a URL in its message never shows it; a coded top error with a cause keeps its
  own code; a non-Error cause → `Error`; two levels deep → only one level read; a `TypeError` with an `Error` cause
  carrying a code stays `TypeError` (plan review F2).
- `readSettingsState` on a non-database file → `unreadable` with a fault whose `code` is `SQLITE_NOTADB`.
- `effectiveSummariseConfig` with an injected reader: BUSY, BUSY, ok → `store: ok` and stored prompt/model, 3 reads;
  BUSY ×3 → `unreadable`, 3 reads; `SQLITE_CORRUPT` → 1 read; `too_new` → 1 read.
- `settingsProps` on a non-database file logs `portal: settings_db=unreadable | SqliteError SQLITE_NOTADB`.
- `AGENTS.md`: `settings_db=<…>` lines carry ` | <Name CODE>`; pool-gate lines carry the store's identity.

### Success Criteria:

#### Automated Verification:

- New rows (StoreFault cause identity, fault carry SQLITE_NOTADB, BUSY retry counts, settings_db tail) written first and seen red, green after
- Byte identity: `describeDbError` of a plain coded error, of `coded(MIGRATION_FAILED)` with a cause, of a `TypeError` with a coded `Error` cause and of a non-Error value unchanged; `summarise` header ends `settings=<word>` as before (existing `run-summarise.test.ts` rows untouched)
- Deliberate breaks, each red then restored: (a) drop the cause walk → StoreFault rows red; (b) walk the cause even when the top code is valid → the MIGRATION_FAILED row red; (c) retry on every `unreadable` → the SQLITE_CORRUPT one-read row red; (d) no retry cap → BUSY ×3 row red (timeout or count). Meta-check: (a) runs the real `StoreFault` class, so it proves the guard's fault shape, not a hand-built object; the retry rows use an injected reader, so they prove the loop, not SQLite's lock behaviour (the NOTADB row covers the real reader)
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100 green; E2E skipped (`Full e2e in phase gate: no`); port 3100 free after

#### Manual Verification:

- [reviewer] Only `NAME`/`CODE` words reach a portal tail; `fault` is never printed raw; the retry lives only in the engine path (`effectiveSummariseConfig`), not in `readSettingsState`

**Implementation Note**: phase commit only on the local gate (contract § Verification). Rollback: image-only; an old
image logs `| Error` as today, an old wrapper never reads these lines.

---

## Phase 2: Daily alarms — `settings-store` and `pull-stamp`

Driver: tdd
Driver why: `daily_alerts` never reads `settings=` and `mode_daily` never reads the pull stamp; wrapper dry-run rows fail first.
Full e2e in phase gate: no

### Overview

Two new daily reasons on the one existing alarm path, an advisory set that still writes the daily stamp, and
`stamp_line` printing the caller's mode.

### Changes Required:

#### 1. Wrapper

**File**: `deploy/systemd/ai-digest-run.sh` (`daily_alerts`, `mode_daily`, `stamp_line`, header comment)

**Intent**: A fallback night and a stale pull mail the owner the next morning.

**Contract**:
- `daily_alerts`: for `summarise` with rc 0 or 1, before `((rc == 1)) || return 0`, a captured line matching
  `^summarise: .* settings=(too_new|unreadable)( |$)` adds reason `settings-store`. `ok`/`absent` quiet.
- `mode_daily`, after the `summarise` step and before the alert decision: when `systemctl is-enabled
  ai-digest-backup.timer` is `enabled`, `stamp_line "$PULL_STAMP" pull_ok 30 ad-backup || add_reason pull-stamp`; not
  enabled → no line, no reason.
- `stamp_line` prints `run: mode=$MODE <label>=…` (check output byte-identical because `MODE=check` there).
- Stamp rule: `last-daily-ok` is written when `ALERT_REASONS` is empty or every comma-separated reason is in the fixed set
  `settings-store pull-stamp`; the `alert=yes reasons=…` line, `RUN_ALERT=yes` and the exit ≥ 2 stay for any reason.
- Header comment: the alert rule lists both reasons and the advisory stamp rule.

#### 2. Tests

**File**: `deploy/systemd/ai-digest-run.test.ts`

**Intent**: Dry runs prove each reason, the stamp rule and the quiet states.

**Contract**: summarise output with `settings=too_new` (exit 0) → `reasons=settings-store`, exit 2, stamp written;
`settings=unreadable` with exit 1 and a `stopped:` line → `summarise-stopped,settings-store`, stamp not written;
`settings=ok`/`absent` → `alert=no`. Backup timer enabled + stamp 31 h old → `run: mode=daily pull_ok=31h stale`,
`reasons=pull-stamp`, exit 2, stamp written; 29 h → `pull_ok=29h`, `alert=no`; missing → `pull_ok=missing` + reason;
timer not enabled → no `pull_ok` line, `alert=no`. Check output still reads `run: mode=check pull_ok=…`. The
`--reasons` argument of `record-run` carries the new tokens.

#### 3. Docs

**File**: `deploy/README.md` (§ 15 daily alert list and stamp sentence; § 17 detection paragraph), `AGENTS.md` (the
`deploy/` paragraph: daily alert words and the stamp rule)

**Intent**: The runbook names both reasons, the 30 h daily pull check and the advisory stamp rule.

**Contract**: § 15: `settings-store` (summarise fell back to the image prompt/model) and `pull-stamp` (no successful pull
for over 30 h) mail like any daily alarm and still write `last-daily-ok`; § 17: the daily run checks the pull stamp at
30 h, the Friday check keeps 72 h.

### Success Criteria:

#### Automated Verification:

- Dry-run rows for `settings-store` (exit 0 and exit 1), `pull-stamp` (31 h, missing), the quiet states (29 h, timer not enabled, `ok`, `absent`) and the stamp rule written first and seen red, green after
- Check output byte-identical: existing `mode_check` rows (`pull_ok=…`, `daily_ok=…`, `backup_ok=…`) green without edits
- Deliberate breaks, each red then restored: (a) put the settings grep after the rc-1 return → the exit-0 row red; (b) write the stamp only on `alert=no` → the advisory stamp rows red; (c) treat every reason as advisory → the `summarise-stopped,settings-store` row red; (d) hard-code `mode=check` in `stamp_line` → the daily `pull_ok` row red. Meta-check: the rows run the real wrapper in dry-run with stubbed `docker`/`systemctl`, so (a) proves the early-return order, not a regex in a test helper
- `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/ad-deploy deploy/ops/ad-deploy-root deploy/ops/ad-backup | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` clean (sandbox disabled)
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100 green; E2E skipped (`Full e2e in phase gate: no`); port 3100 free after

#### Manual Verification:

- [reviewer] Only the two reasons are advisory; every other reason still withholds the stamp; the pull check needs no image and no secret; no host name or address in the diff
- [human] Owner confirms the product rules of the new daily alarms (PRD Open Question 1, alerts): `pull-stamp` mails at 30 h (one missed pull is tolerated, then a mail every morning until a pull succeeds), and both new reasons still write `last-daily-ok`; settled in the Step 6 session, not blocking the ship

**Implementation Note**: phase commit only on the local gate. Rollback: an old wrapper with the new image is today's
behaviour; the new wrapper with an image before S-07 prints no `settings=` (no match), with any later image the grep reads
the same header.

---

## Phase 3: Manual way out — busy rule, buttons, newest pick (OB-189 portal and wrapper)

Driver: tdd
Driver why: `requestManualRun` answers `busy` and `actionsDisabled` returns true for an aged orphan; unit rows fail first.
Full e2e in phase gate: yes

### Overview

An unpicked request older than `NOT_PICKED_UP_MS` blocks neither the core nor the buttons; the wrapper and the fake pickup
pick the newest valid request; the E2E test that pinned the dead end is updated to the new behaviour.

### Changes Required:

#### 1. One age rule

**File**: `src/core/manual/status.ts`, `src/core/manual/request.ts`

**Intent**: The status side and the request side use the same predicate for „not picked up”.

**Contract**: an exported helper in `status.ts` (e.g. `notPickedUp(entry, now): boolean` = no state file and `now −
idEpoch(id)·1000 > NOT_PICKED_UP_MS`) used by `view` and by the `busy` predicate of `requestManualRun`: `busy` only for a
request present without state that is NOT past the bound, or a `running` state that is not stale. Exactly 60 000 ms is
still pending (busy), as in `view`.

#### 2. Buttons

**File**: `src/app/dashboard/manual-copy.ts` (`actionsDisabled`)

**Intent**: The owner can click again under „Serwer nie podjął żądania.”.

**Contract**: `actionsDisabled` returns true for `pending` and `running` only (plus the existing `installed`/`scheduled`
rules); `not_picked_up` enables both buttons. Copy and `isNonTerminal` unchanged.

#### 3. Newest pick

**File**: `deploy/systemd/ai-digest-run.sh` (`mode_manual`), `tests/e2e/support/manual-pickup.ts`, `deploy/README.md` § 18
(„wybiera najstarszą” → najnowszą), `deploy/manual-fixtures.ts`

**Intent**: A revived unit serves the owner's latest request and drops the orphans instead of refusing the orphan
`stale` and deleting the fresh one.

**Contract**: `mode_manual` keeps the valid request with the greatest id (`<epoch>-<hex>` string order) and removes the
rest as `duplicate` (line unchanged); the fake pickup sorts the same way (both of its pick sites). `manual-fixtures.ts`
exports `NOT_PICKED_UP_SECONDS = 60`; a test asserts `NOT_PICKED_UP_MS === NOT_PICKED_UP_SECONDS * 1000` (Phase 4 reuses
it in the wrapper).

#### 4. Tests

**File**: `src/core/manual/manual.test.ts`, `src/app/dashboard/manual-copy.test.ts`, `deploy/systemd/ai-digest-run.test.ts`,
`tests/e2e/manual-run.spec.ts`

**Intent**: Flip the pinned dead end, pin the boundary and the pick.

**Contract**: core: request 61 s old without state → `ok` and a second file; 59 s and exactly 60 s → `busy`; a `running`
state not stale → `busy` (unchanged). Copy: `actionsDisabled` false for `not_picked_up`, true for `pending`/`running`.
Wrapper: two valid requests → the newer is picked (its state written), the older removed (`duplicate=1`). E2E: the
existing „a request nobody picks up …” test keeps its setup and status assertion but asserts both buttons **enabled**
and `requests()` length 1; its title says „… and does not block a second one” (the click journey is Phase 5).

### Success Criteria:

#### Automated Verification:

- Core, copy and wrapper rows written first and seen red (busy / disabled / oldest picked), green after; the boundary rows (59 s, 60 s busy; 61 s ok) pinned
- `NOT_PICKED_UP_MS === NOT_PICKED_UP_SECONDS * 1000` row green
- Deliberate breaks, each red then restored: (a) restore the unbounded busy predicate → the 61 s core row red; (b) keep `not_picked_up` in `actionsDisabled` → the copy row and the updated E2E test red; (c) restore oldest-first in `mode_manual` → the wrapper pick row red. Meta-check: (b) red in the E2E test proves the rendered buttons follow `actionsDisabled`, not only the pure function; (c) runs the real wrapper in dry-run, the fake pickup is test support and is checked by the Phase 5 journey
- `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/ad-deploy deploy/ops/ad-deploy-root deploy/ops/ad-backup | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` clean (sandbox disabled)
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100 green; E2E `pnpm exec playwright test` = baseline (74) with the updated test green; ports 3100, 3102, 3103 free after

#### Manual Verification:

- [visual] Dashboard „Ręczny przebieg” screenshots, desktop 1280 and 400 px, light and dark: (1) an orphan request „Serwer nie podjął żądania.” with both buttons enabled; (2) right after a second click „Czeka na serwer” with both buttons disabled. Compared with the S-08 accepted screenshots; no layout change
- [reviewer] The portal still writes only one empty request file per click (no delete, no state write); the copy module imports nothing from `src/core` (`manual-imports.test.ts` green)

**Implementation Note**: phase commit only on the local gate. Rollback: new image + old wrapper: a second request passes,
the old wrapper picks the orphan (refused `stale`) and drops the newer one; the owner clicks once more after that
refusal and any cooldown it starts (accepted, research decision 7). Old image + new wrapper: the portal still blocks as today.

---

## Phase 4: Manual path unit visibility and the seam sweep (OB-189 server side)

Driver: tdd
Driver why: neither `mode_check` nor `cmd_status` reports `ai-digest-manual.path`; fixture-driven rows fail first in both parsers.
Full e2e in phase gate: no

### Overview

The check line and the status keys report the path unit and an orphan; one fixture list binds the wrapper and
`ad-ops-root`; the slice's docs are swept.

### Changes Required:

#### 1. Shared fixture

**File**: `deploy/manual-fixtures.ts`

**Intent**: One table of path-unit states read by both tests.

**Contract**: `MANUAL_PATH_FIXTURES`: `{ enabled, active, result, orphan: boolean, spool: boolean, words: { path, active,
result, orphan }, alarm: boolean }` rows: enabled+active+success → quiet; enabled+inactive+`trigger-limit-hit` → alarm;
enabled+failed → alarm; disabled+empty spool → quiet; disabled+orphan → alarm; no `manual/` at all → quiet
(`orphan=no`); not-found unit → `path=other`-safe word and quiet without orphan; a planted value (`active=$(id)`) →
`other`.

#### 2. Wrapper check line

**File**: `deploy/systemd/ai-digest-run.sh` (`mode_check`, a new `manual_path_line` helper next to `timer_line`, header
comment)

**Intent**: The Friday check names a dead path unit or an unserved request.

**Contract**: `run: mode=check manual_path=<word> active=<word> result=<word> orphan=<yes|no>`; `manual_path` from
`systemctl is-enabled ai-digest-manual.path`, `active`/`result` from `systemctl show -p ActiveState|Result --value` (one
call each), each word `^[a-z-]{1,32}$` else `other` (the `unit_state_line` rule); `orphan=yes` when
`$APP_DIR/manual/requests` holds a name matching `MANUAL_REQ_RE` whose epoch is more than 60 s (`NOT_PICKED_UP_SECONDS`)
old — names only, nothing opened. Alarm `manual-path` when `manual_path=enabled` and `active` is not `active`, or when it
is not `enabled` and `orphan=yes`.

#### 3. `ad-ops status`

**File**: `deploy/ops/ad-ops-root` (`cmd_status`)

**Intent**: The owner and the run see the same state without waiting for Friday.

**Contract**: after the existing keys (after `portal_state`): `manual_path=`, `manual_path_active=`,
`manual_path_result=`, `manual_path_orphan=<yes|no|unknown>`, same word rules; `unknown` when `systemctl` answers
nothing. Then the three backup keys of the open follow-up `context/archive/2026-11-12-db-offsite-backup/follow-ups/review-fixes.md`
item 4 (its trigger is this change to `cmd_status`; plan review F3): `backup_timer=<enabled|disabled|…|other|unknown>`
(`systemctl is-enabled ai-digest-backup.timer`, the same word rule), `backup_ok_age=` and `pull_ok_age=` (`<N>h|missing|invalid`,
the age of `/opt/ai-digest/last-backup-ok` and `/var/lib/ad-backup/last-pull` by the rules of the wrapper's `stamp_line`:
regular non-symlink file, one epoch line, not more than 300 s in the future; no stale verdict, the thresholds stay in the
wrapper). Read-only, fixed argv.

#### 4. Tests

**File**: `deploy/systemd/ai-digest-run.test.ts`, `deploy/ops/ad-ops.test.ts`, `deploy/ops/install-ops.test.sh`,
`src/core/manual/manual.test.ts` (the shared constant)

**Intent**: Both parsers checked against the same fixture rows.

**Contract**: the wrapper loop asserts the check line and whether `manual-path` is in `reasons`; the ad-ops loop asserts
the four keys plus the three backup keys (stamp fresh, missing, symlink, two-line, future → `invalid`); `install-ops.test.sh`
status key loop gains the seven keys (values from a host without the unit and without stamps).

#### 5. Docs and seam sweep

**File**: `deploy/README.md` (§ 15 check list, § 17 `usage.db` paragraph, § 18), `AGENTS.md` (Commands `ssh ad-ops
status`; the `deploy/` paragraph check line), wrapper header comment, `context/changes/silent-fallback-alarms/follow-ups/review-fixes.md` (new, only if something is deferred)

**Intent**: The runbook matches the code after all four phases.

**Contract**: § 18 names `manual_path=` (check and status) and the newest pick; § 17 names the three backup status keys,
and item 4 of the db-offsite-backup follow-ups gets a `Closed by silent-fallback-alarms (p4)` line; S-08 follow-up 7
(`context/archive/2026-11-14-manual-run-with-log/follow-ups/review-fixes.md`) gets one line that the wrapper now runs the
newest request, so the older tab is the dropped one; § 17 step 8 notes that a device pulling after 05:00 Warsaw can make
the first daily after a fresh setup print `pull_ok=missing` once; § 15 lists `manual-path`; § 17's stale
„po 48 godzinach” sentence for the pull alarm reads 72 h (Friday) and names the 30 h daily check; AGENTS.md lists the
four status keys and the daily reasons `settings-store`, `pull-stamp`; no duplicated age helper between `request.ts` and
`status.ts`; no comment still saying „oldest” or „stamp only on alert=no”.

### Success Criteria:

#### Automated Verification:

- Fixture-driven rows in both `ai-digest-run.test.ts` and `ad-ops.test.ts` written first and seen red (line and keys absent), green after; backup key rows (`backup_timer=`, `backup_ok_age=`, `pull_ok_age=`) in `ad-ops.test.ts` likewise
- Planted words never survive (`other`); `prod-verify.test.ts` green unchanged (new keys ignored)
- Deliberate breaks, each red then restored: (a) alarm on `disabled` with an empty spool → the pre-setup quiet row red; (b) drop the orphan age bound → a fresh-request row red; (c) relax the word regex to `.+` → the planted row red; (d) skip the keys in `cmd_status` → only `ad-ops.test.ts` red. Meta-check: (d) red in one parser only proves the fixtures bind each parser separately
- Shellcheck v0.11.0 over the shell files clean (sandbox disabled)
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED` (sandbox disabled)
- Seam sweep: `grep -n 'najstarsz\|po 48 godzinach\|only on .alert=no' deploy/README.md deploy/systemd/ai-digest-run.sh AGENTS.md` shows no stale hit; one age helper for „not picked up”
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100 green; E2E skipped (`Full e2e in phase gate: no`); port 3100 free after

#### Manual Verification:

- [reviewer] Seam sweep: wrapper header, `ad-ops-root` comments, runbook §§ 15, 17, 18 and AGENTS.md match the code of Phases 1–4; no host name, address or e-mail in the diff
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha> ops-check` shows `::: shellcheck (<n> files)` with no finding and ends `ALL PASSED` from `install-ops.test.sh` (same lines as the `4eebd99` log)
- [human] After the verified deploy, reinstall `deploy/` (runbook § 15 „Reinstalacja po zmianie w `deploy/`”): from a fresh `main` checkout `rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/`, then on the server `bash /root/ai-digest-deploy/ops/install-ops.sh`; in the same sitting compare `deploy/home/ai-digest-pull.sh` with the home device's copy and copy it there when it differs (runbook § 17: an older device script refusing a newer snapshot stops the acks, and the new daily `pull-stamp` would mail from the second morning)
- [human] After the reinstall: `ssh ad-ops status` prints `manual_path=`, `manual_path_active=`, `manual_path_result=`, `manual_path_orphan=` and `backup_timer=`, `backup_ok_age=`, `pull_ok_age=`; if the path unit is enabled and `manual_path_active` is not `active`, `systemctl reset-failed ai-digest-manual.path` is the maintainer's fix
- [human] The first daily run after the reinstall: `ssh ad-ops runs` shows `run: mode=daily pull_ok=<N>h` (backup timer enabled) and `alert=no` when the pull is healthy

**Implementation Note**: phase commit only on the local gate. Rollback: an old `ad-ops-root` prints no new keys (nothing
reads them); the new check against an old image reads only systemd and file names.

---

## Phase 5: E2E — the manual way out in the browser

Driver: e2e
Driver why: the way out crosses the session, the Server Action, the spool and the polled route; built by Phase 3 (audit OB-189; the test plan has no risk id for manual runs, nearest #1).
Full e2e in phase gate: yes

### Overview

One reviewed spec for the journey: an orphan → „Serwer nie podjął żądania.” → a click writes a second request → the fake
pickup serves the newest → the section shows the outcome and the orphan is gone.

### Changes Required:

#### 1. Spec

**File**: `tests/e2e/manual-run.spec.ts` (new test beside the S-08 ones, modelled on the seed spec and the existing manual
tests; `test-stack.md` § E2E)

**Intent**: Prove the owner is never stuck behind an unserved request.

**Contract**: title `manual-run-way-out (OB-189): an orphaned request does not block; a second click is served newest-first`.
Steps: write `fetch.<now−600>-<32×a>` into `requests/`, reload; status „Serwer nie podjął żądania.”, „Pobierz” enabled;
click; status „Czeka na serwer”, `requests()` length 2; `pickup(SPOOL, { outcome: "done" })`; status shows the done copy
of the newer id within 10 s; the orphan name is no longer in `requests/`; buttons enabled again. Uses the existing
helpers (`resetSpool`, `pickup`, `requests`, `statusLine`); no DB write.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/manual-run.spec.ts` green with the new test
- Deliberate breaks, each red then restored: (a) keep `not_picked_up` in `actionsDisabled` → the click step red; (b) restore the unbounded busy predicate in `requestManualRun` → `requests()` stays 1, red. Meta-check: both breaks are in product code, so the spec proves the portal half; the pick order it shows is the fake pickup's (test support), the wrapper's pick is proven by the Phase 3 dry-run row
- Full suite `pnpm exec playwright test` = baseline + 1, green; ports 3102 and 3103 free after
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100 green

#### Manual Verification:

- [reviewer] Spec follows `.claude/skills/10x-e2e/references/e2e-quality-rules.md`: role/text locators, no fixed sleeps, state reached through the product and the spool only

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- `describeDbError` shapes; `readSettingsState` fault carry on a real non-database file; `effectiveSummariseConfig`
  retry with an injected reader.
- `requestManualRun` boundary (59/60/61 s); `actionsDisabled` per outcome.

### Integration Tests:

- Wrapper dry runs (`ai-digest-run.test.ts`): daily reasons, stamp rule, `pull_ok` line, newest pick, `manual_path=`.
- `ad-ops-root` with stubbed `systemctl` over the shared fixtures; `install-ops.test.sh` in a container.

### Manual Testing Steps:

1. After the deploy and reinstall: `ssh ad-ops status` shows the four `manual_path*` keys.
2. Next daily run: `ssh ad-ops runs` shows `run: mode=daily pull_ok=<N>h`.

## Performance Considerations

At most ~10 s more lock wait in a BUSY night (two extra 5 s waits); one `systemctl is-enabled` and one stamp read per
daily run; the check lists `requests/` names once.

## Migration Notes

None. `deploy/` reaches the server only through the `[human]` reinstall; every new line is ignored by the old readers.

## References

- Research: `context/changes/silent-fallback-alarms/research.md`
- Change identity and scope: `context/changes/silent-fallback-alarms/change.md`
- Audit: `git show origin/docs/observability-audit-2026-11-17-landing-obs-s07-s08:context/audits/observability/2026-11-18_1759-settings-usage-manual-run-landing.md` (OB-165, OB-166, OB-176, OB-178, OB-189)
- S-08 follow-ups 5–6: `context/archive/2026-11-14-manual-run-with-log/follow-ups/review-fixes.md`
- Precedents: `deploy/systemd/ai-digest-run.sh` `unit_state_line`, `timer_line`; `deploy/readiness-fixtures.ts`; `context/archive/2026-11-12-db-offsite-backup/plan.md` D6
- Format example: `context/archive/2026-11-17-audit-fixes-ob158/plan.md`
- No `context/foundation/lessons.md` exists (checked); no lesson applied.

## Open Risks & Assumptions

- The home device's time zone is not in the repo; 30 h is correct for a Warsaw or a UTC device but tolerates one missed
  pull (the second consecutive miss mails).
- A pull failure mails every morning until fixed (daily exit 2); intended.
- Until the reinstall, production keeps the old wrapper: no daily `settings-store`/`pull-stamp`, oldest pick (one extra
  click after a revival).

## Known risks

From the plan review (`reviews/plan-review.md`):

- **Two tabs, newest pick (S-08 follow-up 7 inverted).** With newest-first, two tabs that pass the busy check at once still
  get one run; now the OLDER tab's request is dropped with no state and that tab polls „Czeka na serwer” until reloaded.
  Follow-up 7 stays open (its trigger is an owner report); the Phase 4 seam sweep adds one line to its text that the wrapper
  now runs the newest (F6).
- **A stale pull marks the daily run as alarmed.** `record-run --alert yes --reasons pull-stamp` puts the daily run in
  `runs.db` as alarmed, so the dashboard's „Przegląd” shows the last daily run with an alarm on a morning when the engine
  steps were fine. Truthful (the owner should look), no change (F7).
- **First morning after a fresh backup setup** with a home device whose pull runs after the 05:00 daily (a UTC device
  pulls at 05:15 Warsaw in winter): `pull_ok=missing` mails once. Production is past setup (since 2026-11-14), so only a
  future fresh setup meets it; § 17 step 8 can say so (F8).

## Autonomous decisions

- **Advisory reasons keep the daily stamp** (`settings-store`, `pull-stamp`). Rejected: stamp only on `alert=no`. Why: the
  stamp means „the engine steps ran”; withholding it would add a misleading `daily_ok=…h stale` on Friday for a store or
  device fault. Would change: the owner wanting any daily alarm to also trip the Friday daily-stamp line.
- **BUSY retry in `effectiveSummariseConfig`, 2 extra reads, no sleep.** Rejected: retry in `readSettingsState` (blocks
  portal requests up to 15 s). Would change: a portal reader needing the same retry.
- **OB-166 folded in as a `fault` carry plus the two `/settings` log tails.** Rejected: a raw code string in the state
  (a bare code tail may not pass the `cmd_runs` name filter). Would change: plan review finding the log sites out of scope.
- **No CLI cause line for the settings fault.** Why: header tests pin `settings=` as the last word; the alarm mail plus the
  `/settings` journal tail diagnose it. Would change: the owner asking for the cause in the daily mail.
- **Pull check in the daily run at 30 h, gated on the backup timer; Friday 72 h kept** (research decisions 1–3). Would
  change: the device zone confirmed Warsaw and the owner wanting the first miss to mail.
- **Newest-first pick in `mode_manual` and the fake pickup** (research decision 7). Would change: plan review scoping the
  wrapper out.
- **`manual_path=` in the check and `ssh ad-ops status` only, not daily.** Why: the portal now shows the orphan and lets the
  owner retry at once; the check is the backstop. Would change: the owner wanting a daily mail for a dead path unit.
- **Manual-path alarm: enabled and not active, or not enabled with an orphan older than 60 s; quiet otherwise** (research
  decision 8). Would change: the maintainer enabling the path unit everywhere (then `disabled` alone alarms).
- **Four status keys including `manual_path_orphan`** (research proposed three). Why: the orphan is the half of the alarm
  the owner cannot see from systemd. Would change: plan review preferring three.
- **Status keys printed after `portal_state`.** Why: existing tests and `prod-verify.sh` read the earlier keys by name and
  position-insensitive; appending keeps every old assertion. Would change: none expected.
- **Five phases: four `tdd`, one `e2e`.** Phase 3 updates the existing E2E test that pinned the dead end (its gate runs the
  full suite, so the old assertion cannot stay); the click journey is the separate Phase 5 spec. Rejected: the six-phase
  research cut with a docs phase (docs ride with each phase; the seam sweep is in Phase 4). Would change: plan review asking
  a split.
- **No test-plan risk id for manual runs** (the test plan predates S-08); Phase 5 cites OB-189 and the nearest #1.
- **No `[human]` row for a PRD deviation**: nothing here goes against the PRD's text; the new daily alarms answer part of
  PRD Open Question 1 inside the owner's own slice decision (2026-11-18).
- Skill's interactive steps (complexity confirmation, questions, phase approval, clipboard) skipped: unattended run;
  answers from research, `change.md`, the handoff and the step prompt. Roadmap untouched (non-roadmap change).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Error identity and the settings read (OB-176, OB-166, OB-165 engine side)

#### Automated

- [x] 1.1 New rows (StoreFault cause identity, fault carry SQLITE_NOTADB, BUSY retry counts, settings_db tail) written first, seen red, green after — e776019
- [x] 1.2 Byte identity: describeDbError of coded, MIGRATION_FAILED-with-cause, TypeError-with-cause and non-Error values unchanged; summarise header ends settings=<word> — e776019
- [x] 1.3 Deliberate breaks: cause walk dropped, walk over a valid code, retry on every unreadable, no retry cap — each red then restored — e776019
- [x] 1.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green (E2E skipped); port free — e776019

#### Manual

- [x] 1.5 [reviewer] Only NAME/CODE words reach a portal tail; fault never printed raw; retry only in effectiveSummariseConfig — impl-review

### Phase 2: Daily alarms — `settings-store` and `pull-stamp`

#### Automated

- [x] 2.1 Dry-run rows for settings-store (exit 0, exit 1), pull-stamp (31 h, missing), quiet states and the stamp rule written first, seen red, green after — 74868a6
- [x] 2.2 Check output byte-identical: existing mode_check stamp rows green without edits — 74868a6
- [x] 2.3 Deliberate breaks: grep after the rc-1 return, stamp only on alert=no, every reason advisory, mode=check hard-coded — each red then restored — 74868a6
- [x] 2.4 Shellcheck v0.11.0 over the shell files clean — 74868a6
- [x] 2.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green (E2E skipped); port free — 74868a6

#### Manual

- [x] 2.6 [reviewer] Only the two reasons are advisory; pull check needs no image or secret; no host name or address in the diff — impl-review
- [x] 2.7 [human] Owner confirms the daily alarm rules: pull-stamp at 30 h repeating each morning, advisory stamp for both new reasons — decyzja właściciela 2026-11-18: akceptuję (30 h, alarm co rano, znacznik dzienny zapisany)

### Phase 3: Manual way out — busy rule, buttons, newest pick (OB-189 portal and wrapper)

#### Automated

- [x] 3.1 Core, copy and wrapper rows written first, seen red, green after; boundary rows 59 s/60 s busy, 61 s ok pinned — 83ed3b4
- [x] 3.2 NOT_PICKED_UP_MS equals NOT_PICKED_UP_SECONDS * 1000 — 83ed3b4
- [x] 3.3 Deliberate breaks: unbounded busy predicate, not_picked_up kept in actionsDisabled, oldest-first pick — each red then restored — 83ed3b4
- [x] 3.4 Shellcheck v0.11.0 over the shell files clean — 83ed3b4
- [x] 3.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E with the updated test green; ports free — 83ed3b4

#### Manual

- [ ] 3.6 [visual] Ręczny przebieg screenshots 1280 and 400 px, light and dark: orphan with buttons enabled; after a second click Czeka na serwer
- [x] 3.7 [reviewer] Portal writes only one empty request file per click; copy module imports nothing from src/core — impl-review

### Phase 4: Manual path unit visibility and the seam sweep (OB-189 server side)

#### Automated

- [x] 4.1 Fixture-driven rows in ai-digest-run.test.ts and ad-ops.test.ts (manual_path and backup keys) written first, seen red, green after — 4c7f54d
- [x] 4.2 Planted words never survive; prod-verify.test.ts green unchanged — 4c7f54d
- [x] 4.3 Deliberate breaks: alarm on disabled with empty spool, orphan age bound dropped, word regex relaxed, keys skipped in cmd_status — each red then restored — 4c7f54d
- [x] 4.4 Shellcheck v0.11.0 over the shell files clean — 4c7f54d
- [x] 4.5 install-ops.test.sh in ubuntu:24.04 ends ALL PASSED — 4c7f54d
- [x] 4.6 Seam sweep grep shows no stale oldest / 48 h / stamp-only-on-alert=no text; one age helper — 4c7f54d
- [x] 4.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green (E2E skipped); port free — 4c7f54d

#### Manual

- [x] 4.8 [reviewer] Seam sweep: wrapper header, ad-ops-root comments, runbook §§ 15, 17, 18 and AGENTS.md match the code; no host name, address or e-mail — 2b6a5a2
- [x] 4.9 [reviewer] (CI at ship) ci-local ops-check log shows the shellcheck section with no finding and ends ALL PASSED — CI ci-local@9a9db14 (reused for ff14951): ops-check `::: shellcheck (21 files)` with no SC finding, ends `ALL PASSED`
- [x] 4.10 [human] After the verified deploy, reinstall deploy/ per runbook § 15: rsync -rlpt --delete deploy/ to /root/ai-digest-deploy/, then bash /root/ai-digest-deploy/ops/install-ops.sh; same sitting: copy ai-digest-pull.sh to the home device if it differs — 2026-11-18 orchestrator after verify 0 on ff14951: install-ops changed ad-ops-root + ai-digest-run; pull script unchanged (no copy needed)
- [x] 4.11 [human] After the reinstall: ssh ad-ops status prints the four manual_path* keys and the three backup keys; a dead enabled unit gets reset-failed by the maintainer — 2026-11-18: manual_path=enabled active=active result=success orphan=no, backup_timer=enabled backup_ok_age=17h pull_ok_age=2h; no dead unit, so no reset-failed needed
- [x] 4.12 [human] First daily run after the reinstall: ssh ad-ops runs shows run: mode=daily pull_ok=<N>h and alert=no when the pull is healthy — zweryfikowane 2026-11-25: dzienne przebiegi 22–25.11: run: mode=daily pull_ok=0h, alert=no (H-024)

### Phase 5: E2E — the manual way out in the browser

#### Automated

- [x] 5.1 manual-run.spec.ts green with the new way-out test — 1bb0ec4
- [x] 5.2 Deliberate breaks: not_picked_up kept in actionsDisabled, unbounded busy predicate — each red then restored — 1bb0ec4
- [x] 5.3 Full suite baseline + 1 green; ports 3102 and 3103 free — 1bb0ec4
- [x] 5.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green — 1bb0ec4

#### Manual

- [x] 5.5 [reviewer] Spec follows e2e-quality-rules: role/text locators, no fixed sleeps, state via product and spool only — impl-review
