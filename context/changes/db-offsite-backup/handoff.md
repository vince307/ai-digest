# Handoff — `db-offsite-backup` (slice F-02)

Written by the `/10x-research` step of run 2026-11-12-f01-f02: `research.md` answers snapshot, transfer, restore
proof, staleness and maintainer steps, and proposes five phases; nothing is planned or implemented yet. The next agent
must not get this wrong: the snapshot is `VACUUM INTO` from a **read-only** connection (never `openDatabase`, which
migrates the live file), taken under the wrapper's `.run.lock` by a new `backup` mode at 03:30; the server never holds
a credential for the Pi (the Pi pulls through a no-sudo forced-command account), and every root step on the server or
the Pi is a maintainer runbook step.

## 1. State

| | |
|---|---|
| Branch | `feat/db-offsite-backup`, cut from `main` at `544f14e` |
| Commits | 2 on the branch after this step: `docs(db-offsite-backup): change identity (autonomous run)`, `docs(db-offsite-backup): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the three files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/db-offsite-backup/research.md` | Research: snapshot method (experiment table), lock/schedule, server layout, `ad-backup` pull account, Pi side, restore proof, staleness, maintainer steps, proposed phases |
| `context/changes/db-offsite-backup/change.md` | Frontmatter only: `status: preparing`, `updated` (body unchanged) |
| `context/changes/db-offsite-backup/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/db-offsite-backup` |
| Scratch experiment `node …/scratchpad/exp.mjs …/scratchpad/exp1` (session scratchpad, never `data/`) | `backup()` and `VACUUM INTO` both copied 5 000 committed rows, skipped the uncommitted one, `integrity_check` ok; copy `journal_mode` `wal` vs `delete`; `VACUUM INTO` refuses an existing target; read-only source works |
| `select sqlite_version()` via repo `better-sqlite3` 13.0.3 | `3.53.4` |
| `metadata-guard.mjs inspect` / `mark-researched` | ok, `changed: true` |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed (baseline on main at 544f14e inherited, unverified) |

## 4. Next command

`/10x-plan db-offsite-backup`

## 5. Open

- Pi free disk space and key-only account: unknown, maintainer check (`research.md` › Open Questions).
- Retention numbers (server 7, Pi 14 daily + 8 weekly) and `pull_ok` threshold (72 h): plan decides.
- Whether `deploy/ops/install-ops.sh` creates `/opt/ai-digest/backups` (it creates no data dirs today): plan decides.
- `[human]` rows the plan must carry: server reinstall + `ai-digest-backup.timer` enable, Tailscale ACL Pi → server:22,
  Pi account/key/script/timer install, first pull, **live restore drill** from the Pi copy on the Mac.
- Follow-ups: `2026-11-11-audit-fixes-batch` #8 met by design (backup step `secrets=no`, no destination credential on
  the server); #10 not triggered if `HARDEN` and `step` stay unchanged (staging inside the mounted root);
  `2026-11-08-vps-agent-ops` #6 recorded (staging uid 1000, published snapshots `root:ad-backup`).
- Roadmap note for `/10x-roadmap` (not this slice): S-01 may be the portal's first DB write → F-02 before S-01.

## 6. Autonomous decisions

1. **`VACUUM INTO` over `Database#backup`.** Why: self-contained file, refuses to overwrite, synchronous; both are
   consistent (experiment). Would change: a need for incremental/progress copies of a large DB (then `backup()` with
   a temp name and rename).
2. **New CLI command `backup` + wrapper mode `backup` with its own timer at 03:30**, not a step at the end of
   `mode_daily`. Why: own failure semantics, captures Friday's `sent_at` the same night, outside all slots. Would
   change: the maintainer preferring one unit, or a schedule change that puts a run at 03:30.
3. **Pull from the Pi through a no-sudo forced-command account `ad-backup` (`list|get|ack`, tar stream)**; rejected
   push, cloud bucket, `rrsync`. Why: no credential on the shared server, server cannot delete history, testable in
   the existing container test. Would change: the maintainer naming another target or the Pi unable to host it.
4. **Scope DB + `sources.yaml` + `digest/` confirmed** (`runBuildDigest` cannot re-render closed weeks; `sendOneWeek`
   needs the `.md`). Would change: a re-render command for past weeks.
5. **Staleness through the weekly check (`backup_ok`, `pull_ok`, timer line) + `OnFailure=` of the backup unit**; no
   new mail type, no DB table. Would change: the maintainer wanting faster than weekly detection of a silent stop.
6. **Research only, no `AskUserQuestion`**: scope taken from change.md and the step prompt. Would change: nothing in
   this run.
