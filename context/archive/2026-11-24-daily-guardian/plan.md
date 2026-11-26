# daily-guardian Implementation Plan

## Overview

First change of run `2026-11-24-audit-fixes-3` (owner decision 2026-11-24 „A + B”, theme A), non-roadmap, change
`fix:daily-guardian`, branch `feat/daily-guardian` from `main` at `9368768`. Audit ids carry their report date:
**(11-24)** = `context/audits/observability/2026-11-24_0510-scheduled-alarms-portal-errors-landing-deploy-checks.md`.

Eight findings close here: OB-247 (HIGH), OB-258 readiness half (HIGH), OB-266 (HIGH), OB-249, OB-251, OB-252, OB-256,
OB-250 (all 11-24). OB-248 (11-24, a second alarm channel) is out by the run contract; the `db error` count and the
caller class of OB-258 go to `fix:portal-error-counting` (`change.md` decision).

Binding rules applied: privacy (lines carry fixed words, counts, 12-hex prefixes and ` | Name CODE` only); the
owner-accepted policy 2026-11-24 (existing advisory set, thresholds 3 / 5 / 3 / 1, bounds 72 h / 1800 s / 30 h
unchanged); every new reason class and every new or changed mail sentence is a `[human]` row; the image lesson (a phase
that changes what `src/core` imports updates the `Dockerfile` in that phase; impl-review builds the image and runs
`scripts/image-smoke.sh`). No `context/foundation/lessons.md` exists (checked), so no lesson file applies beyond the
contract's binding lesson.

## Current State Analysis

From `research.md` (commit `681a993`), re-read by symbol at `68796af`:

- `deploy/systemd/ai-digest-check.timer`: `OnCalendar=Fri *-*-* 09:15 Europe/Warsaw` only; nothing reads the check
  timer (`mode_check` reads daily, Friday and, when enabled, backup timers through `timer_line`; `mode_daily` reads only
  `is-enabled ai-digest-backup.timer`). A dead daily timer is caught by `daily_ok` only on Friday (OB-247).
- `portal_line` / `portal_ready` (readiness with `?smtp=1`) run only in `mode_check`, i.e. weekly (OB-258 half).
- `portal_landing` (`landing_js`) exists only in `deploy/ops/ad-ops-root` and is read only by a manual
  `scripts/prod-verify.sh` (OB-266); `prod-verify.sh` `ships_landing` is a git rule the server cannot run.
- `mode_check` ends with `finish "$WORST"`, no `run: mode=check alert= reasons=` line; `INTRO["ai-digest-check.service"]`
  in `src/core/run-notify-failure.ts` points at a line some reasons never print (OB-249).
- Empty `systemctl is-enabled` answers: `portal_line` reads empty as `not-enabled`/`after-setup`, `timer_line` prints
  `enabled=unknown` and fails as `<x>-timer`, `portal_errors_line` returns silently; only the two backup reads and
  `manual_path_line` map empty to `systemctl-unknown` (OB-251).
- `portal_errors_line` prints `portal_errors=unknown` with no reason and no stamp; `deploy_line` prints `deploy=unknown`
  and returns 0 (OB-252).
- `write_stamp` returns 0 on a failed `mktemp`/`mv` with no line (OB-256); `last-daily-ok` and `last-backup-ok` writers
  `die` on failure; `record_run` writes `last-record-failed` with `printf >` (follows a symlink) and `|| true`.
- `deploy/ops/ad-ops-root` `cmd_runs` keeps only `^run: mode=<m> ` lines (tails daily 30, check 14, …), so `run: timer=`
  never shows; `cmd_status` prints only `backup_timer=`, `backup_ok_age=`, `pull_ok_age=` of the stamps (OB-250).
- Budgets: daily ≈ 10 160 s of 10 800 s; check comment sums 580 s of `TimeoutStartSec=10min` (600 s).
- The wrapper harness (`deploy/systemd/ai-digest-run.test.ts`) spawns `/bin/bash` (Bash 3.2 on macOS) with stubs for
  docker, flock, timeout, journalctl, systemctl, date, mktemp; `mv` is the real one — BSD `mv` on the local gate,
  GNU in CI.

## Desired End State

- `ai-digest-check.timer` fires every day at 09:15 Warsaw; the check prints `run: mode=check alert=<yes|no>[ reasons=<list>]`
  before it ends, and its alarm mail names the reasons („Powody: …”).
- Readiness (`portal_ready`) and the landing word are read every day by the check; a failing landing word on an image
  that ships the landing is the check reason `portal-landing`; an image without the prerendered landing gives
  `predates` (never an alarm).
- The daily run prints `run: mode=daily timer=ai-digest-check.timer enabled=… active=…` and the same for the Friday
  timer; a dead one adds the advisory `guardian-timer`. A dead daily timer is caught by the next daily check
  (`daily-timer` ≤ 24 h, `daily-stamp` ≤ 48 h + 1 check).
- Every empty `systemctl is-enabled` answer is `unknown` and gives `systemctl-unknown` once per run; a failed stamp
  write prints `run: mode=<m> stamp=failed name=<basename>` and gives `stamp-failed`; `portal_errors=unknown` over 48 h
  gives `portal-errors-unknown` on the check; `deploy=unknown` gives `deploy-unknown`.
- `ssh ad-ops runs` shows the timer lines and about three runs of daily and check; `ssh ad-ops status` shows stamp ages
  and the three timer words.

### Key Discoveries:

- Under a daily check, readiness and landing need no new parser in `mode_daily`: `portal_line` already runs them, and
  every check reason is an alarm (exit 1), so no advisory class and no `last-daily-ok` conflict arises
  (`research.md` § 1, § 3).
- `mode_check` sets `check_fail systemctl-unknown` from `SYSTEMCTL_UNKNOWN` **before** `portal_line` runs; once
  `portal_line` can set it, that check must move after the last reader.
- `/app/portal/.next/server/app/landing.html` carries the landing needle exactly when the image ships the Signal header
  (`research.md` § 4) — the server-side stand-in for `ships_landing`.
- `mv -T` does not exist in BSD `mv`, and the harness runs the real `mv` on macOS; F4 must be closed portably.
- `deploy/ops/install-ops.sh` seeds `deploy-history` and `ad-deploy-root` appends to it, and the check runs only after
  `resolve_tag` accepted an `APP_TAG`: an unreadable history on a running server is a fault, not a normal state.

## What We're NOT Doing

- OB-248 (11-24): no second alarm channel, no Pi-side freshness check (home device; run contract). Both daily and check
  timers dead at once stays uncaught on the server — runbook § 15 keeps naming it.
- The `session_check|login_link|login_confirm|logout db error` count, the cookie-presence caller class, `client_error=refused`
  and OOM reads go to `fix:portal-error-counting` (theme B).
- No change to the existing advisory set, the thresholds 3 / 5 / 3 / 1 or the bounds 72 h / 1800 s / 30 h; no change to
  the `INTRO`, `ADVISORY_INTRO`, `FRIDAY_SENTENCE` texts or any existing `ADVISORY_SENTENCE`, `systemctl-unknown`
  included: its accepted 2026-11-24 text stays verbatim (run contract „accepted copy stays unchanged”); the widened
  text is only a proposal in `[human]` row 1.10 (plan review F3).
- `QUIET_WINDOWS` values stay (the `run-active` marker already pauses chat during the check); only its comment changes.
- No edit of `scripts/prod-verify.sh` logic (`predates` is already a notice there; a test row proves it); no
  `src/core/status/schedule.ts` change; no migration on any track; no UI or route change (no E2E in any phase gate).
- No per-reason sentence map for the check (16+ tokens); one appended reasons sentence instead.
- `record_run`'s `last-record-failed` write stays `|| true` without a reason (it runs after the reasons line); it only
  gains the symlink-safe write.

## Implementation Approach

Route R1 of `research.md`: the check becomes daily and carries readiness and landing; the daily run only watches the
check and Friday timers. Four test-led phases on the wrapper harness and the ops harness, then one phase for `ad-ops`
visibility, the runbook and the seam sweep. The engine image changes in Phases 1, 2 and 4
(`src/core/run-notify-failure.ts`; Phase 2 also a comment in `src/core/chat/guards.ts`); no phase adds a `src/core`
import of `deploy/` or `src/lib`, so the `Dockerfile` stays (guard row per image phase). `deploy/` changes in every
phase and reaches the server only by the post-ship reinstall (runbook § 15).

## Critical Implementation Details

- **Ordering in `mode_check`**: `if [[ -n "$SYSTEMCTL_UNKNOWN" ]]; then check_fail systemctl-unknown; fi` moves after
  `portal_line` (the last systemctl reader). In `mode_daily` the helper's flag maps to `add_reason systemctl-unknown`
  once, just before the alert line (the existing backup branch stops calling `add_reason` itself).
- **Helper contract**: `unit_enabled <unit>` sets the global `UNIT_EN` (no stdout) to the first line of
  `systemctl is-enabled` when it is a plain word (`^[a-z-]{1,32}$`), `unknown` when nothing was printed (and then sets
  `SYSTEMCTL_UNKNOWN=yes`), else `other` — the wrapper twin of `ad-ops-root` `unit_word`. It is **never called inside
  `$( … )`**: a command substitution is a subshell and would lose the `SYSTEMCTL_UNKNOWN` flag (plan review F2); callers
  read `UNIT_EN` after the call. A reader that sees `unknown` prints its line with `unknown` and never
  fails for the unit itself (no `daily-timer` / `portal` / `portal-after-setup` on an empty answer).
- **Symlink-safe stamp writes (F4, portable)**: before the rename, a symlink at the target is removed (`rm -f`, never
  followed) and a real directory at the target is a failed write; then plain `mv -f`. Applies to `write_stamp`, the
  `last-daily-ok` and `last-backup-ok` writers (they keep `die`) and `record_run`'s `last-record-failed` (tmp + mv,
  still `|| true`). Not `mv -T` (absent from BSD `mv`; the harness uses the real `mv` on macOS).
- **`stamp=failed`**: `write_stamp` prints `run: mode=$MODE stamp=failed name=<basename>` (basename from a fixed set,
  `^[a-z-]{1,40}$`) and calls `stamp_failed`, which adds `stamp-failed` once: `add_reason` in daily (advisory),
  `check_fail` elsewhere.
- **Landing JS (both copies byte-identical)**: after computing the word, a failing word (`status_<n>`, `shared_cache`,
  `no_marker`) is replaced by `predates` when `require("fs").readFileSync(".next/server/app/landing.html","utf8")` does
  not contain the needle (a read error counts as „does not contain”). The containers run with `-w /app/portal`. Both
  shells re-validate `^(ok|predates|no_marker|shared_cache|unknown|status_[0-9]{3})$`.
- **Landing in the check**: `portal_line` calls the wrapper's `portal_landing` only when `img=current` and
  `ready ∈ {yes,no}` (landing-gates F10), prints `run: mode=check portal_landing=<w>` as a separate line (the
  `portal=enabled … ready= problems=` line stays byte-shaped: `ssh ad-ops` and `AGENTS.md` describe it), and sets
  `PORTAL_LANDING`. `mode_check` adds `portal-landing` for `status_<n>|shared_cache|no_marker`, and for `unknown` only
  when `ready=yes` (an unanswered `/` on a ready portal is not clean); `ok`, `predates`, and `unknown` with `ready=no`
  (already `portal`) add nothing.
- **Check budget**: 580 s + landing `timeout 15` = 595 s; `ai-digest-check.service` `TimeoutStartSec=11min` (660 s);
  the `mode_check` comment states the new sum.
- **Reasons line**: `run: mode=check alert=yes reasons=<list>` when `RUN_REASONS` is non-empty, else
  `run: mode=check alert=no`, printed after the `check-sent` branch and before `finish`. A failing `check-sent` /
  `check-sent-previous` step (`LAST_RC != 0`: week not built, not sent, uncertain, or exit 2) raises `WORST` without any
  `check_fail` today, so it first adds the token `<step name>-exit<rc>` (`check-sent-exit1`, `check-sent-previous-exit1`,
  `…-exit2`; the daily `"$name-exit$rc"` pattern) through `check_fail`; hence `alert=no` is printed only when the check
  exits 0, and the most important check alarm (digest not sent) is named in „Powody:” (plan review F1). `CHECK_REASONS_LINE_RE` =
  `^run: mode=check alert=(?:yes|no)(?: reasons=([a-z0-9-]{1,40}(?:,[a-z0-9-]{1,40})*))?$` (same token grammar as
  `FRIDAY_REASONS_LINE_RE`). A `die` (lock busy, exit 3) prints no reasons line; the mail keeps the plain intro.
- **Streak stamp**: daily `portal_errors_line` writes `portal-errors-unknown-since` (via `write_stamp`, only when absent
  or a symlink) on `unknown` and removes it on a counted night; untouched when the portal unit is not enabled. The check
  reads it only when present: `stamp_line … portal_errors_unknown_since 48 0 || check_fail portal-errors-unknown`.
- **`deploy-unknown`**: `deploy_line` returns 2 for `unknown`; `mode_check` maps 1 → `older-image`, 2 → `deploy-unknown`.
- **Advisory parity**: `guardian-timer` (P2) and `stamp-failed` (P1) join `only_advisory_reasons` and
  `ADVISORY_REASONS` + `ADVISORY_SENTENCE` in the same phase; the existing seam test „the bash advisory set equals
  ADVISORY_REASONS” proves it.

## Phase 1: Empty is never clean — systemctl helper, stamp writes, timer lines (OB-251, OB-256, OB-250 line half, F4)

Driver: tdd
Driver why: the helper, the `stamp=failed` line and the `run: mode=<m> timer=` format are absent and the wrapper harness runs the real script red first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`run-notify-failure.ts`: `stamp-failed` advisory + sentence; the `systemctl-unknown`
sentence stays as accepted); **`deploy/` affected: yes** (`ai-digest-run.sh`).

### Changes Required:

#### 1. One systemctl reader (OB-251)

**File**: `deploy/systemd/ai-digest-run.sh` new `unit_enabled`; callers `portal_line`, `timer_line`,
`portal_errors_line`, `mode_daily` and `mode_check` backup reads, `manual_path_line` (+ `ai-digest-run.test.ts`)

**Intent**: An empty systemctl answer is `unknown` and `systemctl-unknown`, in every reader, once per run.

**Contract**: helper as in Critical Implementation Details. `portal_line`: empty → `run: mode=check portal=unknown`,
return 0 (no `portal`, no `portal-after-setup`). `timer_line`: empty `is-enabled` → line with `enabled=unknown`, return
0. `portal_errors_line`: empty → no new line, only the flag (the `portal_errors=` line format stays for the counted
case). Daily/check map the flag once
(ordering in Critical Implementation Details).

#### 2. Stamp writes leave a trace and never follow a link (OB-256, F4)

**File**: `deploy/systemd/ai-digest-run.sh` `write_stamp`, new `stamp_failed`, the `last-daily-ok` writer in
`mode_daily`, the `last-backup-ok` writer in `mode_backup`, `record_run` (`last-record-failed`)

**Intent**: A failed stamp write is visible and named; a planted symlink or directory never redirects a stamp.

**Contract**: as in Critical Implementation Details (`stamp=failed name=<basename>`, `stamp-failed` once, portable
symlink-safe rename).

Follow-up `2026-11-15-portal-audit-fixes` F3 fires here (its trigger is „the next edit of `record_run`”, and this
phase edits `record_run`'s `last-record-failed` write; a daily check also makes lock waits daily): `record_run` names
its container `ai-digest-run-record-$MODE` in both `docker rm -f` calls and the `docker run --name`; the harness
`REC_NAME` constant and the `record` line finder follow, plus one row that a check and a daily run use different names
(plan review F5).

#### 3. Timer lines under `mode=` (OB-250 line half)

**File**: `deploy/systemd/ai-digest-run.sh` `timer_line` (+ tests asserting `run: timer=`)

**Intent**: `ssh ad-ops runs` passes only `^run: mode=<m> ` lines; the timer line must be one.

**Contract**: `run: mode=$MODE timer=<unit> enabled=<w> active=<w>` (fields unchanged after `mode=`). Consumers of the
old text are tests and the runbook only (`research.md` § 8); the runbook follows in Phase 5.

#### 4. Mail words

**File**: `src/core/run-notify-failure.ts` `ADVISORY_REASONS`, `ADVISORY_SENTENCE`; wrapper `only_advisory_reasons`
(+ `run-notify-failure.test.ts`)

**Contract**: `stamp-failed` advisory. `// DESIGN-GAP` sentences:
`ADVISORY_SENTENCE["stamp-failed"]` = „Nie udało się zapisać stempla w /opt/ai-digest (linia `stamp=failed`) — pełny
dysk albo system plików tylko do odczytu; kolejne alarmy mogą milczeć.”.
`ADVISORY_SENTENCE["systemctl-unknown"]` is **not edited** (accepted copy, run contract). A dead bus empties every
`systemctl` read at once, so the backup-timer read the accepted sentence names is empty too and the sentence stays true;
the widened wording („systemctl nie odpowiedział o stanie timera lub jednostki (linia z `unknown`) — stan timerów,
portalu, kopii albo ręcznego przebiegu nieznany.”) is a proposal only, applied by a later change if the owner accepts
row 1.10.

### Success Criteria:

#### Automated Verification:

- New harness rows red first, green after: empty `is-enabled` for the portal unit → `portal=unknown`, reason `systemctl-unknown` (check) and no `portal`/`portal-after-setup`; empty for `ai-digest-daily.timer` → `timer=… enabled=unknown`, `systemctl-unknown`, no `daily-timer`; empty for the portal unit in daily → advisory `systemctl-unknown`, stamp still written; two empty readers in one run → the token once; the existing row „two empty answers in one check name systemctl-unknown once” stays green
- Stamp rows: a real directory at `settings-configured` → `run: mode=daily stamp=failed name=settings-configured`, advisory `stamp-failed`, `last-daily-ok` still written (a target-specific failure, because `STUB_MKTEMP_FAIL` would also fail the `last-daily-ok` writer); a symlink to a directory at `settings-configured`, `last-daily-ok`, `last-backup-ok` → the link replaced by a file, nothing written inside the linked directory; `record_run` container is `ai-digest-run-record-<mode>` (a daily and a check run use different names; portal-audit-fixes F3)
- Timer line rows: every `run: timer=` assertion becomes `run: mode=<m> timer=`; a grep row: `grep -c 'run: timer=' deploy/systemd/ai-digest-run.sh` = 0
- `run-notify-failure.test.ts`: the bash advisory set equals `ADVISORY_REASONS` (with `stamp-failed`); an advisory daily mail for `stamp-failed` carries its new sentence and one for `systemctl-unknown` still carries the accepted 2026-11-24 sentence byte for byte
- Deliberate breaks, each red then restored: (a) `unit_enabled` returns `""` instead of `unknown` → the portal-unit row red; (b) `write_stamp` drops the `stamp=failed` echo → stamp row red; (c) the symlink removal dropped → the linked-directory row red on Linux CI and on macOS (BSD `mv -f` onto a link to a directory also moves into it). Meta-check: (c) the row inspects the linked directory's contents, not only the target's type, so it proves no write went through the link
- Import guard (tests included: `next build` in the image type-checks every `.ts` under `src`, which is why the `Dockerfile` copies `deploy/engine-line-fixtures.ts` for two `src/core` tests): `grep -rhoE "from ['\"](\.\./)+deploy/[^'\"]+" src | sed -E 's#.*deploy/##' | sort -u` prints exactly `engine-line-fixtures` and `manual-fixtures`; `git diff --stat main -- Dockerfile .dockerignore` empty (a new `deploy/` module imported from `src` needs its `Dockerfile` copy and `.dockerignore` exception in the same phase)
- Gate: lint, typecheck, Vitest = baseline 201 files / 3660 tests + delta (sandbox disabled), build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [human] Owner accepts the class of `stamp-failed`: advisory in the daily run (the stamp still says the engine ran), an alarm reason in the Friday run and the check
- [human] Owner accepts the DESIGN-GAP sentence `ADVISORY_SENTENCE["stamp-failed"]` („Nie udało się zapisać stempla w /opt/ai-digest (linia `stamp=failed`) — pełny dysk albo system plików tylko do odczytu; kolejne alarmy mogą milczeć.”)
- [human] Owner decides whether to widen `ADVISORY_SENTENCE["systemctl-unknown"]` to the proposal („systemctl nie odpowiedział o stanie timera lub jednostki (linia z `unknown`) — stan timerów, portalu, kopii albo ręcznego przebiegu nieznany.”); this change keeps the accepted 2026-11-24 text (it names only the backup timer and the manual path unit); a yes is applied by a later change

**Implementation Note**: phase commit only on the local gate. Rollback: a previous image mails no sentence for
`stamp-failed` (subject still lists the token): acceptable.

---

## Phase 2: Daily check timer and the daily guardian (OB-247, OB-258 readiness half)

Driver: tdd
Driver why: the daily elapse pin, the `previous=sent` line and the daily timer reads are absent and `units.test.ts` and the wrapper harness fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`run-notify-failure.ts` advisory `guardian-timer`; comment in
`src/core/chat/guards.ts`); **`deploy/` affected: yes** (`ai-digest-check.timer`, `ai-digest-run.sh`).

### Changes Required:

#### 1. The check runs every day

**File**: `deploy/systemd/ai-digest-check.timer`, `deploy/systemd/units.test.ts`

**Intent**: Readiness, the stamps and the timers are checked daily; a dead daily timer is caught within a day.

**Contract**: `OnCalendar=*-*-* 09:15 Europe/Warsaw`, `Persistent=true` kept; the pin row in `units.test.ts` follows.

#### 2. Monday–Thursday line

**File**: `deploy/systemd/ai-digest-run.sh` `mode_check` (weekday branch), its header comment

**Intent**: A routine daily check must not say „late”.

**Contract**: rc 0 → `run: mode=check previous=sent`; rc 1 keeps the `missed:` line; decision logic unchanged
(Fri–Sun current week, Mon–Thu previous week).

#### 3. The daily run watches the check and Friday timers

**File**: `deploy/systemd/ai-digest-run.sh` `mode_daily`, `only_advisory_reasons`; `src/core/run-notify-failure.ts`
(+ tests)

**Intent**: The watcher's watcher: a dead check or Friday timer mails the next morning without withholding
`last-daily-ok`.

**Contract**: after the backup reads, `timer_line ai-digest-check.timer` and `timer_line ai-digest-friday.timer`; either
failing (not `unknown`) adds advisory `guardian-timer` once. `// DESIGN-GAP`
`ADVISORY_SENTENCE["guardian-timer"]` = „Timer kontroli (`ai-digest-check.timer`) albo piątkowego runu nie jest
włączony i aktywny (linia `run: mode=daily timer=`) — codzienna kontrola albo wysyłka digestu nie ruszy; runbook § 15.”

#### 4. Comment only

**File**: `src/core/chat/guards.ts` `QUIET_WINDOWS` comment

**Contract**: says the 09:05–09:30 window stays Friday-only by choice; the daily check pauses chat through the
`run-active` marker. No value change.

### Success Criteria:

#### Automated Verification:

- `units.test.ts`: check timer `OnCalendar` = `*-*-* 09:15 Europe/Warsaw` (red first against the Friday pin)
- Harness rows red first: weekday 2 with `check-sent --previous` rc 0 → `run: mode=check previous=sent` and no `late:`; rc 1 → `missed:` unchanged; daily with the check timer `disabled` → `run: mode=daily timer=ai-digest-check.timer enabled=disabled …`, `alert=yes reasons=guardian-timer`, exit 2, `last-daily-ok` written; Friday timer `inactive` → same; both fine → no reason; empty answers → `systemctl-unknown`, not `guardian-timer`
- Existing manual-window rows stay green (the refusal reads `list-timers` per timer; no code change for the daily 09:15 elapse); `run-notify-failure.test.ts`: advisory set parity with `guardian-timer`; advisory mail carries its sentence
- Deliberate breaks: (a) drop `guardian-timer` from `only_advisory_reasons` → the parity row and the „stamp written” row red; (b) restore the `late:` text → the weekday row red. Meta-check: (a) proves the stamp rule, because the row asserts `last-daily-ok` content, not just the reasons line
- Import guard and `Dockerfile` unchanged (as Phase 1); gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [human] Owner accepts route R1 instead of `change.md`'s R2 default: the check runs daily, so an unfixed check alarm (e.g. `older-image`, `portal`, `missed:`) mails every morning instead of every Friday, the manual run refuses `schedule-soon` daily 08:55–09:15, and chat is refused (`run_active`) while the check runs (≤ 11 min); audit (11-24) OB-247 asked for a non-advisory daily reason, this plan makes the daily guardian advisory
- [human] Owner accepts the class of `guardian-timer`: advisory (mails „ostrzeżenie”, keeps `last-daily-ok`)
- [human] Owner accepts the DESIGN-GAP sentence `ADVISORY_SENTENCE["guardian-timer"]` („Timer kontroli (`ai-digest-check.timer`) albo piątkowego runu nie jest włączony i aktywny (linia `run: mode=daily timer=`) — codzienna kontrola albo wysyłka digestu nie ruszy; runbook § 15.”)

**Implementation Note**: phase commit only on the local gate. A changed `.timer` reaches the server only by the
reinstall (runbook § 15).

---

## Phase 3: Landing in the daily check, one landing JS (OB-266, landing-gates F10)

Driver: tdd
Driver why: the `predates` branch, the wrapper's landing call and the seam test are absent; the ops harness runs the real JS and the wrapper harness the real script, both red first.
Full e2e in phase gate: no

### Overview

**Engine image affected: no** (the JS runs inside the existing portal image; `scripts/image-smoke.sh` gains a check);
**`deploy/` affected: yes** (`ai-digest-run.sh`, `ai-digest-check.service`, `ops/ad-ops-root`).

### Changes Required:

#### 1. `predates` in the landing JS

**File**: `deploy/ops/ad-ops-root` `portal_landing` (`landing_js`, word regex), `portal_state` (+ `deploy/ops/ad-ops.test.ts`)

**Intent**: A failing word on an image without the landing is not the image's fault; `ad-ops status` must say so.

**Contract**: JS and regex as in Critical Implementation Details. `portal_state` calls `portal_landing` only when `ready`
is `yes` or `no` (landing-gates F10 fires: `portal_state` is edited).

#### 2. Wrapper landing call and reason

**File**: `deploy/systemd/ai-digest-run.sh` new `portal_landing` (same `landing_js` literal), `portal_line`,
`mode_check`; `deploy/systemd/ai-digest-check.service` `TimeoutStartSec=11min`; `units.test.ts` pin; the `mode_check`
budget comment (595 s)

**Intent**: The landing is read daily and a broken one alarms.

**Contract**: as in Critical Implementation Details (`run: mode=check portal_landing=<w>`, `PORTAL_LANDING`, reason
`portal-landing`).

#### 3. Drift guards

**File**: new seam row in `deploy/systemd/ai-digest-run.test.ts` (or `deploy/ops/ad-ops.test.ts`);
`scripts/landing-needle.test.ts`; `scripts/prod-verify.test.ts`; `scripts/image-smoke.sh`

**Intent**: The two JS copies cannot drift; the server-side guard cannot silently lose its file.

**Contract**: the wrapper's `landing_js` equals `ad-ops-root`'s byte for byte (both extracted like `landingJs()`);
`landing-needle.test.ts` lists `deploy/systemd/ai-digest-run.sh` as a reader; `prod-verify.test.ts` row:
`portal_landing=predates` on a `<sha>` that ships the landing → notice, exit unchanged; `image-smoke.sh` asserts
`/app/portal/.next/server/app/landing.html` in the image contains the needle (`ok "portal image ships the prerendered
landing (landing.html carries the needle)"`).

### Success Criteria:

#### Automated Verification:

- `ad-ops.test.ts` rows red first: the JS run with cwd lacking `.next/server/app/landing.html` and a stub `/` answering 200 `public` → `predates`; with the file carrying the needle → `shared_cache`; `ok` unchanged; `portal_state` with `ready=unknown` makes no landing exec and prints `portal_landing=unknown`
- Harness rows red first: ready `yes`, img current, landing `ok` → `portal_landing=ok`, no reason; `shared_cache` → `portal-landing`; `predates` → no reason; landing exec fails with ready `yes` → `portal_landing=unknown` and `portal-landing`; ready `no` → `portal` only; img `other` → no landing exec (stub log)
- `units.test.ts`: check `TimeoutStartSec` = `11min`
- Seam row: the two `landing_js` literals are byte-equal; `landing-needle.test.ts` green with the wrapper listed; `prod-verify.test.ts` `predates` row green
- Deliberate breaks: (a) change one character of the wrapper's `landing_js` → seam row red; (b) invert the `predates` condition → the ops row red; (c) drop the `ready` guard in `portal_line` → the `ready=no`/img rows red. Meta-check: (b) runs the real JS in node against a stub server and a real temp file, so it proves the file read, not a string match
- `bash -n deploy/systemd/ai-digest-run.sh deploy/ops/ad-ops-root scripts/image-smoke.sh`; gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [human] Owner accepts the class of `portal-landing`: a check alarm (exit 1), raised for `status_<n>|shared_cache|no_marker` and for `unknown` while readiness says `yes`; `predates` never alarms (residual: an image between the Signal header and the proxy `private, no-store` gives `shared_cache` after a rollback, next to `older-image`)
- [reviewer] (CI at ship) ci-local `image` job: `scripts/image-smoke.sh` passes, log shows the seen line `PASS: portal / renders the landing` and a line matching `^PASS: portal image ships the prerendered landing` (`scripts/ci-local.sh --log <40-hex sha> image`)

**Implementation Note**: phase commit only on the local gate. Order risk: `ad-ops-root` and the wrapper ship in one
reinstall; until then `ad-ops status` prints the old words.

---

## Phase 4: Unknown streaks, deploy-unknown and the check reasons in the mail (OB-252, OB-249)

Driver: tdd
Driver why: the streak stamp, the `deploy-unknown` return, the reasons line and `CHECK_REASONS_LINE_RE` are absent and both harnesses fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`run-notify-failure.ts`); **`deploy/` affected: yes** (`ai-digest-run.sh`).

### Changes Required:

#### 1. `portal_errors=unknown` streak

**File**: `deploy/systemd/ai-digest-run.sh` `portal_errors_line`, `mode_check`

**Intent**: An unreadable journal cannot stay clean for good.

**Contract**: stamp `portal-errors-unknown-since` and check reason `portal-errors-unknown` (48 h) as in Critical
Implementation Details.

#### 2. `deploy-unknown`

**File**: `deploy/systemd/ai-digest-run.sh` `deploy_line`, `mode_check`

**Intent**: The older-image protection must not switch itself off.

**Contract**: return codes in Critical Implementation Details; line text unchanged.

#### 3. Reasons line and mail

**File**: `deploy/systemd/ai-digest-run.sh` `mode_check`; `src/core/run-notify-failure.ts` `CHECK_REASONS_LINE_RE`,
`runNotifyFailure` (+ tests)

**Intent**: The check names its reasons in the journal and in the mail.

**Contract**: line and regex in Critical Implementation Details; for `ai-digest-check.service`, when the last matching
line has tokens, the intro gains `// DESIGN-GAP` „Powody: <tokens joined by „, ”>.”; `INTRO` text unchanged.

### Success Criteria:

#### Automated Verification:

- Harness rows red first: daily with a failing `journalctl` (portal enabled) → `portal_errors=unknown` and the stamp written once (second night keeps the first epoch); a counted night removes it; portal not enabled → stamp untouched; check with the stamp 49 h old → `run: mode=check portal_errors_unknown_since=49h stale` and `portal-errors-unknown`, 47 h → no reason; no stamp → no line
- `deploy-history` missing or without a valid line → `deploy=unknown` and `deploy-unknown`; `older` still `older-image`
- Check end lines: no reason → `run: mode=check alert=no`, exit 0; reasons → `run: mode=check alert=yes reasons=<list>` matching `CHECK_REASONS_LINE_RE` (the test imports the regex), exit ≥ 1; `check-sent` rc 1 with every liveness read clean → `alert=yes reasons=check-sent-exit1`, exit 1 (never `alert=no` with a non-zero exit); weekday 2 with `check-sent --previous` rc 1 → `reasons=check-sent-previous-exit1` next to the `missed:` line; lock busy → no reasons line
- `run-notify-failure.test.ts`: a check journal with the reasons line → intro ends „Powody: daily-stamp, portal.”; without the line → intro unchanged; a reasons line in the dropped head (> 500 lines) is still read (`HEAD_LINES`)
- Deliberate breaks: (a) `deploy_line` returns 0 for `unknown` again → `deploy-unknown` row red; (b) drop the `alert=no` branch → the „no reason” row red; (c) `CHECK_REASONS_LINE_RE` without `$` anchor → the regex row with trailing text red. Meta-check: (a) the row seeds a real `deploy-history` file with a malformed line, so it proves the parser path, not a missing file only; import guard and `Dockerfile` unchanged (as Phase 1); gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [human] Owner accepts the class and bound of `portal-errors-unknown`: a check alarm once `portal-errors-unknown-since` is over 48 h old (the third daily check after the first unreadable night)
- [human] Owner accepts the class of `deploy-unknown`: a check alarm whenever `deploy-history` has no valid line
- [human] Owner accepts the DESIGN-GAP check-mail sentence „Powody: <lista>.” (tokens joined by „, ”, appended to the unchanged check intro)

**Implementation Note**: phase commit only on the local gate. Rollback: a previous image ignores the reasons line (the
journal still shows it).

---

## Phase 5: `ad-ops` visibility, runbook and the seam sweep (OB-250)

Driver: tdd
Driver why: the new `cmd_status` keys and the wider `cmd_runs` tails are absent and `ad-ops.test.ts` fails first; the docs and sweep follow.
Full e2e in phase gate: no

### Overview

**Engine image affected: no**; **`deploy/` affected: yes** (`ops/ad-ops-root`, `README.md`).

### Changes Required:

#### 1. `cmd_status` and `cmd_runs`

**File**: `deploy/ops/ad-ops-root` `cmd_status`, `cmd_runs` (+ `ad-ops.test.ts`)

**Intent**: The agent sees stamp ages, timer words and about three runs per mode.

**Contract**: after `pull_ok_age=`: `daily_ok_age=` (`last-daily-ok`, owner 0), `settings_store_since_age=`,
`record_failed_age=` (`last-record-failed`), `portal_errors_unknown_since_age=` (all `stamp_age`), `daily_timer=`,
`check_timer=`, `friday_timer=` (`unit_word` of `is-enabled`). Tails: daily 40, check 48 (others unchanged).
`scripts/prod-verify.sh` reads none of them (grep row).

#### 2. Runbook and guides

**File**: `deploy/README.md` §§ 15–17, `AGENTS.md`, `change.md`, `follow-ups/review-fixes.md`

**Intent**: The docs describe the daily check, the new lines, reasons, stamps and status keys, and the follow-ups
fired by this change are closed or carried.

**Contract**: § 15 timer table (`ai-digest-check.timer | codziennie 09:15`), the „własny timer nie jest monitorowany”
bullet narrowed (watched by the daily run; both dead at once stays the OB-248 gap), `previous=sent`, `run: mode=<m>
timer=`, the reasons line, advisory set + `guardian-timer`, `stamp-failed`, check reasons `portal-landing`,
`deploy-unknown`, `portal-errors-unknown`; § 16 landing word `predates`, daily readiness; reinstall note („after the
reinstall `systemctl list-timers 'ai-digest-*'` shows the check daily”). `AGENTS.md`: `ssh ad-ops runs` tails, the new
`ssh ad-ops status` keys, `portal_landing=` words, the check's daily cadence. Follow-ups file: wrapper-alarm-gaps F4
closed (portable form), portal-login-readiness OB-50 closed by OB-250, portal-audit-fixes F4 met, landing-gates F10
closed, backup-keys / check-intro met, portal-audit-fixes F3 closed (record container per mode, Phase 1),
engine-store-faults OB-221 escalation met (`settings-store-since` / `settings-store-repeat` already exist), OB-258 `db error` count + caller class and the OOM read carried to
`fix:portal-error-counting` (each with `Trigger:`).

### Success Criteria:

#### Automated Verification:

- `ad-ops.test.ts` rows red first: the seven new status keys with stub stamps (fresh, missing, symlink → `invalid`) and empty systemctl (`unknown`); `cmd_runs` keeps a `run: mode=daily timer=` line and 48 check lines out of 60
- `grep -nE 'daily_ok_age|check_timer|portal_errors_unknown' scripts/prod-verify.sh` empty; `grep -rn 'run: timer=\|late: previous' deploy src scripts AGENTS.md` returns nothing outside archived text
- Deliberate break: tail back to `check:14` → the 48-line row red; meta-check: the row feeds 60 distinct numbered lines, so it proves the tail size, not the filter
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED` and shellcheck over the shell scripts is clean (sandbox disabled; AGENTS.md commands)

#### Manual Verification:

- [reviewer] Seam sweep: no duplicated helper (`unit_enabled` vs inline `is-enabled` reads, two landing word regexes in one file), no stale comment (`mode_check` budget, „weekly” readiness, `QUIET_WINDOWS`, `portal_ready` `?smtp=1, weekly`), runbook §§ 15–17 and `AGENTS.md` match Phases 1–4; no address, host or tailnet name in the diff
- [reviewer] impl-review builds the engine image (`docker build --platform linux/amd64 -t ai-digest:local .`) and runs `scripts/image-smoke.sh ai-digest:local` (Phases 1, 2, 4 change `src/core/run-notify-failure.ts`; Phase 3 changes the smoke): every PASS line incl. `PASS: notify-failure fails closed without SMTP configuration (exit 2, names SMTP_HOST)` and the new landing.html line; `Dockerfile` unchanged and `scripts/dockerfile-copies.test.ts` green
- [reviewer] (CI at ship) ci-local `ops-check` job on the PR head: the installer test prints the seen lines `PASS: systemd units installed and verified` and `ALL PASSED`, shellcheck finds nothing in `ai-digest-run.sh` / `ad-ops-root` (`scripts/ci-local.sh --log <40-hex sha> ops-check`)
- [human] Post-ship: reinstall `deploy/` after the verified deploy (runbook § 15), outside Friday 05:00–09:15 Warsaw, in one sitting (wrapper, units, `ad-ops-root`)
- [human] Post-ship: `ssh ad-ops runs` shows a `run: mode=check … start` on a non-Friday day, `run: mode=check portal_landing=ok`, `run: mode=check deploy=current`, `run: mode=check alert=no`, and the daily `run: mode=daily timer=ai-digest-check.timer enabled=enabled active=active`; `ssh ad-ops status` shows `check_timer=enabled` and a `daily_ok_age=` under 24 h

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Wrapper harness (`deploy/systemd/ai-digest-run.test.ts`): every reader's empty answer, stamp failures and links,
  timer lines, daily guardian, landing branches, streak stamp, deploy-unknown, reasons line.
- Ops harness (`deploy/ops/ad-ops.test.ts`): landing JS (`predates`), F10 skip, status keys, tails.
- `units.test.ts` pins; `run-notify-failure.test.ts` (parity, sentences, „Powody:”); `landing-needle.test.ts`;
  `prod-verify.test.ts` (`predates` notice).

### Integration Tests:

- `install-ops.test.sh` (`systemd-analyze verify` of the changed timer/service) in the container (Phase 5 row, CI
  `ops-check`); `scripts/image-smoke.sh` (landing.html) at impl-review and CI `image`.

### Manual Testing Steps:

1. After the reinstall: `ssh ad-ops status` (timer words, ages), next morning `ssh ad-ops runs` (daily timer lines,
   check lines).
2. The first alarm mail of the check shows „Powody: …”.

## Performance Considerations

Daily run: + four sub-second `systemctl` calls (≈ 640 s headroom unchanged in practice). Check: + one `docker exec`
(timeout 15) → 595 s of 660 s.

## Migration Notes

No database migration. New stamp file `/opt/ai-digest/portal-errors-unknown-since` (mode 600, root, epoch). The timer
change takes effect only after the reinstall (`daemon-reload` by the installer). Rollback of the image leaves the
wrapper's lines intact; rollback of `deploy/` (reinstall of an older tree) returns the Friday-only check.

## References

- Research: `context/changes/daily-guardian/research.md`; identity and finding table: `change.md`
- Audit: `context/audits/observability/2026-11-24_0510-scheduled-alarms-portal-errors-landing-deploy-checks.md`
- Format and precedent: `context/archive/2026-11-23-wrapper-alarm-gaps/plan.md` (advisory parity, stamps, `[human]` rows)
- Code: `deploy/systemd/ai-digest-run.sh` (`mode_daily`, `mode_check`, `timer_line`, `portal_line`, `portal_errors_line`,
  `deploy_line`, `write_stamp`, `only_advisory_reasons`, `record_run`), `deploy/ops/ad-ops-root` (`portal_state`,
  `portal_landing`, `unit_word`, `stamp_age`, `cmd_status`, `cmd_runs`), `src/core/run-notify-failure.ts`,
  `deploy/systemd/ai-digest-check.{timer,service}`, `deploy/systemd/units.test.ts`, `scripts/prod-verify.sh`
  `ships_landing`, `scripts/image-smoke.sh`, `src/core/chat/guards.ts` `QUIET_WINDOWS`

## Open Risks & Assumptions

- Production `deploy-history` exists (installer seed 2026-11-24 reinstall); if not, the first daily check alarms
  `deploy-unknown` — a true finding, fixed by re-running the installer.
- Daily check mail volume: an unfixed alarm mails every morning (owner row in Phase 2).
- The prerendered `landing.html` stays a build artefact; if the landing becomes dynamic, `image-smoke.sh` fails first.
- Lock: a manual run started just before 08:55 can hold the lock ≤ 300 s past 09:15, exactly the check's `lock 300`
  (research § 2); unchanged invariant `MANUAL_WINDOW_FETCH ≥ 25 min − 300 s`.
- (plan review F6) A Friday `stamp-failed` (the `recipients-configured` write in `friday_alerts`) has no
  `FRIDAY_SENTENCE`; `runNotifyFailure` filters Friday tokens through that map, so the mail shows only the subject token.
  Accepted (a Friday stamp write is rare and the journal line names it); a sentence would be a new `[human]` copy row.
- (plan review F6) The kept `missed:` text says „after the Friday slot”, which reads oddly on a routine daily Mon–Thu
  check; text kept (consumers are tests and the runbook), only the rc 0 line changes. Under R1 a missed week alarms every
  morning Mon–Thu (row 2.6).
- (plan review F7) `scripts/prod-deploy-local.sh` refuses while `ai-digest-check.service` is active: with a daily check a
  deploy is refused about 09:15–09:26 every day, not only Fridays. Harmless (retry later).

## Autonomous decisions

- **R1 over R2** (research recommendation; `change.md` default was R2). Chosen: daily `ai-digest-check.timer`, daily
  run watches check + Friday timers. Rejected R2 (readiness + landing as advisory daily reasons: duplicated wait loop,
  new advisory classes, dead daily timer still silent until Friday). Would change: owner refusing daily check mails, or
  frequent check `lock busy` in the journal → R2 as a follow-up change. `[human]` row 2.6.
- **`guardian-timer` advisory**, against audit (11-24) OB-247's „non-advisory”: a non-advisory daily reason withholds
  `last-daily-ok` and makes the next check raise a false `daily-stamp`. Would change: an owner wish for a third
  „alert but keep stamp” class. `[human]` row 2.7.
- **`systemctl-unknown` sentence kept as accepted** (plan review F3 overturned the plan's widening: the run contract
  says accepted copy stays unchanged, and a dead bus empties the backup-timer read too, so the accepted text stays true,
  only incomplete). The widened text is a proposal. Would change: the owner accepting row 1.10 → a later change applies
  it.
- **`stamp-failed` advisory in daily, alarm elsewhere**: same stamp reasoning as `guardian-timer`. `[human]` row 1.8.
- **Landing `unknown` alarms when readiness is `yes`** (beyond research, which said `unknown` = no reason): „empty ≠
  clean” is this change's theme; with `ready=no` the `portal` reason already fires. Would change: flaky `/` fetches seen
  in the journal → `unknown` back to no reason.
- **Server-side `ships_landing` = prerendered `landing.html` needle**, guarded by a new image-smoke PASS line. Would
  change: the landing becoming dynamic → a build-time marker file.
- **One landing JS by a byte-equality seam test**, not a TS fixture module (one literal, two readers). Would change: a
  third reader.
- **F4 closed portably** (remove a symlink, refuse a directory, plain `mv -f`), not `mv -fT` as the follow-up proposed:
  BSD `mv` has no `-T` and the harness runs the real `mv` on macOS. Would change: the harness gaining an `mv` stub or
  the gate moving to Linux only.
- **Readiness keeps `?smtp=1` daily** (one SMTP verify more per day; one vocabulary). Would change: the provider
  rate-limiting verifies.
- **`portal-errors-unknown` bound 48 h**, **`deploy-unknown` an alarm**, **tails daily 40 / check 48**: proposals,
  classes as `[human]` rows 3.7, 4.6, 4.7. Would change: owner thresholds.
- **`QUIET_WINDOWS` unchanged** (comment only). Would change: an owner wish for a predictable daily chat pause.
- **Plan review (2026-11-24) kept** R1, `guardian-timer` advisory (against OB-247's non-advisory; rows 2.6, 2.7) and
  daily check mails (row 2.6) — reasoned, not clearly wrong, each named by a `[human]` row; **overturned** only the
  widened `systemctl-unknown` sentence (F3, run contract). Fixed in place: F1 check `alert=` vs exit, F2 helper subshell,
  F4 import guard incl. tests, F5 portal-audit-fixes F3 included. Details: `reviews/plan-review.md`.
- **Addendum (impl-review F3, 2026-11-25): `scripts/prod-verify.sh` gained an `elif predates` notice** in Phase 3,
  against „No edit of `scripts/prod-verify.sh` logic”: `predates` used to fall to the generic
  `portal_landing=unknown (landing not checked)` notice and now prints `portal_landing=predates (the image predates the
  landing; not checked)`. Exit codes are unchanged and `prod-verify.test.ts` covers it. Kept for a clearer notice.
- **Addendum (owner Q&A, 2026-11-25): `ADVISORY_SENTENCE["systemctl-unknown"]` widened in this change** (row 1.10),
  against „accepted copy stays unchanged”: the owner accepted „systemctl nie odpowiedział o stanie timera lub jednostki
  (linia z `unknown`) — stan timerów, portalu, kopii albo ręcznego przebiegu nieznany.”. Owner also accepted R1 (2.6), the
  classes in 1.8, 2.7, 3.7, 4.6 and 4.7 as planned, and the sentences in 1.9, 2.8 and 4.8 verbatim. Their `// DESIGN-GAP`
  markers in `run-notify-failure.ts` are replaced by acceptance notes.
- **Five phases, all `tdd`, all `Full e2e in phase gate: no`** (no rendered UI, no route). The `[reviewer]` image row
  sits in Phase 5 because impl-review builds the image once for the slice.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Empty is never clean — systemctl helper, stamp writes, timer lines (OB-251, OB-256, OB-250 line half, F4)

#### Automated

- [x] 1.1 Harness rows: empty is-enabled in every reader gives unknown and systemctl-unknown once, no unit verdict — 9271d9c
- [x] 1.2 Stamp rows: stamp=failed line and stamp-failed; symlink and directory targets never written through — 9271d9c
- [x] 1.3 Timer lines are run: mode=<m> timer=; no run: timer= left in the wrapper — 9271d9c
- [x] 1.4 run-notify-failure: advisory parity with stamp-failed; new stamp-failed sentence; systemctl-unknown sentence unchanged — 9271d9c
- [x] 1.5 Deliberate breaks (helper, stamp echo, symlink removal) red then restored, meta-check recorded — 9271d9c
- [x] 1.6 Import guard: no new src import of deploy/ (tests included); Dockerfile and .dockerignore unchanged — 9271d9c
- [x] 1.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 9271d9c

#### Manual

- [x] 1.8 [human] Owner accepts the class of stamp-failed (advisory daily, alarm Friday and check) — owner 2026-11-25
- [x] 1.9 [human] Owner accepts the DESIGN-GAP sentence ADVISORY_SENTENCE["stamp-failed"] — owner 2026-11-25
- [x] 1.10 [human] Owner decides whether to widen ADVISORY_SENTENCE["systemctl-unknown"] (accepted 2026-11-24 text kept in this change) — owner 2026-11-25: widen now

### Phase 2: Daily check timer and the daily guardian (OB-247, OB-258 readiness half)

#### Automated

- [x] 2.1 units.test.ts: check timer OnCalendar daily 09:15 Europe/Warsaw — e069daf
- [x] 2.2 Harness rows: previous=sent Mon–Thu, missed unchanged; daily guardian-timer for a dead check or Friday timer, stamp written — e069daf
- [x] 2.3 Existing manual-window rows green; run-notify-failure parity and sentence for guardian-timer — e069daf
- [x] 2.4 Deliberate breaks (advisory set, late text) red then restored, meta-check recorded — e069daf
- [x] 2.5 Import guard and Dockerfile unchanged; gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — e069daf

#### Manual

- [x] 2.6 [human] Owner accepts route R1 (daily check, daily alarm mails, daily manual refusal window, chat paused during the check) instead of R2 — owner 2026-11-25
- [x] 2.7 [human] Owner accepts the class of guardian-timer (advisory, keeps last-daily-ok) — owner 2026-11-25
- [x] 2.8 [human] Owner accepts the DESIGN-GAP sentence ADVISORY_SENTENCE["guardian-timer"] — owner 2026-11-25

### Phase 3: Landing in the daily check, one landing JS (OB-266, landing-gates F10)

#### Automated

- [x] 3.1 ad-ops.test.ts: predates without landing.html, failing word with it, F10 skip on ready=unknown — ad47dc2
- [x] 3.2 Harness rows: portal_landing line and portal-landing reason per word, ready and image guards — ad47dc2
- [x] 3.3 units.test.ts: check TimeoutStartSec 11min; budget comment 595 s — ad47dc2
- [x] 3.4 Seam row byte-equal landing_js; landing-needle lists the wrapper; prod-verify predates notice row — ad47dc2
- [x] 3.5 Deliberate breaks (JS byte, predates condition, ready guard) red then restored, meta-check recorded — ad47dc2
- [x] 3.6 bash -n of wrapper, ad-ops-root and image-smoke; gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — ad47dc2

#### Manual

- [x] 3.7 [human] Owner accepts the class of portal-landing (check alarm, incl. unknown while ready=yes; predates never) — owner 2026-11-25
- [ ] 3.8 [reviewer] (CI at ship) ci-local image job: PASS: portal / renders the landing and ^PASS: portal image ships the prerendered landing

### Phase 4: Unknown streaks, deploy-unknown and the check reasons in the mail (OB-252, OB-249)

#### Automated

- [x] 4.1 Harness rows: portal-errors-unknown-since written, kept, removed; check alarms over 48 h — 26875bc
- [x] 4.2 Harness rows: deploy=unknown gives deploy-unknown; older still older-image — 26875bc
- [x] 4.3 Check end line alert=no / alert=yes reasons= matching CHECK_REASONS_LINE_RE; none on lock busy — 26875bc
- [x] 4.4 run-notify-failure: check intro gains Powody: <list>. only with the line, also from the dropped head — 26875bc
- [x] 4.5 Deliberate breaks (deploy unknown return, alert=no branch, regex anchor) red then restored; import guard; gate baseline + delta; E2E skipped — 26875bc

#### Manual

- [x] 4.6 [human] Owner accepts the class and 48 h bound of portal-errors-unknown (check alarm) — owner 2026-11-25
- [x] 4.7 [human] Owner accepts the class of deploy-unknown (check alarm) — owner 2026-11-25
- [x] 4.8 [human] Owner accepts the DESIGN-GAP check-mail sentence Powody: <lista>. — owner 2026-11-25

### Phase 5: `ad-ops` visibility, runbook and the seam sweep (OB-250)

#### Automated

- [x] 5.1 ad-ops.test.ts: seven new status keys; cmd_runs keeps timer lines and 48 check lines — b10031d
- [x] 5.2 prod-verify.sh reads none of the new keys; no run: timer= or late: previous left in deploy, src, scripts, AGENTS.md — b10031d
- [x] 5.3 Deliberate break (check tail 14) red then restored, meta-check recorded — b10031d
- [x] 5.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — b10031d
- [x] 5.5 install-ops.test.sh container run ends ALL PASSED; shellcheck clean — b10031d

#### Manual

- [x] 5.6 [reviewer] Seam sweep: duplicated helpers, stale comments, runbook and AGENTS.md drift; no address or host name
- [x] 5.7 [reviewer] impl-review builds the engine image and runs scripts/image-smoke.sh; Dockerfile unchanged
- [ ] 5.8 [reviewer] (CI at ship) ci-local ops-check: PASS: systemd units installed and verified, ALL PASSED, shellcheck clean
- [x] 5.9 [human] Post-ship: reinstall deploy/ after the verified deploy, outside Friday 05:00–09:15 Warsaw — zweryfikowane 2026-11-25: reinstalacja deploy/ przez właściciela 25.11, kontrola 16:26 UTC deploy=current alert=no (H-030)
- [x] 5.10 [human] Post-ship: first daily and non-Friday check lines seen in ssh ad-ops runs; ssh ad-ops status check_timer=enabled — zweryfikowane 2026-11-26: ssh ad-ops runs 26.11 09:15 check deploy=current portal_landing=ok previous=sent alert=no exit=0, daily timer=ai-digest-check.timer enabled=enabled active=active (H-031)
