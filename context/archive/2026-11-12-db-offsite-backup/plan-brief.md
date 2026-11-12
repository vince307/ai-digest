# Off-server database backup with a proven restore (M-2 F-02) — Plan Brief

> Full plan: `context/changes/db-offsite-backup/plan.md`
> Research: `context/changes/db-offsite-backup/research.md`

## What & Why

The PRD (FR-016, Wymagania jakościowe na granicy portalu) requires a regular off-server copy of the database with a
proven restore before the portal writes anything (S-04 threads, S-06 sources). Today there is no backup at all: the
only copy of items, summaries, digests and `sources.yaml` lives in `/opt/ai-digest/root` on the shared VPS.

## Starting Point

One SQLite database in WAL mode, opened by `openDatabase` (which migrates, i.e. writes); the engine runs only from
systemd through `ai-digest-run.sh` under one `flock`; narrow SSH accounts (`ad-ops`, `ad-deploy`) follow one tested
forced-command pattern; the home Raspberry Pi is on the tailnet as the transcript proxy.

## Desired End State

Every night at 03:30 the server makes a verified snapshot (database + `sources.yaml` + `digest/`, laid out as a
valid `AI_DIGEST_ROOT`), keeps 7, and the Pi pulls, verifies and keeps 30. The weekly check alarms if either side goes
stale. A Vitest test restores a snapshot and runs `check-sent`/`build-digest` on it through the real CLI; the
maintainer runs one live drill from the Pi copy. Until the maintainer sets it up, production behaves exactly as today.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Snapshot method | `VACUUM INTO` from a read-only connection, new engine command `backup` | Consistent under a concurrent writer, self-contained file, never migrates the live DB | Research |
| Copy scope | DB + `sources.yaml` + `digest/*.md`, as an `AI_DIGEST_ROOT` | Closed weeks cannot be re-rendered; the drill is a plain `AI_DIGEST_ROOT` | Research / Plan |
| Where | Home Raspberry Pi pulls over the tailnet | No credential on the shared server; server cannot erase history | Plan (owner left open) |
| Transfer | Account `ad-backup`: forced command `list`/`get`/`ack`, tar stream, no sudo | Smallest privilege, same pattern as `ad-ops`, testable in the container test | Research |
| Cadence / retention | Daily 03:30; server 7, Pi 30 | Outside every slot, catches Friday's `sent_at`; PRD silent on frequency | Plan |
| Staleness | Weekly check: `backup_ok` 48 h, `pull_ok` 72 h, gated on the backup timer being enabled | One alarm path; quiet until the maintainer enables it | Plan |
| Production safety | No change to `cmd_status`, `prod-verify`, deploy, `HARDEN`, `step`, daily/Friday | A server that is not reinstalled stays green | Step prompt |
| Untrusted staging | Root wrapper copies a fixed file set with `cp -P`, refuses symlinks, re-verifies checksums | Staging is in the uid-1000 tree (possibly CoiledSpring's user) | Plan |

## Scope

**In scope:** `backup` command and store, restore proof test, image smoke line, wrapper mode + two units + gated check
lines, `ad-backup` account in `install-ops.sh`, Pi pull script + units in `deploy/home/`, runbook § 17, AGENTS.md,
follow-ups.

**Out of scope:** any root action by the run (server, Pi, ACL), the live drill, `ad-ops status`/verify changes, a
backup table/migration, cloud or push targets, encryption, Pi retention tiers, re-chowning the data dir.

## Architecture / Approach

`ai-digest-backup.timer` → `ai-digest-run backup` (root, under `.run.lock`) → container `backup` writes
`root/backup-staging/<name>/` → wrapper validates and publishes to `/opt/ai-digest/backups/<name>/`
(`root:ad-backup`), prunes, stamps `last-backup-ok`. Pi timer 04:15 → `ssh ai-digest-backup list|get|ack` → verify
`SHA256SUMS` → keep → ack writes `/var/lib/ad-backup/last-pull`. Friday check reads both stamps once the timer is on.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Engine `backup` + restore proof (tdd) | Verified snapshot dir; restore through the real CLI; image smoke | Accidentally opening the live DB read-write |
| 2. Wrapper mode, timer, gated check (tdd) | Nightly publish/prune/stamp; check lines only when enabled | Root following a planted symlink; check alarming early |
| 3. Pull account `ad-backup` (tdd) | Forced-command list/get/ack, no sudo, sshd drop-in | sshd/sudo config drift for other accounts |
| 4. Pi pull script + units (tdd) | Fetch, verify, keep 30, ack | Accepting an unverified or hostile tar |
| 5. Runbook, docs, follow-ups, seam sweep (impl) | § 17 steps, restore procedure, drill; 8 `[human]` rows | Maintainer steps done out of order |

**Prerequisites:** F-01 merged (yes, `544f14e`); Docker locally for the container test and image smoke.
**Estimated effort:** ~5 agent sessions (one per phase) plus the maintainer's setup and drill (~1 hour).

## Open Risks & Assumptions

- No off-server copy exists until the maintainer completes rows 5.9–5.14; S-04/S-06 must wait (a `[human]` gate).
- A never-enabled backup timer is silent (`backup=not-enabled`); follow-up turns it into an alarm later.
- Silent stops are mailed only by the weekly check (up to ~7 days); a failing backup run mails at once.
- Pi disk space and account are unverified (row 5.11).

## Success Criteria (Summary)

- A snapshot taken under a concurrent writer restores into a working root (Vitest, real CLI) and the live file is untouched.
- On the server: nightly snapshots, 7 kept; on the Pi: verified copies, 30 kept; the Friday check shows both fresh.
- The maintainer's live drill from the Pi copy is recorded in runbook § 17.
