# Handoff — `portal-readiness-classify` (slice fix:portal-readiness-classify)

Written by the `/10x-research` step of run `2026-11-13-obsfix3-s02`. `research.md` answers the probe design, the
`db=` classification table, OB-66 handling and the shared-fixture test, and proposes 2 `tdd` phases. The next agent must
not keep `BEGIN IMMEDIATE; ROLLBACK` as the writability proof: it passes on a `0444` file and on a read-only handle
(observed); only a rolled-back real write (`PRAGMA user_version = <same>`) raises `SQLITE_READONLY`.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-readiness-classify`, cut from `main` at `673076f` |
| Commits | 3 on the branch after this step: `4b94a9d` identity, `c1b24b2` handoff new, plus the research commit (research.md, change.md status, this handoff) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the research commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-readiness-classify/research.md` | Research: experiment table (better-sqlite3 13.0.3, Node 22, temp files), no-migrate probe design, migrate wrapping (`MIGRATION_FAILED`), classification table, OB-66 design (`http=` line, `unsupported`, git route check in `prod-verify` via `PROD_VERIFY_GIT`), shared-fixture test, CI-root caveat, proposed phases |
| `context/changes/portal-readiness-classify/change.md` | Frontmatter only: `status: new` → `preparing`, `updated` |
| `context/changes/portal-readiness-classify/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-readiness-classify` |
| `node probe.cjs`, `probe2.cjs`, `probe3.cjs` (session scratchpad, temp dirs under `$TMPDIR`, never `data/`) | readonly/`fileMustExist` open of a missing file → `SQLITE_CANTOPEN`, nothing created; missing directory → code-less `TypeError`; nested migration inside `BEGIN IMMEDIATE … ROLLBACK` → `user_version` 2 inside, 1 after, file mtime/size unchanged; bad SQL → `SQLITE_ERROR`; `0444` + `BEGIN IMMEDIATE` → ok, + write → `SQLITE_READONLY`; `0555` dir → `SQLITE_READONLY_DIRECTORY` / `EACCES`; `SQLITE_FULL`, `SQLITE_BUSY`, `SQLITE_NOTADB`, `ERR_DLOPEN_FAILED` observed |
| `git cat-file -e <sha>:src/app/api/health/ready/route.ts` | absent at `72a0e4b`, present at `673076f`; route added in `c195dd8` |
| `node metadata-guard.mjs mark-researched` | `{"changed":true}` |
| Local gate (lint, typecheck, Vitest, build, smoke, e2e) | not run: docs-only step, no product code. Baseline on main at `673076f` inherited, unverified |

No deliberate break: nothing testable was added.

## 4. Next command

`/10x-plan portal-readiness-classify`

## 5. Open

- Plan decisions left open in `research.md` § Open Questions: `prod-verify` when `<want>` is not in the local repo
  (recommended exit 1 + notice); `ready=unsupported` in the wrapper `portal_line` (recommended no alarm); rare
  `SQLITE_*` default to image.
- P1 changes the readiness route's answer → its phase gate runs the full E2E (`tests/e2e/portal-readiness.anon.spec.ts`
  pins `db=ok version=1/1`; it stays because `anon` depends on `setup`). `scripts/image-smoke.sh` readiness regex
  forbids an extra token after `version=`: keep `db=ok version=0/<n>` for an absent file.
- CI runs the gate as root (`scripts/ci-local.sh` runner `node:<v>-bookworm`): permission tests need
  `process.getuid?.() !== 0` guards plus injected errors. CI tree has no history: `prod-verify`'s git check needs the
  `PROD_VERIFY_GIT` stub hook.
- Expected `[human]` row: reinstall `deploy/` after the verified deploy (`ad-ops-root` `portal_ready`, wrapper
  `portal_ready`/`portal_line`), runbook § 15/16.
- Follow-ups closed once implemented: portal-login-readiness "impl-review F2" and "Two readiness parsers kept in step by
  hand" (test half). Still out of scope: F3 (`log.ts` `seen`), OB-67, OB-74 beyond the `unsupported` word, db-offsite-backup #4.
- No DESIGN-GAP (no UI). No migration.

## 6. Autonomous decisions

- **Research done locally, no sub-agents** — rejected the skill's default parallel delegation. Why: scope is one code
  path (probe → parsers → verify) of about ten files already named in `change.md`; experiments needed sequential
  results. Would change: a scope spanning several subsystems.
- **Probe = dry run of the shipped migrations in a rolled-back transaction + rolled-back `user_version` write** —
  rejected read-only open with a version compare only (no writability proof; `BEGIN IMMEDIATE` on a read-only handle
  passes, observed) and a probe row (needs a migration, persists). Would change: a SQLite build where DDL inside a
  savepoint is not rolled back, or a lock cost that delays logins.
- **Absent `portal.db` = `db=ok version=0/<n>` after an in-memory track run and an ancestor `accessSync`** — rejected
  a new not-ready word (would make every fresh server and the image smoke "not ready" until the first login) and
  keeping file creation. Would change: owner wanting readiness to require the file.
- **Bare `SQLITE_ERROR` moves to image (exit 1); external `SQLITE_*`/`E*` become explicit allowlists** — rejected
  "every `SQLITE_*` external" (OB-63's misclass). Would change: evidence of `SQLITE_ERROR` from a disk or permission fault.
- **OB-66 via both an `http=` status line in the parsers and a git route check in `prod-verify`** — rejected the
  response alone (old `ad-ops-root` stays deployed until the maintainer reinstalls) and git alone (the Friday wrapper
  has no git). Would change: an image label carrying the revision.
- **2 phases, both `tdd`** — rejected 3 (P2's shell + verify pieces share one fixture set). Would change: runbook text
  growing large enough to split.
- **No clipboard copy of the next command** — autonomous step; §4 carries it. Would change: none.
