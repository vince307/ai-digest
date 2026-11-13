---
date: 2026-11-13T20:06:32+0100
researcher: Claude (autonomous run 2026-11-13-obsfix3-s02, research step)
git_commit: c1b24b21897c61da7a4db7154bd6c16f9a6a4f35
branch: feat/portal-readiness-classify
repository: ai-digest
topic: "Side-effect-free portal readiness probe and the image/external classification of every readiness answer (OB-63, OB-64, OB-66)"
tags: [research, portal, readiness, portal-db, prod-verify, ad-ops-root, wrapper]
status: complete
last_updated: 2026-11-13
last_updated_by: Claude (autonomous run 2026-11-13-obsfix3-s02)
---

# Research: side-effect-free readiness probe and "who fixes it" classification

**Date**: 2026-11-13T20:06:32+0100
**Researcher**: Claude (autonomous run, research step)
**Git Commit**: `c1b24b2` (tree identical to `673076f`, the audited commit, plus two docs commits)
**Branch**: `feat/portal-readiness-classify`
**Repository**: ai-digest

## Research Question

Derived from `change.md` (claims #2, #3, #5, #6, #8, #11, #12, #13 and § Autonomous decisions) and the step prompt:

1. How can readiness prove `portal.db` openable + writable + at the expected version **without running migrations or
   creating anything**, and what does it report when `portal.db` does not exist yet (who creates it)?
2. The exact class (image fault = `prod-verify` exit 1, rollback; external = exit 3, no rollback) of every `db=` word:
   `SQLITE_*`, filesystem `E*`, `ERR_DLOPEN_FAILED`, `MIGRATION_*`, `DB_TOO_NEW`, `version_mismatch`, `other`, unknown.
3. How `scripts/prod-verify.sh` and both `portal_ready` parsers treat an image older than `673076f` that answers 401
   (OB-66), and whether that image can be detected.
4. One test that feeds identical readiness bodies to both parsers.
5. Phase shape for the plan.

## Summary

- **No-migrate probe (recommended design, proven in throw-away SQLite files with better-sqlite3 13.0.3 on Node 22):**
  stat the file first; if it exists, open it with `{ fileMustExist: true }` (never creates it), read `user_version`,
  then inside `BEGIN IMMEDIATE … ROLLBACK` apply the pending migrations of the shipped track (nested
  `db.transaction` becomes a savepoint) and write `PRAGMA user_version = <same>`; the rollback restores everything.
  Observed: `user_version` 2 inside the transaction, 1 after `ROLLBACK`, the new table gone, the main file's mtime and
  size unchanged, no `-wal`/`-shm` left after close. This proves openable + writable + "the pending migrations apply to
  this data", without persisting anything. If the file does not exist, run the whole track against `:memory:` (proves
  the SQL) and check that the nearest existing ancestor directory is writable with `fs.accessSync(W_OK|X_OK)`
  (no `mkdir`). Report `db=ok version=0/<n>` for a not-yet-created file; the app's first `openPortalDb`
  (`login.ts` `open`, reached from `requestLoginLink`, `confirmLoginLink`, `hasSession`, `endSession`) creates it.
- **The current writability proof is weaker than the archive assumed:** `BEGIN IMMEDIATE; ROLLBACK` succeeds on a
  `0444` file and even on a `{ readonly: true }` handle (observed). Only a real write statement raises
  `SQLITE_READONLY` / `SQLITE_READONLY_DIRECTORY`. The new probe must write (rolled back).
- **Classification table** (§ "Classification table"): external (exit 3) = config names, `db=not_configured`,
  `db=busy`, an explicit `SQLITE_*` allowlist (`CANTOPEN*`, `READONLY*`, `FULL`, `IOERR*`, `CORRUPT*`, `NOTADB`,
  `PERM`) and an explicit filesystem allowlist (`EACCES`, `EPERM`, `EROFS`, `ENOSPC`, `EDQUOT`, `EIO`, `ENOENT`,
  `ENOTDIR`). Image (exit 1) = `MIGRATION_FAILED` (new), `MIGRATION_GAP|NAME`, `MIGRATIONS_MISSING`, `DB_TOO_NEW`,
  bare `SQLITE_ERROR`, any other `SQLITE_*`, `ERR_*` (incl. `ERR_DLOPEN_FAILED`), `other`, `version_mismatch`, anything
  unknown. `migrate` should wrap only SQL-semantic failures (`SQLITE_ERROR`, `SQLITE_CONSTRAINT*`, `SQLITE_MISMATCH`)
  as `MIGRATION_FAILED`, never `FULL`/`READONLY`/`IOERR`/`BUSY` (a full disk mid-migration stays external).
- **OB-66:** detect the old image from two independent signals. (a) Server side: both fetch scripts print the HTTP
  status first (`http=<3 digits>`); no `ready=` line plus `http=401|404` → `ready=unsupported problems=none`
  (old image: `src/proxy.ts` at `72a0e4b` returns an empty 401 for `/api/health/ready`). (b) `prod-verify.sh` (runs on
  the Mac, in a git checkout) asks git whether `<want>` ships `src/app/api/health/ready/route.ts` (added in `c195dd8`;
  absent at `72a0e4b`, present at `673076f`). Route absent → `portal_ready=unknown|unsupported` is a notice, exit
  unchanged; route present → exit 1 as today. (b) also fixes the case "new prod-verify, old `ad-ops-root`" (no
  `http=` line, `unknown`). Git must be injectable (`PROD_VERIFY_GIT`, like `PROD_DEPLOY_GH`): the CI tree is a
  one-commit `git archive` re-init, without history.
- **Shared-fixture test:** one fixtures module (e.g. `deploy/readiness-fixtures.ts`) of `{ body, http?, ready,
  problems }` rows, looped in both `deploy/ops/ad-ops.test.ts` (`STUB_READY_BODY`) and
  `deploy/systemd/ai-digest-run.test.ts` (`STUB_READY_BODY`), asserting the same `ready`/`problems` (the wrapper's
  extra `smtp=` token only on rows that carry `smtp=`).
- **Phases: 2, both `tdd`.** P1 probe + vocabulary in `src/core` (affects the readiness route's answer → `Full e2e in
  phase gate: yes`); P2 parsers + `prod-verify` + runbook/shared fixtures (no rendered UI, no route → `no`).

## Detailed Findings

### 1. What the probe does today (OB-63 confirmed)

- `src/core/portal/readiness.ts` `checkDb`: `(deps.openPortalDb ?? openPortalDb)(env)` → `user_version` vs
  `migrationCount(portalMigrationsDir)` → `BEGIN IMMEDIATE` / `ROLLBACK` → `db=ok version=v/t`; errors → `dbWord`.
- `src/core/db/portal-auth.ts` `openPortalDb` → `openDatabase(path, portalMigrationsDir)`.
- `src/core/db/open.ts` `openDatabase`: `mkdirSync(dirname(path), {recursive: true})`, `new Database(path)` (creates),
  pragmas `journal_mode = WAL`, `busy_timeout = 5000`, `foreign_keys = ON`, then `migrate`. `migrate` runs each pending
  file as `db.exec(sql)` + `PRAGMA user_version` inside `db.transaction` (commits), with no wrapping of `exec` errors;
  `coded` errors exist only for `MIGRATION_NAME`, `MIGRATION_GAP`, `DB_TOO_NEW`, `MIGRATIONS_MISSING`.
- So `version_mismatch` is unreachable after a successful open (claim #5 holds), and a bad migration SQL surfaces as the
  raw `SqliteError` code — observed `SQLITE_ERROR` for `CREATE TABL oops(x)` and for
  `ALTER TABLE t ADD COLUMN c TEXT NOT NULL` (claim #3 now proven for these two statements).
- Callers of `openPortalDb` (search over `src/`, non-test files): `readiness.ts` `checkDb` and `login.ts` `open` only.
  `login.ts` `open` is used by `requestLoginLink`, `confirmLoginLink`, `hasSession` (called by `src/proxy.ts` when a
  session cookie is present) and `endSession`. `src/instrumentation.ts` `register` → `startup.ts` `logStartup` reads
  config only, never opens the DB. **Therefore the creator of `portal.db` is the first login-path request**; today the
  readiness probe creates it too (archived plan risk F7 already said so).

### 2. Experiments (temp dir under `$TMPDIR`, throw-away files; scripts in the session scratchpad, not committed)

better-sqlite3 13.0.3 (`node_modules/better-sqlite3/package.json`), Node v22.22.3, macOS, non-root user.

| Case | Observed |
|---|---|
| `new Database(missing, {readonly:true})` | `SqliteError SQLITE_CANTOPEN`; directory still empty (nothing created) |
| `new Database(missing, {fileMustExist:true})` | `SqliteError SQLITE_CANTOPEN`; nothing created |
| any open (rw or readonly) when the **directory** is missing | `TypeError`, **no `code`** ("Cannot open database because the directory does not exist") → today's `dbWord` gives `other` (= image). The probe must stat the directory before opening. |
| `BEGIN IMMEDIATE` → `db.transaction(ALTER…, CREATE…, user_version=2)()` → `ROLLBACK` | inside: `user_version` 2; after: 1, column and table gone (nested transaction = savepoint) |
| same probe on a healthy WAL file | main file mtime and size unchanged; after close only the `.db` file remains |
| bad SQL / NOT NULL add column inside the nested transaction | `SQLITE_ERROR`; outer `ROLLBACK` still succeeds |
| `0444` file: open rw, `BEGIN IMMEDIATE; ROLLBACK` | **succeeds** (`d.readonly` reports `false`) |
| `{readonly:true}` handle: `BEGIN IMMEDIATE; ROLLBACK` | **succeeds** |
| `0444` file (WAL or rollback journal), `PRAGMA user_version = 1` or `INSERT` inside the transaction | `SQLITE_READONLY` |
| WAL file in a `0555` directory: open, read or write | `SQLITE_READONLY_DIRECTORY` |
| `fs.accessSync(dir0555, W_OK|X_OK)`; `mkdirSync` under it | `Error EACCES` (both) |
| `fs.statSync(missing file)` | `Error ENOENT` |
| `max_page_count` reached inside the transaction | `SQLITE_FULL` |
| second writer holds `BEGIN IMMEDIATE`, `busy_timeout = 100` | `SQLITE_BUSY` |
| file of non-SQLite bytes | `SQLITE_NOTADB` |
| `process.dlopen` of a missing `.node` | `Error ERR_DLOPEN_FAILED` |
| full track against `:memory:` | migrates, `user_version` = target, no file |

Not observed (inference): `EROFS` from `accessSync` on a read-only container root (`--read-only` in
`scripts/image-smoke.sh` `portal_flags` and the server unit) — Linux `access(2)` documents `EROFS` for `W_OK` on a
read-only file system; the plan's test should inject it rather than rely on the host.

### 3. Recommended probe (answers question 1)

`checkDb` stops calling `openPortalDb`/`openDatabase`. A new store function beside them in `src/core/db/` (e.g.
`portal-auth.ts` `probePortalDb(env)` or `open.ts` `probeDatabase(path, migrationsDir)`; the AGENTS.md rule "all SQLite
access goes through `src/core/db/`" puts it there, not in `readiness.ts`):

1. `AI_DIGEST_ROOT` blank → `db=not_configured` (unchanged).
2. Validate the track (`listMigrations` + the name/gap checks of `migrate`, factored out) → `MIGRATION_NAME|GAP`,
   `MIGRATIONS_MISSING` (image).
3. `statSync(path)`: `ENOENT` → **absent branch**: run the whole track in `:memory:` (SQL proof; failure →
   `MIGRATION_FAILED`), then `accessSync(nearest existing ancestor of dirname(path), W_OK|X_OK)` (the same directory
   `openDatabase`'s `mkdirSync` would write into; error code → `db=<E*>`). Success → `ready`-contributing
   `db=ok version=0/<n>`. Any other `statSync` error → `db=<E*>`.
4. File exists → `new Database(path, { fileMustExist: true })`, `busy_timeout` (connection-only pragma; no
   `journal_mode` write, the file's mode is already persistent), read `user_version`; `> n` → `DB_TOO_NEW`.
5. `BEGIN IMMEDIATE`; apply files `user_version+1 … n` through the same per-file code `migrate` uses (nested
   savepoints, wrapped SQL errors → `MIGRATION_FAILED`); `PRAGMA user_version = <current after step>` (the write that
   proves writability, also when nothing is pending); `ROLLBACK` in `finally`; `close` in `finally`.
6. `db=ok version=<file>/<n>`: `<file> < <n>` means "pending, proven applicable"; the app's next open applies it.
   `version_mismatch` loses its only producer and is retired (keep it in the image default of `prod-verify`).

Format constraint: keep `db=ok version=<a>/<b>` with **no extra token** — `scripts/image-smoke.sh` asserts
`db=[a-z_A-Z]+( version=[0-9/]+)? smtp=skipped$`, and in the smoke the state dir is a fresh mount, so the absent branch
is exactly what the smoke will see (`db=ok version=0/1`, still `ready=no` there because config is invalid). The E2E spec
`tests/e2e/portal-readiness.anon.spec.ts` pins `db=ok version=1/1`; it runs in project `anon`, which depends on `setup`
(`playwright.config.ts`), so the login has already created the file and the assertion keeps holding.

Lock cost: `BEGIN IMMEDIATE` plus at most the pending DDL; a concurrent login waits within its `busy_timeout` 5000. The
probe's own `busy_timeout` must stay well under the `ad-ops-root` fetch timeout (10 s) — keep 5000 or lower.

Rejected alternatives: read-only open + version compare only (no writability proof; `{readonly:true}` + `BEGIN
IMMEDIATE` proves nothing, observed); keep `openDatabase` (side effects, OB-63); a probe row in `portal.db` (needs a
migration, and is a write that persists).

### 4. Error-code wrapping in `migrate` (answers part of question 2)

`open.ts` `migrate` wraps the `db.exec(sql)` failure of a migration file as `coded("migration <file> failed",
"MIGRATION_FAILED", cause)` **only when** the cause's code is `SQLITE_ERROR`, starts with `SQLITE_CONSTRAINT`, or is
`SQLITE_MISMATCH`; every other code (`SQLITE_FULL`, `SQLITE_READONLY*`, `SQLITE_IOERR*`, `SQLITE_BUSY*`, …) is rethrown
unchanged so the class stays external. `MIGRATION_FAILED` must not start with `SQLITE_` (claim #4). `migrate` is shared
with the engine (`openDatabase` default track; `run-*.ts` callers): the engine's fatal line prints
`<Error name>: <message> | <code>` (AGENTS.md `transcripts`), so a bad engine migration would print
`MIGRATION_FAILED` instead of `SQLITE_ERROR` (no test in `src/`, `deploy/`, `scripts/` pins `SQLITE_ERROR`). Log
side: `log.ts` `describeDbError` already prints `Error MIGRATION_FAILED` (CODE regex accepts it); no `log.ts` change.

### 5. Classification table (answers question 2)

Frame: owner decision PR #68 (portal-login-readiness row 4.12, portal-walking-skeleton row 6.9): exit 1 = the image can
cause or fix it → shared engine+portal rollback (accepted); exit 3 = external → no rollback. PRD: `prd-v2.md`
§ Constraints & Compatibility / Kompatybilność danych ("Zmiany bazy tylko do przodu: nie psują … starszej wersji przy
wycofaniu wdrożenia") is the only PRD sentence on rollback; the PRD is silent on readiness classes, so the table below
is a recommendation from the owner decision.

| `db=` word (readiness body) | Producer | Class | Why |
|---|---|---|---|
| `ok version=a/b` | probe | ok | — |
| `not_configured` | blank `AI_DIGEST_ROOT` | external (3) | `portal.env` |
| `busy` | `SQLITE_BUSY*`/`SQLITE_LOCKED*` | external (3) | transient lock; a rollback does not help |
| `SQLITE_CANTOPEN*`, `SQLITE_READONLY*` (incl. `_DIRECTORY`), `SQLITE_FULL`, `SQLITE_IOERR*`, `SQLITE_CORRUPT*`, `SQLITE_NOTADB`, `SQLITE_PERM` | open / rolled-back write | external (3) | state dir ownership, disk, damaged file (all observed except `IOERR`/`CORRUPT`/`PERM`) |
| `SQLITE_ERROR` (bare) | the probe's own SQL; a migration error not wrapped | **image (1)** — changes today's exit 3 | the probe runs only shipped SQL; OB-63 |
| any other `SQLITE_*` (`MISUSE`, `INTERNAL`, `SCHEMA`, `CONSTRAINT*` outside migrate, `NOMEM`, …) | — | image (1) | default; unknown → rollback (today's rule) |
| `EACCES`, `EPERM`, `EROFS`, `ENOSPC`, `EDQUOT`, `EIO`, `ENOENT`, `ENOTDIR` | `statSync`/`accessSync` | external (3) | state dir, mount, disk (OB-64); `ENOENT` = a missing root/mount |
| other `E*` (`EMFILE`, `ENFILE`, `ELOOP`, …) | — | image (1) | default (fd exhaustion is more likely the image) |
| `MIGRATION_FAILED` (new), `MIGRATION_GAP`, `MIGRATION_NAME`, `MIGRATIONS_MISSING` | track / migrate | image (1) | shipped files |
| `DB_TOO_NEW` | `user_version > n` | image (1) | unchanged; after a rollback the rollback's own verify fails — accepted shared rollback (owner-login-link #2 stays open) |
| `ERR_DLOPEN_FAILED` and any `ERR_*` | native binding, Node | image (1) | change.md decision "native-binding failure stays exit 1"; pass the code through (`dbWord`) instead of `other` for diagnosis |
| `other` | code-less error | image (1) | unchanged |
| `version_mismatch` | none after this slice | image (1) | retired; default keeps old images' answers sane |
| `portal_ready=unknown` | exec failed, timeout, no `ready=` | image (1) **if `<want>` ships the route**, else notice | OB-66 |
| `portal_ready=unsupported` (new) | `http=401|404`, no `ready=` | same as `unknown`: notice when `<want>` lacks the route, else image (1) | OB-66 |

`dbWord` change: pass through codes matching `^E[A-Z]{2,15}$` and `^ERR_[A-Z_]{1,28}$` in addition to `SQLITE_*` and
`DB_CODES` (+ `MIGRATION_FAILED`); everything else stays `other`. Both parsers keep `db=<item>` only when
`^[A-Za-z_]{1,32}$` (`ad-ops-root` `portal_ready`, wrapper `portal_ready`): all words above fit (longest listed,
`SQLITE_READONLY_DIRECTORY`, is 25), but a code with a digit or over 32 characters is dropped → `problems=unknown` →
image (fail toward rollback). `prod-verify.sh` replaces the `db=SQLITE_*` regex with the two explicit allowlists; a
deliberate test row must pin `db=SQLITE_ERROR` → 1 (the existing test pins `db=SQLITE_CANTOPEN`/`SQLITE_FULL` → 3,
which stays).

### 6. OB-66: the readiness-unaware image (answers question 3)

- At `72a0e4b`, `src/proxy.ts` `OPEN_PATHS` lacks `/api/health/ready` and the `/api/*` branch returns
  `new NextResponse(null, { status: 401 })` (change.md claim #11). From `673076f` on, `OPEN_PATHS` contains it, so a
  current image never answers 401 there. The response alone can therefore identify the old image (401 + no `ready=`),
  but only if the fetch script keeps the status — today both scripts do `r.text()` and drop it.
- Fetch script change (both parsers, fixed argv kept): `.then(r=>r.text().then(t=>process.stdout.write("http="+r.status+"\n"+t)))`.
  Parser: an `http=<3 digits>` line is read; no `ready=` line and `http` in {401, 404} → `ready=unsupported`,
  `problems=none`; otherwise as today. The body cannot forge anything worse than today (the image owns the body).
- The image cannot be detected by label: `Dockerfile` has only `LABEL org.opencontainers.image.source`; `ad-ops-root`
  knows the tag sha but has no git. `prod-verify.sh` runs on the Mac in the repo (`deploy/README.md` table of scripts:
  "po stronie Maca"), so it can ask `git cat-file -e "<want>^{commit}"` then `git cat-file -e "<want>:src/app/api/health/ready/route.ts"`
  (observed: absent at `72a0e4b`, present at `673076f`; the route was added in `c195dd8`).
  Recommended rule for `portal_ready ∈ {unknown, unsupported}`: commit known and route absent → stderr notice
  `prod-verify: readiness not available in <want> (image predates the readiness route)`, exit unchanged; route present →
  exit 1 (unchanged meaning for new images); commit unknown locally → exit 1 with a "cannot tell" notice (conservative;
  in practice ship and rollback shas are ancestors of the run's `main`).
- Test hook: the CI gate untars a `git archive` into `/work` and makes a one-commit repo (`scripts/ci-local.sh`
  `start_runner`), so tests cannot use real history: add `PROD_VERIFY_GIT` (stub replacing `git`), mirroring
  `PROD_DEPLOY_GH` in `scripts/prod-deploy.sh`.
- Friday check (`ai-digest-run.sh` `portal_line` alarms unless `ready=yes`): recommend that `ready=unsupported` does
  not alarm (line still shows it), matching the verify notice; rejected: a weekly alarm while an old image runs. Would
  change: the owner wanting a weekly nag after a rollback.
- Compatibility matrix (claims both directions, change.md hard constraint): new `ad-ops-root` + old image →
  `unsupported`; new `ad-ops-root` + new image → unchanged body, `http=` ignored; old `ad-ops-root` (until the
  maintainer reinstalls `deploy/`) + any image → `unknown` as today, and the new `prod-verify` resolves it through git;
  new image + old parsers → the new words (`MIGRATION_FAILED`, `EACCES`, `ERR_DLOPEN_FAILED`) already pass the old
  `^[A-Za-z_]{1,32}$` filter. `prod-verify.sh` is local, so it is new as soon as the slice merges.

### 7. Shared fixture test (answers question 4)

Both harnesses stub `docker exec` and print `STUB_READY_BODY` (`ad-ops.test.ts`: `printf '%s\n'`; wrapper test bodies
are written with literal `\\n` — the wrapper stub expands escapes). A fixtures module (in `deploy/`, picked up by the
Vitest glob `deploy/**`) holds rows `{ name, body: string[] (lines), ready, problems }`; each test encodes the lines for
its stub and asserts `portal_ready=`/`portal_problems=` (ad-ops) and `ready= problems=` in the `run: mode=check` line
(wrapper). Rows: ready yes; config names; each db word of § 5; a planted value; empty body; `http=401` no body →
`unsupported`; `http=502` html → `unknown`; exec failure → `unknown`. Wrapper-only `smtp=` rows stay in the wrapper test.
The fetch JS itself is not executed by either stub (the archived plan's tests also only check its argv); an optional
test can run the extracted JS with `node -e` against a local server after substituting the URL (port 3000 is protected
and must not be bound).

### 8. Root in the CI runner

`scripts/ci-local.sh` runs the gate in `node:<v>-bookworm` as its default user (root). Permission-based cases (`0444`,
`0555`) do not fail as root; the repo already guards such cases with `process.getuid?.() !== 0`
(`deploy/ops/ad-ops.test.ts`, `deploy/ops/ad-deploy.test.ts`). P1 tests should cover `READONLY`/`EACCES` both by a
guarded real-permission case and by an injected error (deps) so CI still proves the mapping.

## Code References (symbols)

- `src/core/portal/readiness.ts` — `checkDb`, `dbWord`, `DB_CODES`, `CODE`, `checkReadiness`, `ReadinessDeps`
- `src/core/db/open.ts` — `openDatabase`, `migrate`, `migrationCount`, `listMigrations`, `coded`
- `src/core/db/portal-auth.ts` — `openPortalDb`, `portalDbPath`, `portalMigrationsDir`
- `src/core/portal/login.ts` — `open`, `requestLoginLink`, `confirmLoginLink`, `hasSession`, `endSession`
- `src/core/portal/log.ts` — `describeDbError`, `portalLog` (no change needed)
- `src/app/api/health/ready/route.ts` — `GET` (200/503, body = `lines`)
- `src/proxy.ts` — `OPEN_PATHS` (and at `72a0e4b`: no readiness path, 401 for `/api/*`)
- `deploy/ops/ad-ops-root` — `portal_state`, `portal_ready`
- `deploy/systemd/ai-digest-run.sh` — `portal_line`, `portal_ready`, `mode_check`
- `scripts/prod-verify.sh` — readiness block (`image_fault`, token loop); `scripts/prod-deploy.sh` `PROD_DEPLOY_GH` pattern
- `scripts/image-smoke.sh` — readiness regex; `tests/e2e/portal-readiness.anon.spec.ts`; `scripts/portal-local.sh` smoke (`ready=no` 503)
- Tests: `src/core/portal/readiness.test.ts`, `scripts/prod-verify.test.ts` (case "portal_ready=unknown … is the image's fault: exit 1"), `deploy/ops/ad-ops.test.ts` (`describe("readiness")`), `deploy/systemd/ai-digest-run.test.ts` (check/readiness cases)

## Architecture Insights

- The app path (`login.ts` `open` → `openDatabase`) keeps migrating and creating on first use; only the probe changes.
  This keeps one migrator (`migrate`) and makes the probe a dry run of the same code, so "probe ok" means "the app's
  next open will succeed" for the cases tested.
- Two readiness parsers stay (separate install units, no shared shell library); the seam is held by a shared fixture
  test, not by code sharing (portal-login-readiness follow-up "Two readiness parsers kept in step by hand").
- Classification lives in exactly one place (`prod-verify.sh`); the server side only reports fixed words.

## Historical Context (from prior changes)

- `context/archive/2026-11-13-portal-login-readiness/plan.md` — readiness contract (`db=ok version=<n>/<n>` or a code
  word), D5 exit 1/3 split, risk F6 (`unknown` → 1 accepted for new images: still true), risk F7 (probe creates and
  migrates `portal.db`; "not strictly read-only" — this slice removes it). The archive's belief that `BEGIN IMMEDIATE`
  proves writability is **contradicted** by § 2 (passes on `0444` and read-only handles).
- `context/archive/2026-11-13-portal-login-readiness/follow-ups/review-fixes.md` — "impl-review F2" (= OB-66, closed by
  this slice) and "Two readiness parsers kept in step by hand" (its test half closed by § 7).
- Audit report (PR #67, branch `docs/observability-audit-2026-11-13-obsfix2`) OB-63, OB-64, OB-66; its OB-64 text
  ("errors without a code") is partly contradicted: fs errors carry codes (change.md claim #7), and the real code-less
  case found here is better-sqlite3's missing-directory `TypeError` (§ 2), avoided by stat-before-open.

## Related Research

- `context/archive/2026-11-13-portal-login-readiness/research.md` (readiness route design).

## Proposed phases (for `/10x-plan`)

1. **P1 — side-effect-free probe and the `db=` vocabulary** · Driver `tdd` · `src/core/db/open.ts` (`migrate` wraps
   SQL failures as `MIGRATION_FAILED`, factor the per-file step and the track check), new probe function in
   `src/core/db/`, `readiness.ts` `checkDb`/`dbWord`. Red first in `readiness.test.ts` / `db.test.ts` with real temp
   files: absent file → `db=ok version=0/1` and nothing created; pending 0002 → `db=ok version=1/2`, file unchanged
   (mtime, `user_version`); bad 0002 → `MIGRATION_FAILED`, `user_version` unchanged; `0444` → `SQLITE_READONLY`
   (root-guarded + injected); missing dir with writable ancestor → ok, nothing created; `EACCES`/`EROFS` injected;
   `ERR_DLOPEN_FAILED` passes through. Changes the readiness route's answer → **`Full e2e in phase gate: yes`**
   (the readiness spec must stay green).
2. **P2 — parsers, OB-66 and the classification** · Driver `tdd` · `deploy/ops/ad-ops-root` `portal_ready`,
   `deploy/systemd/ai-digest-run.sh` `portal_ready`/`portal_line`, shared fixtures module, `scripts/prod-verify.sh`
   (allowlists, `SQLITE_ERROR` → 1, git route check via `PROD_VERIFY_GIT`), `deploy/README.md` exit/word text, the
   `[human]` reinstall row. Gates: Vitest, shellcheck, the installer container test. No rendered UI, no route →
   **`Full e2e in phase gate: no`**.

A third phase is not needed; split P2 only if the plan finds the runbook text large.

## Open Questions

- Commit unknown to the local repo in `prod-verify` (ship/rollback sha not fetched): recommended exit 1 + notice; the
  plan may instead `git fetch` — but `prod-verify` has no network step besides `ssh` today. Plan decision.
- `ready=unsupported` in the Friday check: recommended no alarm (see § 6); owner may prefer a weekly nag.
- `EROFS` on the real read-only container root is inferred, not observed (see § 2); covered by injection in tests and by
  the image smoke only indirectly (its state dir is a writable mount).
- `SQLITE_NOMEM` and other rare `SQLITE_*` default to image; revisit if seen in production.
- Engine impact of `MIGRATION_FAILED` in the shared `migrate`: a search for `SQLITE_ERROR` over `src/`, `deploy/` and
  `scripts/` finds no pinned occurrence, so no existing test asserts the raw code; the engine's fatal line will name
  `MIGRATION_FAILED` for a bad engine migration (plan: one engine-track test case).
