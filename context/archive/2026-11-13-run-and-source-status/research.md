---
date: 2026-11-13T21:21:39+01:00
researcher: Claude (autonomous run 2026-11-13-obsfix3-s02, research step)
git_commit: e5e5a6d1542dc43892af005cb8e2ead762cb481a
branch: feat/run-and-source-status
repository: ai-digest
topic: "S-02 run-and-source-status: how the portal reads engine state, where run records live, what the dashboard shows"
tags: [research, portal, sqlite, wal, deploy, systemd, dashboard, design-gap, e2e]
status: complete
last_updated: 2026-11-13
last_updated_by: Claude (autonomous run 2026-11-13-obsfix3-s02)
---

# Research: S-02 run-and-source-status

**Date**: 2026-11-13T21:21:39+01:00
**Researcher**: Claude (autonomous run, research step; no human asked — questions derived from `change.md`)
**Git Commit**: `e5e5a6d` (branch head; code identical to `main` `c1409ce`, the two later commits are docs)
**Branch**: `feat/run-and-source-status`
**Repository**: ai-digest

## Research Question

From `change.md` (§ "Where run state comes from", § "Migration expected?", DESIGN-GAPs 1–8, follow-ups in scope) and
the step prompt:

- (a) How the portal reads `ai-digest.db` (WAL) while the engine writes: read-only vs read-write bind mount,
  `better-sqlite3` `readonly`/`fileMustExist`, `-shm` writability, `immutable`; `SQLITE_BUSY` as a visible state.
- (b) The run-record store: separate SQLite track, location, creator, what the wrapper writes per run, through which
  CLI command, why a failed record never changes exit/alert, rollback tolerance, and what shows before the
  maintainer's reinstall of `deploy/`.
- (c) Per-source state and "what waits", reusing the CLI's own functions (FR-015).
- (d) The 8 DESIGN-GAPs: nearest kit element and recommended copy/behaviour.
- (e) Test strategy and the phase shape for `/10x-plan`.

## Summary

- **(a) A read-only bind mount does not work for the engine DB when the engine is idle; a read-write mount of
  `data/` plus a `readonly: true, fileMustExist: true` open works in every tested state.** Experiment (Linux
  containers of `ai-digest:local`, SQLite 3.53.4, throw-away named volume, details in § (a)): with a `:ro` mount the
  first read fails `SQLITE_CANTOPEN` whenever no `-wal`/`-shm` exist — which is the normal idle state, because the
  engine's last connection deletes them on close. With `-wal`/`-shm` present (engine running, or left over) the `:ro`
  reader works and is never blocked, even while the writer holds a write transaction for 3 s. `immutable=1` is not
  reachable: `better-sqlite3` does not interpret URI file names (the URI was taken as a literal path,
  `SQLITE_CANTOPEN`). A `readonly` connection on a writable directory creates `-wal`/`-shm` (owned by uid 1000, the
  same uid as the engine) and is refused every write (`SQLITE_READONLY`). Recommended mount: engine root `:ro` at a
  new path plus its `data/` directory read-write nested on top (verified to mount and behave as intended);
  `SQLITE_BUSY` maps to a visible "engine is running" state, but WAL readers practically never see it (§ (a)).
- **(b) Run records: a new track `src/core/db/runs-migrations/0001_runs.sql`, file `<root>/data/runs.db`, created and
  migrated only by a new engine command `record-run` that the wrapper calls once per run before `finish`'s last
  line, in its own hardened `docker run` with no secrets, under a short `timeout`, `|| true`, printing
  `run: mode=<m> record=ok|failed`.** The previous image never opens `runs.db`; an old image under a new wrapper
  answers `record-run` with usage exit 2 → `record=failed`, no alert. Before the reinstall the portal has no engine
  mount at all, so the dashboard shows the "data unavailable" state (and the portal is not enabled in production yet,
  runbook § 16).
- **(c) Every "what waits" number already exists as a store read the CLI uses**; three small inline computations and
  one missing store read need extraction (`SourceHealthStore.list()`, `sendState`, held total, posts deferred).
  The source list is `sources.yaml` (`loadSources`); `source_health.source` keys are the YAML handle / feed URL.
- **(d)** Gap copy recommendations in § (d); the kit has no status primitive, so states are words (plus the
  kit's `AlertTriangle` + muted text pattern), never colour.
- **(e)** Six coarse phases (§ Phase shape): two engine-only TDD phases, wrapper and mount (impl), dashboard UI
  (impl, full E2E), E2E specs (e2e, full E2E). The migration sits alone with its store.

## Detailed Findings

### (a) Reading `ai-digest.db` from the portal container

**What exists.** `src/core/db/open.ts` `openDatabase(path, migrationsDir)` runs `mkdirSync` on the parent, opens
read-write, sets `journal_mode = WAL`, `busy_timeout = 5000`, `foreign_keys = ON`, then `migrate`; `migrate` throws
coded `DB_TOO_NEW` when `user_version` exceeds the shipped file count. So `openDatabase` writes (creates, migrates)
and must never be the portal's engine opener (owner-login-link follow-up #1). The one existing read-only open is
`src/core/db/backup.ts` (`{ readonly: true, fileMustExist: true }`), which runs in the engine container on a
read-write mount — it does not prove the portal case. `src/core/portal/login.ts` private `open` opens `portal.db`
per request through `openPortalDb` (`src/core/db/portal-auth.ts`) and maps codes starting `SQLITE_BUSY`/
`SQLITE_LOCKED` to `"busy"`, everything else to `"unavailable"`.

**Current portal mount.** `deploy/systemd/ai-digest-run.sh` `mode_portal`: `docker run … "${PORTAL_FLAGS[@]}" …
--env-file $APP_DIR/portal.env -v $APP_DIR/portal-state:/srv/ai-digest/data/portal …` — one `-v`, no access to
`$APP_DIR/root` (`/opt/ai-digest/root`, the engine root written by uid 1000). `secrets.env`, `portal.env`,
`deploy.env`, the stamps and `.run.lock` live in `/opt/ai-digest/`, not in `root/`, so a mount of `root/` never
includes them. Pinned by `deploy/systemd/ai-digest-run.test.ts` (portal describe: exactly one ` -v `,
`not.toContain(${appDir}/root)`; `PORTAL_FLAGS` equal to `scripts/image-smoke.sh` `portal_flags`).

**Experiment** (scratch scripts under the session scratchpad, a throw-away Docker named volume, removed after;
writer and reader each in their own `ai-digest:local` container as uid 1000; `better-sqlite3` 13.0.3, SQLite 3.53.4;
writer = `openDatabase`-like open with WAL, inserting every 100 ms and holding one `BEGIN IMMEDIATE` for 3 s;
reader = `new Database(p, { readonly: true, fileMustExist: true, timeout: 1000 })` then `SELECT count(*)`):

| # | Mount of the reader | State of the DB | Result |
|---|---|---|---|
| A | `:ro` | idle: writer closed, only `t.db` (no `-wal`/`-shm`) | open succeeds lazily, first read `SQLITE_CANTOPEN` |
| A2 | `:ro`, `file:/ro/t.db?immutable=1` | idle | `SQLITE_CANTOPEN` — the URI is taken as a literal path (no URI support) |
| B | rw | idle | read ok (20 ms); reader leaves `t.db-shm`, `t.db-wal` behind after close |
| C | `:ro` | writer active (files present), 12 reads over 7 s incl. the 3 s held write tx | all ok, 0–4 ms; during the held tx the reader sees the last committed snapshot; never BUSY |
| D | `:ro`, reader long-lived | writer closes while the reader is attached | all ok; `-wal`/`-shm` stay (the writer's close was not the last connection) |
| E | rw, reader long-lived | writer starts after the reader, runs, closes | all ok; sees new commits; files stay |
| F | `:ro` | leftover `-wal`/`-shm`, no writer | read ok |
| F2 | `:ro` | after one engine-style rw open+close (files removed again) | `SQLITE_CANTOPEN` |
| G | rw, readonly handle | — | `INSERT` → `SQLITE_READONLY`; `PRAGMA journal_mode=DELETE` refused (`SQLITE_IOERR_LOCK`), mode stays `wal` |
| H | rw | file missing, `fileMustExist` | `SQLITE_CANTOPEN` at open |

Nested mount check (same image, `--read-only` container): `-v root:/srv/engine:ro -v root/data:/srv/engine/data
-v pstate:/srv/ai-digest/data/portal` → writes to `/srv/engine/data` succeed, writes to `/srv/engine` fail
"Read-only file system", `sources.yaml` readable, `portal-state` writable. Run on Docker Desktop (macOS, Linux VM);
production is Linux/runc with the same bind semantics — inference, not observed on the server.

**Conclusions (inferences from the table):**
- A `:ro` mount works only while some connection keeps `-wal`/`-shm` alive; the engine runs a few minutes a day, so
  the dashboard would fail most of the day (A, F2). Rejected.
- `immutable` is unreachable through `better-sqlite3` here (A2) and unsafe during writes anyway. Rejected.
- Read-write mount of `data/` + `readonly` handle: works idle, during writes, across writer close (B, E); writes are
  refused at the SQLite layer (G). Remaining risk: the portal process could open a write handle by a code bug —
  mitigated by one opener used for every engine read, with a test that it refuses writes, and by mounting only
  `data/` read-write (the rest of the root `:ro`).
- `sources.yaml` must come through a **directory** mount: `src/core/run-add-source.ts` writes it with
  `src/core/fs-atomic.ts` `writeFileAtomic` (`writeFileSync` to a temp file, then `renameSync`), so a single-file bind would pin the old inode and go stale after `add-source`.
- **Recommended mount**: `-v $APP_DIR/root:/srv/engine:ro -v $APP_DIR/root/data:/srv/engine/data` plus an env name
  for the engine root inside the portal (e.g. `AI_DIGEST_ENGINE_ROOT=/srv/engine` in `PORTAL_FLAGS`), keeping
  `portal.db` at `<AI_DIGEST_ROOT>/data/portal/portal.db` untouched. Mounting `root/data` at `/srv/ai-digest/data`
  instead would nest `portal-state` inside the engine's `data/` and make Docker create `root/data/portal` on the host
  (rejected). Locally and in E2E the engine root falls back to `AI_DIGEST_ROOT` (one directory, as the CLI uses).
- **Before the reinstall** (old `mode_portal`, new image): no engine mount; the engine root resolves to the image's
  empty `/srv/ai-digest` → `fileMustExist` open fails `SQLITE_CANTOPEN` (H) → "data unavailable" state, nothing
  created. Readiness (`src/core/portal/readiness.ts` `checkReadiness`, which never reads the engine DB) and
  `prod-verify` stay unchanged (owner decision PR #68).

**`SQLITE_BUSY`.** Under WAL a reader was not blocked by a held write transaction (C). Remaining BUSY windows (from
SQLite's WAL design, not observed here): WAL-index recovery after a crashed writer and the last-connection
checkpoint on close; `busy_timeout` (recommend ~1000 ms for a request path) absorbs them. AGENTS.md "Database
access" still requires the visible state, so the opener maps `SQLITE_BUSY*`/`SQLITE_LOCKED*` → `busy` (same
predicate as `login.ts` `isBusy`) and everything else → `unavailable` with a code. Because BUSY is rare, an
"engine is running now" signal is better taken from the run record (a `started` row, see (b) option) — a plan
choice, not a requirement.

**Transactions.** `better-sqlite3` `.get()`/`.all()` are autocommit and end their read snapshot when they return;
`.iterate()` holds it until exhausted. A long-lived handle with no open transaction does not block checkpoints;
the dashboard should read in one synchronous pass (optionally inside one `db.transaction` for a consistent
snapshot) and never across an `await`.

**Handle per path.** Recommended: one cached handle per (path, mode) per process — a small helper beside
`openDatabase` (e.g. `src/core/db/read-only.ts` `openReadOnly(path, migrationsDir)`: `readonly`,
`fileMustExist`, `timeout`, then `user_version` check: `> migrationCount(track)` → coded `DB_TOO_NEW`,
`< migrationCount(track)` → coded `DB_TOO_OLD`, both "unavailable"; no `mkdir`, no `migrate`, refuses during
`NEXT_PHASE === "phase-production-build"` like `openPortalDb`). A failed or BUSY open is not cached. The same
pattern fixes `login.ts` `open` (owner-login-link #6: `portal.db` opened and migrated per request) — that one keeps
`openDatabase` (portal owns `portal.db`) but opens once.

**Newer-database tolerance policy (owner-login-link #2, in as a decision).** Recommended wording for the plan:
engine track — the CLI keeps refusing a newer file (`DB_TOO_NEW`, exit 2); the portal's read-only engine view
accepts exactly its own engine-track count and shows "unavailable" otherwise; `runs.db` and `portal.db` are separate
tracks the previous image never opens. PRD `prd-v2.md` Constraints › Kompatybilność danych only says "Zmiany bazy
tylko do przodu: nie psują działającego silnika ani starszej wersji przy wycofaniu wdrożenia"; it is silent on a
version gate, so this is a recommendation. S-02 adds no engine-track migration (stays at 8).

### (b) The run-record store

**What the wrapper knows** (`deploy/systemd/ai-digest-run.sh`): globals `MODE`, `TAG` (from `resolve_tag` /
`read_tag APP_TAG`, 40 hex), `WORST`, `LAST_RC`, `ALERT_REASONS`, `FINISHED`. `step` prints
`run: mode=$MODE step=$name exit=$rc seconds=…` but keeps only `LAST_RC` — **per-step exits are not accumulated**;
a new accumulator inside `step` is needed. `mode_daily` prints `alert=yes reasons=<comma list>` or `alert=no`
(the `alert=no` path writes `last-daily-ok`); reason tokens: `check-mail`, `<step>-exit<rc>` (rc ≥ 2),
`fetch-all-failed`, `fetch-blogs-failed`, `transcripts-stopped`, `summarise-stopped`, `db-write`,
`transcripts-skipped`. `mode_friday`: build-digest, then send (skipped when `LAST_RC >= 2`). `mode_check`:
`timer_line`, `stamp_line`, backup/pull lines, `portal_line`, `check-sent[-previous]`; no reasons list (only
`WORST`). `mode_backup`: one step + publish/prune. `finish <rc>` prints `run: mode=$MODE exit=$rc` and exits;
`die` prints `run: mode=$MODE <msg>` and exits 3; the `cleanup` EXIT trap turns an unfinished non-zero exit into
`wrapper error (exit $rc)`, exit 3.

**Recommended shape** (plan decides details):
- Track `src/core/db/runs-migrations/0001_runs.sql`: `runs` (id, mode `daily|friday|check|backup`, started_at,
  ended_at, exit, alert 0/1/NULL, reasons TEXT of fixed tokens, app_tag) and `run_steps` (run_id, seq, name, exit,
  seconds, skipped 0/1) — per-mode row with per-step children (FR-002 "z wynikiem i błędami" needs the failed step).
  Store `src/core/db/runs.ts` (`record(run)` in one transaction with pruning, e.g. newest N per mode; `latestByMode()`
  read). Path helper `runsDbPath(root)` = `<root>/data/runs.db` (same `data/` mount as the engine DB).
- Command `record-run` in `src/core/cli.ts` (whitelist, usage string, lazy import of `run-record-run.ts`, injectable
  deps like `run-check-sent.ts`), argv only, every field validated against a fixed grammar (mode enum, epoch seconds,
  exit 0–255, reasons `^[a-z0-9_-]+(,[a-z0-9_-]+)*$`, steps `name:exit:seconds[:skipped]`, 40-hex tag) — never raw
  engine output, so test-plan risk #7 (secrets in logs) cannot reach the store. Exit 0 recorded, 2 usage/DB failure.
  Creates and migrates `runs.db` through `openDatabase(path, runsMigrationsDir)`.
- `next.config.ts` `outputFileTracingIncludes` must add `src/core/db/runs-migrations/*.sql` (the portal reads the
  track count for its version check).
- Wrapper: a `record_run` function, **not** `step` (which folds into `WORST` and calls `daily_alerts`), running its
  own `timeout … docker run --rm "${HARDEN[@]}" -v "$APP_DIR/root:/srv/ai-digest" "$IMAGE:$TAG" record-run …`
  without `--env-file`, output captured, `|| true`; prints `run: mode=$MODE record=ok` or
  `run: mode=$MODE record=failed exit=<rc>`. The `db-write` classifier greps `(record|count)=failed` only in the
  transcripts/summarise outputs, so the record line cannot raise an alert; still use the distinct `run: mode=… record=`
  prefix. Called from `finish` while the lock is held, after the daily alert decision and stamp, before the final
  `run: mode=… exit=N` line (tests pin that line as last). `die` after the start line may record a `wrapper` failure;
  `weekday_gate` misses and the `portal`/`alert` modes are not recorded.
- Time budget: `mode_check` comment sums 560 s inside `TimeoutStartSec=10min`; a record call must fit — recommend a
  20 s timeout (→ 580 s) and re-sum the comment (runbook § 15 still says 510 s: doc drift to fix in the same phase).
- Rollback: previous image never opens `runs.db`; a wrapper newer than the image (`record-run` unknown) gets usage
  exit 2 → `record=failed`, run exit and alert unchanged; an old wrapper with a new image records nothing (dashboard
  shows the last recorded run or the "no run recorded" state).
- Backup: `src/core/run-backup.ts` snapshots only `data/ai-digest.db`, and the wrapper's `SNAP_FILE_RE`/
  `SUMS_LINE_RE` plus `deploy/home/ai-digest-pull.sh` whitelist exactly those names. Recommend **not** backing up
  `runs.db` (history, not content; like `portal.db`); including it would change three files and the § 17 contract.
  PRD silent → recommendation.
- `ad-ops-root cmd_runs` greps `^run: mode=(daily|friday|check|backup|alert) `, so the new `record=` line shows up in
  `ssh ad-ops runs` without a change there.
- Wrapper and units reach the server only through the maintainer's reinstall (runbook `deploy/README.md` § 15:
  rsync `deploy/` + `install-ops.sh`, after `prod-verify` 0, Sat–Wed after 09:00); § 16 step 5 and the
  `mode_portal` header comment ("does not see `/opt/ai-digest/root`") must be rewritten.

Decision 2 of `change.md` (separate track) holds: no evidence found that run records need a transaction shared with
engine data (they are written after the steps, by a separate container).

### (c) Per-source state and "what waits" (FR-015 reuse)

Stores are factories `createXStore(db)`; constructors only `prepare`, so they work on a read-only handle as long
as only read methods run.

| Datum | Existing function (used by the CLI) | Gap |
|---|---|---|
| Waiting for transcript | `transcripts.ts` `waitingVideos(now).length` (`run-transcripts.ts` `waiting=`) | none |
| Transcripts exhausted | `transcripts.ts` `countExhausted()` | none |
| Waiting for summary / no transcript | `summaries.ts` `waitingForSummary().length`, `countNoTranscript()` | none |
| Summary exhausted (videos / posts) | `summaries.ts` `countExhausted()`, `countPostsExhausted()` | none |
| Posts waiting / deferred | `summaries.ts` `waitingPosts().length`; deferred inline in `run-summarise.ts` (`POST_BATCH_CAP` not exported) | export the cap or a `summariseQueue()` |
| Held for the digest, oldest | `digests.ts` `eligible(now)` → `held`, `oldestHeld` (validates every stored summary with zod: heavier, still sync) | `heldTotal()` (inline sum in `run-build-digest.ts`) |
| Last digest built / week sent | `items.ts` `latestDigestBuiltAt()`; `digests.ts` `digest(week)` | `sendState(row)` (inline in `run-check-sent.ts`) |
| Sources failing since last digest | `source-health.ts` `failing(previousBuiltAt(week))` | none |
| Every source's state | none — store has only `record`, `failing` | add `SourceHealthStore.list()` |
| Configured sources | `config/sources.ts` `loadSources(path)` (sync, zod, no key, no network): `{youtube:[{handle}], blogs:[{url}], filters}` | none |
| Source label | channel = handle as written; blog = `summarise/input.ts` `blogLabel(url)` | maybe move `blogLabel` to a neutral module |
| Engine DB path | `join(root,"data","ai-digest.db")` repeated in every `run-*.ts` | `engineDbPath(root)` |

`source_health.source` = the YAML handle for channels and the feed URL for blogs (`run-fetch.ts` `sourceChecks`,
migration 0008 comment), so `sources.yaml` ⟕ `list()` gives: ok / failed / empty / never checked (no row), and a
row for a source no longer in YAML cannot exist (pruned by `record`). No channel title is stored anywhere (no
display name beyond the handle). Recommend one aggregator in `src/core/` (e.g. `src/core/status/dashboard.ts`
`readDashboard(handles, now)`) that only calls the functions above; `src/app/` renders its result.

`src/core/digest/week.ts` exports `DIGEST_TZ`, `warsawDate`, `isoWeek`, `isoWeekRange`; no date-time formatter —
the dashboard needs a Europe/Warsaw `day month · HH:MM` helper (new).

Next.js: `next.config.ts` has `cacheComponents: true`; `node_modules/next/dist/docs/01-app/01-getting-started/
08-caching.md` says synchronous DB reads (names `better-sqlite3`) must call `connection()` first and sit inside
`<Suspense>`. The page must also call `requireSession()` (`src/app/session.ts`) itself — `src/proxy.ts` gates `/`
already, AGENTS.md requires the check in the data path too.

### (d) DESIGN-GAPs 1–8

Kit facts: `designs/docs/SCREENS.md` § Dashboard `/` and `screen-gallery.tsx` `Dashboard` — `grid gap-8
md:grid-cols-2`, label `text-small text-text-muted`, „Następny digest” / „Piątek, 13 listopada · 06:00” /
„Europe/Warsaw · pobieranie codziennie o 07:00”, „Ostatni przebieg” / „Zakończono · 8 lis, 07:02” in
`role="status"` / „1 materiał bez transkryptu; pozostałe przetworzone.”, counts as one sentence in
`my-8 border-y py-4`. `designs/DESIGN.md`: not a SaaS dashboard, Don't #4 no KPI tiles, Don't #6 no red/green
semantics, Do #7 rules and whitespace before containers, 48 px rows, Empty state "one short heading, one sentence,
one relevant action", Loading „Wczytywanie…” `role=status`, no shimmer. Primitives (`reading-desk/primitives.tsx`):
`EmptyState({title, description, action?})`, `LoadingState({label})`, `SourceAvatar({name, src?})`; no status
primitive; `ui/` has `badge`, `button`, `input`, `tag-chip`, `textarea`, `verdict-badge`. Warning pattern
`item-row.tsx`: `AlertTriangle` + muted text; SCREENS § Item list has „Limit prób wyczerpany”. S-01 precedent:
comment `// DESIGN-GAP: <what kit lacks>; <what is chosen> (change.md DESIGN-GAP n).`, gap list in `change.md`, a
`[human]` plan row to accept the copy; owner accepted S-01's gap copy in commit `4a2f226` (PR #68, unmerged).

All copy below is a **recommendation (DESIGN-GAP)**, not kit text:

1. **Three run kinds** — nearest: „Ostatni przebieg” column. Keep the label; three text lines „Dzienny”,
   „Piątkowy”, „Kontrola”, each `<wynik> · <data, godz.>`; result words from the kit „Zakończono” / „Częściowo” /
   „Błąd” (mapping recommendation: exit 0 → Zakończono; exit 1 without alert → Częściowo; `alert=yes`, exit ≥ 2, or
   check exit ≥ 1 → Błąd) and „Jeszcze nie uruchomiono” for a kind with no row. Plus the run's short `app_tag`
   (PL-3 narrowed) in mono, muted.
2. **Error detail** — nearest: the muted detail line + `AlertTriangle` pattern. One muted line „Powód: <tokens>” and
   „Krok: <step> (exit N)” / „pominięto: <step>”; tokens and step names stay English. No „Zobacz dziennik” (S-08).
3. **Per-source list** — nearest: Settings compact source rows (48 px, rule between rows) + `SourceAvatar`. Row:
   name (handle / blog host), „Kanał”/„Blog”, state word „OK” / „Błąd” / „Brak wpisów” (empty) / „Jeszcze nie
   sprawdzono”, muted „od <data>” and the stored reason; failing rows get the icon + text, never colour alone.
4. **Waiting queue** — nearest: the count sentence. A second sentence: „czeka na transkrypt / czeka na
   streszczenie / wpisy czekające / limit prób wyczerpany / wstrzymane do digestu (najstarsze od <data>)”.
5. **Busy vs unavailable** — nearest: `EmptyState`, `LoadingState`. Busy: „Silnik właśnie pracuje” / „Stan pokaże
   się po zakończeniu przebiegu. Odśwież stronę za chwilę.” Unavailable: „Stan jest niedostępny” / „Nie udało się
   odczytać danych silnika. Przebiegi z harmonogramu działają bez zmian.” No destructive colour. Shares wording
   with OB-52 only if the plan reuses the component on the login page.
6. **No run recorded** — `EmptyState` „Brak zapisanych przebiegów” / „Pierwszy przebieg z harmonogramu pojawi się
   tutaj.”, no action; sources and queue still render from the engine DB.
7. **„Następny digest”** — the kit's 07:00 is wrong for this deployment: timers are daily `*-*-* 05:00
   Europe/Warsaw`, friday `Fri *-*-* 06:00` and `07:30`, check `Fri *-*-* 09:15`, backup `03:30`
   (`deploy/systemd/*.timer`). The portal cannot see whether the timers are enabled. Recommend computing the next
   Friday 06:00 Europe/Warsaw from a constant shared with a test that reads the timer file, sub-line
   „Europe/Warsaw · pobieranie codziennie o 05:00 (wg harmonogramu)”.
8. **TopNav** — copy `TopNav` with only the built route „Przegląd” `/` (`aria-current`), omitting Materiały,
   Digesty, Udostępnione, Ustawienia until their slices (no 404 links); „Wyloguj” (ghost `sm` form button) at the
   right end of the nav row, replacing S-01's absolute top-right placement.

Dates: Europe/Warsaw incl. DST, timezone next to the schedule, mono tabular numbers. Mobile: columns stack < 768 px,
gutters 16/24/32 px, max 1440 px, nav scrolls horizontally, touch targets ≥ 44 px, metadata ≥ 14 px, one page
scroll. PRD quality bar (`prd-v2.md` Wymagania jakościowe na granicy portalu): no state without a session, < 1 s,
readable on a phone.

### (e) Test strategy

- **Unit (Vitest, temp files):** the read-only opener (refuses writes — deliberate break: swap to `openDatabase`
  and watch the write test go red; missing file → unavailable, newer/older `user_version` → coded, BUSY mapping via
  an injected opener, no caching of failures); `SourceHealthStore.list()`; the extracted helpers keep the CLI output
  byte-identical (existing `run-*.test.ts` stay green); `runs` store + migration; `record-run` argv grammar
  (rejects free text, secrets-shaped values); the dashboard aggregator against a seeded engine DB (counts equal the
  CLI's own functions — the PRD's "state matches the engine's counts"); `portalLog` bounded map (F3).
- **Wrapper (`deploy/systemd/ai-digest-run.test.ts`):** the record call runs after the alert decision and before
  the last line in daily/friday/check/backup; a failing record (fake docker exit 2/124) leaves exit, alert and the
  stamp unchanged; the step accumulator; `mode_check` budget; rewritten portal mount tests and `image-smoke.sh`
  `portal_flags` equality; `units.test.ts` unchanged unless a unit changes. CI `ops-check` runs shellcheck and
  `install-ops.test.sh`.
- **E2E (Playwright, `playwright.config.ts`: `AI_DIGEST_E2E_DIR` from `mkdtemp`, portal `AI_DIGEST_ROOT=$dir/root`,
  projects `setup`/`chromium`/`anon`):** no engine seed helper or `globalSetup` exists. Recommend a setup project
  (e.g. `tests/e2e/engine.setup.ts`, a dependency of `chromium`) seeding `$AI_DIGEST_E2E_DIR/root/data/ai-digest.db`
  through `openDatabase` + the stores and `runs.db` through the real `record-run` CLI (`tsx src/core/cli.ts` with
  that root) — never `data/`. Specs: populated dashboard after login (run kinds, a failing source, counts);
  anonymous `/` shows no state (redirect, existing boundary spec pattern). Empty/busy/unavailable states are unit-
  covered; a second E2E root for "unavailable" only if cheap. `context/foundation/test-stack.md` § E2E is stale
  ("auth setup project: none") — owned by `/10x-e2e-setup`, not hand-edited.
- **Visual gate (1280 / 400 px):** populated, no-run-recorded and unavailable states. Profile § 9 says states are
  reached "through the product, never by writing to the DB": populated state from the E2E seeded root (engine code
  writes it) or `record-run`; "unavailable" = a root with no `ai-digest.db`; "busy" is not reachable through the
  product (WAL readers do not block) — screenshot it only from a unit-rendered story or record it as not captured.

## Phase shape for `/10x-plan` (proposal)

| # | Phase | Driver | Touches UI/routes | Full E2E in gate |
|---|---|---|---|---|
| 1 | Engine read layer: read-only opener + handle cache (also `login.ts` #6), `SourceHealthStore.list()`, extractions (`engineDbPath`, `sendState`, held total, summarise queue), dashboard aggregator, `portalLog` bounded map (F3), tolerance policy text | tdd | no | no |
| 2 | Run-record track: `runs-migrations/0001_runs.sql` + `runs.ts` store (write + latest-by-mode read) + `runsDbPath` + tracing include | tdd | no | no |
| 3 | `record-run` CLI + wrapper `record_run` (step accumulator, call sites, `record=` line, check budget) + tests | tdd | no | no |
| 4 | Portal mount: `mode_portal`/`PORTAL_FLAGS` (`:ro` root + rw `data/`, engine-root env), `image-smoke.sh`, runbook § 15/§ 16 text, AGENTS.md | impl | no (container flags) | no |
| 5 | Dashboard `/`: `TopNav` copy, run/schedule columns, counts, source list, waiting sentence, empty/busy/unavailable states, DESIGN-GAP comments, `requireSession` + `connection()` + `Suspense` | impl | **yes** | **yes** |
| 6 | E2E: engine seed setup project, dashboard specs (populated, anon), visual gate states | e2e | **yes** | **yes** |

The migration (phase 2) sits only with its own store; its writer command and its reader view come in later phases.

## Code References

- `src/core/db/open.ts` — `openDatabase` (mkdir, WAL, busy_timeout 5000, migrate), `migrate` (`DB_TOO_NEW`),
  `migrationCount`, `probeDatabase`.
- `src/core/db/backup.ts` — the only `readonly: true, fileMustExist: true` open today.
- `src/core/db/portal-auth.ts` — `portalDbPath`, `openPortalDb` (build-phase refusal), `portalMigrationsDir`.
- `src/core/portal/login.ts` — private `open`, `isBusy` (BUSY/LOCKED → busy).
- `src/core/portal/log.ts` — `portalLog`, module-level `seen` map (never evicts), `describeDbError`.
- `src/core/portal/readiness.ts` — `checkReadiness` (no engine DB check).
- `src/core/db/source-health.ts` — `createSourceHealthStore` (`record`, `failing`).
- `src/core/db/transcripts.ts`, `summaries.ts`, `digests.ts`, `items.ts` — the read functions in § (c).
- `src/core/run-summarise.ts` (`POST_BATCH_CAP`), `run-build-digest.ts` (held sum), `run-check-sent.ts` (send state),
  `run-fetch.ts` (`sourceChecks`).
- `src/core/config/sources.ts` — `loadSources`; `src/core/summarise/input.ts` — `blogLabel`, `channelLabels`.
- `src/core/cli.ts` — command whitelist + lazy import pattern.
- `deploy/systemd/ai-digest-run.sh` — `step`, `HARDEN`, `finish`, `die`, `cleanup`, `mode_daily`/`daily_alerts`,
  `mode_friday`, `mode_check`, `mode_backup`, `mode_portal`, `PORTAL_FLAGS`, `SNAP_FILE_RE`.
- `deploy/systemd/ai-digest-run.test.ts`, `deploy/systemd/units.test.ts`, `scripts/image-smoke.sh` `portal_flags`.
- `deploy/systemd/ai-digest-{daily,friday,check,backup}.timer` — `OnCalendar`.
- `deploy/ops/ad-ops-root` — `cmd_runs`, `cmd_status`.
- `Dockerfile` — `ENV AI_DIGEST_ROOT=/srv/ai-digest`, `USER node` (uid 1000), portal in `/app/portal`.
- `next.config.ts` — `cacheComponents: true`, `outputFileTracingIncludes`.
- `src/app/page.tsx`, `src/app/session.ts` `requireSession`, `src/proxy.ts`.
- `playwright.config.ts`, `tests/e2e/auth.setup.ts`, `tests/e2e/support/{smtp-sink,mailbox}.ts`.

## Architecture Insights

- Every SQLite file has exactly one owner that migrates it: engine → `ai-digest.db`, portal → `portal.db`, and now
  `record-run` (engine container) → `runs.db`; readers of a file they do not own open it read-only with a version
  check, never `openDatabase`.
- The wrapper is the only place that knows mode-level outcomes; it already keeps raw output out of decisions by
  matching fixed patterns — the run record continues that (fixed tokens only).
- Deploy split: the image ships on merge, `deploy/` ships only on the maintainer's reinstall; every portal feature
  that needs a new mount must degrade to a visible "unavailable" state in the gap between the two.

## Historical Context (from prior changes)

- `context/archive/2026-11-13-owner-login-link/` — separate `portal.db` track accepted (deviation 5.12); follow-ups
  #1 (read-only engine open, mount decision), #2 (tolerance policy), #6 (handle per process) re-triggered to S-02;
  DESIGN-GAP comment format and the `[human]` copy-acceptance row.
- `context/archive/2026-11-13-portal-readiness-classify/` and `…-portal-login-readiness/` — `busy` vs `unavailable`
  classification (OB-52), `portalLog` F3; owner decision PR #68: readiness and alarms unchanged.

## Related Research

- `context/archive/2026-11-13-owner-login-link/research.md` (portal DB track, mount of `portal-state`).

## Open Questions

- Should the run record also write a `started` row (so "engine is running" comes from data, not from BUSY)? Adds a
  second wrapper call per run; recommendation: optional, plan decides (PRD silent).
- Retention of `runs` rows (PRD silent): recommend newest ~100 per mode, pruned in `record`.
- Whether backup runs are shown (FR-002 names daily, Friday, check only): recommend recording all four modes and
  showing the three FR-002 kinds; backup line optional.
- Owner acceptance of the gap copy (S-01 route: a `[human]` plan row, then a decision commit).
- Production bind semantics were verified on Docker Desktop's Linux VM, not on the server; the maintainer's § 16
  enablement after the reinstall is the first live proof.
