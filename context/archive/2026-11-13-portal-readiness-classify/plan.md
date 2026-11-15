# Side-effect-free portal readiness probe and the right "who fixes it" class for every readiness answer (audit OB-63, OB-64, OB-66) — Implementation Plan

## Overview

Fix slice for the three HIGH findings of the observability audit `2026-11-13_1802-portal-login-readiness` (PR #67,
unmerged) under the owner decisions of PR #68 (exit 1 = the image can cause or fix it → shared engine + portal rollback,
accepted; exit 3 = external → no rollback; readiness stays weekly). Today the readiness probe creates and migrates
`portal.db` (OB-63), a broken migration reads `db=SQLITE_ERROR` and `prod-verify` calls it external (OB-63), a
filesystem fault of the state dir reads `db=other` and rolls back (OB-64), and an image older than the readiness route
answers 401 → `portal_ready=unknown` → a rollback below `673076f` "fails" (OB-66). This plan makes the probe a rolled-back
dry run that never creates or persists anything, gives every fault a fixed word in one vocabulary, teaches both shell
parsers an `unsupported` word read from the HTTP status, and moves the classification in `prod-verify.sh` to two explicit
allowlists plus a git check of whether the wanted sha ships the readiness route. No migration, no UI, no new route.

## Current State Analysis

From `research.md` (tree identical to the audited `673076f`) and a re-read of the code:

- `src/core/portal/readiness.ts` `checkDb` → `portal-auth.ts` `openPortalDb` → `open.ts` `openDatabase`: `mkdirSync`,
  `new Database(path)` (creates), WAL pragma, `migrate` (commits). Then `user_version` vs `migrationCount` (dead branch
  `version_mismatch`), then `BEGIN IMMEDIATE; ROLLBACK` — which research proved passes on a `0444` file and on a
  `{readonly:true}` handle, so it proves no writability at all.
- `dbWord` keeps `SQLITE_*` and `DB_CODES` (`DB_TOO_NEW`, `MIGRATION_GAP`, `MIGRATION_NAME`, `MIGRATIONS_MISSING`);
  every other code (`EACCES`, `ERR_DLOPEN_FAILED`, …) and better-sqlite3's code-less missing-directory `TypeError` → `other`.
- `open.ts` `migrate` runs `db.exec(sql)` inside `db.transaction` without wrapping: a bad file surfaces as raw
  `SQLITE_ERROR` (observed for `CREATE TABL oops(x)` and a `NOT NULL` add-column).
- `scripts/prod-verify.sh` readiness block: `portal_ready=unknown` → `image_fault=1`; token loop treats config names,
  `db=not_configured`, `db=busy` and `db=SQLITE_[A-Z_]+` as external, everything else as image.
- `deploy/ops/ad-ops-root` `portal_ready` (no SMTP, 15 s/10 s) and `deploy/systemd/ai-digest-run.sh` `portal_ready`
  (`?smtp=1`, 50 s/45 s, also `smtp=`) are two copies of one parser kept in step by hand; both fetch scripts do
  `r.text()` and drop the HTTP status. `portal_line` alarms unless `ready=yes`.
- At `72a0e4b` `src/proxy.ts` `OPEN_PATHS` lacked `/api/health/ready` and answered `/api/*` with an empty 401; the route
  `src/app/api/health/ready/route.ts` was added in `c195dd8` (present at `673076f`).
- Callers of `openPortalDb` outside tests: `readiness.ts` `checkDb` and `login.ts` `open` only. The app path keeps
  creating and migrating on first use.
- `scripts/image-smoke.sh` asserts `db=[a-z_A-Z]+( version=[0-9/]+)? smtp=skipped$` (no extra token after `version=`);
  `tests/e2e/portal-readiness.anon.spec.ts` pins `db=ok version=1/1` (project `anon` depends on `setup`, whose login
  creates the file first).
- CI (`scripts/ci-local.sh`) runs the gate as root in `node:<v>-bookworm` from a one-commit `git archive` tree.

## Desired End State

- Readiness never creates a directory or a file and never persists a write: an absent `portal.db` answers
  `db=ok version=0/<n>` after the whole track ran in `:memory:` and the nearest existing ancestor directory passed
  `accessSync(W_OK|X_OK)`; an existing file answers `db=ok version=<file>/<n>` after the pending migrations and a
  `PRAGMA user_version = <same>` write ran inside `BEGIN IMMEDIATE … ROLLBACK` (main file mtime, size and
  `user_version` unchanged, no `-wal`/`-shm` left behind by the probe).
- A bad shipped migration reads `db=MIGRATION_FAILED` (engine too: `| MIGRATION_FAILED` on its fatal line); a
  filesystem fault reads `db=<E*>` (`EACCES`, `EROFS`, …); a native-binding failure reads `db=ERR_DLOPEN_FAILED`; a
  read-only file reads `db=SQLITE_READONLY`.
- Both parsers print `ready=unsupported problems=none` / `portal_ready=unsupported portal_problems=none` when the route
  answers `http=401|404` with no `ready=` line; the Friday check shows it without an alarm.
- `prod-verify.sh` classifies with explicit allowlists (external: config names, `db=not_configured`, `db=busy`,
  `db=SQLITE_{CANTOPEN*,READONLY*,FULL,IOERR*,CORRUPT*,NOTADB,PERM}`, `db=E{ACCES,PERM,ROFS,NOSPC,DQUOT,IO,NOENT,NOTDIR}`;
  everything else image) and, for `portal_ready ∈ {unknown, unsupported}`, asks git whether `<want>` ships
  `src/app/api/health/ready/route.ts`: absent → notice, exit unchanged; present → exit 1; commit unknown locally (or
  git cannot answer) → exit 5 with a "cannot tell" notice — a new code outside 0/1/3, so the ship step reports BLOCKED
  and never rolls back on a local-checkout fault (plan-review F1).
- One fixtures module feeds the same bodies to both parser tests.
- Engine DB stays `user_version` 8 (`src/core/db/migrations` 0001–0008); portal track stays `0001_portal_auth.sql`.

### Key Discoveries:

- `research.md` § 2: nested `db.transaction` inside `BEGIN IMMEDIATE` becomes a savepoint; outer `ROLLBACK` restores
  `user_version` and drops DDL; only a real write raises `SQLITE_READONLY` / `SQLITE_READONLY_DIRECTORY`.
- `new Database(missing, {fileMustExist:true})` → `SQLITE_CANTOPEN`, nothing created; a missing directory → code-less
  `TypeError`, so the probe must `statSync` before it opens.
- `scripts/prod-deploy.sh` `PROD_DEPLOY_GH` (`read -r -a GH <<<"${PROD_DEPLOY_GH:-gh}"`) is the stub pattern for a new
  `PROD_VERIFY_GIT`.
- Both parsers keep `db=<item>` only when `^[A-Za-z_]{1,32}$`: every new word fits (`SQLITE_READONLY_DIRECTORY` = 25,
  `MIGRATION_FAILED`, `ERR_DLOPEN_FAILED`), so an old `ad-ops-root` passes them through unchanged.
- Last full ci-local logs (`7435a4b`, reused by `abd0aaa` and `673076f`): image `PASS: portal readiness answers 503
  ready=no with names only (config=invalid, db=ok)`, `PASS: portal opens portal.db in the image (user_version 1)`,
  `ALL PASSED`; ops-check `PASS: status works; …`, `PASS: systemd units installed and verified`, `PASS: ad-ops runs
  through the forced command: …`, `ALL PASSED`; gate `Test Files  65 passed (65)`.

## What We're NOT Doing

- OB-67 (`portal_restart` skips a `failed` portal), OB-68/OB-69 (`cmd_runs`), OB-74 beyond the single `unsupported`
  word, OB-75's timeout/SMTP half, F3 (`portalLog` dedup map, S-02), owner-login-link #6 (one handle per process, S-02),
  owner-login-link #2 (newer-database tolerance under the previous image), db-offsite-backup #4 (`cmd_status` body is not
  edited), portal-walking-skeleton #3/#6, portal-backup-watch #4.
- No change to the app path (`login.ts` `open` keeps `openPortalDb` → `openDatabase`, which creates and migrates).
- No change to `src/proxy.ts`, `src/app/**`, `src/core/portal/log.ts`, `deploy/caddy/`, the liveness route or
  `health_js`. `scripts/image-smoke.sh` changes only its readiness regex (plan-review F3: pin `db=ok version=0/1`).
- No migration (engine `user_version` 8, portal track 0001), no probe row, no new route, no daily alarm.
- No `git fetch` in `prod-verify.sh` (it stays network-free apart from `ssh ad-ops`).
- Server steps (reinstall, drills): `[human]` rows only.

## Implementation Approach

P1 changes only `src/core/db/` and `src/core/portal/readiness.ts`, test-first with real temp files plus injected errors
(CI runs as root, so permission cases are guarded with `process.getuid?.() !== 0` and duplicated by injection). It is
deployable alone: new words already pass the old parsers' filter and the old `prod-verify` default (image). P2 changes
the readers (both shell parsers, `prod-verify.sh`), adds the shared fixtures, then docs and the seam sweep. Every
reader tolerates both an old and a new counterpart (matrix in research § 6).

## Critical Implementation Details

- **Probe order is load-bearing.** Track validation first (`MIGRATION_NAME|GAP`, `MIGRATIONS_MISSING`), then
  `statSync(path)`, then open with `{ fileMustExist: true }` and `busy_timeout` ≤ 5000 (never `journal_mode`, never
  `foreign_keys` writes), `user_version` > n → `DB_TOO_NEW`, then `BEGIN IMMEDIATE`, pending files through the same
  per-file step `migrate` uses, `PRAGMA user_version = <after>`, `ROLLBACK` and `close` in `finally`. A `ROLLBACK`
  failure must not mask the original error.
- **`MIGRATION_FAILED` wraps only SQL-semantic causes** (`SQLITE_ERROR`, `SQLITE_CONSTRAINT*`, `SQLITE_MISMATCH`); every
  other `SQLITE_*` from a migration (`FULL`, `READONLY*`, `IOERR*`, `BUSY*`) is rethrown so its class stays external.
  The cause is kept (`{ cause }`); the code never starts with `SQLITE_`.
- **Readiness body format stays byte-compatible:** `db=ok version=<a>/<b>` with no extra token (image-smoke regex).
- **The live portal.db is in WAL mode** (`openDatabase` sets `journal_mode = WAL`, persisted in the header). The probe
  never sets `journal_mode`; a WAL file opened by the probe as the only connection gets transient `-wal`/`-shm` that
  SQLite removes on the last close (checkpoint of zero committed frames, no main-file write). The never-writes proof
  must therefore use a file created by `openDatabase` (WAL), not only a rollback-journal file (plan-review F2).
- **Fetch scripts print `http=<status>` as the first line** (`.then(r=>r.text().then(t=>process.stdout.write("http="+r.status+"\n"+t)))`);
  argv stays fixed, no caller input. `unsupported` requires both no `ready=` line and `http` ∈ {401, 404}.
- **Never values (test-plan risk #7):** only fixed words, integers and codes matching the existing patterns reach the
  body, `ad-ops` keys, the check line and `prod-verify` output; the git notice names only `<want>` (a sha the caller gave).

## Phase 1: Side-effect-free probe and the db= vocabulary

Driver: tdd
Driver why: no probe function, no `MIGRATION_FAILED` code and no `E*`/`ERR_*` pass-through exist; `probe.test.ts`, `db.test.ts` and `readiness.test.ts` cases can fail first against real temp files.
Full e2e in phase gate: yes

### Overview

Readiness stops calling `openPortalDb`; a dry-run probe in `src/core/db/` proves openable + writable + "the pending
migrations apply to this data" and leaves no trace; `migrate` names its own failure; `dbWord` passes filesystem and
Node codes through.

### Changes Required:

#### 1. Shared migration step and the failure code

**File**: `src/core/db/open.ts`, `src/core/db/db.test.ts`

**Intent**: Factor the track check (name + gap) and the per-file apply step out of `migrate` so the probe runs the same
code; wrap a SQL-semantic failure of a file as `MIGRATION_FAILED` with the cause kept. Engine behaviour otherwise
unchanged.

**Contract**: `migrate(db, dir)` signature and return value unchanged; error `code` `MIGRATION_FAILED`, `name` `Error`,
message `migration <file> failed`, `cause` = the `SqliteError`; non-semantic `SQLITE_*` rethrown unchanged. New exports
(internal to `src/core/db/`): the validated file list and the one-file apply step.

#### 2. Probe

**File**: `src/core/db/open.ts` (`probeDatabase`), `src/core/db/portal-auth.ts` (`probePortalDb`), `src/core/db/probe.test.ts` (new)

**Intent**: `probeDatabase(path, migrationsDir, deps?)` returns `{ version, target }` or throws a coded error, following
the order in Critical Implementation Details; absent file → whole track in `:memory:` (failure → `MIGRATION_FAILED`) +
`accessSync` of the nearest existing ancestor of `dirname(path)`. `probePortalDb(env, deps?)` resolves `portalDbPath`,
refuses during `next build` like `openPortalDb`, and calls it with `portalMigrationsDir`.

**Contract**: `probeDatabase(path: string, migrationsDir: string, deps?: { stat?, access?, open? }): { version: number; target: number }`;
injected `stat`/`access`/`open` exist only so tests can raise `EACCES`/`EROFS`/`ERR_DLOPEN_FAILED` as root.

#### 3. Readiness

**File**: `src/core/portal/readiness.ts`, `src/core/portal/readiness.test.ts`

**Intent**: `checkDb` calls `probePortalDb` (injectable as `deps.probePortalDb`, replacing `deps.openPortalDb` and
`deps.migrationCount`) and prints `db=ok version=<v>/<t>`; `version_mismatch` loses its producer and is removed from
`readiness.ts`. `dbWord` adds `MIGRATION_FAILED` to `DB_CODES` and passes through `^E[A-Z]{2,15}$` and `^ERR_[A-Z_]{1,28}$`.

**Contract**: readiness lines and their order unchanged; `ready` rule unchanged (`db=ok` with `version=0/<n>` or
`<n-k>/<n>` is ready).

#### 4. Image smoke pins the probe

**File**: `scripts/image-smoke.sh` (readiness regex only)

**Intent**: Today the regex accepts any `db=<word>` (`db=[a-z_A-Z]+( version=[0-9/]+)?`), so its PASS line "db=ok"
would also pass `db=EACCES` or `db=ERR_DLOPEN_FAILED`, and rows 1.9 / 2.10 would prove nothing about the probe in the
image. The client requests `/api/health/ready` before the bogus-cookie request that makes the proxy create
`portal.db`, so the new probe must answer `db=ok version=0/1`: pin `... db=ok version=0/1 smtp=skipped$`. The later
`user_version 1` check then proves the app path still creates the file. Keep the PASS label text unchanged (cited by
rows 1.9 and 2.10).

### Success Criteria:

#### Automated Verification:

- Red first: new cases fail before the change — `probe.test.ts` (absent file → `{0, n}` and the directory still has no `portal.db`, no `data/portal` created when the ancestor exists; existing file at 1 with a temp track 0001+0002 → `{1, 2}` and the file's mtime, size, `user_version` and table list unchanged, no `-wal`/`-shm` left after the probe on a closed rollback-journal file; the same assertions — mtime, size, sha256, `user_version`, `PRAGMA journal_mode` still `wal`, no `-wal`/`-shm` left — on a WAL file created by `openDatabase` and closed (the production shape), and on a WAL file while a second `openDatabase` handle stays open (the portal's own login handle: the probe must not checkpoint or close it); bad 0002 → `MIGRATION_FAILED`, `user_version` still 1; `user_version` 3 with a 2-file track → `DB_TOO_NEW`; non-SQLite bytes → `SQLITE_NOTADB`; second writer holding `BEGIN IMMEDIATE` with a short timeout → `SQLITE_BUSY`; `0444` file → `SQLITE_READONLY` (guarded `process.getuid?.() !== 0`) and injected `SQLITE_READONLY` from `open`; injected `EACCES`/`EROFS` from `access`, `EACCES` from `stat`, `ERR_DLOPEN_FAILED` from `open` → the same code), `db.test.ts` (engine track: a temp track with a bad file → `MIGRATION_FAILED` with `cause.code === "SQLITE_ERROR"`; an injected `SQLITE_FULL` from the step stays `SQLITE_FULL`), `readiness.test.ts` (`db=MIGRATION_FAILED`, `db=EACCES`, `db=ERR_DLOPEN_FAILED`, `db=ok version=0/1`, a code-less error still `other`, a lowercase/oversize code still `other`)
- Never-writes proof: `readiness.test.ts` runs the real `checkReadiness` against a temp `AI_DIGEST_ROOT` with no `data/` → `db=ok version=0/1` and the temp root's file listing is identical before and after; a second case with an existing `portal.db` compares sha256 of the file before and after
- Deliberate breaks, each red then restored: replace the rolled-back `PRAGMA user_version` write with `BEGIN IMMEDIATE; ROLLBACK` only (the guarded `0444` case and the injected-readonly case: meta-check — if only the injected case goes red, record that the root-run CI proves the mapping, not the write, and the local non-root run is the write proof); call `openDatabase` instead of the probe in `checkDb` (never-writes case red); drop `MIGRATION_FAILED` wrapping (bad-0002 cases red); wrap every `SQLITE_*` as `MIGRATION_FAILED` (`SQLITE_FULL` case red — meta-check: proves external faults keep their class, not only that the wrapper exists)
- Gate counts: Vitest = baseline 65 files + 1 (`probe.test.ts`), tests baseline 1511 + the new cases (number in handoff §3); `grep -rn "version_mismatch" src/` finds nothing
- Local gate green including `pnpm exec playwright test` (contract § Verification, `Full e2e in phase gate: yes`): baseline 7 passed, `portal-readiness.anon.spec.ts` still `db=ok version=1/1`; `scripts/portal-local.sh smoke 3100` prints `PASS: /api/health/ready answers`; ports 3100, 3102, 3103 free after
- Image smoke on the probe (sandbox disabled, Docker): `docker build --platform linux/amd64 -t ai-digest:local . && scripts/image-smoke.sh ai-digest:local` ends `ALL PASSED` with the pinned `db=ok version=0/1` regex; deliberate break: point `checkDb` back at `openPortalDb` and rebuild → the readiness line says `version=1/1` and the smoke fails (restore)

#### Manual Verification:

- [reviewer] `login.ts` `open` still uses `openPortalDb` (app path creates and migrates on first use); `src/app/`, `src/proxy.ts` and `log.ts` are not in the diff, and `scripts/image-smoke.sh` changes only its readiness regex; no file added under `src/core/db/migrations/` or `src/core/db/portal-migrations/`
- [reviewer] The probe's only write is `PRAGMA user_version` inside `BEGIN IMMEDIATE … ROLLBACK`; `ROLLBACK` and `close` run in `finally`; `busy_timeout` ≤ 5000 (under the `ad-ops-root` 10 s fetch timeout)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> image` has `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)`, `PASS: portal opens portal.db in the image (user_version 1)` and `ALL PASSED` (all seen in `scripts/ci-local.sh --log 7435a4b1039c240f698d323ce2c022eb9ef18958 image`, the run `673076f` reused); the readiness line still ends `db=ok version=<a>/<b> smtp=skipped` with no extra token

---

## Phase 2: Parsers, OB-66 and the prod-verify classification; shared fixtures, runbook and seam sweep

Driver: tdd
Driver why: no `http=` line, no `unsupported` word, no git route check and no shared fixtures exist; `ad-ops.test.ts`, `ai-digest-run.test.ts` and `prod-verify.test.ts` cases can fail first.
Full e2e in phase gate: no

### Overview

Both parsers read the HTTP status and report `unsupported` for an image without the route; `prod-verify` classifies
with explicit allowlists and asks git whether `<want>` ships the route; one fixtures module holds the seam; runbook and
AGENTS.md follow.

### Changes Required:

#### 1. Shared fixtures

**File**: `deploy/readiness-fixtures.ts` (new, not a test file)

**Intent**: Rows `{ name, lines: string[], ready, problems }` used by both parser tests: `http=200` + ready yes; config
names; one row per `db=` word of the classification table (`SQLITE_CANTOPEN`, `SQLITE_READONLY_DIRECTORY`,
`SQLITE_ERROR`, `MIGRATION_FAILED`, `DB_TOO_NEW`, `EACCES`, `ERR_DLOPEN_FAILED`, `busy`, `not_configured`, `other`); a
planted value (lowercase/spaces/`=`) that must not survive; empty output; `http=401` no body → `unsupported`/`none`;
`http=404` no body → `unsupported`; `http=502` HTML → `unknown`; `http=200` without `ready=` → `unknown`; a body with
`ready=` but no `http=` line (old fetch script shape) → parsed as today.

**Contract**: exported `READINESS_FIXTURES`; `smtp=` rows stay wrapper-only in `ai-digest-run.test.ts`.

#### 2. Parsers

**File**: `deploy/ops/ad-ops-root` (`portal_ready`, header comment of `portal_state`), `deploy/systemd/ai-digest-run.sh`
(`portal_ready`, `portal_line`, header comment), `deploy/ops/ad-ops.test.ts`, `deploy/systemd/ai-digest-run.test.ts`

**Intent**: Fetch scripts print `http=<status>` first; parsers read `^http=[0-9]{3}$`; no `ready=` and `http` ∈ {401,
404} → `ready=unsupported problems=none`. `portal_line` returns 0 for `ready=unsupported` when active, healthy and on the
current image (shown, no alarm). Both tests loop over `READINESS_FIXTURES` and assert identical `ready`/`problems`.
Comments name the fixtures module as the seam instead of "kept in step by hand".

**Contract**: keys and line shapes unchanged; vocabulary `ready|portal_ready` ∈ {yes, no, unknown, unsupported};
`problems` filter regexes unchanged; timeouts unchanged.

#### 3. prod-verify

**File**: `scripts/prod-verify.sh`, `scripts/prod-verify.test.ts`, `scripts/prod-deploy.sh` (header only), `scripts/prod-deploy.test.ts`

**Intent**: Replace the `db=SQLITE_*` regex with the two explicit external allowlists (Desired End State); `SQLITE_ERROR`
and any other `SQLITE_*`/`E*`/`ERR_*`/`MIGRATION_*`/`DB_TOO_NEW`/`version_mismatch`/`other` → image. For
`portal_ready ∈ {unknown, unsupported}`: `git cat-file -e "<want>^{commit}"` then `git cat-file -e
"<want>:src/app/api/health/ready/route.ts"` (run in the script's repo root, through `PROD_VERIFY_GIT`); route absent →
stderr `prod-verify: readiness not available in <want> (image predates the readiness route)` and continue to `ok`;
route present → exit 1 as today; commit unknown (or git fails: not a repo, git missing) → stderr `prod-verify: cannot
tell whether <want> ships the readiness route (commit not in the local repo)` and exit 5. `scripts/prod-deploy.sh`
already passes the verify code through (`verify()`); its header gains the 5 line and `prod-deploy.test.ts` one
pass-through case (stub verify exiting 5 → `prod-deploy.sh wait` exits 5).

**Contract**: exit codes 0/1/2/3/4 unchanged in meaning; new 5 = "cannot classify: the local repo cannot say whether
`<want>` ships the readiness route; fetch and verify again" (no rollback: the ship step treats any code but 0/1/3 as
BLOCKED, never acting blind). Header comments of both scripts rewritten; `PROD_VERIFY_GIT` documented in the header
like `PROD_DEPLOY_GH`.

#### 4. Runbook, AGENTS.md, follow-ups

**File**: `deploy/README.md` (§ 13 verify line near "Weryfikację po wdrożeniu", § 16 "Gotowość logowania" bullets on
readers and the `prod-verify` classes, § 15/§ 16 reinstall list), `AGENTS.md` (`ssh ad-ops status` / `prod-verify`
sentence), `context/changes/portal-readiness-classify/follow-ups/review-fixes.md` (new)

**Intent**: § 16 states the probe never creates or migrates `portal.db` (first login does), the `unsupported` word and
that it does not alarm, the new external/image lists (`SQLITE_ERROR` and `MIGRATION_FAILED` now roll back, `EACCES`
etc. do not), the git rule for an old image and exit 5 (cannot tell: `git fetch`, verify again; no rollback) in § 13 and in the
AGENTS.md `prod-verify.sh`/`prod-deploy.sh` exit lists; the reinstall list names `ad-ops-root` and `ai-digest-run`. Follow-ups file
records what this slice closes (portal-login-readiness F2, the test half of "two parsers") and what stays open with
`Trigger:` lines (OB-67, OB-74 rest, F3, owner-login-link #2/#6, db-offsite-backup #4, the inferred `EROFS`).

#### 5. Seam sweep

**Intent**: Read `main...HEAD` once: duplicated helpers (a second copy of the track check or of the `E*` regex), stale
comments (`portal_state` "kept in step by hand", `mode_check`, `prod-verify` header, readiness.ts doc comments naming
`openPortalDb`/`version_mismatch`), stale runbook § 13/§ 16 and AGENTS.md text, and the vocabulary seen identically by
`readiness.ts`, both parsers, `prod-verify` and the E2E spec.

### Success Criteria:

#### Automated Verification:

- Red first: the fixture loops in `ad-ops.test.ts` and `ai-digest-run.test.ts` (`unsupported` rows, `http=502` row) and new `prod-verify.test.ts` cases (`db=SQLITE_ERROR` → 1; `db=EACCES` → 3; `db=ERR_DLOPEN_FAILED` → 1; `db=MIGRATION_FAILED` → 1; `SMTP_PASS,db=EROFS` → 3; `unknown` with a stub git reporting the route absent → 0 with the notice; `unsupported` with the route present → 1; commit unknown → 5 with the "cannot tell" notice; git stub failing → 5; `prod-deploy.test.ts` stub verify 5 → `wait` exits 5; existing `SQLITE_CANTOPEN`/`SQLITE_FULL` → 3 kept) and a wrapper case (`ready=unsupported` on an active, healthy, current portal → check exit 0) fail before the change
- Deliberate breaks, each red then restored: put `db=SQLITE_*` back as a blanket external rule (`SQLITE_ERROR` case red); drop the `http` condition so any empty body is `unsupported` (`http=502` row red in both suites — meta-check: proves the shared fixtures bind both parsers, not one); make the wrapper alarm on `unsupported` (wrapper case red); invert the git route check (route-absent and route-present cases red)
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED`; the shellcheck command from `AGENTS.md` exits 0
- Seam sweep done: findings fixed in this phase or written to `follow-ups/review-fixes.md` with a trigger (handoff §3 lists them)
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` passes after the AGENTS.md edit
- Local gate green (contract § Verification, without the e2e row); Vitest = Phase 1 count + 0 files

#### Manual Verification:

- [reviewer] Fetch argv stays fixed in both parsers (no caller input), timeouts unchanged (`timeout 15`/10 s, `timeout 50`/45 s), `cmd_status` body and `cmd_runs` not in the diff; a not-enabled portal's check line is byte-identical
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has `PASS: status works; sudo env_reset drops AD_OPS_APP_DIR, AD_OPS_DRY_RUN and AD_OPS_TEST_PATH`, `PASS: systemd units installed and verified`, `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected` and `ALL PASSED` (all seen in `scripts/ci-local.sh --log 7435a4b1039c240f698d323ce2c022eb9ef18958 ops-check`)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` shows `Test Files` passed with none failed (seen as `Test Files  65 passed (65)` in `scripts/ci-local.sh --log 7435a4b1039c240f698d323ce2c022eb9ef18958 gate`); expected 65 + 1
- [human] After the merge: the `Deploy` run's `build` job (native amd64, `scripts/image-smoke.sh "$TAG"`) log shows `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)` and `ALL PASSED` (`gh run view <id> --log`): ci-local's image job runs amd64 under Rosetta, so only this run proves the probe on the native binding
- [human] After the deploy of the merge sha (`scripts/prod-verify.sh <merge sha>` exit 0 first), in the § 15 window: reinstall `deploy/` (`install-ops.sh` ends `done` with `changed:` for `ad-ops-root` and `ai-digest-run`); `ssh ad-ops status` still prints `portal_ready=` and `portal_problems=`. The pending profile § 5 `PROD_VERIFY_CMD` exit-3 text refresh stays the maintainer item recorded in `context/archive/2026-11-13-portal-login-readiness/plan.md` row 4.12 (not duplicated here); the same `--setup` refresh adds the new verify exit 5 (cannot tell, BLOCKED, no rollback) to the `PROD_VERIFY_CMD` and `DEPLOY_CMD` rows of profile § 5 (skill-owned file, never hand-edited by the run)
- [human] Confirm the decisions taken against the audit's literal text (§ Autonomous decisions D1, D2, D4, D5, D6): the probe is a rolled-back dry run, not a read-only open; an absent `portal.db` is ready (`version=0/<n>`); bare `SQLITE_ERROR` now rolls back; `ready=unsupported` shows on Friday without an alarm; `prod-verify` exits 5 (no rollback) when `<want>` is not in the local repo — D6 as overturned by plan-review F1

---

## Testing Strategy

### Unit Tests:

- `probe.test.ts`: every probe branch with real temp files (`$TMPDIR` via `mkdtempSync`, never `data/`), byte/mtime
  comparisons, root-guarded permission cases duplicated by injection.
- `db.test.ts`: `MIGRATION_FAILED` wrapping on a temp track; non-semantic codes pass through; existing engine cases unchanged.
- `readiness.test.ts`: new words, never-writes, never-values (existing case kept with the new dep name).
- `ad-ops.test.ts`, `ai-digest-run.test.ts`: fixture loops; `prod-verify.test.ts`: allowlists and git stub.

### Integration Tests:

- E2E suite in the P1 gate (readiness spec unchanged); `portal-local.sh smoke`; `install-ops.test.sh`; shellcheck; image
  smoke at ship (CI) and in the Deploy build (native).

### Manual Testing Steps:

1. The maintainer's reinstall and confirmation rows of Phase 2.

## Performance Considerations

The probe holds `BEGIN IMMEDIATE` for the length of at most the pending DDL plus one pragma write; a concurrent login
waits within its own `busy_timeout` 5000. The absent branch runs the track in `:memory:` (one table set, microseconds).

## Migration Notes

None. Engine `user_version` stays 8, portal track stays 0001. Compatibility: new image + old `ad-ops-root` → new words
pass the old filter, `unknown` for an old image is resolved by the new `prod-verify` through git; new `ad-ops-root` + old
image → `unsupported`; `prod-verify.sh` is local and new as soon as the slice merges.

## References

- Research: `context/changes/portal-readiness-classify/research.md`; identity, audit-vs-repo table: `change.md`
- Audit: `git show origin/docs/observability-audit-2026-11-13-obsfix2:context/audits/observability/2026-11-13_1802-portal-login-readiness.md`
- Owner decisions: PR #68 (`docs/human-decisions-2026-11-13`)
- Format example and prior readiness design: `context/archive/2026-11-13-portal-login-readiness/plan.md`
- Follow-ups closed: portal-login-readiness "impl-review F2", "Two readiness parsers kept in step by hand" (test half)
- `context/foundation/lessons.md`: absent (no lesson applied)

## Open Risks & Assumptions

- `EROFS` from `accessSync` on the read-only container root is inferred from `access(2)`, not observed; covered by
  injection. In production the state dir is a writable mount, so the absent branch checks the mount.
- An absent `portal.db` is reported ready though the first login still has to create it; a mount that is writable for
  `access` but fails `mkdir`/create (quota at the edge) is seen only at the first login (its `portal:` log line, which
  keeps the code: `describeDbError` prints `Error ENOSPC`). Accepted for a weekly check (plan-review F4): the owner is
  the only user, the login page itself shows the failure, and the image smoke proves the create path per image.
- `prod-verify` exit 5 on a sha missing from the local repo blocks the ship step without a rollback (plan-review F1);
  in practice ship and rollback shas are ancestors of the run's freshly pulled `main`, so it should never fire there.
- A WAL `portal.db` left with committed frames and no open handle (a crashed portal) is checkpointed into the main file
  when the probe's connection is the last to close. That writes only data already committed (SQLite's own recovery), not
  a probe write; the never-writes tests cover a cleanly closed WAL file only.
- Rare `SQLITE_*` (`NOMEM`, `INTERNAL`, …) default to image; revisit if seen live.
- Rollback targets keep their own readiness words: `673076f` still maps `EACCES` to `db=other` and creates
  `portal.db` from its probe, so a rollback onto it with a broken state dir verifies exit 1 ("rollback FAILED" in the
  ship report) although production runs prev_sha. Same as today; rare (needs an image fault and a state-dir fault at
  once); not fixable from the new image (plan-review F5).

## Autonomous decisions

- **D1 Probe = dry run of the shipped migrations + rolled-back `user_version` write** (research recommendation).
  Rejected: read-only open + version compare (the audit's literal direction: proves no writability, `BEGIN IMMEDIATE`
  passes on read-only handles), a probe row (migration, persists). Against the audit's literal text → `[human]` row 2.12.
  Would change: a SQLite build where DDL inside a savepoint survives `ROLLBACK`, or measured login delays.
- **D2 Absent `portal.db` = `db=ok version=0/<n>`.** Rejected: a new not-ready word (every fresh server and the image
  smoke would be "not ready" until the first login), keeping file creation (OB-63). Would change: the owner wanting
  readiness to require the file.
- **D3 Probe lives in `src/core/db/` (`probeDatabase`, `probePortalDb`)**, sharing the per-file step with `migrate`.
  Why: AGENTS.md "all SQLite access goes through `src/core/db/`"; one migrator. Would change: nothing foreseen.
- **D4 Bare `SQLITE_ERROR` → image (exit 1); external is an explicit allowlist** (research table). Rejected: "every
  `SQLITE_*` external" (OB-63's misclass). Changes today's exit 3 → `[human]` row 2.12. Would change: evidence of
  `SQLITE_ERROR` from a disk or permission fault.
- **D5 `ready=unsupported` does not alarm the Friday check** (research recommendation; open question left to the plan).
  Rejected: a weekly alarm while an older image runs after a rollback. Why: matches the verify notice; the line still
  shows it. Would change: the owner wanting a weekly nag after a rollback.
- **D6 `prod-verify` with `<want>` unknown to the local repo → exit 5 with a "cannot tell" notice** (overturned by
  plan-review F1; the plan had exit 1). Why: exit 1 makes the ship step roll production back, but a commit missing from
  the Mac checkout says nothing about the image — that is acting blind, which the ship contract reserves for "any other
  code → BLOCKED, no rollback". Rejected: exit 1 (rollback on a local fault), exit 2 (usage: the argument is a valid sha;
  `prod-deploy.sh` documents its own 2 as usage, so the cause would be misread), exit 4 (means `ad-ops`/GitHub
  unreachable), `git fetch` (adds a network step to a script that has none besides `ssh`), notice + exit 0 (would hide a
  readiness-dead new image). Would change: the owner preferring the conservative rollback.
- **D7 OB-66 via both `http=` in the parsers and the git route check in `prod-verify`.** Rejected: response alone (old
  `ad-ops-root` stays until reinstall), git alone (the Friday wrapper has no git). Would change: an image label with
  the revision.
- **D8 Native-binding failure stays image (`ERR_*` → 1), passed through as its code instead of `other`.** Why: a
  rollback fixes a binding that does not load (change.md claim #8). Would change: a code-less fault a rollback cannot fix.
- **D9 Two phases, both `tdd`** (research proposal). Rejected: a third phase for runbook text (small) or splitting the
  parsers from `prod-verify` (they share the fixture set and the vocabulary). Would change: runbook text growing large.
- **D10 No PRD conflict.** `prd-v2.md` § Constraints only requires forward-only migrations tolerated by the previous image
  on rollback; nothing here changes the schema, and the PRD is silent on readiness classes. The `[human]` row 2.12 covers
  the audit-literal deviations, not PRD ones.
- **D11 New test file `src/core/db/probe.test.ts`, fixtures as a non-test module in `deploy/`** (Vitest globs only
  `*.test.ts`). Would change: a lint/typecheck rule refusing non-test `.ts` under `deploy/` (then `scripts/`).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Side-effect-free probe and the db= vocabulary

#### Automated

- [x] 1.1 Red first: probe, db and readiness cases fail before the change — 4684901
- [x] 1.2 Never-writes proof: temp root listing and portal.db sha256 unchanged by readiness — 4684901
- [x] 1.3 Deliberate breaks red then restored (no real write, openDatabase in checkDb, no wrapping, wrap every SQLITE_*) — 4684901
- [x] 1.4 Gate counts: Vitest baseline 65 files + 1; no version_mismatch left in src — 4684901
- [x] 1.5 Local gate green including full E2E (baseline 7 passed) and the readiness smoke line; ports free — 4684901
- [x] 1.6 Image smoke on the probe: local image build and image-smoke ALL PASSED with db=ok version=0/1 pinned — 4684901

#### Manual

- [x] 1.7 [reviewer] App path still openPortalDb; no app, proxy, log or migration file in the diff; image-smoke regex only — d90cec7
- [x] 1.8 [reviewer] Only write is the rolled-back user_version pragma; rollback and close in finally; busy_timeout ≤ 5000 — d90cec7
- [x] 1.9 [reviewer] (CI at ship) image log has the readiness PASS line, portal.db user_version 1 and ALL PASSED — CI ci-local@029dd7e

### Phase 2: Parsers, OB-66 and the prod-verify classification; shared fixtures, runbook and seam sweep

#### Automated

- [x] 2.1 Red first: fixture loops, prod-verify allowlist and git cases, wrapper unsupported case fail before the change — 2a5ef1f
- [x] 2.2 Deliberate breaks red then restored (blanket SQLITE_*, http condition, unsupported alarm, inverted git check) — 2a5ef1f
- [x] 2.3 install-ops container test ALL PASSED; shellcheck exits 0 — 2a5ef1f
- [x] 2.4 Seam sweep done; findings fixed or written to follow-ups with a trigger — 2a5ef1f
- [x] 2.5 validate-rule-files passes after the AGENTS.md edit — 2a5ef1f
- [x] 2.6 Local gate green; Vitest Phase 1 count + 0 files — 2a5ef1f

#### Manual

- [x] 2.7 [reviewer] Fetch argv fixed, timeouts unchanged, cmd_status and cmd_runs untouched; not-enabled line unchanged — d90cec7
- [x] 2.8 [reviewer] (CI at ship) ops-check log has status works, systemd units verified, ad-ops runs and ALL PASSED — CI ci-local@029dd7e
- [x] 2.9 [reviewer] (CI at ship) gate log shows Test Files passed with none failed — CI ci-local@029dd7e
- [x] 2.10 [human] Deploy build smoke on native amd64 shows the readiness PASS line and ALL PASSED — zamknięty z dowodem 2026-11-14: Deploy run 43534105156 (f78356f), job build 132258770912 na natywnym amd64 — „PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)” i „ALL PASSED”
- [x] 2.11 [human] Reinstall deploy/ after the verified deploy; status still prints the portal_ready keys — zamknięty z dowodem 2026-11-14: reinstalacja deploy/ z main f78356f (install-ops: 16 zmian), `ssh ad-ops status` drukuje portal=disabled … portal_ready=unknown portal_problems=unknown; prod-verify f78356f exit 0
- [x] 2.12 [human] Confirm the decisions against the audit text: dry-run probe, absent file ready, SQLITE_ERROR rolls back, unsupported no alarm, unknown sha exit 5 — decyzja właściciela 2026-11-14: D1, D2, D4, D6 zaakceptowane; D5 odwrócone — piątkowa kontrola ma alarmować, gdy produkcja stoi na starszym obrazie niż head main lub ready=unsupported (rollback nie wysyła maila); follow-up w follow-ups/review-fixes.md
