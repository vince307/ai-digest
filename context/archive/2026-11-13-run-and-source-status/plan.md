# Run and source status (M-2 S-02) — Implementation Plan

## Overview

After login the root page `/` becomes the dashboard „Przegląd”: the last daily, Friday and check run with their result
and errors, the state of every source from `sources.yaml`, the counts the next digest will hold and what waits for a
transcript or a summary — without logging in to the server (PRD `prd-v2.md` FR-002, US-01). The portal reads the
engine database **read-only** through one opener in `src/core/db/` (never `openDatabase`, never a migration) and
reuses the CLI's own store functions (FR-015). Run outcomes, which today exist only as journal lines, are written by
the scheduled wrapper through a new engine command `record-run` into a **separate** `<root>/data/runs.db` with its own
forward-only track, so `ai-digest.db` stays at `user_version` 8 and a rollback to `c1409ce` breaks nothing. The
portal container gets the engine root mounted read-only with its `data/` directory read-write nested on top (research
§ (a): a read-only mount fails `SQLITE_CANTOPEN` whenever the engine is idle). Read-only slice: no buttons, no log
(S-08), no item list (S-03). The wrapper and mount reach the server only with the maintainer's reinstall of
`deploy/`; until then the dashboard shows its "data unavailable" state (and the portal is not yet enabled, § 16).

## Current State Analysis

- `src/app/page.tsx` `Home`: mark, wordmark and a „Wyloguj” form button top-right (S-01 DESIGN-GAP 6). `src/proxy.ts`
  already gates `/`; `src/app/session.ts` `requireSession` exists. `next.config.ts`: `cacheComponents: true`,
  `outputFileTracingIncludes` names the engine and portal tracks only.
- `src/core/db/open.ts` `openDatabase(path, migrationsDir)` creates the parent dir, opens read-write, sets WAL +
  `busy_timeout` 5000 and migrates; `migrate` throws coded `DB_TOO_NEW`. The only read-only open is
  `src/core/db/backup.ts` (engine container, rw mount). `src/core/portal/login.ts` private `open` opens and migrates
  `portal.db` on **every** request (owner-login-link follow-up #6); `isBusy` maps `SQLITE_BUSY*`/`SQLITE_LOCKED*`.
- Store reads for "what waits" exist and are used by the CLI (research § (c) table): `transcripts.ts`
  `waitingVideos(now)`, `countExhausted()`; `summaries.ts` `waitingForSummary()`, `countNoTranscript()`,
  `waitingPosts()`, `countExhausted()`, `countPostsExhausted()`; `digests.ts` `eligible(now)`, `digest(week)`,
  `previousBuiltAt(week)`; `items.ts` `latestDigestBuiltAt()`; `source-health.ts` `record`, `failing(prev)` — no
  `list()`. Inline computations to extract: send state (`run-check-sent.ts`), held total (`run-build-digest.ts`),
  posts deferred (`run-summarise.ts` `POST_BATCH_CAP`, not exported), engine DB path (`join(root,"data","ai-digest.db")`
  in every `run-*.ts`).
- `deploy/systemd/ai-digest-run.sh`: `step` prints `run: mode=… step=… exit=… seconds=…` and keeps only `LAST_RC`;
  `mode_daily` builds `ALERT_REASONS`; `mode_check` sets `live=1` at each liveness failure without a reason list;
  `finish`/`die`/`cleanup` print the last line. The `mode_check` header comment sums 560 s inside
  `TimeoutStartSec=10min`; `deploy/README.md` § 15 still says 510 s (drift). `mode_portal` mounts only
  `$APP_DIR/portal-state`; `deploy/systemd/ai-digest-run.test.ts` describe „ai-digest-run portal” pins one ` -v`,
  no `${appDir}/root`, and `PORTAL_FLAGS` equal to `scripts/image-smoke.sh` `portal_flags`.
- Timers (`deploy/systemd/*.timer`): daily `*-*-* 05:00`, Friday `Fri 06:00` and `07:30`, check `Fri 09:15`, backup
  `03:30`, all Europe/Warsaw. The kit's „pobieranie codziennie o 07:00” is wrong for this deployment.
- E2E (`playwright.config.ts`): projects `setup` → `chromium` (storageState), `anon`; run dir
  `AI_DIGEST_E2E_DIR` from `mkdtemp`, portal `AI_DIGEST_ROOT=$dir/root`; specs `seed.spec.ts`
  (`portal-shell-renders`), `portal-boundary.anon.spec.ts`, `portal-readiness.anon.spec.ts`. No engine seed exists.
- `context/foundation/lessons.md` does not exist; no lesson applies. `context/foundation/test-plan.md` is phase-1 only
  (#1–#7, none for this view); `test-stack.md` § E2E is stale ("auth setup project: none").
- Kit (`designs/`, read-only): `designs/docs/SCREENS.md` § Dashboard `/`, sketch `Dashboard` in
  `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx`, `designs/src/components/reading-desk/top-nav.tsx`
  (`TopNav`, `ReadingDeskMark`, `appNavigation`), `primitives.tsx` (`EmptyState`, `LoadingState`, `SourceAvatar`),
  `designs/DESIGN.md` (Don't #4 no KPI tiles, #6 no red/green semantics, Empty/Loading state rows).

## Desired End State

- `GET /` with a session renders: TopNav with „Przegląd” (current) and „Wyloguj” in the nav row; two columns ≥768 px
  (stacked below): „Następny digest” (next Friday 06:00 Europe/Warsaw + „Europe/Warsaw · pobieranie codziennie o 05:00
  (wg harmonogramu)”) and „Ostatni przebieg” with three lines „Dzienny / Piątkowy / Kontrola”, each `<wynik> · <data,
  godz.>` plus short `app_tag`, and for a failed run „Powód: …” / „Krok: … (exit N)”; between `border-y` rules the
  counts sentence (nowych / warto obejrzeć / przejrzeć / pomiń / bez werdyktu) and the waiting sentence; then the
  source list (every source in `sources.yaml`: OK / Błąd / Brak wpisów / Jeszcze nie sprawdzono, since when, reason).
- Engine DB missing, unmounted, wrong version → „Stan jest niedostępny”; `SQLITE_BUSY` → „Silnik właśnie pracuje”;
  `runs.db` missing → „Brak zapisanych przebiegów” while sources and queue still render. Never a 500.
- Every number equals the engine's own store function on the same database; the portal never writes `ai-digest.db`
  (byte-identical, `user_version` 8 after any number of dashboard reads; writes refused `SQLITE_READONLY`).
- `pnpm run record-run --mode … ` validates a fixed grammar and writes one run (with steps) into `runs.db`
  (track `src/core/db/runs-migrations/`, `user_version` 1), pruning to the newest 100 per mode.
- The wrapper records every daily, Friday, check and backup run (and a `die` after the start line) after the alert
  decision and stamp, before the final `run: mode=… exit=N` line, under a 20 s bound, printing
  `run: mode=<m> record=ok|failed record_exit=<rc>`; a failed record never changes the run's exit, alert or stamp.
- `mode_portal` mounts `$APP_DIR/root:/srv/engine:ro` and `$APP_DIR/root/data:/srv/engine/data`, `PORTAL_FLAGS` sets
  `AI_DIGEST_ENGINE_ROOT=/srv/engine`; the image smoke proves the read-only engine read and `record-run` in the image.
- Runbook §§ 15–17, `AGENTS.md`, follow-ups record the new command, mount, track, policy and the maintainer's steps.
- Playwright seeds an engine root through engine code before login; dashboard specs (populated, anonymous) pass.

### Key Discoveries:

- Read-only bind mount + idle WAL DB = `SQLITE_CANTOPEN` (research § (a) experiment A/F2); rw `data/` + `readonly:
  true, fileMustExist: true` works in every state and refuses writes (B, E, G). `immutable=1` unreachable (A2).
- `better-sqlite3` `.get()`/`.all()` end their snapshot on return; a cached handle without an open transaction does
  not block checkpoints (research § (a) Transactions).
- Under `cacheComponents`, a synchronous DB read must follow `await connection()` inside `<Suspense>`
  (`node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md`).
- An engine 0009 is not tolerated by `c1409ce` (`DB_TOO_NEW`) → separate `runs.db` track (change.md decision 2).
- `ad-ops-root` `cmd_runs` greps `^run: mode=(daily|friday|check|backup|alert) ` → the `record=` line shows in
  `ssh ad-ops runs` with no change there; the `db-write` classifier greps only transcripts/summarise output.

## What We're NOT Doing

- No action buttons („Pobierz teraz”, „Zbuduj digest teraz”), no run log disclosure, no queued/running contract (S-08);
  no item list or item page (S-03); no links to unbuilt routes in the nav.
- No engine-track migration (`ai-digest.db` stays at 8); no change to `migrate`'s `DB_TOO_NEW` behaviour.
- No `started` run row (no live "running" signal beyond `SQLITE_BUSY`); no run history page (latest per kind only).
- No backup of `runs.db` (`run-backup.ts`, `SNAP_FILE_RE`, `SUMS_LINE_RE`, `deploy/home/ai-digest-pull.sh` unchanged).
- No reading of the journal, `systemctl`, stamps or ssh from the portal; timer enablement is not shown.
- No change to readiness (`/api/health/ready`), `prod-verify`, alarms, `ad-ops-root`, Caddy, `notify-failure`,
  the login throttle (OB-54), `APP_TAG` in the portal env (OB-55), supervision (OB-57), access log (OB-56).
- No `ARG APP_SHA` in the `Dockerfile` (PL-3 narrowed: the run record carries the wrapper's tag).
- No edit of `context/foundation/test-stack.md` or `test-plan.md` (owned by `/10x-e2e-setup`, `/10x-test-plan`).
- No server-side step by the run: reinstall of `deploy/`, § 16 enablement are `[human]`.

## Implementation Approach

Bottom-up, each phase green on its own. P1 builds the engine read layer the portal will call (read-only opener with a
per-process handle cache, `SourceHealthStore.list()`, the extracted CLI helpers, the status aggregator, the schedule
and date helpers, `login.ts` single handle, bounded `portalLog`) test-first. P2 adds the `runs.db` track and store,
alone with its reader (`readRunStatus`, the result-word mapping) and the tracing include. P3 adds the writer: the
`record-run` CLI and the wrapper's `record_run` (step accumulator, check reason tokens, call sites, time budget),
test-first in `deploy/systemd/ai-digest-run.test.ts`. P4 changes the portal container mount, the image smoke, the
runbook, `AGENTS.md` and the follow-ups. P5 renders the dashboard, adds the Playwright engine seed and does the seam
sweep. P6 adds the browser specs (`/10x-e2e`).

## Critical Implementation Details

- **Never `openDatabase` from the portal for `ai-digest.db` or `runs.db`.** One opener, `openReadOnly` in
  `src/core/db/read-only.ts`: `readonly: true`, `fileMustExist: true`, `timeout: 1000`, no `mkdir`, no `migrate`,
  refused during `NEXT_PHASE === "phase-production-build"`; a failed or busy open is never cached; `PRAGMA
  user_version` is checked at open **and on every read pass** (a mismatch drops the cached handle → unavailable).
- **One synchronous read pass per request**, inside one `db.transaction` (consistent snapshot), no `await` between
  the first and last statement; no `.iterate()`.
- **Engine root in the portal**: `AI_DIGEST_ENGINE_ROOT` (trimmed) else `AI_DIGEST_ROOT` (trimmed) else not
  configured → unavailable. Never `resolveRoot` (its repo-root fallback would read the maintainer's `data/`).
- **Wrapper ordering**: `record_run` runs inside `finish`/`die` after `FINISHED=1` is set and before the final echo,
  with its own `docker run` (no `--env-file`, `HARDEN`, `-v $APP_DIR/root:/srv/ai-digest`, name
  `ai-digest-run-record`); every docker call is bounded: `timeout 2 docker rm -f ai-digest-run-record` before,
  `timeout --kill-after=3 12 docker run …`, and on 124/137 `timeout 3 docker rm -f ai-digest-run-record` (the client
  kill leaves the container running, as in `step`) — ≤ 20 s in all; output captured, never printed, `|| true`; it
  never calls `die` (no recursion from `die`); the line is `run: mode=<m> record=ok|failed record_exit=<rc>` (not
  `exit=`, so it never reads as the run's own final line); never through
  `step` (which folds into `WORST` and calls `daily_alerts`). Only when `MODE` is daily/friday/check/backup and the
  start line was printed (`RUN_STARTED`); `weekday_gate` misses, `portal`, `portal-stopped`, `alert` never record.
- **Mount order**: `-v $APP_DIR/root:/srv/engine:ro` before `-v $APP_DIR/root/data:/srv/engine/data`; refuse a
  symlinked `$APP_DIR/root/data` (exit 3, like `portal-state`). `portal-state` stays at `/srv/ai-digest/data/portal`.
- **E2E seed order**: the engine root must exist before `setup` logs in (it lands on `/`): project `engine-seed`
  runs first, `setup` depends on it. The seed file is `tests/e2e/engine.seed.ts`, **not** `*.setup.ts`: the recorded
  `setup` project matches `/.*\.setup\.ts/` and would run a second, parallel seed (plan review F2).

## Phase 1: Engine read layer — read-only opener, store reads, status aggregator, single portal.db handle

Driver: tdd
Driver why: every unit (opener, store reads, extracted helpers, aggregator, formatters) is pure engine code testable on temporary SQLite files before it exists.
Full e2e in phase gate: yes
Full e2e why: `src/core/portal/login.ts` `hasSession` backs the `src/proxy.ts` session gate on every route, so the single-handle change (follow-up #6) alters route behaviour; the existing login/boundary specs must stay green (plan review F1)

### Overview

Everything the dashboard calls, in `src/core/`, with no Next import: a read-only engine view whose numbers are the
CLI's own functions, plus the two S-01 follow-ups on the same files (#6 handle per process, F3 bounded log map).

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/db/read-only.test.ts`, `src/core/status/dashboard.test.ts`, `src/core/status/schedule.test.ts`,
`src/core/status/format.test.ts` (new); `src/core/db/source-health.test.ts`, `src/core/portal/login.test.ts`,
`src/core/portal/log.test.ts`, `src/core/run-check-sent.test.ts`, `src/core/db/digests.test.ts` (extend)

**Intent**: Pin the read-only contract, the "same numbers as the CLI" rule and the follow-ups before code exists.

**Contract**: on temp roots (never `data/`): `openReadOnly` on a missing file → `unavailable` (code
`SQLITE_CANTOPEN`), nothing created (no file, no dir); on an engine DB at v8 → ok, `INSERT` refused
`SQLITE_READONLY`, sha256 of `ai-digest.db` and `user_version` unchanged after 20 `readEngineStatus` calls; v9 →
`DB_TOO_NEW`, v7 → `DB_TOO_OLD`, both unavailable; a handle whose file changes version after caching → unavailable
and the handle dropped; injected opener throwing `SQLITE_BUSY` → `busy`, not cached (next call retries); build phase
→ refused. `SourceHealthStore.list()` returns every row. `readEngineStatus` on a seeded DB where naive counts differ
from the store rules (an exhausted video, a `no_captions` video younger than 48 h, a post over `POST_BATCH_CAP`, an
invalid stored summary) returns exactly `waitingVideos(now).length`, `countExhausted()`, `waitingForSummary().length`,
`countNoTranscript()`, `waitingPosts().length`, posts deferred, `eligible(now)` held total and oldest — each compared
to the store call, not to a literal; sources: YAML ⟕ `list()` gives ok / failed / empty / never-checked, a channel by
handle, a blog by `blogLabel(url)`. `nextDigestAt` across DST (last Friday of October, of March) and on Friday before /
after 06:00; `schedule.test.ts` reads `deploy/systemd/ai-digest-{daily,friday}.timer` and asserts the constants equal
their first `OnCalendar`. `formatWarsaw` gives `8 lis, 07:02` style text in Europe/Warsaw incl. DST. `login.ts`:
two `hasSession` calls open `portal.db` once (injected opener counts). `portalLog`: the dedup map stays ≤ its bound
after many distinct keys. `run-check-sent` and `run-build-digest`/`run-summarise` output byte-identical (existing tests
unchanged).

#### 2. Read-only opener and handle cache

**File**: `src/core/db/read-only.ts` (new)

**Intent**: The only way the portal opens a database it does not own (owner-login-link #1), and the written
newer-database tolerance policy (owner-login-link #2) as its header comment.

**Contract**: `openReadOnly(path, migrationsDir, deps?) → { ok: true, db } | { ok: false, state: "busy" |
"unavailable", code }`; `readOnlyHandle(path, migrationsDir, deps?)` — one cached handle per path per process;
`withReadPass(handle, fn)` runs `fn` in one `db.transaction` after the `user_version` check; `classifyDbError(e)`
(BUSY/LOCKED → busy, else unavailable). The track count comes from `open.ts` `migrationCount(dir)` (its
`turbopackIgnore` read) and the codes from its `coded` helper (export it), never a second directory reader or error
shape (plan review F7). Policy comment: engine track — the CLI refuses a newer file (`DB_TOO_NEW`,
exit 2); a read-only reader accepts exactly its own track count and shows "unavailable" otherwise; `portal.db` and
`runs.db` are separate tracks the previous image never opens.

#### 3. Store reads and extracted helpers

**File**: `src/core/db/source-health.ts`, `src/core/db/digests.ts`, `src/core/paths.ts`, `src/core/run-summarise.ts`,
`src/core/run-check-sent.ts`, `src/core/run-build-digest.ts`, the other `run-*.ts` building the engine DB path

**Intent**: Give the portal the CLI's own functions instead of copies (FR-015).

**Contract**: `SourceHealthStore.list(): SourceHealthRow[]`; `sendState(row)` and `heldTotal(eligible)` exported from
`digests.ts` and used by the CLI where the inline code was; `POST_BATCH_CAP` exported (or `postsDeferred(waiting)`);
`engineDbPath(root)` used by every `run-*.ts`. CLI output byte-identical.

#### 4. Status aggregator, schedule, formatting

**File**: `src/core/status/engine-root.ts`, `src/core/status/dashboard.ts`, `src/core/status/schedule.ts`,
`src/core/status/format.ts` (new)

**Intent**: One call that returns everything the page renders, built only from store calls and `loadSources`.

**Contract**: `engineRoot(env) → string | null` (Critical Implementation Details); `readEngineStatus(env, now, deps?)
→ { state: "ok", sources: SourceState[], waiting: {...}, counts: {...}, lastDigest: {...} } | { state: "busy" } |
{ state: "unavailable", reason }` (`sources.yaml` missing/invalid → unavailable). Counts: from `eligible(now)` — the
items the next digest would hold: per verdict (`watch`/`skim`/`skip`), „bez werdyktu” = held + no-transcript entries,
„nowych” = their sum (reconciles, kit SCREENS § Dashboard). `SCHEDULE = { dailyAt: "05:00", fridayAt: "06:00", tz:
"Europe/Warsaw" }`, `nextDigestAt(now): Date`; `formatWarsaw(iso|Date)`. No SQL in `src/core/status/`.

#### 5. Portal follow-ups on the same files

**File**: `src/core/portal/login.ts`, `src/core/portal/log.ts`

**Intent**: #6 — open and migrate `portal.db` once per process (it keeps `openDatabase`: the portal owns it); F3 — a
bounded dedup map; new keys `portal: engine_db=busy|unavailable code=<code>` logged once per state change.

**Contract**: a module-level handle reused across requests, dropped on an open/migrate failure (fail-closed results
unchanged); `seen` capped (e.g. 256 keys, oldest evicted).

### Success Criteria:

#### Automated Verification:

- Red first: the new and extended cases fail before the code exists, other files pass
- Green: `node_modules/.bin/vitest run src/core` passes (sandbox disabled); existing `run-*.test.ts` output assertions unchanged
- Portal never writes the engine DB: the read-only test shows `ai-digest.db` byte-identical and at `user_version` 8 after repeated `readEngineStatus`, and a write through the handle refused `SQLITE_READONLY`
- Deliberate breaks, each red then restored: `openReadOnly` swapped for `openDatabase` (no-create and write-refused cases red); `list()` ignored so never-checked replaces failed (source-state case red); the aggregator counting waiting transcripts with its own `SELECT` without the 48 h / attempt rules (store-equality case red); meta-check in handoff §3 (the equality case must use a DB where the naive count really differs)
- Local gate green including e2e (contract § Verification; baseline 66 files / 1609 tests + delta, build and smoke unchanged; the existing 7 Playwright tests pass with the single `portal.db` handle)

#### Manual Verification:

- [reviewer] No SQL and no Next import under `src/core/status/`; every read pass is one synchronous transaction with no `await`; failures are never cached; the tolerance policy comment is in `src/core/db/read-only.ts`

---

## Phase 2: Run-record track — `runs.db` migration, store and reader

Driver: tdd
Driver why: a new migration track and store with populated-table and rollback proofs on temporary files can fail first.
Full e2e in phase gate: no

### Overview

The `runs.db` file, its forward-only track, the store the writer uses and the reader the portal uses. Nothing writes
it yet (P3).

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/db/runs.test.ts`, `src/core/status/runs.test.ts` (new); `src/core/db/db.test.ts` (extend)

**Intent**: Pin the track, store, pruning and the engine-untouched / previous-image proofs.

**Contract**: track from empty → `user_version` 1, idempotent; `record` writes a run with its steps in one
transaction; pruning **on a populated table** (150 rows of one mode, 3 of another) keeps the newest 100 of the first
and all of the second, steps of pruned runs gone; `latestByMode()` returns one run per mode with ordered steps;
opening `runs.db` in a root that holds an engine `ai-digest.db` at v8 leaves it byte-identical; an 8-file engine
migrations dir copy (simulated `c1409ce`) still accepts that engine DB afterwards; `readRunStatus` with no `runs.db`
→ `{ state: "none" }`, never creates it; `runOutcome(run)`: exit 0 → `done`, exit 1 without alert → `partial`,
`alert=yes` or exit ≥ 2 → `failed`, check exit ≥ 1 → `failed`.

#### 2. Track and store

**File**: `src/core/db/runs-migrations/0001_runs.sql`, `src/core/db/runs.ts` (new)

**Intent**: Run history in its own file, owned and migrated only by the writer (`record-run`).

**Contract**: `runs(id INTEGER PRIMARY KEY, mode TEXT CHECK IN ('daily','friday','check','backup'), started_at,
ended_at TEXT, exit INTEGER, alert INTEGER NULL, reasons TEXT NOT NULL DEFAULT '', app_tag TEXT)`, index on
`(mode, started_at)`; `run_steps(run_id REFERENCES runs ON DELETE CASCADE, seq, name, exit, seconds, skipped)`.
Exports `runsDbPath(root)` (`<root>/data/runs.db`), `runsMigrationsDir`, `createRunStore(db)` with
`record(run, keep = 100)` and `latestByMode()`; `RUNS_KEEP = 100`.

#### 3. Reader and outcome

**File**: `src/core/status/runs.ts` (new)

**Contract**: `readRunStatus(env) → { state: "ok", runs: Partial<Record<Mode, RunView>> } | { state: "none" } |
{ state: "busy" } | { state: "unavailable", reason }` through `readOnlyHandle(runsDbPath(engineRoot(env)),
runsMigrationsDir)` (missing file → `none`, not unavailable); `runOutcome(run) → "done" | "partial" | "failed"`.

#### 4. Tracing

**File**: `next.config.ts`

**Contract**: `outputFileTracingIncludes["/*"]` gains `"src/core/db/runs-migrations/*.sql"` (the portal counts the
track's files for its version check).

### Success Criteria:

#### Automated Verification:

- Red first: new runs and db cases fail before the code exists, other files pass
- Green: `node_modules/.bin/vitest run src/core/db src/core/status` passes (sandbox disabled)
- Previous image tolerates it: the 8-file engine `migrate` case passes and `ai-digest.db` stays byte-identical at `user_version` 8 next to a created `runs.db`
- `pnpm build` then `ls .next/standalone/src/core/db/runs-migrations/0001_runs.sql` succeeds
- Deliberate breaks, each red then restored: pruning without `WHERE mode = ?` (populated-table case red: the second mode loses rows); `runsDbPath` returning `<root>/data/ai-digest.db` (engine byte-identical case red); meta-check in handoff §3 (the byte-identical proof must fail on a real write, not only on a version change)
- Local gate green without e2e (baseline + delta)

#### Manual Verification:

- [reviewer] Times are UTC ISO text like the engine stores; `record` is one synchronous transaction; no column holds free text from engine output (reasons and step names come from the wrapper's fixed vocabulary only)

---

## Phase 3: `record-run` command and the wrapper's run record

Driver: tdd
Driver why: the CLI grammar and the wrapper's call sites, ordering and failure isolation are provable test-first with the existing fake-docker wrapper harness.
Full e2e in phase gate: no

### Overview

The writer: an engine command the wrapper calls once per scheduled run, and the wrapper changes that feed it,
without touching exits, alerts, stamps or the lock timing beyond the stated bound.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/run-record-run.test.ts` (new), `deploy/systemd/ai-digest-run.test.ts` (extend)

**Intent**: Pin the grammar (test-plan risk #7: no free text reaches the store) and the wrapper contract.

**Contract**: CLI: a full valid argv → exit 0, `record-run: ok mode=<m> steps=<n>`, row in `runs.db`; each field
outside its grammar (mode not in the enum, non-numeric epoch, exit > 255, tag not 40 hex, reason `a b` or with `=`,
step `x:y`, a secret-shaped value like `sk-…` or a URL) → exit 2, `usage: record-run …`, nothing written; DB failure
(root `data` is a file) → exit 2 `record-run: failed | <code>`. Wrapper (fake docker): in daily, friday, check and
backup the record container runs after the `alert=` line (daily) and the stamp, and its line
`run: mode=<m> record=ok` comes right before the final `run: mode=<m> exit=<n>`; argv carries mode, start/end,
exit, `--alert yes|no` (daily only), reasons, one `--step` per step (with `:skipped` for `transcripts skipped` and
`send skipped`), the tag; no `--env-file` in the record container; a fake record exit 2 and a timeout (124) →
`record=failed record_exit=2|124` (on 124 a bounded `docker rm -f ai-digest-run-record` follows), the run's exit, `alert=` line, `last-daily-ok` stamp and `ALERT_REASONS` unchanged (no
`db-write`); `die` after the start line records exit 3 with reason `wrapper`; `weekday_gate` miss, `portal`, `alert`
modes never start a record container; check: a disabled daily timer, a stale stamp, a portal alarm add reason tokens
(`daily-timer`, `friday-timer`, `daily-stamp`, `backup-timer`, `backup-stamp`, `pull-stamp`, `backup-after-setup`,
`portal`) without changing its exit.

#### 2. Command

**File**: `src/core/run-record-run.ts` (new), `src/core/cli.ts`

**Intent**: The only writer of `runs.db`; argv only, fixed grammar.

**Contract**: `record-run --mode daily|friday|check|backup --started <epoch s> --ended <epoch s> --exit <0-255>
--tag <40 hex> [--alert yes|no] [--reasons <tok>(,<tok>)*] [--step <name>:<exit>:<seconds>[:skipped]]…`; tokens and
names `^[a-z0-9-]{1,40}$`, at most 32 steps and 16 reasons; opens through `openDatabase(runsDbPath(root),
runsMigrationsDir)`; lazy import in `cli.ts` (whitelist and usage string extended); injectable deps like
`run-check-sent.ts`.

#### 3. Wrapper

**File**: `deploy/systemd/ai-digest-run.sh`

**Intent**: Record the mode-level outcome where the portal can read it, never altering scheduled behaviour (FR-014).

**Contract**: globals `RUN_STARTED` (epoch, set with the start line), `RUN_STEPS` (appended in `step` and at the two
skip lines), `RUN_REASONS` (check: `check_fail <token>` wherever `live=1` is set today; daily: `ALERT_REASONS`);
`record_run <exit>` (Critical Implementation Details) called from `finish` and `die`. `mode_check` header comment
re-summed: 560 s + 20 s record = 580 s under `TimeoutStartSec=10min`.

### Success Criteria:

#### Automated Verification:

- Red first: new CLI and wrapper cases fail before the code exists, other files pass
- Green: `node_modules/.bin/vitest run src/core/run-record-run.test.ts deploy/systemd` passes (sandbox disabled); existing wrapper cases (final-line, alert, stamp, `units.test.ts`) unchanged and green
- Shellcheck (AGENTS.md command) on `deploy/systemd/ai-digest-run.sh` exits 0; `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED` (sandbox disabled)
- Deliberate breaks, each red then restored: record through `step` (alert/exit-unchanged case red); record before the daily alert decision (ordering case red); `|| true` removed from the record call (failing-record case red); a free-text `--reasons` accepted (grammar case red); meta-check in handoff §3 (the failing-record case must start from a run whose own exit is 0 with `alert=no`, else "unchanged" proves nothing)
- Local gate green without e2e (baseline + delta)

#### Manual Verification:

- [reviewer] The record container has no secrets and no proxy env; `record_run` cannot raise `WORST`, add to `ALERT_REASONS` or delay the final line by more than 20 s; the `mode_check` budget comment sums to 580 s

---

## Phase 4: Portal mount, image smoke, runbook and docs

Driver: impl
Driver why: container flags, the image smoke and the runbook are deploy wiring proven by the wrapper's dry-run tests, the image build and the ops checks, not by new unit logic.
Full e2e in phase gate: no

### Overview

The portal container sees the engine root read-only and its `data/` read-write; the image smoke proves the read-only
engine read and `record-run` in the linux image; runbook, `AGENTS.md` and follow-ups tell the maintainer and the next
agent what changed.

### Changes Required:

#### 1. `mode_portal` and `PORTAL_FLAGS`

**File**: `deploy/systemd/ai-digest-run.sh`, `deploy/systemd/ai-digest-run.test.ts`

**Intent**: Least privilege for the first portal read of engine data.

**Contract**: args gain `-v "$APP_DIR/root:/srv/engine:ro" -v "$APP_DIR/root/data:/srv/engine/data"` (in that order,
outside `PORTAL_FLAGS`); a missing or symlinked `$APP_DIR/root/data` → `die` exit 3; `PORTAL_FLAGS` gains
`-e AI_DIGEST_ENGINE_ROOT=/srv/engine`; header comment ("never mounts the engine root") rewritten. Tests: the portal
describe's one-`-v` and `not.toContain(root)` assertions replaced by exactly three `-v` (portal-state, root `:ro`,
root/data) in order, still no `secrets.env`, only `--env-file portal.env`; symlinked `root/data` refused exit 3;
flag-set equality with `portal_flags` unchanged as a test.

#### 2. Image smoke

**File**: `scripts/image-smoke.sh`

**Intent**: Prove in the linux image what Docker Desktop showed in research.

**Contract**: `portal_flags` equal to `PORTAL_FLAGS`; a temp engine root (owner 1000) where an engine container runs
`check-sent` (creates `ai-digest.db` v8, then exits; no `-wal`/`-shm` left = the idle state) and `record-run` with a
fixed valid argv; the portal container gets the same two engine mounts; new lines
`PASS: record-run in the image: runs.db user_version 1`, `PASS: portal reads the idle engine database read-only
(user_version 8, write refused)` (a `docker exec` `node -e` with the portal's `better-sqlite3`), `PASS: portal engine
root read-only, data writable` (`touch /srv/engine/x` fails, `/srv/engine/data` writable); existing portal lines
unchanged; temp dirs removed on exit.

#### 3. Runbook, AGENTS.md, follow-ups

**File**: `deploy/README.md` §§ 15, 16, 17; `AGENTS.md`; `context/changes/run-and-source-status/follow-ups/review-fixes.md`
(new); `context/archive/2026-11-13-owner-login-link/follow-ups/review-fixes.md`,
`context/archive/2026-11-13-portal-login-readiness/follow-ups/review-fixes.md`,
`context/archive/2026-11-13-portal-readiness-classify/follow-ups/review-fixes.md`,
`context/archive/*audit-fixes-batch*/follow-ups/review-fixes.md` (PL-3, if present)

**Intent**: Keep the maintainer's steps and the agent docs true.

**Contract**: § 15: check worst case 580 s (was 510 s, drift fixed), the `run: mode=… record=ok|failed` line, reinstall
needed; § 16: the portal mounts `root` read-only and `root/data` read-write, what the dashboard shows before the
reinstall (unavailable) and before the first recorded run („Brak zapisanych przebiegów”), the live proof steps,
rollback (previous image ignores `/srv/engine` and `runs.db`); § 17: `runs.db` is not backed up. `AGENTS.md`:
`record-run` command entry, `src/core/status/`, `src/core/db/read-only.ts`, `runs.ts` + `runs-migrations/`, the
portal mount and `AI_DIGEST_ENGINE_ROOT`, the tolerance policy in „Database access”, `src/app/` root page = dashboard.
Follow-ups (each with `Trigger:`): test-plan risk `dashboard-matches-engine` (`/10x-test-plan --refresh`);
`test-stack.md` § E2E stale (next `/10x-e2e-setup`); a `started` row / live running state (S-08); `runs.db` in the
backup (owner request); Playwright as a `ci-local` job (next change to `scripts/ci-local.sh`). Archive files: `Closed
by run-and-source-status` lines on owner-login-link #1, #2, #6, F3, OB-52, PL-3 (narrowed).

### Success Criteria:

#### Automated Verification:

- `node_modules/.bin/vitest run deploy/systemd scripts` passes (sandbox disabled), incl. the rewritten portal mount cases and the unchanged flag-set equality
- `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` prints the three new PASS lines and `ALL PASSED` (sandbox disabled; amd64 under Rosetta)
- `install-ops.test.sh` ends `ALL PASSED`; shellcheck on `deploy/systemd/ai-digest-run.sh` and `scripts/*.sh` exits 0
- Deliberate breaks, each red then restored: `:ro` dropped from the root mount (wrapper mount case red and the smoke's read-only line FAILs); the `root/data` mount dropped (the smoke's idle read FAILs with `SQLITE_CANTOPEN`); meta-check in handoff §3 (the second break reproduces research experiment A, so the PASS proves the rw data mount is what makes the idle read work)
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` PASS; `grep -n '510 s' deploy/README.md` finds nothing; `grep -c '^ *Trigger:' context/changes/run-and-source-status/follow-ups/review-fixes.md` ≥ 5
- Local gate green without e2e (baseline + delta)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> image` has `PASS: portal healthy under the server flags`, `PASS: portal opens portal.db in the image (user_version 1)` and `ALL PASSED` (all seen in `scripts/ci-local.sh --log 029dd7e762c24359024d337bf7472e0ed74887b8 image`), plus lines matching `^PASS: record-run in the image: runs\.db user_version 1$`, `^PASS: portal reads the idle engine database read-only \(user_version 8, write refused\)$` and `^PASS: portal engine root read-only, data writable$` (new); proven under Rosetta (amd64 emulation)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` has a line matching `Test Files .*passed` and none matching `Test Files .*failed` (seen as `Test Files  66 passed (66)` in the `029dd7e762c24359024d337bf7472e0ed74887b8` gate log); the `ops-check` log has `PASS: systemd units installed and verified` and `ALL PASSED` (seen in the same sha's `ops-check` log)
- [human] Deploy build smoke (native amd64 on the GitHub runner, workflow `Deploy` step `Smoke`) prints the three new PASS lines for the merge sha
- [human] Server (runbook §§ 15–16, after the merge sha is deployed and `scripts/prod-verify.sh <sha>` exit 0): reinstall `deploy/` in the § 15 window (`install-ops.sh` reports `changed:` for `ai-digest-run`); then § 16 enable as written. Until then the portal (if enabled) shows „Stan jest niedostępny” and no run is recorded
- [human] Live proof after the reinstall: the next daily run prints `run: mode=daily record=ok` (`ssh ad-ops runs`); the dashboard shows that run, the sources and the queue; the mount works on the server's native Linux (research proved it only on Docker Desktop); `ai-digest.db` still `user_version` 8

---

## Phase 5: Dashboard `/`, engine seed for E2E, seam sweep

Driver: impl
Driver why: a server-rendered page over P1–P2's readers, copied kit components and Playwright seed wiring are proven by the build, the smoke and the browser suite.
Full e2e in phase gate: yes

### Overview

The root page becomes „Przegląd”; every gap the kit leaves is a `DESIGN-GAP` comment with the chosen copy; the E2E
suite gets an engine root seeded through engine code before login; the seam sweep closes P1–P5.

### Changes Required:

#### 1. Kit components

**File**: `src/components/reading-desk/top-nav.tsx`, `src/components/reading-desk/primitives.tsx` (copied, header
naming `designs/src/components/reading-desk/…`)

**Intent**: Reuse the kit (profile § 6); copy only `TopNav`, `ReadingDeskMark`, `EmptyState`, `LoadingState`,
`SourceAvatar` — no client component, no new dependency.

**Contract**: `TopNav` takes `links` (only `{ href: "/", label: "Przegląd" }`) and a right-end slot for the
„Wyloguj” form (DESIGN-GAP 8). Tokens from `src/app/globals.css` only.

#### 2. Page and sections

**File**: `src/app/page.tsx`, `src/app/dashboard/run-summary.tsx`, `src/app/dashboard/source-list.tsx`,
`src/app/dashboard/queue-sentences.tsx`, `src/app/dashboard/engine-state.tsx` (new, server components)

**Intent**: Render P1/P2's results in the kit's layout (SCREENS § Dashboard, DESIGN.md), Polish copy, no colour-only
states.

**Contract**: page: `await connection()`, `<Suspense fallback={<LoadingState label="Wczytywanie…"/>}>`, inside:
`await requireSession()`, then `readEngineStatus(process.env, now)` and `readRunStatus(process.env)`; `h1`
„Przegląd”; `grid gap-8 md:grid-cols-2`; one `role="status"` region holding the run results; counts sentence in
`my-8 border-y py-4`; max width 1440 px, gutters 16/24/32 px; dates via `formatWarsaw`, numbers mono tabular.
DESIGN-GAP copy (comments `// DESIGN-GAP: <kit lacks>; <chosen> (change.md DESIGN-GAP n).`):
1 run kinds „Dzienny” / „Piątkowy” / „Kontrola”, results „Zakończono” / „Częściowo” / „Błąd” from `runOutcome`,
„Jeszcze nie uruchomiono”, short tag mono muted; 2 „Powód: <tokens>”, „Krok: <name> (exit N)”, „pominięto: <name>”
with `AlertTriangle` + muted text (tokens and step names in English); 3 source rows (48 px, rule between,
`SourceAvatar`, name, „Kanał”/„Blog”, „OK” / „Błąd” / „Brak wpisów” / „Jeszcze nie sprawdzono”, muted „od <data>” and
the stored reason); 4 waiting sentence „<n> czeka na transkrypt · <n> czeka na streszczenie · <n> wpisów czeka (<n>
odłożonych) · <n> z wyczerpanym limitem prób · <n> wstrzymanych do digestu (najstarsze od <data>)”, zero terms
omitted, all zero → „Nic nie czeka.”; 5 busy `EmptyState` „Silnik właśnie pracuje” / „Stan pokaże się po zakończeniu
przebiegu. Odśwież stronę za chwilę.”, unavailable „Stan jest niedostępny” / „Nie udało się odczytać danych
silnika. Przebiegi z harmonogramu działają bez zmian.”; 6 „Brak zapisanych przebiegów” / „Pierwszy przebieg z
harmonogramu pojawi się tutaj.”; 7 „Następny digest” = `nextDigestAt(now)` („Piątek, 20 listopada · 06:00”),
sub-line „Europe/Warsaw · pobieranie codziennie o 05:00 (wg harmonogramu)”; 8 nav only „Przegląd”, „Wyloguj” (ghost
`sm` form button, `logout` action) at the nav row's right end replacing S-01's absolute placement.

#### 3. E2E engine seed

**File**: `tests/e2e/support/engine-seed.ts`, `tests/e2e/engine.seed.ts` (new); `playwright.config.ts`;
`tests/e2e/seed.spec.ts`

**Intent**: The suite and the visual gate reach populated, empty and unavailable states through engine code, never
`data/`.

**Contract**: `seedEngineRoot(root, { variant: "populated" | "empty" })` writes a fixture `sources.yaml` (two channels,
two blogs, `.invalid`/`e2e` names), creates `ai-digest.db` through `openDatabase` and fills it only through the stores
(`insertItem`, transcripts/summaries/failures, `source_health.record` with one `failed` and one `empty` source, one
never checked), then runs `pnpm exec tsx src/core/cli.ts record-run` with `AI_DIGEST_ROOT=<root>` for a daily
`alert=yes`, a Friday ok and a check exit 1; `empty` = migrated DB, YAML, no `runs.db`. Runnable as `pnpm exec tsx
tests/e2e/support/engine-seed.ts <abs root> [empty]`; it refuses (throws, writes nothing) a root that is empty, not
absolute, or inside the repo's `data/`. Config: project `engine-seed` (`testMatch: /engine\.seed\.ts/`; the name keeps it
out of `setup`'s `/.*\.setup\.ts/` and out of `chromium`'s default spec match) seeding `$AI_DIGEST_E2E_DIR/root`;
`setup` gains `dependencies: ["engine-seed"]`; recorded fields untouched. Seed spec
(`portal-shell-renders`): TopNav „Przegląd” `aria-current="page"`, „Wyloguj”, mark, styles, plus one seeded source
name visible.

#### 4. Seam sweep (P1–P5)

**Intent**: Read the P1–P5 diff for duplicated helpers (a second engine-root or DB-path reader, a second BUSY
classifier, flag sets outside `PORTAL_FLAGS`), stale comments (`mode_portal`, `image-smoke.sh` header, `open.ts`,
`playwright.config.ts`, DESIGN-GAP texts), stale docs; fix in place; list findings in handoff §3.

### Success Criteria:

#### Automated Verification:

- `pnpm build` exits 0; `scripts/portal-local.sh smoke 3100` passes unchanged (`/` still redirects without a session); port 3100 free after
- `pnpm exec playwright test` passes from a cold start (engine-seed + setup + seed + existing specs; e2e baseline 7 passed + delta); ports 3102 and 3103 free after
- No product file reads `AI_DIGEST_E2E_DIR` and no `src/app` file imports `better-sqlite3` or contains SQL: `git grep -n 'AI_DIGEST_E2E_DIR' -- src scripts deploy Dockerfile` and `git grep -nE 'better-sqlite3|SELECT ' -- src/app` find nothing
- Deliberate breaks, each red then restored: `readEngineStatus` replaced by a constant `unavailable` (seed spec's source-name assertion red); `requireSession` removed and `/` added to the proxy allowlist (smoke redirect line FAILs); meta-check in handoff §3 (the first break proves the seed spec reads engine data, not only the shell)
- `pnpm format:check` covers `src/components/reading-desk` and `src/app/dashboard` and exits 0
- Seam sweep done: findings and fixes listed in handoff §3
- Scope: `git diff --name-only c1409ce..HEAD` lists only files named in this plan (plus `context/changes/run-and-source-status/`, `context/foundation/roadmap.md`, the archive follow-up files)
- Local gate green including e2e (baseline + delta)

#### Manual Verification:

- [visual] Screenshots at 1280 px and ~400 px on `scripts/portal-local.sh serve 3101` with absolute scratchpad roots seeded by `engine-seed.ts` (login through the sink, profile § 9), against the kit frame `Dashboard` at `/styleguide/screens` (`designs/` app, never on 3000/4321): (a) data present — three run kinds incl. „Błąd” with reason and step, (b) a source failing and one „Brak wpisów” and one never checked, (c) waiting counts and the counts sentence, (d) no run recorded (`empty` variant), (e) engine data unavailable (root without `data/ai-digest.db`), (f) busy (a node script holding `PRAGMA locking_mode=EXCLUSIVE` + a write lock on the scratchpad copy; if the page cannot be made to show it, record "not captured" with the reason in the visual review), (g) loading fallback if observable; kit layout, tokens, visible focus, no colour-only state, nav scrolls at 400 px
- [human] Accept or replace the copy chosen for DESIGN-GAPs 1–8 (run kinds and result words, error detail lines, source states, waiting sentence, busy/unavailable texts, no-run text, „Następny digest” from the fixed schedule 05:00/06:00 instead of the kit's 07:00, nav with only „Przegląd” and „Wyloguj” in the nav row) — kit has none
- [human] Confirm the deviations from the literal PRD / AGENTS.md text: (a) only the latest run per kind is shown, not a run history („stan ostatnich przebiegów”); (b) the portal opens the engine DB with its own read-only pragmas in `src/core/db/read-only.ts` (AGENTS.md: „never opens its own connection with different pragmas”); (c) the portal container gets a read-write mount of the engine `data/` directory (writes refused by SQLite, not by the mount; both containers run as uid 1000, so code in the public portal process that bypassed `openReadOnly` could alter or delete `ai-digest.db` and `runs.db` — bounded by the nightly backups, while `sources.yaml`, `digest/` and the root-owned `backups/` stay out of reach); (d) run records in a separate `runs.db`, not backed up; (e) the schedule shown is the fixed timer schedule, not the timers' live state; (f) backup runs are recorded but not shown (FR-002 names three kinds)
- [reviewer] No `"use client"` file and no `src/core/**` import in a client file; `requireSession` before any read; no raw hex; one `role="status"` region; metadata ≥ 14 px; touch targets ≥ 44 px

---

## Phase 6: Dashboard E2E — the dashboard shows the engine's own state, only after login

Driver: e2e
Driver why: the risk crosses the session gate, the server read of two SQLite files and the rendered page, and exists only end to end; the feature is built by P5 and the seed by P5; contract E2E=on.
Full e2e in phase gate: yes

### Overview

`test-plan.md` has no risk for this view (phase-1 only), so the risk is named here as **dashboard-matches-engine**:
after login the dashboard shows the run results, the failing source and the waiting counts that the engine's own
functions give for the same database, within 1 s; without a session `/` reveals none of it (PRD FR-002, US-01,
„Wymagania jakościowe na granicy portalu”). A `[human]` row asks for the test-plan refresh.

### Changes Required:

#### 1. Specs

**File**: `tests/e2e/run-and-source-status.spec.ts` (project `chromium`), `tests/e2e/run-and-source-status.anon.spec.ts`
(project `anon`) (new)

**Intent**: One reviewed spec per side of the risk, risk id in the titles, modelled on the seed spec and
`.claude/skills/10x-e2e/references/e2e-quality-rules.md`.

**Contract**: titles `dashboard-matches-engine: …`. Authenticated: „Dzienny” line shows „Błąd” and the seeded reason
token, „Piątkowy” „Zakończono”, „Kontrola” „Błąd”; the failed source row shows „Błąd” and its reason, the empty one
„Brak wpisów”, the unchecked one „Jeszcze nie sprawdzono”; the waiting and counts numbers equal values the spec
computes by calling the same store functions on `$AI_DIGEST_E2E_DIR/root/data/ai-digest.db` (opened read-only through
`openReadOnly`); navigation `responseEnd` < 1000 ms (`performance.getEntriesByType("navigation")`). Anonymous: `GET /`
lands on the login screen and its HTML contains none of the seeded source names or reason tokens. Role-based locators,
state waits, no fixed sleeps, no link requests (no throttle use).

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/run-and-source-status.spec.ts tests/e2e/run-and-source-status.anon.spec.ts` passes, then the full suite passes (e2e baseline after P5 + the new tests)
- Deliberate breaks, each red then restored and quoted in handoff §3: `SourceState` mapping `empty` → „OK” (authenticated source case red); the waiting count read from `waitingVideos` without the `now` argument rules (count-equality case red); `/` added to the proxy allowlist with `requireSession` removed (anonymous case red); meta-check: each break turns only its own test red
- Ports 3102 and 3103 free after the suite
- Local gate green including e2e

#### Manual Verification:

- [reviewer] Specs use role-based locators and state waits, no fixed sleeps; expected numbers come from store calls, not literals copied from the seed; no product code path added for tests
- [human] Add the risk `dashboard-matches-engine` (and the portal-boundary risk from S-01) to `context/foundation/test-plan.md` with `/10x-test-plan --refresh`, and refresh `test-stack.md` § E2E (setup and engine-seed projects, storageState, sink) with `/10x-e2e-setup`

---

## Testing Strategy

### Unit Tests:

- `src/core/db/read-only.test.ts`: no create, write refused, version gate, busy not cached, engine DB byte-identical.
- `src/core/status/*.test.ts`: store-equality of every number, source join, schedule vs timer files, DST formatting,
  `runOutcome`, `readRunStatus` none.
- `src/core/db/runs.test.ts`, `db.test.ts`: track, populated-table pruning, engine untouched, 8-file `migrate`.
- `src/core/run-record-run.test.ts`: grammar, risk #7 (no free text, no secret-shaped value stored).
- `deploy/systemd/ai-digest-run.test.ts`: record ordering, failure isolation, no secrets, check tokens, portal mounts.

### Integration Tests:

- `scripts/portal-local.sh smoke 3100` (gate), `scripts/image-smoke.sh` (CI `image`, Deploy `Smoke`),
  `install-ops.test.sh` (CI `ops-check`).
- Playwright: engine-seed + setup + seed (P5); `dashboard-matches-engine` specs (P6).

### Manual Testing Steps:

1. P5 `[visual]` screenshots of every state, desktop and ~400 px.
2. The maintainer's reinstall, § 16 enablement and live proof (P4 `[human]` rows).

## Performance Considerations

PRD: the dashboard answers in under 1 s. One cached handle per file per process, one synchronous read pass in one
transaction; `eligible(now)` validates stored summaries with zod (heaviest call, bounded by one week's items). WAL
readers do not block the engine; `timeout: 1000` absorbs checkpoint/recovery windows, then the busy state. P6 asserts
`responseEnd` < 1000 ms locally.

## Migration Notes

New file, new track: `src/core/db/runs-migrations/0001_runs.sql` (forward-only, one transaction, numbered from 0001;
new tables only — the pruning `DELETE` is proven on a populated table). `ai-digest.db` untouched at 8. Rollback to
`c1409ce`: its engine never opens `runs.db`, its portal ignores `/srv/engine`; a wrapper newer than the image gets
`record-run` usage exit 2 → `record=failed`, no alert; an old wrapper with the new image records nothing (dashboard
keeps the last recorded runs or „Brak zapisanych przebiegów”). Deleting `runs.db` only empties the run history.

## References

- Research: `context/changes/run-and-source-status/research.md`; identity, DESIGN-GAPs, follow-ups: `change.md`
- Format example: `context/archive/2026-11-13-owner-login-link/plan.md`
- `src/core/db/open.ts`, `backup.ts`, `portal-auth.ts`, `source-health.ts`, `transcripts.ts`, `summaries.ts`,
  `digests.ts`, `items.ts`; `src/core/portal/login.ts` `open`, `isBusy`; `src/core/portal/log.ts` `portalLog`;
  `src/core/cli.ts`; `src/core/run-check-sent.ts`, `run-summarise.ts`, `run-build-digest.ts`
- `deploy/systemd/ai-digest-run.sh` `step`, `finish`, `die`, `mode_daily`, `mode_check`, `mode_portal`,
  `PORTAL_FLAGS`; `deploy/systemd/ai-digest-run.test.ts`; `scripts/image-smoke.sh` `portal_flags`; `deploy/README.md`
  §§ 15–17; `deploy/systemd/*.timer`
- Next docs: `node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md`
- Kit: `designs/docs/SCREENS.md` § Dashboard `/`, `designs/DESIGN.md`, `designs/src/components/reading-desk/top-nav.tsx`,
  `primitives.tsx`

## Open Risks & Assumptions

- Mount semantics proven on Docker Desktop only; native Linux proof is the maintainer's reinstall + § 16 (P4 `[human]`).
- The busy state is practically unreachable through the product (WAL readers are not blocked); the visual gate may
  record it as not captured.
- `mode_check` budget rises to 580 s of 600 s; any later addition there needs another number lowered.
- Until the maintainer reinstalls `deploy/`, the new image's dashboard (if the portal is enabled) shows unavailable
  and no run is recorded; the slice ships inert like S-01.

## Known risks

From the plan review (`reviews/plan-review.md`), accepted for implementation:

- **rw `data/` blast radius (F3).** The "portal never writes" proof is a code-level proof (`readonly: true`, write
  refused, byte-identical file), not a privilege boundary: the portal runs as uid 1000 like the engine, with `data/`
  writable. A narrower mount is not available (SQLite needs to create `-shm`/`-wal` beside the file; a different uid
  would leave the engine unable to open a portal-created `-shm`; an engine-written snapshot is stale and adds a write
  path). Owner decides in `[human]` 5.11 (c); the backups (7 server, 30 home) bound the loss.
- **Check budget 580 s of 600 s (F4).** The 20 s record bound adds to a worst case that needs a full 300 s lock wait
  behind a daily run still active at 09:15 Friday; unbounded `systemctl`/`docker image inspect` calls share the last
  20 s. If the unit is killed at `TimeoutStartSec`, systemd marks it failed and `ai-digest-alert@` sends the check
  alarm — a false alarm, never a silent loss, and the run's own final line is missing from the journal.
- **Exact engine version gate after an engine migration (F5).** Decision 9 shows „Stan jest niedostępny” for an older
  file too, so after a future deploy that ships engine migration 0009 the dashboard stays unavailable until the next
  engine command migrates `ai-digest.db` (up to the next 05:00 daily). Acceptable for this slice (no engine migration
  here); the slice that adds 0009 decides between accepting older files with additive-only migrations or a runbook
  step.
- **Bind mount pins the `data/` directory.** A restore that moves `data/` aside (runbook § 17 step 2) is safe only
  because step 1 stops the portal; `runs.db` stays in `data.broken-<date>` (history only).

## Autonomous decisions

1. **Six coarse phases, research's order** (1 tdd, 2 tdd, 3 tdd, 4 impl, 5 impl, 6 e2e). Chosen: each fits one fresh
   agent; the migration sits only with its store and reader (P2); P5 authors four small server components plus two
   copied kit files — below the split threshold. The E2E engine seed lands in P5 (impl) so the last impl phase holds
   the seam sweep and P6 only adds specs. Rejected: splitting P5 (no phase exceeds the threshold); merging P3 and P4
   (both touch the wrapper, but the record contract and the mount are independent risks with separate breaks). Would
   change: P5's implementer reporting it cannot finish (then split sources/queue from runs/shell).
2. **Mount `:ro` root + rw `data/` at `/srv/engine`, `AI_DIGEST_ENGINE_ROOT` in `PORTAL_FLAGS`** (research § (a)) —
   **against AGENTS.md's spirit of a read-only portal**: `[human]` row 5.11 (c). Rejected: whole `:ro` (fails idle),
   `immutable` (unreachable), a snapshot copy written by the engine (stale, extra write path). Would change: the owner
   refusing any rw mount (then an engine-written snapshot file).
3. **Read-only opener with its own pragmas in `src/core/db/read-only.ts`** — against AGENTS.md's literal „never opens
   its own connection with different pragmas”; `[human]` row 5.11 (b). It lives in the stores directory and is the
   only portal opener. Would change: the owner wanting `openDatabase` to grow a `readonly` mode instead.
4. **Separate `runs.db`, written only by `record-run`, newest 100 per mode, not backed up** (change.md decision 2,
   research). `[human]` 5.11 (d). Would change: the owner wanting run history in the backup.
5. **No `started` row**; "engine running" comes only from `SQLITE_BUSY`. Rejected: a second wrapper call per run and
   a dangling "running" row after a killed run. Would change: S-08 needing live progress.
6. **Latest run per kind only** — against a possible literal reading of „stan ostatnich przebiegów” as a history;
   `[human]` 5.11 (a). Would change: owner asking for a history list (the store already keeps 100 per mode).
7. **Record all four modes, show three** (FR-002 names daily, Friday, check). `[human]` 5.11 (f). Would change: owner
   wanting the backup line.
8. **Check run gets reason tokens** at each liveness failure (`check_fail`), so its „Błąd” has a „Powód”. Rejected:
   check with exit only (FR-002 „z wynikiem i błędami”). Would change: none.
9. **Engine version gate: exact match** (older → `DB_TOO_OLD`, newer → `DB_TOO_NEW`, both unavailable, retried per
   request). Rejected: accepting older files (queries may hit missing columns). Would change: a migration that only
   adds tables, where an older file is safe to read.
10. **Schedule from fixed constants pinned to the timer files by a test** (DESIGN-GAP 7): „Następny digest” = next
    Friday 06:00, „pobieranie codziennie o 05:00 (wg harmonogramu)” — **against the kit's 07:00**. `[human]` 5.10,
    5.11 (e). Would change: the portal gaining a way to read timer state, or the owner moving the timers.
11. **Counts sentence from `eligible(now)`** (what the next digest would hold): „nowych” = sum, „bez werdyktu” = held +
    no-transcript, so the sentence reconciles as the kit requires. Rejected: a new "seen since" count (a second rule).
    Would change: owner defining „nowych” as all items fetched since the last digest incl. rejected ones.
12. **DESIGN-GAP copy 1–8 as research recommended** (P5 contract), result words „Zakończono / Częściowo / Błąd”
    (kit's adjective „częściowy” adapted), each marked in code; `[human]` row 5.10, `[visual]` row 5.9. Nav: only
    „Przegląd”, „Wyloguj” moved into the nav row. Would change: designer copy.
13. **Busy state in the visual gate via an exclusive lock on a scratchpad copy, else "not captured"** — profile § 9
    forbids writing to the DB to reach a state; a lock is not a write. Would change: the orchestrator ruling a lock a
    DB write (then not captured, unit-covered only).
14. **Risk slug `dashboard-matches-engine`** for P6 (test-plan has no S-02 risk); `[human]` row 6.6 for the refresh.
15. **Follow-ups in as change.md tabled** (#1, #2, #6, F3, OB-52 states, PL-3 narrowed); OB-54/55/56/57 out.
    OB-52's login-page wording is not changed (the dashboard does not share the login component). Would change: the
    plan touching the login page anyway.
16. **Roadmap S-02 → `planning`** (skill's roadmap sync), committed with the plan as the step prompt requires.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Engine read layer — read-only opener, store reads, status aggregator, single portal.db handle

#### Automated

- [x] 1.1 Red first: new and extended read-layer cases fail, other files pass — 7d18264
- [x] 1.2 Green: vitest src/core passes; existing run-* output assertions unchanged — 7d18264
- [x] 1.3 Portal never writes the engine DB: byte-identical at user_version 8 after repeated reads; write refused SQLITE_READONLY — 7d18264
- [x] 1.4 Deliberate breaks (openDatabase as opener, list ignored, naive waiting count) go red and are restored; meta-check recorded — 7d18264
- [x] 1.5 Local gate green including e2e (baseline + delta) — 7d18264

#### Manual

- [x] 1.6 [reviewer] No SQL or Next import in src/core/status; one synchronous read pass, no await; failures never cached; policy comment present — 859e7a0

### Phase 2: Run-record track — `runs.db` migration, store and reader

#### Automated

- [x] 2.1 Red first: new runs and db cases fail, other files pass — 9bf3728
- [x] 2.2 Green: vitest src/core/db and src/core/status pass — 9bf3728
- [x] 2.3 Previous image tolerates it: 8-file engine migrate accepts the root; ai-digest.db byte-identical at 8 next to runs.db — 9bf3728
- [x] 2.4 Standalone build contains runs-migrations/0001_runs.sql — 9bf3728
- [x] 2.5 Deliberate breaks (prune across modes on a populated table, runsDbPath to ai-digest.db) go red and are restored; meta-check recorded — 9bf3728
- [x] 2.6 Local gate green without e2e (baseline + delta) — 9bf3728

#### Manual

- [x] 2.7 [reviewer] UTC ISO times; record is one synchronous transaction; no free text from engine output stored — 859e7a0

### Phase 3: `record-run` command and the wrapper's run record

#### Automated

- [x] 3.1 Red first: new CLI and wrapper cases fail, other files pass — 281dd61
- [x] 3.2 Green: vitest record-run and deploy/systemd pass; existing wrapper cases unchanged — 281dd61
- [x] 3.3 Shellcheck exits 0; install-ops.test.sh ALL PASSED — 281dd61
- [x] 3.4 Deliberate breaks (record via step, record before alert decision, no || true, free-text reasons) go red and are restored; meta-check recorded — 281dd61
- [x] 3.5 Local gate green without e2e (baseline + delta) — 281dd61

#### Manual

- [x] 3.6 [reviewer] Record container has no secrets or proxy env; cannot raise WORST or alert; ≤ 20 s; check budget comment sums to 580 s — 859e7a0

### Phase 4: Portal mount, image smoke, runbook and docs

#### Automated

- [x] 4.1 vitest deploy/systemd and scripts pass incl. rewritten portal mount cases and flag-set equality — 7d37a48
- [x] 4.2 Image build and image-smoke print the three new PASS lines and ALL PASSED — 7d37a48
- [x] 4.3 install-ops.test.sh ALL PASSED; shellcheck exits 0
- [x] 4.4 Deliberate breaks (:ro dropped, data mount dropped) go red and are restored; meta-check recorded
- [x] 4.5 validate-rule-files PASS; runbook no longer says 510 s; follow-ups filed with ≥ 5 Trigger lines — 7d37a48
- [x] 4.6 Local gate green without e2e (baseline + delta) — 7d37a48

#### Manual

- [x] 4.7 [reviewer] (CI at ship) image log has the seen portal and ALL PASSED lines plus the three new regex lines — CI ci-local@cb377f6
- [x] 4.8 [reviewer] (CI at ship) gate log Test Files passed with none failed; ops-check log units verified and ALL PASSED — CI ci-local@cb377f6
- [x] 4.9 [human] Deploy build smoke (native amd64) prints the three new PASS lines for the merge sha — zamknięty z dowodem 2026-11-14: Deploy run 43534105156 (f78356f), job build 132258770912 na natywnym amd64 — „record-run in the image: runs.db user_version 1”, „portal reads the idle engine database read-only (user_version 8, write refused)”, „portal engine root read-only, data writable”, „ALL PASSED”
- [x] 4.10 [human] Server: deploy/ reinstalled in the § 15 window, then § 16 enablement — zrobione 2026-11-14: deploy/ zreinstalowane w oknie § 15, potem § 16 (portal publiczny)
- [x] 4.11 [human] Live proof: record=ok in ssh ad-ops runs, dashboard shows the run, sources and queue; native mount works; ai-digest.db still at 8 — decyzja właściciela 2026-11-18: linie `record=ok` dla daily/check/backup w `ssh ad-ops runs`

### Phase 5: Dashboard `/`, engine seed for E2E, seam sweep

#### Automated

- [x] 5.1 Build exits 0; portal-local smoke 3100 passes unchanged; port free
- [x] 5.2 Full Playwright suite passes from cold start with engine-seed (e2e baseline + delta); ports 3102 and 3103 free
- [x] 5.3 No product file reads AI_DIGEST_E2E_DIR; no better-sqlite3 or SQL in src/app — f4cbdd8
- [x] 5.4 Deliberate breaks (constant unavailable, / allowlisted without requireSession) go red and are restored; meta-check recorded
- [x] 5.5 format:check covers the new component and dashboard paths — f4cbdd8
- [x] 5.6 Seam sweep done; findings listed in handoff §3
- [x] 5.7 Scope: diff lists only planned files — 859e7a0
- [x] 5.8 Local gate green including e2e (baseline + delta) — f4cbdd8

#### Manual

- [x] 5.9 [visual] Data present, source failing, waiting counts, no run recorded, engine data unavailable, busy (or not captured with reason), loading at 1280 px and ~400 px against the kit Dashboard frame — b546139, reviews/visual-review.md
- [x] 5.10 [human] Accept or replace the copy chosen for DESIGN-GAPs 1–8 incl. the 05:00/06:00 schedule and the nav — decyzja właściciela 2026-11-14: teksty DESIGN-GAP 1–8 zaakceptowane, poprawki po użyciu na żywo; „Dzienny daily” → samo polskie słowo, podwójne linie i „Wyloguj” na telefonie jako follow-upy (item-browse-and-page follow-ups/review-fixes.md)
- [x] 5.11 [human] Confirm deviations: latest run per kind only, own read-only pragmas, rw data mount, runs.db separate and not backed up, fixed schedule, backup runs not shown — decyzja właściciela 2026-11-14: (a)–(f) zaakceptowane; mount rw `data/` pod warunkiem: portal publicznie (§ 16) dopiero po działających kopiach i próbie odtworzenia (§ 17)
- [x] 5.12 [reviewer] No client component importing src/core; requireSession first; no raw hex; one role=status; metadata ≥ 14 px; targets ≥ 44 px — 859e7a0

### Phase 6: Dashboard E2E — the dashboard shows the engine's own state, only after login

#### Automated

- [x] 6.1 dashboard-matches-engine specs pass alone, then the full suite passes (e2e baseline + delta) — 15202c1
- [x] 6.2 Deliberate breaks (empty shown as OK, naive waiting count, / allowlisted) each turn only their own test red and are restored — 15202c1
- [x] 6.3 Ports 3102 and 3103 free after the suite — 15202c1
- [x] 6.4 Local gate green including e2e — 15202c1

#### Manual

- [x] 6.5 [reviewer] Role-based locators, state waits, no sleeps; expected numbers from store calls; no test-only product path — 859e7a0
- [ ] 6.6 [human] Refresh test-plan.md (dashboard-matches-engine, portal-boundary) via /10x-test-plan --refresh and test-stack.md § E2E via /10x-e2e-setup — 2026-11-18: odłożone do odświeżenia po S-09 (koniec M-2)
