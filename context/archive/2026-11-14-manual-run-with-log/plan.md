# Manual run with log (M-2 S-08) — Implementation Plan

## Overview

The owner starts „Pobierz teraz” (`fetch`) or „Zbuduj digest teraz” (`build-digest`) on the dashboard and watches the
run's state and log; a manual run never runs beside a scheduled one: the root wrapper refuses it, and the portal says
why (PRD `prd-v2.md` FR-012, FR-015, Business Logic Changes › precedence). The portal never runs the engine: it
creates one empty request file whose **name** carries the kind; a root `ai-digest-manual.path` unit starts
`ai-digest-run manual`, which validates names only, takes the timers' own lock without waiting, runs the same engine
command through the wrapper's `step`, and writes a fixed-grammar state file and a bounded, masked log into a
root-owned directory the portal mounts read-only. No migration in any track. A scheduled run in progress is shown and
blocks the buttons through the wrapper's **existing** `root/data/run-active` marker (read by `runActiveMarker`); this
slice adds no marker of its own. The server half goes live only through maintainer steps (install + enable, runbook
§ 18; `PROVABLE IN RUN: no`, change.md `## Feasibility`). Re-reviewed 2026-11-17 after `main` was merged as `5f16481`
(`reviews/plan-review-2026-11-17.md`; change.md drift D1–D12 folded in below).

## Current State Analysis

- Engine runs start only from root units through `deploy/systemd/ai-digest-run.sh` (modes in the final `case`:
  `daily | friday | check | portal | portal-stopped | backup | alert`). `lock` opens fd 9 on `$APP_DIR/.run.lock` and
  `flock -w <wait>` (daily 1800 s, friday 4800 s, backup 600 s, check 300 s); busy → `LOCK_BUSY=1; die "lock busy"`;
  under the lock it sweeps `.run-env.*`/`.run-out.*`/`.stamp.*` leftovers and calls `write_marker`, which writes
  `$APP_DIR/root/data/run-active` (`mode=<m> started=<epoch>`, tmp + `mv`, 644, best effort, `MARKER_WRITTEN=1`);
  `cleanup` removes it only when this invocation wrote it. The portal reads it with `src/core/chat/guards.ts`
  `runActiveMarker` (per-mode `STALE_AGE_MS`: daily 3 h 30, friday 3 h 20, backup 30 min, check 15 min, unknown 4 h;
  returns `{ mode }` only) to refuse chat turns, share generations and previews; the chat copy for that refusal says
  „biegnie przebieg z harmonogramu” (`src/app/items/[id]/chat/status-copy.ts`, `availability-copy.ts`).
  `QUIET_WINDOWS` in the same file mirrors the timers with margins for the chat only. `step` runs one hardened engine
  container, tees its output to `OUT_FILE` (`mktemp "$APP_DIR/.run-out.XXXXXX"`, 600) and removes it at the end of the
  step; `record_run` returns early for any mode other than the four scheduled ones; `die`/`finish` print the final
  `run: mode=<m> …` line; `cleanup` maps an unplanned non-zero exit to 3. Steps for the manual kinds today:
  `step fetch yes no 900 fetch` (`mode_daily`), `step build-digest no no 300 build-digest` (`mode_friday`).
- The portal container (`mode_portal`, `PORTAL_FLAGS`): `--read-only`, tmpfs `/tmp`, `/home/node`,
  `/app/portal/.next/cache`, `--cap-drop ALL`, `--memory 1g --cpus 1`, `USER node` (uid 1000), `portal.env` only
  (also `CLAUDE_CODE_OAUTH_TOKEN`, `YOUTUBE_API_KEY` as owner options), mounts `portal-state` (rw),
  `root:/srv/engine:ro` + `root/data` (rw, the portal already writes `chat.db`, `share.db`, `settings.db`, `usage.db`,
  `data/sources.yaml` there). It prints `portal: start tag=<sha>` before `docker run`. No Docker socket, no systemd, no
  `secrets.env`, no way to start a run. `scripts/image-smoke.sh` `portal_flags` must equal `PORTAL_FLAGS` (a test
  compares the full arrays).
- Units: ten files in `deploy/systemd/` (`units.test.ts` `UNITS`, "exactly the ten units"; `install-ops.sh` `UNITS`);
  `install-ops.test.sh` verifies them offline with `systemd-analyze verify` in `ubuntu:24.04` and checks nothing is
  enabled. macOS has no `flock` (research), so a real-lock proof needs a Linux container.
- Dry-run harness: `deploy/systemd/ai-digest-run.test.ts` (`stub(name, body)`, `stub("flock", … STUB_FLOCK_EXIT)`,
  `AI_DIGEST_RUN_DRY_RUN=1`, `AI_DIGEST_RUN_APP_DIR`, `AI_DIGEST_RUN_TEST_PATH`, `run` echoing `DRY:` to fd 3).
  `deploy/readiness-fixtures.ts` is the precedent for one fixture file shared by the shell side and the TS side.
- CLI fallback: `deploy/ops/ad-ops-root` `cmd_runs` reads the `ai-digest-run` journal once over 14 days and keeps a
  tail **per mode** (`for spec in daily:20 check:14 friday:6 backup:8 alert:6`), merged back in journal order; the
  portal tag passes a `sed -nE` allowlist of fixed heads (`portal: (start|stopped|…|usage_db=|…)`, `run: mode=portal `,
  `docker:` cut at its next colon, ` ⨯ <Name>`), last 20 lines. The 30-line window of S-02 follow-up #8 is gone
  (`portal-audit-fixes`).
- `runs.db` (`src/core/db/runs-migrations/0001_runs.sql`) has `CHECK (mode IN ('daily','friday','check','backup'))`;
  the S-02/S-03 portal opens it with the exact-length check (`src/core/db/read-only.ts` `versionFailure`), and an older
  `record-run` refuses a newer file (`src/core/db/open.ts` `DB_TOO_NEW`). The header of `read-only.ts` still claims the
  previous image never opens `runs.db` (stale since S-02).
- Portal: `src/app/page.tsx` `Dashboard` (request-time, `connection()`, `requireSession()`, `readEngineStatus`,
  `readRunStatus`), `src/app/dashboard/run-summary.tsx` (`OUTCOME` words „Zakończono / Częściowo / Błąd”, DESIGN-GAP
  of S-02), `src/app/session.ts` `requireSession` (redirects), `src/proxy.ts` (every `/api/*` but the health routes
  gets 401 without a session). `RunSummary` is a `Card … role="status" aria-label="Ostatnie przebiegi"` whose comment
  calls it „the page's one `role="status"` region”; `tests/e2e/run-and-source-status.spec.ts` locates it by that name
  and its rows as `listitem`s filtered by „Dzienny” / „Piątkowy” / „Kontrola”. 23 files under `src/app` +
  `src/components` are `"use client"`; API routes besides health: `items/[id]/chat`, `items/[id]/share`,
  `settings/preview`. Client-safe helpers: `src/lib/login-redirect.ts` `loginRedirectUrl(path)` (a 401 →
  `/login?next=<path>`), `src/lib/warsaw-clock.ts`. Import-boundary tests in the style of `src/app/usage-imports.test.ts`
  and `src/app/landing/landing-imports.test.ts` keep `src/core` out of client files. Views carry no literal colour and
  no bracketed arbitrary value (`scripts/ui-literals.test.ts`); the text token `text-mono` (0.8125 rem = 13 px) and
  `font-mono` exist in `src/app/globals.css`.
- `runBuildDigest` (`src/core/run-build-digest.ts`) claims ready items into the current ISO week and writes the real
  `digest/<week>.md`; a sent or send-started week is closed. A manual build does not change membership but is not a
  preview (research (e)).
- E2E (`playwright.config.ts`; the app `webServer` entry belongs to `/10x-e2e-setup`, `projects` may be edited):
  `AI_DIGEST_ROOT=$AI_DIGEST_E2E_DIR/root`, `fullyParallel`; projects `engine-seed` → `setup` → `chromium` → `share` →
  `settings` → `usage` (each state-mutating spec in its own project, chained by `dependencies`), and `anon` after
  `setup`. `tests/e2e/item-chat.spec.ts` (project `chromium`) writes `<root>/data/run-active` (`mode=daily`) during one
  test. Measure the e2e baseline on the branch (contract baseline after S-07: 60 passed).
- `context/foundation/lessons.md` does not exist; no lesson applies. `test-plan.md` is phase-1 only (no portal risk
  ids); risks are named here.
- Design source (profile § 6): visual values from the owner's board of 2026-11-14 („Przegląd”, both themes) and
  `context/archive/2026-11-14-portal-theme-refresh/theme-values.md`, tokens only. Copy and interaction contract from
  the kit (`designs/`, read-only): `designs/docs/SCREENS.md` § „Dashboard `/`” (two distinct actions, no silent send,
  idle → queued → running → success / partial / failed, conflicting actions disabled, existing run shown instead of a
  duplicate, refresh reconnects, no percentages, „Dziennik przebiegu” open after a manual start, max-height 256 px,
  mono 13 px (= the `text-mono` token), copyable, secrets redacted server-side, announce transitions only, failures keep
  „Zobacz dziennik”); `Dashboard` sketch in `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx` (the board
  lacks this section).
- Backups (F-02, runbook § 17) and the public portal (§ 16) are live since 2026-11-14 (maintainer record); S-04…S-07
  already write in `root/data`. A manual run makes the engine write `ai-digest.db` at a time the owner picks — the same
  operations the timers run daily, backed up nightly.

## Desired End State

- The dashboard has a „Ręczny przebieg” section (DESIGN-GAP 6) with `Button variant="outline"` „Pobierz teraz” and
  `Button` „Zbuduj digest teraz”, the helper sentence, a `role="status"` line and the „Dziennik przebiegu”
  disclosure. Clicking writes one request; the section moves queued („Czeka na serwer”) → running („W toku”) →
  „Zakończono” / „Częściowo” / „Błąd” · `<date>`, or „Odmówiono: <reason>”, polling a session-checked
  `GET /api/manual-run` every 2 s until a terminal state. Both buttons are disabled while a manual run is pending or
  running, or a scheduled run is in progress (a fresh `root/data/run-active` marker), and the existing run is shown
  instead of a second one. A
  reload shows the same newest run. The log is open after a start, keeps „Zobacz dziennik” on failure.
- Not installed (no spool directory) → buttons disabled with „Ręczne uruchamianie nie jest włączone na serwerze.”; a
  request still pending after 60 s → „Serwer nie podjął żądania.”; a running state older than the kind's worst-case
  hold → „Stan nieznany”.
- On the server (after the maintainer installs and enables it): `ai-digest-manual.path` (`DirectoryNotEmpty=`) →
  `ai-digest-manual.service` → `ai-digest-run manual`, which empties `requests/` on every pass, never opens a request
  file, refuses (exit 0, state `refused`) when the lock is busy, a scheduled service is active, a timer elapses inside
  the window, the cooldown is running, or the request is stale; drops a second request of the same pass without a
  state; otherwise runs exactly one of the two engine commands through
  `step` and writes `state/<id>.state` + `state/<id>.log` (newest 10 kept). The scheduled modes are unchanged (they
  keep writing `root/data/run-active`); a manual run does **not** write that marker (decision 9). `ssh ad-ops runs`
  shows `run: mode=manual …` lines (own tail).
- No migration: `ai-digest.db` 8, `runs.db` 1, `portal.db` 1. The portal never writes `ai-digest.db`; it writes only
  empty files into `requests/`.

### Key Discoveries:

- `step` deletes `OUT_FILE` at its end, so the manual log copy must happen inside `step` (before `rm -f "$OUT_FILE"`),
  gated on `MODE == manual`, like the `daily_alerts` hook there.
- A path unit retriggers its service while the directory stays non-empty; the wrapper must remove every entry it can,
  and the path unit's `TriggerLimitIntervalSec=`/`TriggerLimitBurst=` bound any loop (to be parsed by
  `systemd-analyze verify` in `install-ops.test.sh`).
- `O_CREAT|O_EXCL` (`writeFileSync(path, "", { flag: "wx" })`) creates the final request name atomically, so no
  temp name ever appears in `requests/` (a temp + rename across the container's mounts would be `EXDEV`).
- `systemctl show` needs systemd as PID 1; in the container proof it fails, which proves the fail-closed
  `schedule-unknown` refusal; the real `--timestamp=unix` read on the server is a `[human]` row.
- Seen CI lines to cite: ops-check `PASS: systemd units installed and verified`, `PASS: timers not enabled by the
  installer`, `ALL PASSED`; image `PASS: portal engine root read-only, data writable`, `ALL PASSED`; gate
  `Test Files  150 passed (150)` (with ANSI codes, so the regex form `Test Files .*passed`), `✓ Compiled successfully`
  (all in `scripts/ci-local.sh --log e30c22d7f0eab58a52eb2412637eda68faeada11 <job>`, re-read 2026-11-17).
- The non-waiting lock for `manual` must keep `lock`'s leftover sweep but must **not** call `write_marker` and must
  not `die` on busy: it returns non-zero so `mode_manual` writes `refused reason=scheduled-run-active` (exit 0).
  Implement it as `lock_nowait` sharing one sweep helper with `lock`; `lock`'s observable behaviour for the scheduled
  modes is byte-identical.

## What We're NOT Doing

- No `runs.db` 0002, no `portal.db` or `ai-digest.db` migration; manual runs are not in the S-02 run history list.
- No other manual kind (`transcripts`, `summarise`, `send`), no arguments, week labels, `--force` or environment from
  the portal; no queue: a refused request is not retried.
- No Docker socket, D-Bus or systemd access in the portal; no in-process engine call; no polling timer.
- No mail for a manual engine failure (exit 1/2); only a wrapper failure (exit 3) mails through `OnFailure=`.
- The run never installs, enables or starts the units, never triggers a run on the server, never contacts it.
- No edit of `context/foundation/test-plan.md` or `test-stack.md`; no change to the app `webServer` entry of
  `playwright.config.ts`.
- No streaming (SSE/WebSocket) log; polling a bounded log only.

## Implementation Approach

Server side first, each half provable alone. P1 writes the wrapper's `manual` mode test-first in the dry-run harness
and fixes the file grammar in one shared fixture file. P2 wires it on the server side (units,
installer, portal mounts, `cmd_runs`, runbook) and proves the real lock and hostile spool contents in the Linux
container test. P3 builds the portal core (`src/core/manual/`), moves `runActiveMarker` to `src/core/status/run-active.ts`, and
writes the test-side fake pickup test-first against the same fixtures. P4 renders the
dashboard section, the Server Action and the polling route, extends the E2E seed with an empty spool, and carries the
seam sweep. P5 adds the browser specs.

## Critical Implementation Details

- **Contract between root and portal (P1 fixes it, P3 parses it, P3's fake pickup writes it):**
  request name `^(fetch|build-digest)\.([0-9]{10})-([0-9a-f]{32})$`, empty content, never read; id = `<epoch>-<hex32>`.
  `state/<id>.state`: one line `id=<id> kind=<fetch|build-digest> state=<running|done|partial|failed|refused>
  requested=<epoch> started=<epoch|-> ended=<epoch|-> exit=<0-255|-> reason=<token|->`, reasons from the closed set
  `scheduled-run-active schedule-soon schedule-unknown cooldown stale timeout wrapper` (plan review F3: a duplicate gets
  no state file, see the order below); exit 0 → `done`, 1 →
  `partial`, 2 → `failed`, 124/137 → `failed reason=timeout`, a wrapper failure after `running` → `failed
  reason=wrapper`. `state/<id>.log`: printable characters and tabs only, at most 400 lines and 64 KiB, then one line
  `log: truncated lines=<n>`; first line `run: mode=manual kind=<k> id=<id> start`, last `run: mode=manual kind=<k>
  id=<id> exit=<n>`. (No `state/scheduled` file: a scheduled run is read from the existing `root/data/run-active`.)
  All root writes are temp + `mv` inside `state/`, files 0644. Any line the portal cannot parse is „Stan nieznany”, never a crash.
- **Order inside `mode_manual`:** check the tree (`manual/` root-owned real dir, not group/world-writable;
  `requests/` real dir owned by 1000; `state/` root-owned real dir; dry-run: invoking user; owner/perm checks with the
  existing portable `find -maxdepth 0 -user|-perm` pattern) → list entries with `find -P "$req" -mindepth 1 -maxdepth 1
  -print0` read by `while IFS= read -r -d ''`, the name taken as `${p##*/}` (plan review F1: **never `-printf`**, which
  BSD `find` on the Mac — where the dry-run tests run in the local gate through the `find` stub's `/usr/bin/find` — does
  not support; never `stat -c`) → type with bash builtins only (`[[ -L ]]` first, then `[[ -f ]]`) → remove every entry
  **except the picked one** (`rm -f --`; a directory entry is never descended: `run: mode=manual request=invalid
  type=directory`, exit 3) → pick the oldest valid regular non-symlink file by id; every other valid name is removed with
  **no state file** (plan review F3), and the pass prints at most one summary line `run: mode=manual removed=<n>
  invalid=<n> duplicate=<n>` (no per-name lines, so a flood of names cannot flood the journal) → from here on, **every**
  exit path (refusal, `die`, the EXIT trap) writes a terminal state for the picked id **before** removing its request
  name, so the portal never sees a gap in which neither the request nor a state exists (it would show the previous run
  as the newest and stop polling) → stale (requested epoch more than 120 s before now or more than 60 s after it →
  `stale`; a request left over a reboot, a disabled path unit or a trigger-limit stop never runs later than the portal's
  „Serwer nie podjął żądania.”) → cooldown (`$APP_DIR/last-manual-end`, 300 s) → scheduled services: `systemctl show -P
  ActiveState` of the four `ai-digest-{daily,friday,check,backup}.service`; `activating|active|deactivating|reloading` →
  `scheduled-run-active` (covers a `Persistent=true` catch-up after boot or a unit started by hand that has not reached
  its `lock` yet); unreadable → `schedule-unknown` → window (each of the four timers' `NextElapseUSecRealtime` via
  `systemctl show --timestamp=unix`; empty = disabled = no constraint; unparsable → `schedule-unknown`; next elapse
  within 20 min for `fetch`, 10 min for `build-digest` → `schedule-soon`) → `lock_nowait` (`flock -n` on fd 9, then
  the shared leftover sweep, no `write_marker`; busy → `scheduled-run-active`) → `resolve_tag` (+ `need_secrets` for `fetch`; a `die` here is `failed reason=wrapper`) → state
  `running` → remove the picked request → `step` → final state, log, cooldown stamp, prune to 10.
- **Exit and mail (plan review F5):** `mode_manual` exits 0 whenever it wrote a terminal state for the picked id (done,
  partial, failed by the engine, refused) or found nothing to do; the engine outcome lives in the state file, not in
  the unit result. Only a wrapper failure exits 3. The unit therefore has **no `SuccessExitStatus=`**: a usage exit 2
  (an older installed wrapper without `manual`) and an exit 3 both fail the unit and mail through `OnFailure=`. The
  wrapper's `mode_alert` allowlist (and `usage`) gain `ai-digest-manual.service`, else that mail is refused as
  `unknown unit` (plan review F2).
- **Scheduled run visibility reuses `run-active` (plan review 2026-11-17 F1, drift D1):** the scheduled modes and
  `lock`/`write_marker`/`cleanup` are not touched. The portal reads `<engine root>/data/run-active` through
  `runActiveMarker`, moved to `src/core/status/run-active.ts` (with `STALE_AGE_MS` and the unknown-mode bound) and
  extended to return `{ mode, started: Date }` (`started` from the line, else the file's mtime); `src/core/chat/guards.ts`
  imports it from there and re-exports it, so chat, share and preview callers and `guards.test.ts` stay as they are.
  The portal adds no second copy of the timer windows: `QUIET_WINDOWS` stays a chat-only rule and the buttons are not
  pre-disabled by time (the root refusal `schedule-soon` is the authority and shows its reason).
- **Masking:** before writing `<id>.log` the wrapper replaces the literal values of `secrets.env` `KEY=value` lines
  (read line by line, never sourced; values of at least 8 characters, also the value without one pair of surrounding
  quotes) and any `scheme://user:pass@` userinfo with `***`; no value is printed anywhere. Order per line (plan review
  F6): strip control bytes and ANSI escapes → mask → only then cut to the line/byte bounds (a cut before the mask could
  leave half a secret unmasked). Bash builtins only (`${line//"$v"/***}` with the value quoted as a literal): a value is
  **never** an argument of `sed`, `awk`, `grep` or any other process (root's argv is readable in `/proc` by every host
  user, and a regex pattern would misread metacharacters), following the header rule for the proxy value.

## Phase 1: Wrapper `manual` mode and the shared grammar

Driver: tdd
Driver why: no `manual` mode exists (re-checked 2026-11-17: `grep -n manual deploy/systemd/ai-digest-run.sh` finds none), and its intake, refusals, state lines, log bounds, masking and retention are deterministic in the existing dry-run stub harness, so a failing test can lead every rule.
Full e2e in phase gate: no

### Overview

The root side of the feature, proven in dry-run: a request name in, one engine step or one refusal out, written in
the grammar the portal will read.

### Changes Required:

#### 1. Shared fixtures

**File**: `deploy/manual-fixtures.ts` (new)

**Intent**: One source of the request regex, the state lines and log edge cases for the wrapper test (P1), the
portal parser (P3) and the E2E fake pickup (P3), like `deploy/readiness-fixtures.ts`.

**Contract**: exports `REQUEST_NAME` (regex source string), `REASONS`, `STATES`, and fixture cases `{ name, input:
{ kind, requested, started?, ended?, exit?, reason? }, line }` for every state and reason, plus the truncation line
format; no runtime dependencies.

#### 2. Tests (red first)

**File**: `deploy/systemd/ai-digest-run.test.ts` (extend)

**Intent**: Pin every rule of `mode_manual` before the code exists.

**Contract**: with stubs for `flock`, `docker`, `systemctl` (prints `@<epoch>` per timer or fails), `date`, on temp
app dirs with `manual/{requests,state}`:
- a valid `fetch.<epoch>-<hex>` runs `step fetch yes no 900 fetch` (seen in the `DRY:` lines); `build-digest` runs
  `step build-digest no no 300 build-digest` with no `--env-file`; the request is gone; `<id>.state` lines equal the
  fixtures for exit 0/1/2/124;
- refusals each write `refused reason=<r>` and exit 0, without any docker call: lock busy (`STUB_FLOCK_EXIT=1`,
  and `flock` called with `-n`), a timer at now+19 min for fetch and now+9 min for build (`schedule-soon`), at
  now+21/11 min (runs), an empty `NextElapseUSecRealtime` (runs), `systemctl` failing or printing garbage
  (`schedule-unknown`), a scheduled service `activating` or `active` (`scheduled-run-active`), the cooldown stamp 299 s
  old (`cooldown`) and 301 s old (runs), a request 121 s old or 61 s in the future (`stale`) and 119 s old (runs); two
  valid names (oldest runs, the other removed with no state file and counted in the one summary line);
- the picked request still exists when its first state file appears (stub `docker`/`flock` record whether the request
  name is present when they run) and is gone after every exit path: refusal, a `die` after the pick (`resolve_tag`
  failing → `failed reason=wrapper`, exit 3), a `mktemp` failure inside `step`; never a pass that removes it without a
  terminal state;
- `alert ai-digest-manual.service` is accepted by `mode_alert` (no `unknown unit`), and the manual exits are 0 for
  done/partial/failed-by-engine/refused/empty and 3 only for a wrapper failure;
- hostile names removed, never run, nothing written for them: wrong kind, short hex, uppercase hex, trailing
  newline/space, `../x`, a symlink with a valid name; a directory entry → exit 3 with `request=invalid
  type=directory`; `requests/` as a symlink, `manual/` group-writable, `state/` missing → exit 3, no docker call;
- empty `requests/` → exit 0, nothing written;
- the log: 401 lines → 400 + `log: truncated lines=401`; a 70 KiB line set → under 64 KiB; control bytes and ANSI
  escapes stripped; a fake secret planted in a fake `secrets.env` and echoed by the stub `docker` appears nowhere in
  the log, the state or stdout/stderr (only `***`), also when split by an ANSI escape or straddling the 64 KiB cut, and
  never in `STUB_LOG` (stubs for `sed`, `awk`, `grep` log their argv there: the value is never an argument);
  `https://u:p@h` → userinfo hidden;
- retention: 12 runs → newest 10 `.state`/`.log` pairs;
- run-active: a `manual` run (refused or run, with `$APP_DIR/root/data` present) never creates or removes
  `root/data/run-active`, and a `run-active` written beforehand by another mode is still there after it; `lock_nowait`
  sweeps a planted `.run-out.x` leftover like `lock`; the existing `run-active` cases of the scheduled modes and every
  daily/friday/check/backup/portal/alert case pass unchanged (no `manual/` → outputs byte-identical);
- `record-run` is never called for `manual`; `usage` lists `manual`.

#### 3. Wrapper mode

**File**: `deploy/systemd/ai-digest-run.sh`

**Intent**: Add `mode_manual` in the wrapper's existing style (Bash 3.2, `run`, `die`, `finish`,
temp + `mv`), and the header documentation.

**Contract**: `ai-digest-run manual` (no argument); `step` calls `manual_log "$OUT_FILE"` before removing it when
`MODE == manual`; a new `lock_nowait` (fd 9, `flock -n`, the leftover sweep shared with `lock` through one helper,
no `write_marker`, returns 1 when busy, never `die`, never sets `LOCK_BUSY`) used only by `manual`; `lock` itself
keeps its behaviour; constants `MANUAL_WINDOW_FETCH=1200`,
`MANUAL_WINDOW_BUILD=600`, `MANUAL_COOLDOWN=300`, `MANUAL_STALE_PAST=120`, `MANUAL_STALE_FUTURE=60`, `MANUAL_KEEP=10`,
`MANUAL_LOG_LINES=400`, `MANUAL_LOG_BYTES=65536`; order and grammar as in Critical Implementation Details. Exit: 0
whenever a terminal state was written or nothing was waiting (the engine's 1/2 is in the state, not the exit); 3 for
a wrapper failure. `mode_alert`'s unit allowlist and `usage` gain `ai-digest-manual.service`.

### Success Criteria:

#### Automated Verification:

- Red first: the new `ai-digest-run.test.ts` cases fail on an assertion (not a missing file) before `mode_manual` exists; all other cases pass
- Green: `node_modules/.bin/vitest run deploy/systemd` passes (sandbox disabled)
- Existing wrapper cases unchanged: daily, friday, check, backup, portal and alert outputs byte-identical when no `manual/` directory exists
- Deliberate breaks, each red then restored: `flock -n` replaced by `flock -w 5` (lock-busy case red on the `-n` assertion); the masking loop skipped (planted-secret case red); `find -P` replaced by a glob that follows a symlinked entry (symlink case red); `lock_nowait` calling `write_marker` (run-active case red); meta-check in handoff §3 (the secret break must turn red through the log file, not only stdout)
- Shellcheck clean: `git ls-files -z 'deploy/*.sh' | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` (sandbox disabled)
- Local gate green without e2e (contract § Verification; baseline measured on the branch + delta, never absolute counts)

#### Manual Verification:

- [reviewer] No request file is ever opened, read, sourced or passed as an argument; every root write lands in `state/` or `$APP_DIR`; no step for `manual` other than the two kinds; no secret value can reach stdout, the journal or the log

---

## Phase 2: Server wiring — units, installer, portal mounts, `ssh ad-ops runs`, runbook, container proof

Driver: impl
Driver why: unit files, installer lines, mounts and runbook text are configuration and docs proven by the container test, `units.test.ts` and shellcheck, not led by a unit test.
Full e2e in phase gate: no

### Overview

Everything the maintainer installs, and the proofs only a Linux container gives: real `flock -n` and hostile spool
contents against the installed wrapper.

### Changes Required:

#### 1. Units

**File**: `deploy/systemd/ai-digest-manual.path`, `deploy/systemd/ai-digest-manual.service` (new),
`deploy/systemd/units.test.ts`

**Intent**: The pickup, mirroring `ai-digest-daily.service`.

**Contract**: path: `DirectoryNotEmpty=/opt/ai-digest/manual/requests`, `Unit=ai-digest-manual.service`,
`TriggerLimitIntervalSec=60`, `TriggerLimitBurst=5`, `[Install] WantedBy=paths.target`; service: `Type=oneshot`,
`ExecStart=/usr/local/sbin/ai-digest-run manual`, **no `SuccessExitStatus=`** (plan review F5), `OnFailure=ai-digest-alert@%n.service`,
`SyslogIdentifier=ai-digest-run`, `TimeoutStartSec=25min`, `Wants`/`After` `network-online.target docker.service`.
`units.test.ts`: twelve units, the manual pair pinned key by key (and the absence of `SuccessExitStatus` in the
manual service); `install-ops.sh` `UNITS` lists them.

#### 2. Installer and container test

**File**: `deploy/ops/install-ops.sh`, `deploy/ops/install-ops.test.sh`

**Intent**: Create the spool with the owners the intake checks and prove the intake on real Linux tools.

**Contract**: `manual/` root:root 0755, `manual/requests` 1000:1000 0700, `manual/state` root:root 0755 (idempotent;
second run no changes); the units installed, never enabled (the existing "not enabled" check covers the path unit).
`install-ops.test.sh` keeps its own copy of the unit list: its `UNITS` variable and the `systemd-analyze verify`
argument list both gain `ai-digest-manual.service` and `ai-digest-manual.path` (plan review F8: without that the
existing `PASS: systemd units installed and verified` line stays green while never verifying the new pair).
Container cases (dry-run wrapper with stub `docker`/`systemctl` on `AI_DIGEST_RUN_TEST_PATH`, **real** `flock`,
`find`, `rm`): a lock held by `flock "$APP_DIR/.run.lock" sleep 30 &` → `refused reason=scheduled-run-active` within
2 s; a FIFO, a symlink to `/etc/passwd`, a name with a newline and a valid name in `requests/` → all entries gone,
`/etc/passwd` untouched, only the valid one runs; real `systemctl show` without systemd as PID 1 →
`schedule-unknown`. New `pass` lines `manual intake: real flock refuses while the lock is held`, `manual intake:
hostile entries removed, nothing followed`, `manual intake: schedule unknown without systemd`.

#### 3. Portal mounts and flags

**File**: `deploy/systemd/ai-digest-run.sh` (`mode_portal`, `PORTAL_FLAGS`), `scripts/image-smoke.sh`

**Intent**: The portal sees `state/` read-only and may create files only in `requests/`.

**Contract**: `-v $APP_DIR/manual:/srv/manual:ro -v $APP_DIR/manual/requests:/srv/manual/requests`, only when
`$APP_DIR/manual` is a root-owned real directory (otherwise no mount, the portal shows „not installed”; a symlink →
exit 3 like `portal-state`); `PORTAL_FLAGS` gains `-e AI_DIGEST_MANUAL_DIR=/srv/manual` and `portal_flags` the same
(the parity test compares the full arrays, which since 2026-11-14 also carry the tmpfs homes, `--memory 1g --cpus 1`
and the `CLAUDE_*` variables: append, never reorder). The existing line `portal: start tag=<sha>` becomes
`portal: start tag=<sha> manual=<mounted|absent>` (one fixed word; `ai-digest-run.test.ts` updates its
`portal: start tag=${SHA}\n` expectation; `ad-ops-root`'s `portal: start` head already passes it). No readiness
line is added (`/api/health/ready` stays as it is): the wrapper's start line is root's own record of the mount.
Image smoke: mount a manual tree the same way, assert from inside the portal container that a file can be created in
`/srv/manual/requests` and not in `/srv/manual/state` (`PASS: portal manual requests writable, state read-only`).
`ai-digest-run.test.ts` portal cases cover both mount variants.

#### 4. CLI fallback and runbook

**File**: `deploy/ops/ad-ops-root` (`cmd_runs`), `deploy/ops/ad-ops.test.ts` (`describe("runs")`),
`deploy/README.md`

**Intent**: `ssh ad-ops runs` shows manual runs (FR-015 fallback) without losing scheduled history (follow-up #8).

**Contract** (rewritten 2026-11-17, drift D3): the per-mode spec list gains `manual:10` (`for spec in daily:20
check:14 friday:6 backup:8 alert:6 manual:10`); `record=` lines stay (the per-mode tails already bound them; manual
runs never record). The portal allowlist gains the heads `manual_request` and `run_active=` (OB-119 of
`chat-share-obs-fixes`: `runActiveMarker` logs `portal: run_active=stale mode=<m>`). The `docker:` head is tightened
(follow-up F4 of `2026-11-15-portal-audit-fixes`, triggered by this edit): a line starting `docker: Error response from
daemon` prints exactly `docker: Error response from daemon`, any other `docker:` line prints `docker: other` (no text
after the head passes). `ad-ops.test.ts` `describe("runs")` gains cases: a `run: mode=manual …` line in its own tail
and a flood of 25 daily lines not pushing it out; `portal: manual_request kind=fetch result=ok` and
`portal: run_active=stale mode=daily` pass; `docker: Error response from daemon: secret/path` → the head only;
`docker: invalid ref: x` → `docker: other`. Runbook: new § 18 „Ręczny przebieg z portalu” (what it does, the spool layout and owners, the
refusal reasons, exit codes and mail rule, install + `systemctl enable --now ai-digest-manual.path` as the
maintainer's step (precondition: § 17 backups enabled, which they are since 2026-11-14; check `backup=` in
`ssh ad-ops status` first), a live check list, how to disable it; recovery after a stop: a
directory left in `requests/` (exit 3 and up to `TriggerLimitBurst` alert mails, then the path unit stops in
`trigger-limit-hit`) or any trigger-limit stop — remove the entry by hand, `systemctl reset-failed
ai-digest-manual.path ai-digest-manual.service`, `systemctl restart ai-digest-manual.path`; the portal shows „Serwer
nie podjął żądania.” meanwhile and a left-over request is refused `stale` afterwards; **disable the path unit before
re-installing an older `deploy/`**: an older wrapper's `mode_alert` refuses `ai-digest-manual.service`, so its usage
exit 2 would fail the unit without any mail); § 15 lists the two units;
§ 16 step 5's stale sentence about `/opt/ai-digest/root` corrected. Follow-up closures (one appended line each, the
archive file otherwise untouched): #8 in `context/archive/2026-11-13-run-and-source-status/follow-ups/review-fixes.md`
gets `Closed by portal-audit-fixes (per-mode tails); manual tail added by manual-run-with-log`; F4 in
`context/archive/2026-11-15-portal-audit-fixes/follow-ups/review-fixes.md` gets `Closed by manual-run-with-log (fixed
docker: heads)`; #4 in `context/archive/2026-11-13-portal-backup-watch/follow-ups/review-fixes.md` gets `Closed in
substance: the wrapper prints portal: start tag=<sha> (checked by manual-run-with-log)`. Not taken, stays open with its
own trigger: `2026-11-17-filters-prompts-model` #13 (its fix renames the settings words in `settings-props.ts`, which
this slice does not edit; adding heads to the allowlist does not touch them).

### Success Criteria:

#### Automated Verification:

- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED` with the three new `manual intake:` lines and `PASS: systemd units installed and verified` (sandbox disabled)
- Green: `node_modules/.bin/vitest run deploy scripts` passes (twelve units; manual pair keys, no `SuccessExitStatus` on the manual service; portal mount variants and the `manual=mounted|absent` start line; `cmd_runs` manual tail, `manual_request`/`run_active=` heads and the `docker:` cases; `PORTAL_FLAGS` equals `portal_flags`)
- Shellcheck of the profile's file list (`AGENTS.md` command) clean (sandbox disabled)
- Deliberate breaks, each red then restored: `requests/` created `root:root` by the installer (container intake case red on the owner check); `TriggerLimitBurst` removed from the path unit (`units.test.ts` red); `-n` removed from the manual lock in the installed wrapper (real-flock container case red: it waits); meta-check in handoff §3 (the real-flock case must fail by timing out the 2 s bound, not by a stub)
- Local gate green without e2e (baseline after P1 + delta)

#### Manual Verification:

- [reviewer] The installer never enables or starts a unit; the portal mount exists only for a root-owned real `manual/`; the runbook makes enabling the maintainer's step with the § 17 backup check first and names no host, address or domain
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` contains `PASS: systemd units installed and verified` and `PASS: timers not enabled by the installer` (both seen in `scripts/ci-local.sh --log e30c22d7f0eab58a52eb2412637eda68faeada11 ops-check`), lines matching `^PASS: manual intake: ` and ends `ALL PASSED` (seen there); the `image` log matches `^PASS: portal manual requests writable, state read-only$`, keeps `PASS: portal engine root read-only, data writable` and ends `ALL PASSED` (both seen in the `e30c22d7f0eab58a52eb2412637eda68faeada11` image log)
- [human] On the server (§ 17 backups enabled, as since 2026-11-14): re-run `install-ops.sh` from the deployed `deploy/`, check the owners of `/opt/ai-digest/manual{,/requests,/state}`, enable `ai-digest-manual.path` (§ 18)
- [human] On the server: `systemctl show --timestamp=unix -P NextElapseUSecRealtime ai-digest-daily.timer` prints `@<epoch>` (else every manual run is refused `schedule-unknown`), and `systemd-analyze verify` accepts the path unit's `TriggerLimit*` keys on the server's systemd

---

## Phase 3: Portal core — request writer, state and log reader, outcomes

Driver: tdd
Driver why: no portal-side manual code exists (re-checked 2026-11-17: no `src/core/manual/`); the `runActiveMarker` move is led by its new `started` case; the writer's refusals, the strict parser over the shared fixtures and the staleness rules are pure functions over temp directories that a failing test can lead.
Full e2e in phase gate: no

### Overview

Everything the dashboard calls, in `src/core/manual/`, with no Next import: where the spool is, write a request, read
the newest run with its log, and the scheduled run in progress read from the existing `root/data/run-active`.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/manual/manual.test.ts` (new), `deploy/manual-fixtures.test.ts` (new, parse every fixture line),
`src/core/status/run-active.test.ts` (new)

**Intent**: Pin the portal's view of the grammar to the wrapper's own fixtures, and the writer's rules.

**Contract**: on temp dirs (never `data/`):
- `manualDir(env)`: `AI_DIGEST_MANUAL_DIR` trimmed; else `dirname(engineRoot(env))/manual`; else `null`; never the
  repo root;
- `requestManualRun(env, kind, now, deps?)` → `{ ok: true, id } | { ok: false, reason: "not_installed" | "busy" |
  "scheduled" | "io" }`: missing `requests/` → `not_installed` and nothing created (never `mkdir`); a pending request
  or a non-stale `running` state → `busy`; a fresh `run-active` (`runActiveMarker` non-null) → `scheduled`; otherwise exactly one empty file whose name
  matches `REQUEST_NAME` (`wx` flag; an `EEXIST` retried once with a new hex); a write error → `io`; an invalid kind
  throws a programming error;
- `parseStateLine(line)`: every fixture line round-trips; extra keys, missing keys, unknown state or reason,
  non-numeric epochs, a second line, over 512 bytes → `null`;
- `readManualStatus(env, now, deps?)` → `{ installed: false, scheduled } | { installed: true, latest: ManualRunView |
  null, scheduled }` with `scheduled: { mode, started } | null` = `runActiveMarker(env, now)` in both variants (the
  „Trwa: …” line and the disabled buttons need it also when the manual path is not installed): newest run by id across pending requests and state files; outcome
  `pending` / `not_picked_up` (pending over 60 s) / `running` / `unknown` (running over 1200 s fetch, 600 s build, or an
  unparsable state) / `done` / `partial` / `failed` / `refused` with its reason; the log text only for that run, at
  most 64 KiB read, non-printable bytes dropped again; a stale `run-active` (the existing `STALE_AGE_MS`) → `null`;
  never throws (unreadable dir → `installed: true, latest: null` with one `portalLog` line);
- a writer that creates the request outside `requests/` (`../`) is impossible: ids come only from `randomBytes(16)`;
- `readManualStatus` with the picked request gone and its `running` state present reports that run, never the previous
  one (the wrapper's no-gap rule, plan review F3); a state-less vanished request is simply absent;
- `runActiveMarker` (moved, `src/core/status/run-active.ts`): `mode=daily started=<epoch>` → `{ mode: "daily", started }`
  with `started` the epoch as a `Date`; a line without `started` uses the file's mtime; stale per mode (the moved
  `STALE_AGE_MS` values unchanged) → `null` with the existing `portal: run_active=stale mode=<m>` line; and
  `import { runActiveMarker } from "src/core/chat/guards"` is the same function (re-export), so `guards.test.ts`,
  `turn.test.ts`, `share.test.ts` and `preview.test.ts` pass unchanged.

#### 2. Test-side fake pickup (moved here from P4 by plan review F7)

**File**: `tests/e2e/support/manual-pickup.ts` (new, TEST-ONLY), `src/core/manual/pickup-parity.test.ts` (new, Vitest;
never under `tests/e2e/`: `vitest.config.ts` `include` does not cover it and Playwright's default `testMatch` would
run a `*.test.ts` there as a browser test)

**Intent**: A pickup that behaves like the wrapper through the shared fixtures, never through product code, ready
before P4 wires the dashboard and P5 drives it.

**Contract**: `pickup(dir, { outcome, reason?, log? })` handles every request name like the wrapper (oldest valid one
picked; its first state written before its request name is removed; the others removed with no state), writes
`running` then the final state and log lines built from `deploy/manual-fixtures.ts`; `writeRunActive(root, mode,
started)` / `clearRunActive(root)` write and remove `<root>/data/run-active` in the wrapper's grammar (`mode=<m>
started=<epoch>`, the interface `item-chat.spec.ts` already uses); `resetSpool(dir)` empties `requests/` and `state/` (the P5 spec's own precondition).
The Vitest case asserts its lines equal the fixtures and that `readManualStatus` reads what it wrote.

#### 3. Module

**File**: `src/core/manual/config.ts`, `src/core/manual/request.ts`, `src/core/manual/status.ts` (new),
`src/core/status/run-active.ts` (new: `runActiveMarker`, `STALE_AGE_MS`, the unknown-mode bound, moved from
`src/core/chat/guards.ts`), `src/core/chat/guards.ts` (imports and re-exports it; nothing else changes),
`src/core/db/read-only.ts` (header comment only)

**Intent**: The portal half of the contract, one module per concern; one reader of the wrapper's marker for chat and
dashboard; correct the stale `runs.db` sentence.

**Contract**: as in the tests; `MANUAL_KINDS = ["fetch", "build-digest"]`, `NOT_PICKED_UP_MS = 60_000`,
`RUNNING_STALE_MS = { fetch: 1_200_000, "build-digest": 600_000 }`; no stale map of its own (the marker's is the moved
`STALE_AGE_MS`; no `manual` entry is needed, a manual run never writes `run-active`);
`portalLog` lines `portal: manual_request kind=<k> result=<ok|busy|scheduled|not_installed|io>` (fixed words, no path).
The `read-only.ts` header states that the previous image opens `runs.db` read-only since S-02.

### Success Criteria:

#### Automated Verification:

- Red first: the new cases fail on an assertion before the module exists; other files pass
- Green: `node_modules/.bin/vitest run src/core/manual src/core/status src/core/chat src/core/settings deploy/manual-fixtures.test.ts` passes (sandbox disabled; the chat and settings suites prove the moved `runActiveMarker`)
- Green: `node_modules/.bin/vitest run src/core/manual/pickup-parity.test.ts` passes (pickup lines equal the fixtures; `readManualStatus` reads them)
- `git grep -nE "mkdir|rmSync|unlink" -- src/core/manual` finds nothing; `git grep -n "from \"next" -- src/core/manual` finds nothing
- Deliberate breaks, each red then restored: the writer dropping the pending check (`busy` case red); `parseStateLine` accepting an unknown reason (fixture-negative case red); the stale bound for `running` removed (`unknown` case red); meta-check in handoff §3 (the parser break must fail on a fixture from `deploy/manual-fixtures.ts`, proving the shared file is read)
- Local gate green without e2e (baseline after P2 + delta)

#### Manual Verification:

- [reviewer] The portal never creates directories, never removes files, never writes outside `requests/`, never reads a file other than `<id>.state`, `<id>.log`, `<engine root>/data/run-active` and the request names

---

## Phase 4: Dashboard action, polling route, E2E seed and fake pickup, seam sweep

Driver: impl
Driver why: a Server Action, a Route Handler, one client leaf and seed wiring over P3's tested core are proven by the build, the smoke and the browser suite.
Full e2e in phase gate: yes

### Overview

The owner's view: two buttons, the state line, the log, and the scheduled-run note; the E2E seed gains an empty spool
(the fake pickup is P3's); the seam sweep closes P1–P4.

### Changes Required:

#### 1. Action and route

**File**: `src/app/dashboard/manual-actions.ts` (new, `"use server"`), `src/app/api/manual-run/route.ts` (new)

**Intent**: The portal's two entry points, both session-checked first.

**Contract**: `startManualRun(kind: "fetch" | "build-digest")` → `requireSession()`, then `requestManualRun(process.env,
kind, new Date())`, returns the result (no redirect); any other kind → `{ ok: false, reason: "io" }`. `GET
/api/manual-run`: session check (no cookie or no session → 401 JSON `{ error: "unauthorized" }`, never data), then
`readManualStatus` as JSON, `Cache-Control: no-store`; no other method. Read the Next 16 route-handler and Server
Action docs under `node_modules/next/dist/docs/01-app/` first.

#### 2. Dashboard section

**File**: `src/app/dashboard/manual-run.tsx` (new, `"use client"` leaf), `src/app/dashboard/manual-copy.ts` (new),
`src/app/page.tsx`, `src/app/dashboard/run-summary.tsx`

**Intent**: The kit's sketch with the DESIGN-GAP copy; the server renders the initial status, the leaf polls.

**Contract**: `Dashboard` calls `readManualStatus(process.env, now)` once and passes it to `<ManualRun initial={…} />`
and its `scheduled` to `<RunSummary scheduled={…} />`, under a
`h2` „Ręczny przebieg” (DESIGN-GAP 6). `ManualRun`: `Button variant="outline"` „Pobierz teraz”, `Button` „Zbuduj
digest teraz” (both `h-11`, disabled while pending/running/scheduled or not installed); helper „Budowanie zapisuje
digest bieżącego tygodnia. Wysyłka wymaga osobnej akcji.” (DESIGN-GAP 4, replaces the kit's „podgląd”);
a `role="status"` line with `aria-label="Ręczny przebieg"` announcing transitions only (decision 17: the section owns
its own polite live region, because its state changes client-side while `RunSummary`'s is static after render;
`RunSummary`'s comment „the page's one `role="status"` region” is reworded to name both regions): „Czeka na serwer” / „W toku” / „Zakończono · <date>” /
„Częściowo · <date>” / „Błąd · <date>” (S-02 `OUTCOME` words, DESIGN-GAP 3) / „Odmówiono: <reason copy>” /
„Serwer nie podjął żądania.” / „Stan nieznany” (DESIGN-GAP 2); refusal copy (DESIGN-GAP 1): `scheduled-run-active`
„trwa przebieg z harmonogramu”, `schedule-soon` „za chwilę rusza przebieg z harmonogramu”, `schedule-unknown` „nie
udało się odczytać harmonogramu”, `cooldown` „poprzedni ręczny przebieg skończył się przed chwilą”, `stale`
„żądanie czekało zbyt długo na serwer”, plus `timeout` „przekroczono czas”, `wrapper` „błąd uruchomienia na serwerze”
(exactly the `REASONS` of `deploy/manual-fixtures.ts`; a unit case iterates over them, so a reason without copy is red;
`duplicate` is no reason since plan review F3: a duplicate gets no state file); not
installed „Ręczne uruchamianie nie jest włączone na serwerze.”; `<details>` „Dziennik przebiegu” (open after a start,
summary „Zobacz dziennik” on failure) with `<pre className="mt-3 max-h-64 overflow-auto rounded-md border bg-surface
p-4 font-mono text-mono">` (`text-mono` is the 13 px token; never a bracketed value, `scripts/ui-literals.test.ts`),
text only; dates through `formatWarsaw` of `src/lib/warsaw-clock.ts`; polling every 2 s while non-terminal, stopped on
unmount and on 401 (then `location.assign(loginRedirectUrl(location.pathname))`, `src/lib/login-redirect.ts`); after a
click the leaf also keeps polling until the newest run's id is at least
the id `startManualRun` returned (a stale terminal state of the previous run never stops it). The disabled rule is one
pure exported function `actionsDisabled(status)` in `manual-copy.ts` (unit-tested: pending, not picked up, running,
fresh `scheduled`, not installed). `RunSummary` shows „Trwa: <Dzienny|Piątkowy|Kontrola|Kopia> od <time>” when
`scheduled` is non-null (an unmapped mode word: „Trwa: przebieg z harmonogramu od <time>”), as a `<p>` above the
rows inside the same card, never an `<li>` (the dashboard spec filters the `listitem`s by „Dzienny”), also when the
runs panel is `none`/`busy`/`unavailable` (DESIGN-GAP 5, S-02 follow-up #3). Every gap marked `// DESIGN-GAP: <kit lacks>; <chosen> (change.md
DESIGN-GAP n).` Copy lives in `manual-copy.ts` (unit-tested map from reason/outcome to text); `manual-copy.ts` and
`manual-run.tsx` take only `import type` from `src/core/manual/` (the view type), never a value. New
`src/app/dashboard/manual-imports.test.ts` in the style of `src/app/usage-imports.test.ts`: from `manual-run.tsx` and
`manual-copy.ts` no value import reaches `src/core/**`.

#### 3. E2E seed

**File**: `tests/e2e/support/engine-seed.ts`, `tests/e2e/support/seed-constants.ts`

**Intent**: Give the dashboard an empty spool (idle); the pickup itself is P3's `manual-pickup.ts`.

**Contract**: the seed creates `$AI_DIGEST_E2E_DIR/manual/{requests,state}` empty (the portal finds it through the
`dirname(engineRoot)/manual` fallback, so the `webServer` entry is untouched). The spool is shared by every spec of a
`fullyParallel` run: no existing spec may assert on the „Ręczny przebieg” section, and the „Trwa: …” line of
`RunSummary` is an extra `<p>` beside the last-run rows, never a replacement of their text (plan review F7). It can
appear in any `chromium` dashboard spec while `item-chat.spec.ts` holds its `run-active` marker; the existing
locators (`status` named „Ostatnie przebiegi”, `listitem` filters, `status` filtered by /materiał/) are unaffected.

#### 4. Seam sweep (P1–P4)

**Intent**: Read the P1–P4 diff for a second copy of a rule (request regex, reason list, stale bounds, window and
cooldown values, log bounds), stale comments (wrapper header, `read-only.ts`, `engine-seed.ts`), stale docs; fix in
place; list findings in handoff §3.

**Contract**: `AGENTS.md` Project Structure gains `src/core/manual/`, `src/app/dashboard/manual-*`,
`src/app/api/manual-run/`, `deploy/manual-fixtures.ts`, `src/core/status/run-active.ts` (the one reader of the
wrapper's marker, re-exported by `chat/guards.ts`), the manual units and `ai-digest-run manual`, the spool
`/opt/ai-digest/manual/{requests,state}` mounted at `/srv/manual` (`AI_DIGEST_MANUAL_DIR`), the journal word
`portal: manual_request kind=<k> result=<…>` and the start line's `manual=<mounted|absent>`; Commands: the
`ssh ad-ops runs` sentence names the `manual 10` tail, the `manual_request`/`run_active=` heads and the fixed `docker:`
heads (`docker: Error response from daemon` or `docker: other`, replacing „a `docker:` line cut at its first following
colon”); the `deploy/systemd/` sentence counts twelve units; the chat sentence keeps „scheduled engine run” (a manual
run does not pause chat, decision 9); follow-up #3 in the run-and-source-status archive gets `Closed by
manual-run-with-log` (or the remaining half named). Follow-ups file `context/changes/manual-run-with-log/follow-ups/
review-fixes.md` (new) with `Trigger:` lines: manual runs in `runs.db` history (owner asks for one history list);
a queue instead of refusal (owner asks); test-plan risks `manual-run-never-parallel`, `manual-run-state-visible`,
`manual-run-only-after-login` (`/10x-test-plan --refresh`); E2E as a `scripts/ci-local.sh` job (profile § 11).

### Success Criteria:

#### Automated Verification:

- `pnpm build` exits 0; `scripts/portal-local.sh smoke 3100` passes unchanged; port 3100 free after
- `pnpm exec playwright test` passes from a cold start (e2e baseline measured on the branch + delta; existing dashboard specs unchanged with the spool in the seed); ports 3102 and 3103 free after
- Green: `node_modules/.bin/vitest run src/app src/core/manual scripts/ui-literals.test.ts` passes incl. the copy map over every `REASONS` entry, `actionsDisabled` and `manual-imports.test.ts` (sandbox disabled)
- The only new `"use client"` file is `src/app/dashboard/manual-run.tsx` (`git diff --name-only $(git merge-base main HEAD)..HEAD | xargs grep -l '"use client"'` lists it alone); `manual-imports.test.ts` green; `git grep -n 'AI_DIGEST_E2E_DIR' -- src scripts deploy Dockerfile` finds nothing
- 401 probe recorded in handoff §3: `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3101/api/manual-run` without a cookie answers `401` on `scripts/portal-local.sh serve 3101`, and with the session cookie from `playwright/.auth/owner.json` `200`; port 3101 free after
- Deliberate breaks, each red then restored: the route's session check removed and `/api/manual-run` allowlisted in the proxy (probe without a cookie shows `200` with JSON: red); `actionsDisabled` dropping `running` (its unit case goes red; no seeded running state, so the P5 spec starts idle); the copy map returning the raw token for `schedule-soon` (unit red); `manual-run.tsx` importing a value from `src/core/manual/status` (`manual-imports.test.ts` red); meta-check in handoff §3
- Seam sweep done: findings and fixes listed in handoff §3; `grep -c '^ *Trigger:' context/changes/manual-run-with-log/follow-ups/review-fixes.md` ≥ 4; `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` PASS
- Scope: `git diff --name-only $(git merge-base main HEAD)..HEAD` (at plan time `5f16481`; never `f78356f`, which now spans the 255 merged commits) lists only files named in this plan (plus `context/changes/manual-run-with-log/`, `context/foundation/roadmap.md`, `AGENTS.md`, `playwright.config.ts` projects and the four archive follow-up files named in P2 § 4 and P4 § 4)
- Local gate green including e2e (baseline + delta)

#### Manual Verification:

- [visual] Screenshots at 1280 px and ~400 px on `scripts/portal-local.sh serve 3101` with an absolute scratchpad root seeded by `engine-seed.ts` and states set with `manual-pickup.ts` (login through the sink, profile § 9), in both themes (`localStorage` `ai-digest-theme` = `light` and `dark`), against the board's „Przegląd” screen for visual values and the kit's `Dashboard` sketch for layout (`/styleguide/screens#dashboard` in the `designs/` app, never on 3000/4321): (a) idle; (b) queued „Czeka na serwer”; (c) running „W toku” with the log open and both buttons disabled; (d) done; (e) partial; (f) failed with „Zobacz dziennik”; (g) refused `scheduled-run-active`; (h) refused `schedule-soon`; (i) not picked up; (j) not installed; (k) a scheduled run in progress („Trwa: …”); (l) a truncated log at max-height 256 px; tokens only, visible focus, no colour-only state, no horizontal scroll at 400 px
- [human] Accept or replace the DESIGN-GAP copy 1–6 (refusal reasons, queued / not picked up / unknown / not installed, partial and failed words and the truncation line, the build helper sentence replacing the kit's „Budowanie tworzy podgląd”, „Trwa: …”, the section heading) together with S-02's pending row 5.10
- [reviewer] `requireSession` (action) and the session check (route) run before any read or write; the client leaf imports no `src/core`; the log is rendered as text, never HTML; no raw hex; touch targets ≥ 44 px

---

## Phase 5: Manual-run E2E — action, states, refusals, reconnect, only after login

Driver: e2e
Driver why: the risks cross the session gate, a Server Action writing a file, a polling route and the rendered states, and exist only end to end; P4 built the feature, the seed and the pickup; contract E2E=on.
Full e2e in phase gate: yes

### Overview

`test-plan.md` has no portal risk, so the risks are named here: **manual-run-state-visible** (a click writes exactly
one request of the right kind; the dashboard follows the root-written state through queued, running and every terminal
outcome and refusal reason, survives a reload, and never offers a second run while one is pending or running or a
scheduled run holds the lock) and **manual-run-only-after-login** (no request, no state and no log without a
session). The never-parallel rule itself lives on the root side (P1 dry-run, P2 real `flock`) and stays a `[human]`
check on the server.

### Changes Required:

#### 1. Specs

**File**: `tests/e2e/manual-run.spec.ts` (its own project `manual`, `dependencies: ["usage"]`, signed-in
`storageState`, `test.describe.configure({ mode: "serial" })`), `tests/e2e/manual-run.anon.spec.ts` (project `anon`),
`playwright.config.ts` (`projects` only: `chromium`'s `testIgnore` gains `manual-run\.spec\.ts`, the new `manual`
project after `usage` with a comment in the style of the others; the `webServer` entries untouched)

**Intent**: One reviewed spec per risk, slug in the titles, modelled on `tests/e2e/seed.spec.ts` and
`.claude/skills/10x-e2e/references/e2e-quality-rules.md`.

**Contract**: titles `manual-run-state-visible: …` / `manual-run-only-after-login: …`. Chromium: click „Pobierz
teraz” → exactly one `fetch.<id>` in `requests/` and the status „Czeka na serwer”, both buttons disabled; `pickup`
running → „W toku” with the log open; final done/partial/failed → the outcome word and the log lines from the fixture;
„Zbuduj digest teraz” writes a `build-digest.<id>`; each refusal reason shows its copy; a reload during running shows
„W toku” again; a fresh `run-active` (`writeRunActive(root, "daily", now)`) disables both buttons and shows „Trwa:
Dzienny od …”; no pickup within the bound (seeded old request) → „Serwer nie podjął żądania.”. The spec owns the
spool and, in its project, the `run-active` marker: it runs after every other signed-in project (so
`item-chat.spec.ts`'s marker never disables its buttons, plan review 2026-11-17 F5), `resetSpool` before each test,
`clearRunActive` in `afterAll`, the marker test last (plan review F7). Anon: `GET /api/manual-run` → 401 with no state
field; `/` → login screen; no assertion on `requests/` (the chromium spec writes there in parallel; the action's
session check is the P4 `[reviewer]` row 4.12). Role-based locators, state waits (`expect.poll`, `toHaveText`), no
fixed sleeps.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/manual-run.spec.ts tests/e2e/manual-run.anon.spec.ts` passes, then the full suite passes (e2e baseline after P4 + the new tests); ports 3102 and 3103 free after
- Deliberate breaks, each red then restored and quoted in handoff §3: `requestManualRun` skipping the pending check (the one-request assertion red); the client poll stopping after the first response (running → done transition red); the route's session check removed with `/api/manual-run` allowlisted (anon spec red); meta-check: each break turns only its own test red
- Local gate green including e2e

#### Manual Verification:

- [reviewer] Specs use role-based locators and state waits, no sleeps; state lines come from `deploy/manual-fixtures.ts` through `manual-pickup.ts`, not copied literals; no product code path added for tests; `manual-run.spec.ts` runs only in the `manual` project
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` has a line matching `Test Files .*passed` and none matching `Test Files .*failed` (seen as `Test Files  150 passed (150)` in `scripts/ci-local.sh --log e30c22d7f0eab58a52eb2412637eda68faeada11 gate`) and `✓ Compiled successfully` (seen in the same log)
- [human] After the deploy and § 18 enablement: one manual fetch and one manual build from the live portal; state and log appear; `ssh ad-ops runs` shows `run: mode=manual` lines; the build sends nothing
- [human] On the server: a manual request while a scheduled unit runs (or within 20 min of the 05:00 daily) is refused with the reason shown; the scheduled run is not delayed
- [human] Confirm the decisions beyond the literal PRD and kit: (a) refusal also inside a start window and a 5-minute cooldown, not only while a scheduled run is active (Business Logic Changes says „gdy przebieg z harmonogramu biegnie”); (b) the log is bounded to 400 lines / 64 KiB (FR-012 „zobaczyć log”); (c) manual history = the newest 10 runs, not the `runs.db` list; (d) no mail for a manual engine failure; (e) enabling only after § 17 steps 1–10, stricter than PRD Constraints (backup before „wątki i podsumowania”); (f) the build helper sentence replacing the kit's „podgląd”
- [human] Add the risks `manual-run-never-parallel`, `manual-run-state-visible`, `manual-run-only-after-login` to `context/foundation/test-plan.md` with `/10x-test-plan --refresh`

---

## Testing Strategy

### Unit Tests:

- `deploy/systemd/ai-digest-run.test.ts`: `mode_manual` intake, refusals, window and cooldown boundaries, state lines
  vs fixtures, log bounds, masking, retention, `run-active` untouched by `manual`, existing modes byte-identical.
- `deploy/systemd/units.test.ts`, `ad-ops-root` tests: twelve units, manual pair keys, `cmd_runs` manual tail,
  `manual_request`/`run_active=` heads, fixed `docker:` heads.
- `src/core/manual/manual.test.ts`, `deploy/manual-fixtures.test.ts`: writer rules, strict parser, outcomes and
  staleness, `scheduled` from `run-active`, never throws; `src/core/status/run-active.test.ts` (moved reader,
  `started`, re-export).
- `src/app/dashboard` copy map and `manual-imports.test.ts`; `src/core/manual/pickup-parity.test.ts` parity of the
  E2E pickup with the fixtures.

### Integration Tests:

- `deploy/ops/install-ops.test.sh` in `ubuntu:24.04`: real `flock -n`, hostile `requests/`, `schedule-unknown`,
  `systemd-analyze verify` of the twelve units, nothing enabled.
- `scripts/image-smoke.sh`: portal can create in `requests/`, not in `state/`.
- `scripts/portal-local.sh smoke 3100`; Playwright `manual-run-state-visible`, `manual-run-only-after-login`.

### Manual Testing Steps:

1. P4 `[visual]` screenshots of every state at 1280 and ~400 px.
2. P2/P5 `[human]` server steps: install (§ 17 backups on), enable the path unit, the `systemctl --timestamp=unix` read, one
   live fetch and one live build, a refusal against a running timer.

## Performance Considerations

The portal polls a 64 KiB-bounded log every 2 s only while one run is non-terminal; each poll lists one directory of
at most ~12 entries and reads two small files. The wrapper's added cost on the server is one `systemctl show` per
timer and a directory listing per pickup; a manual fetch holds the lock at most ~930 s, which the 20-minute window
keeps clear of every timer. No new concurrency: one manual run at a time, under the scheduled runs' lock.

## Migration Notes

None. `ai-digest.db` stays at 8, `runs.db` and `portal.db` at 1. Rollback to the previous image: it has no `manual`
mode, no route and no section; a leftover `manual/` tree and units are inert until the maintainer disables the path
unit (runbook § 18 says how). A rolled-back wrapper (the installer copy) without `manual` makes the enabled service
exit 2 (usage); the unit has no `SuccessExitStatus=` (plan review F5), so the unit fails visibly, but the older
wrapper's `mode_alert` refuses `ai-digest-manual.service`, so no mail is sent: § 18 says to disable the path unit
before reinstalling an older `deploy/`.

## References

- Research: `context/changes/manual-run-with-log/research.md`; identity, DESIGN-GAPs, follow-ups: `change.md`
- Format example: `context/archive/2026-11-13-item-browse-and-page/plan.md`
- `deploy/systemd/ai-digest-run.sh` `lock`, `step`, `record_run`, `die`, `finish`, `cleanup`, `mode_daily`,
  `mode_friday`, `mode_portal`, `PORTAL_FLAGS`, `HARDEN`; `deploy/systemd/*.service`, `*.timer`; `units.test.ts`;
  `ai-digest-run.test.ts` `stub`; `deploy/readiness-fixtures.ts`
- `deploy/ops/install-ops.sh` `UNITS`; `install-ops.test.sh` schedule block; `deploy/ops/ad-ops-root` `cmd_runs`;
  `scripts/image-smoke.sh` `portal_flags`
- `src/app/page.tsx` `Dashboard`; `src/app/dashboard/run-summary.tsx` `OUTCOME`; `src/app/session.ts`; `src/proxy.ts`;
  `src/core/status/engine-root.ts`; `src/core/db/read-only.ts` header; `src/core/run-build-digest.ts`
- `tests/e2e/support/engine-seed.ts`, `seed-constants.ts`; `playwright.config.ts`
- Kit: `designs/docs/SCREENS.md` § „Dashboard `/`”; `Dashboard` in
  `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx`
- Runbook `deploy/README.md` §§ 15–17
- `src/core/chat/guards.ts` `runActiveMarker`, `STALE_AGE_MS`, `QUIET_WINDOWS`; `src/lib/login-redirect.ts`,
  `src/lib/warsaw-clock.ts`; `src/app/usage-imports.test.ts`; `scripts/ui-literals.test.ts`; `src/app/globals.css`
  `--text-mono`; `tests/e2e/item-chat.spec.ts` (writes `run-active`)

## Open Risks & Assumptions

- `PROVABLE IN RUN: no`: the path unit firing, the lock against a live timer, root starting the engine and the log
  reaching the live portal are `[human]` rows (2.8, 2.9, 5.6, 5.7).
- `systemctl show --timestamp=unix -P NextElapseUSecRealtime` must print `@<epoch>` on the server's systemd; if not,
  every manual run is refused `schedule-unknown` (fail closed, visible), and the read needs a fix slice.
- Residual race (narrowed by plan review F4: a scheduled service `activating`/`active` refuses the manual run, and a
  request older than 120 s is refused `stale`): a scheduled unit started by hand **after** a manual fetch took the lock
  can still meet it; backup (600 s) or check (300 s) could then die `lock busy` and mail. Rare; documented in § 18.

## Known risks

Recorded by the plan reviews (`reviews/plan-review.md`, `reviews/plan-review-2026-11-17.md`), not fixed in the plan:

- A compromised portal can stop the manual path (a directory in `requests/`, or more than 5 triggers a minute → the
  path unit stops in `trigger-limit-hit`) and cause up to 5 alert mails; it cannot make root do more than start
  `fetch`/`build-digest`. Recovery is maintainer work (§ 18). Accepted: denial of the feature only.
- The wrapper runs with `LC_ALL=C`, so the log's printable filter keeps ASCII only; Polish characters in engine output
  are dropped from `<id>.log` (the journal keeps them). Visible in the `[visual]` row; owner may ask for a UTF-8-aware
  filter later.
- `systemctl show --timestamp=unix` needs a recent systemd (the server's version is not recorded in the repo); an older
  one makes every manual run `schedule-unknown` (fail closed, visible). `[human]` row 2.9 checks it; a fix slice would
  parse the default timestamp with `date -d`.
- The E2E spool and the `run-active` marker live in the shared seeded root; isolation rests on `manual-run.spec.ts`
  running in its own `manual` project after `usage` (P5) and on no other spec asserting on the manual section (P4 § 3).
  The „Trwa: …” `<p>` can appear in a `chromium` dashboard spec while `item-chat.spec.ts` holds its marker; existing
  locators ignore it. A flake there is a test-ordering bug, not a product one.
- A manual run does not write `run-active`, so chat, share and preview stay available during a manual `fetch` or
  `build-digest` (neither makes a Claude call; the PRD rule and AGENTS.md speak of a scheduled run). Decision 9.
- The portal can write `root/data/run-active` itself (`root/data` is rw for it, runbook § 16); a forged or removed
  marker only changes the portal's own display and buttons — the root lock and `systemctl` checks stay the authority.
- Backups (§ 17) are live since 2026-11-14 (maintainer record, not re-observed by this review); the § 18 ordering
  sentence stays as a check, no parking reason. If `ssh ad-ops status` shows `backup=not-enabled` at ship time, the
  enablement row 2.8 waits for it.
- DESIGN-GAP copy 1–6 accepted by the owner 2026-11-14 (4.11); the `stale` refusal copy is new in this review
  (replacing the dead `duplicate` entry) and rides on that acceptance, revisable after live use.

## Autonomous decisions

1. **Five phases (tdd, impl, tdd, impl, e2e), research's shape kept.** Chosen: root side and portal side each
   provable alone; docs ride with P2 (runbook) and P4 (AGENTS.md, seam sweep). Rejected: a sixth docs phase (a fixed
   cost for text). Would change: P4's agent running out of budget (then split the seed/pickup into its own phase).
2. **Trigger = root path unit on a root-owned spool with a uid-1000 `requests/`, name-only intake** (research (a)).
   Rejected: `portal-state/requests` (uid 1000 owns the parent), a request with content, Docker socket, in-process
   engine, polling timer, socket service. Would change: the path unit misbehaving on the server (then a root-owned
   spool with a minute timer, still name-only).
3. **Refuse, never wait; plus a start window (20 min fetch, 10 min build) and a 5-minute cooldown** — the window and
   cooldown go **beyond the PRD's literal rule** (it speaks of a scheduled run that „biegnie”); `[human]` 5.8 (a).
   Why: backup and check wait only 600/300 s for the lock, shorter than a manual fetch's ~930 s hold. Cooldown 5 min
   (research suggested 10) to keep a retry after a failure cheap while still bounding a compromised portal to about
   12 starts an hour. Would change: the owner preferring a queue or other values.
4. **No `runs.db` 0002; manual history = newest 10 state files** (research (d)): a 0002 would blank the runs panel and
   fail every scheduled `record-run` after a rollback. Would change: the owner wanting one history list.
5. **Log bounded to 400 lines / 64 KiB, printable only, `secrets.env` values and URL userinfo masked by root** —
   bounded log beyond FR-012's literal „zobaczyć log”; `[human]` 5.8 (b). Would change: the owner needing longer logs
   (raise the bound; the journal keeps everything).
6. **Manual failure mail: only a wrapper failure (exit 3)** (engine outcomes and refusals are written to the state
   and exit 0; the unit has no `SuccessExitStatus=` since plan review F5, so a usage exit 2 also mails); `[human]`
   5.8 (d). Why: the owner is looking at the portal when it fails. Would change: the owner wanting mail for every
   failed manual run.
7. **Enable the path unit only with § 17 backups running** — stricter than PRD Constraints (backup before
   „wątki i podsumowania”); `[human]` 5.8 (e), accepted. Since 2026-11-14 the backups run, so this is a check in § 18,
   not a parking reason (re-review 2026-11-17, drift D10). Would change: the backup timer found disabled.
8. **„podgląd” replaced: „Budowanie zapisuje digest bieżącego tygodnia. Wysyłka wymaga osobnej akcji.”** — against the
   kit's literal sentence (research (e): the build writes the real week file and claims items); `[human]` 4.11 and 5.8 (f).
   Would change: the designer's copy.
9. **No marker of this slice; a scheduled run is read from the existing `root/data/run-active`, and a manual run does
   not write it** (re-review 2026-11-17 F1, replacing the 2026-11-14 `state/scheduled` decision). Chosen: one marker,
   one reader (`runActiveMarker`, moved to `src/core/status/run-active.ts`); S-02 follow-up #3 closes through it.
   Rejected: (a) the plan's own `state/scheduled` (a second copy of one rule, and edits to all four scheduled modes);
   (b) change.md drift D1's suggestion that `mode_manual` take its lock through `lock()` so `run-active` reads
   `mode=manual`: chat would then refuse with „biegnie przebieg z harmonogramu” (wrong words), `STALE_AGE_MS` would
   need a `manual` entry, and the reason the chat pauses (the scheduled `summarise` needs the subscription) does not
   apply to `fetch`/`build-digest`, which make no Claude call. Would change: the owner wanting chat paused during a
   manual run (then `lock_nowait` calls `write_marker`, `STALE_AGE_MS` gains `manual: 30 min`, and the chat copy
   becomes neutral).
10. **`cmd_runs`: a `manual:10` tail in the per-mode list, `record=` lines kept, `manual_request` and `run_active=`
    portal heads, fixed `docker:` heads** (re-review 2026-11-17 F2; follow-up #8 closed in substance by
    `portal-audit-fixes`, F4 and OB-119 taken because this slice edits `cmd_runs`). Would change: a real `docker:` line
    whose text after the head the maintainer needs in `ssh ad-ops runs` (the journal keeps it).
11. **Spool location for the portal: `AI_DIGEST_MANUAL_DIR`, else `dirname(engineRoot)/manual`; the portal never
    creates it.** Why: production sets the variable in `PORTAL_FLAGS`; the fallback lets E2E use
    `$AI_DIGEST_E2E_DIR/manual` without changing the `/10x-e2e-setup`-owned `webServer` entry; never creating the
    directory keeps the fallback harmless locally. Would change: `/10x-e2e-setup` adding the variable to `webServer`
    (then the fallback can go).
12. **Request created with `O_EXCL` under its final name, no temp file.** Would change: none.
13. **A directory entry in `requests/` is a wrapper failure (exit 3, mail), never descended; every other bad entry is
    removed.** Why: the portal never creates directories, so one means a bug or a compromise. Would change: none.
14. **Polling a Route Handler every 2 s, not SSE.** Why: one client leaf, no long-lived connection through Caddy.
    Would change: a later slice adding streaming for chat.
15. **Risk slugs `manual-run-state-visible`, `manual-run-only-after-login` (E2E) and `manual-run-never-parallel`
    (root side, `[human]` on the server)**; `[human]` 5.9 for the test-plan refresh, never a hand edit.
16. **Roadmap S-08 → `planning`** (skill's roadmap sync), committed with the plan as the step prompt requires.
17. **The manual section owns a second polite `role="status"` region** (`aria-label="Ręczny przebieg"`; re-review
    2026-11-17 F6, drift D6). Chosen: its state changes client-side and the kit asks to announce those transitions;
    `RunSummary` is rendered once per request and stays its own region (comment reworded). Rejected: routing manual
    transitions through `RunSummary` (a server component; it would need to become a client leaf). Would change: an
    accessibility review asking for one region per page.
18. **No readiness line for the manual path** (drift D11 made it optional). Chosen: the wrapper's
    `portal: start tag=<sha> manual=<mounted|absent>` records the mount where root decides it; the three readiness
    parsers (`ad-ops-root`, `ai-digest-run.sh`, `prod-verify.sh`) stay untouched. Would change: the maintainer wanting
    the state in `ssh ad-ops status`.
19. **Drift D1–D12 folded into this plan on 2026-11-17** (all accepted except D1's „manual writes `run-active`” half
    and D2's optional `QUIET_WINDOWS` pre-disable, both rejected above in 9 and Critical Implementation Details). Phase
    count, order and drivers unchanged. Would change: none.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Wrapper `manual` mode and the shared grammar

#### Automated

- [x] 1.1 Red first: new ai-digest-run.test.ts cases fail on an assertion before mode_manual exists; other cases pass — 0f3ff80
- [x] 1.2 Green: vitest deploy/systemd passes — 0f3ff80
- [x] 1.3 Existing wrapper cases byte-identical when no manual/ directory exists — 0f3ff80
- [x] 1.4 Deliberate breaks (flock -w, masking skipped, symlink followed, marker written by lock_nowait) go red and are restored; meta-check recorded — 0f3ff80
- [x] 1.5 Shellcheck clean — 0f3ff80
- [x] 1.6 Local gate green without e2e (baseline + delta) — 0f3ff80

#### Manual

- [x] 1.7 [reviewer] No request file opened, read, sourced or passed; root writes only in state/ or $APP_DIR; only the two kinds; no secret value reachable — dfda698 (impl review)

### Phase 2: Server wiring — units, installer, portal mounts, `ssh ad-ops runs`, runbook, container proof

#### Automated

- [x] 2.1 install-ops.test.sh in ubuntu:24.04 ends ALL PASSED with the three manual intake lines and units verified — e303d23
- [x] 2.2 Green: vitest deploy scripts passes (twelve units, manual keys, mount variants, cmd_runs, flag parity) — e303d23
- [x] 2.3 Shellcheck clean — e303d23
- [x] 2.4 Deliberate breaks (requests root-owned, TriggerLimitBurst removed, -n removed) go red and are restored; meta-check recorded — e303d23
- [x] 2.5 Local gate green without e2e (baseline + delta) — e303d23

#### Manual

- [x] 2.6 [reviewer] Installer never enables or starts a unit; portal mount only for a root-owned real manual/; runbook makes enabling the maintainer's step after the § 17 backup check, no host or address — dfda698 (impl review)
- [x] 2.7 [reviewer] (CI at ship) ops-check log has units verified, timers not enabled, manual intake lines, ALL PASSED; image log has the manual mount line, engine root line, ALL PASSED — CI ci-local@84c09fa
- [x] 2.8 [human] On the server (§ 17 backups enabled): reinstall deploy/, check manual/ owners, enable ai-digest-manual.path — decyzja właściciela 2026-11-18: reinstalacja, manual/ 700 1000:1000, unit path włączony
- [x] 2.9 [human] On the server: systemctl show --timestamp=unix prints @<epoch> for NextElapseUSecRealtime; TriggerLimit keys accepted — decyzja właściciela 2026-11-18: systemd 255 ignoruje `--timestamp=unix`; naprawione w PR #96 przez list-timers JSON; TriggerLimit zaakceptowany

### Phase 3: Portal core — request writer, state and log reader, outcomes

#### Automated

- [x] 3.1 Red first: new manual and fixture cases fail on an assertion; other files pass — 5889aec
- [x] 3.2 Green: vitest src/core/manual, status, chat, settings and deploy/manual-fixtures.test.ts pass — 5889aec
- [x] 3.3 Green: vitest pickup-parity.test.ts passes (pickup lines equal the fixtures; readManualStatus reads them) — 5889aec
- [x] 3.4 No mkdir/rm/unlink and no Next import in src/core/manual — 5889aec
- [x] 3.5 Deliberate breaks (pending check dropped, unknown reason accepted, running stale bound removed) go red and are restored; meta-check recorded — 5889aec
- [x] 3.6 Local gate green without e2e (baseline + delta) — 5889aec

#### Manual

- [x] 3.7 [reviewer] Portal never creates dirs, never removes files, never writes outside requests/, reads only state, log, run-active and request names — dfda698 (impl review)

### Phase 4: Dashboard action, polling route, E2E seed and fake pickup, seam sweep

#### Automated

- [x] 4.1 Build exits 0; portal-local smoke 3100 passes unchanged; port free — acde934
- [x] 4.2 Full Playwright suite passes from cold start with the spool in the seed (baseline + delta); ports 3102 and 3103 free — acde934
- [x] 4.3 Green: vitest src/app, src/core/manual and ui-literals pass incl. copy map over REASONS, actionsDisabled, manual-imports — acde934
- [x] 4.4 manual-run.tsx is the only new client file; manual-imports test green; no AI_DIGEST_E2E_DIR in product files — acde934
- [x] 4.5 401 probe recorded: /api/manual-run 401 without cookie, 200 with the session cookie; port 3101 free — acde934
- [x] 4.6 Deliberate breaks (route session check removed, actionsDisabled dropping running, raw token copy, value import from src/core) go red and are restored; meta-check recorded — acde934
- [x] 4.7 Seam sweep done; follow-ups with ≥ 4 Trigger lines; validate-rule-files PASS — acde934
- [x] 4.8 Scope: diff from the merge base lists only planned files — acde934
- [x] 4.9 Local gate green including e2e (baseline + delta) — acde934

#### Manual

- [x] 4.10 [visual] Idle, queued, running with log, done, partial, failed with Zobacz dziennik, refused scheduled-run-active, refused schedule-soon, not picked up, not installed, scheduled run in progress, truncated log, at 1280 px and ~400 px, both themes, against the board and the kit Dashboard sketch — 8ccd948 (visual gate: 84 shots, reviews/visual-review.md)
- [x] 4.11 [human] Accept or replace DESIGN-GAP copy 1–6 together with S-02 row 5.10 — decyzja właściciela 2026-11-14: teksty DESIGN-GAP 1–6 zaakceptowane, poprawki po użyciu na żywo (razem z S-02 5.10)
- [x] 4.12 [reviewer] Session checks before any read or write; client leaf imports no src/core; log rendered as text; no raw hex; targets ≥ 44 px — dfda698 (impl review)

### Phase 5: Manual-run E2E — action, states, refusals, reconnect, only after login

#### Automated

- [x] 5.1 manual-run-state-visible and manual-run-only-after-login specs pass alone, then the full suite passes (e2e baseline + delta); ports free — e62ecec
- [x] 5.2 Deliberate breaks (pending check skipped, poll stops early, route session check removed) each turn only their own test red and are restored — e62ecec
- [x] 5.3 Local gate green including e2e — e62ecec

#### Manual

- [x] 5.4 [reviewer] Role-based locators, state waits, no sleeps; state lines from the shared fixtures; no test-only product path; spec only in the manual project — dfda698 (impl review)
- [x] 5.5 [reviewer] (CI at ship) gate log Test Files passed with none failed and Compiled successfully — CI ci-local@84c09fa
- [x] 5.6 [human] After deploy and § 18 enablement: one live manual fetch and one build; state and log appear; ssh ad-ops runs shows mode=manual; nothing sent — zweryfikowane 2026-11-26: z portalu fetch (run: mode=manual step=fetch exit=0) i build-digest (step=build-digest exit=0), manual_request result=ok; build tuż po fetchu odmówiony z widocznym powodem refused reason=cooldown (H-011)
- [x] 5.7 [human] On the server: a manual request during or just before a scheduled run is refused with the reason shown; the scheduled run is not delayed — porzucone 2026-12-04 decyzją właściciela: odmowę pokrywają testy, ręczny test o 05:00 niewart zachodu
- [x] 5.8 [human] Confirm decisions beyond PRD and kit: start window and cooldown, bounded log, newest-10 history, no mail on engine failure, enabling after § 17, build helper sentence — decyzja właściciela 2026-11-14: (a)–(f) zaakceptowane bez zmian w planie
- [ ] 5.9 [human] Refresh test-plan.md (manual-run-never-parallel, manual-run-state-visible, manual-run-only-after-login) via /10x-test-plan --refresh — 2026-11-18: odłożone do odświeżenia po S-09 (koniec M-2)
- [x] 5.10 [human] At § 18: restart the portal and enable ai-digest-manual.path in one sitting (between them, and whenever manual/ exists with the unit disabled, the buttons are live but nobody serves a click; follow-ups 5–6); after enablement click no more than 5 times a minute (trigger limit) — decyzja właściciela 2026-11-18: portal zrestartowany i unit path włączony w jednym posiedzeniu, manual=mounted
