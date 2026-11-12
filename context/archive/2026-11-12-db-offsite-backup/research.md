---
date: 2026-11-12T22:17:25+01:00
researcher: Claude (autonomous run 2026-11-12-f01-f02, research step)
git_commit: a74d8d4a0626f1d8e089e3059d228b32b78450e2
branch: feat/db-offsite-backup
repository: ai-digest
topic: "F-02 db-offsite-backup: consistent snapshot, off-server transfer, restore proof, staleness signal, maintainer steps"
tags: [research, sqlite, backup, deploy, systemd, ad-ops, home-device]
status: complete
last_updated: 2026-11-12
last_updated_by: Claude (autonomous run 2026-11-12-f01-f02)
---

# Research: F-02 `db-offsite-backup`

**Date**: 2026-11-12T22:17:25+01:00
**Researcher**: Claude (autonomous run 2026-11-12-f01-f02, research step)
**Git Commit**: a74d8d4a0626f1d8e089e3059d228b32b78450e2
**Branch**: feat/db-offsite-backup
**Repository**: ai-digest

## Research Question

Derived from `change.md` (claim table, owner inputs, triggered follow-ups) and the step prompt:

- (a) How is a consistent snapshot taken from the live WAL database inside the engine image (better-sqlite3
  `backup()` vs `VACUUM INTO`, the wrapper's `flock`, timing against the schedule): a new CLI command or a wrapper
  mode, and what is written where on the server?
- (b) How does the copy leave the server: pull from the home device over the tailnet (account, narrow forced command,
  mirroring `deploy/ops/`) vs push; retention; integrity check (`PRAGMA integrity_check`, checksum)?
- (c) The automated restore proof and the maintainer's one live restore drill.
- (d) How the run/maintainer learns that backups stopped, without new alert noise.
- (e) Which steps are maintainer/root steps on the server and on the home device.
- Phase shape for `/10x-plan` (4–6 coarse phases).

## Summary

- **Snapshot**: a new engine CLI command `backup` (store in `src/core/db/`) that runs `VACUUM INTO` on a read-only
  connection into a staging directory inside the mounted root, then re-opens the output read-only and requires
  `PRAGMA integrity_check` = `ok` and `user_version` = the migration count, copies `sources.yaml` and `digest/*.md`
  beside it, and writes `SHA256SUMS`. It runs as a new wrapper mode `ai-digest-run backup` under the same
  `.run.lock` (`lock` in `deploy/systemd/ai-digest-run.sh`), from a new `ai-digest-backup.timer` at 03:30
  Europe/Warsaw daily — outside the 05:00 daily, the Friday 06:00/07:30 and the 09:15 check slots. The root wrapper
  (not the uid-1000 container) moves the verified snapshot to `/opt/ai-digest/backups/<name>/`, sets ownership for the
  pull account, prunes, and writes the stamp `/opt/ai-digest/last-backup-ok`. Experiment (scratch files only):
  both `backup()` and `VACUUM INTO` produce a consistent copy while another connection holds an uncommitted write;
  `VACUUM INTO` gives a self-contained rollback-journal file and refuses an existing target, which makes it the
  better fit.
- **Transfer**: pull from the home Raspberry Pi over the tailnet into the Pi, through a new account `ad-backup` on
  the server with a forced-command shim (`list`, `get <name>` = `tar` stream of one snapshot, `ack <name>`), the same
  two-layer forcing as `ad-ops` (`authorized_keys` `restrict,command=…,from=…` plus an sshd `Match User` drop-in),
  **no sudo rule** (snapshots are `root:ad-backup` group-readable). Push is rejected: it would put a credential that
  can write the backup store on the shared server. Retention: 7 snapshots on the server (a week of Pi downtime), on
  the Pi 14 daily + 8 weekly (plan may tune). Integrity: `integrity_check` + `user_version` at creation, `SHA256SUMS`
  checked on the Pi after extraction, before `ack`.
- **Restore proof**: Vitest builds a populated database in a temporary root, runs `backup`, restores the snapshot
  into a second temporary `AI_DIGEST_ROOT`, and runs `check-sent` and `build-digest` through the real entry point
  (`tsx src/core/cli.ts`, pattern `run-check-sent.test.ts` › "real entry point under tsx"). The live drill is one
  `[human]` row: the maintainer copies the newest snapshot from the Pi to the Mac, verifies it, and runs
  `check-sent` against an absolute temporary root.
- **Staleness**: the check mode gains a `backup_ok=<N>h[ stale]|missing|invalid` line (48 h, the `stamp_line` rule)
  and a `pull_ok=` line from the `ack` stamp (threshold 72 h, plan decides), plus a `timer_line` for
  `ai-digest-backup.timer`; any failure raises the existing weekly check alarm (exit ≥ 1 → `OnFailure=`). A failed
  backup run alarms once through `OnFailure=` like the other units. No new mail type.
- **Maintainer steps**: server (root) reinstall of `deploy/`, a staging/backups dir, the Pi's key in `ad-backup`'s
  `authorized_keys`, `systemctl enable --now ai-digest-backup.timer`; Tailscale ACL rule Pi → server:22; on the Pi an
  account, a directory, a key, `known_hosts`, the pull script and its timer; and the live drill.

## Detailed Findings

### 1. The database and the image today

- `openDatabase` (`src/core/db/open.ts`) sets `journal_mode = WAL`, `busy_timeout = 5000`, `foreign_keys = ON` and
  runs `migrate`, which **writes** (`user_version`, pending migrations). A backup that opens the database through
  `openDatabase` would migrate the live file; the backup must open it `readonly` (`new Database(path,
  { readonly: true, fileMustExist: true })`) inside `src/core/db/` (AGENTS.md › Database access: "All SQLite access
  goes through `src/core/db/` stores").
- `migrate` (`src/core/db/open.ts`) refuses a database whose `user_version` is greater than the number of migration
  files ("newer than the code"): a snapshot restored into an **older** image fails to open; into the same or a newer
  image it migrates forward. The restore runbook must name the image (the snapshot records `user_version`).
- The image (`Dockerfile`, stage `runtime`) has Node 22 + `better-sqlite3` 13.0.3 (`package.json`) and **no `sqlite3`
  CLI**; the entrypoint is `tsx src/core/cli.ts`, user `node` (uid 1000), `AI_DIGEST_ROOT=/srv/ai-digest`. A backup
  therefore runs as an engine CLI command, not a shell `sqlite3 .backup` (contradicts the old plan line in
  `ai-digest-2-PLAN.md` "nightly `sqlite3 .backup` + rsync", which predates the container: that line is superseded).
- `src/core/cli.ts` `main` dispatches a fixed list of commands; a new `backup` command is one more branch (lazy
  import like `check-sent`).
- The installed SQLite is 3.53.4 (observed `select sqlite_version()` via the repo's `better-sqlite3`).
- Local `data/ai-digest.db` is 446 464 bytes (`ls -la data/`, read-only stat): transfer size is negligible today; it
  grows with `post_texts`/`transcripts` (follow-up "Data retention against FR-014", trigger S-04).

### 2. Snapshot method — experiment (scratch only)

Script `…/scratchpad/exp.mjs` on files under the session scratchpad (never `data/`): 5 000-row WAL database, a second
connection holding `BEGIN IMMEDIATE` + an uncommitted insert, then both methods:

| | `db.backup(file)` | `VACUUM INTO 'file'` |
|---|---|---|
| Rows in the copy | 5 000 (uncommitted row absent) | 5 000 (uncommitted row absent) |
| `integrity_check` | `ok` | `ok` |
| `journal_mode` of the copy | `wal` (header flag copied) | `delete` (self-contained) |
| Target exists | overwritten in place (non-atomic) | error `output file already exists` |
| Source opened `readonly` | works | (same connection type; works for reads) |
| Time, 5 MB | 20 ms | 13 ms |

Source: `node_modules/better-sqlite3/lib/methods/backup.js` `backup`/`runBackup` — the first `transfer(0)` step
copies every page in one step, so with one step no restart happens; across steps the SQLite online-backup API
restarts if another connection writes. `VACUUM INTO` is one statement in one read transaction.

**Recommendation: `VACUUM INTO`** into a fresh temporary name in a staging dir, then verify, then rename. Reasons: a
self-contained file (no `-wal`/`-shm` to forget), compacted, refuses to overwrite (no half-written file under a final
name), synchronous (no event-loop stepping). Rejected: `backup()` (copies the WAL flag, overwrites in place); raw
`cp` (inconsistent under WAL, handoff note).

### 3. Lock and schedule

- `lock` (`deploy/systemd/ai-digest-run.sh`) takes `flock` on `$APP_DIR/.run.lock` with a per-mode wait (daily 1800 s,
  friday 4800 s, check 300 s); `portal` and `alert` take no lock. The backup mode takes the same lock, so it never
  overlaps a step that writes the database. `VACUUM INTO` is safe against a concurrent writer anyway (experiment
  above), which matters later when the portal writes (S-01/S-04/S-06) without the wrapper lock.
- Timers (`deploy/systemd/*.timer`): daily `*-*-* 05:00`, friday `Fri 06:00` and `Fri 07:30`, check `Fri 09:15`,
  all `Europe/Warsaw`, `Persistent=true`. Unit timeouts: daily `TimeoutStartSec=3h` (can run to ~08:00), friday 2h,
  check 10min.
- **Recommended slot: 03:30 daily**: after the previous day's daily (≤ 08:00) and Friday (≤ 09:15 incl. check) runs,
  so the snapshot holds the last Friday's `sent_at`; before 05:00; 03:30 exists on both DST change days (02:00–03:00
  is the skipped/repeated hour). RPO ≈ 24 h. The PRD (`prd-v2.md` FR-016, Wymagania jakościowe na granicy portalu)
  says "regularną kopię" and sets no RPO: **PRD silent on frequency**; daily matches the roadmap Unknown ("jak często
  powstaje" — owner, "decyzja w planie").
- Rejected: a step at the end of `mode_daily` — it would tie the backup to the daily alert rule
  (`daily_alerts`/`SuccessExitStatus=1`) and miss Friday's `sent_at` until Saturday.

### 4. Where the snapshot lives on the server

- `/opt/ai-digest/root` is owned by uid 1000 and mounted at `/srv/ai-digest` (runbook § 7; `step` in
  `ai-digest-run.sh` mounts only `-v "$APP_DIR/root:/srv/ai-digest"`). The container rootfs is `--read-only`
  (`HARDEN`), so the container can write only into the mounted root or tmpfs.
- **Recommendation**: the `backup` command writes to `<root>/backup-staging/<name>.partial/` and renames it to
  `<root>/backup-staging/<name>/` after verification; the root wrapper then moves it to
  `/opt/ai-digest/backups/<name>/`, `chown -R root:ad-backup`, dirs `0750`, files `0640`, prunes to 7, writes
  `last-backup-ok` (same `mktemp`+`mv` pattern as `last-daily-ok` in `mode_daily`). This keeps `step` unchanged (no
  extra volume argument) and `HARDEN` unchanged, so follow-up `2026-11-11-audit-fixes-batch` #10 is **not
  triggered**. The step runs with `secrets=no` (`step backup no no <tmo> backup`), honouring follow-up #8's take (no
  engine secret; no destination credential on the server at all with pull).
- Snapshot name: UTC timestamp, e.g. `ai-digest-20261113T023000Z`; contents `ai-digest.db`, `sources.yaml`,
  `digest/<YYYY>-W<ww>.md`, `SHA256SUMS`, and a one-line `meta` (`user_version`, counts) — exact file set is a plan
  choice.
- **Scope = DB + `sources.yaml` + `digest/`** (confirms change.md decision 3). Evidence: `runBuildDigest`
  (`src/core/run-build-digest.ts`) works only on the current ISO week, takes no argument, and returns early for a week
  with `sentAt` or `sendStartedAt` set ("A sent or sending week is closed"), so a lost file of a closed week cannot be
  re-rendered; `sendOneWeek` (`src/core/run-send.ts`) composes the mail only from the stored `.md` path
  (`composeDigestMail({ … markdown: deps.readFile(join(deps.root, existing.path)) })`). `sources.yaml` is the source
  list until S-06. Reversal of decision 3 is therefore not triggered.
- Engine uid 1000 = probably CoiledSpring's `deploy` user (follow-up `2026-11-08-vps-agent-ops` #6): the staging dir
  is uid-1000-owned like the rest of the root; the published snapshots are root-owned. Recorded, not fixed.

### 5. Transfer: pull through a forced-command account

Existing pattern (`deploy/ops/`, runbook § 4, § 13):

- `authorized_keys`: `restrict,command="/usr/local/sbin/ad-ops",from="100.64.0.0/10,fd7a:115c:a1e0::/48" <pub>`.
- sshd drop-in `/etc/ssh/sshd_config.d/61-ai-digest-ops.conf` (`62-…` for `ad-deploy`), written by `install-ops.sh`:
  `Match User`, `ForceCommand`, `DisableForwarding yes`, `PermitTTY no`, no password/keyboard-interactive; the
  installer diffs `sshd -T -C` for `ops`, `root`, `ad-ops` before/after and restores on any change.
- Shim `deploy/ops/ad-ops`: character allowlist `^[A-Za-z0-9._:/ -]+$`, `MAX_WORDS`, `logger -t ad-ops` on rejection,
  `exec sudo -n /usr/local/sbin/ad-ops-root …`; the root helper `ad-ops-root` allowlists commands in `case` blocks.
- No existing command streams a file; `scp -t` is refused and tested (`install-ops.test.sh`). Binary data only flows
  on stdin (`ad-deploy` registry token).

**Recommendation**: account `ad-backup` installed by `install-ops.sh` (user, `~/.ssh`, empty `authorized_keys`, sshd
drop-in `63-ai-digest-backup.conf`), a shim `/usr/local/sbin/ad-backup` with three commands and **no sudo**:

- `list` → snapshot names (validated `^ai-digest-[0-9]{8}T[0-9]{6}Z$`), newest last;
- `get <name>` → `tar -C /opt/ai-digest/backups -cf - <name>` on stdout (binary; `restrict` disables the pty);
- `ack <name>` → after the Pi verified `SHA256SUMS`, writes one epoch line to a stamp the account owns (e.g.
  `/var/lib/ad-backup/last-pull`), read by the check.

Access by group: `ad-backup` reads `root:ad-backup 0640`; it cannot write or delete snapshots, and the Pi's copies are
out of the server's reach (a compromised server cannot erase history: the reason for pull, change.md decision 4).
The installer test (`install-ops.test.sh`, Ubuntu 24.04 container) extends naturally: `as_ops`-style calls of the
shim, rejection of `get ../x`, `get` of a fixture snapshot piped to `tar -t`, no sudo rule for `ad-backup`, sshd lines.

Rejected: `rrsync -ro` as the forced command (depends on the host `rsync` package version = an unverified root step,
wider surface than three verbs); push from the server (credential on the shared server that can write/delete the
store); a cloud bucket (new account/secret; not offered by the owner).

Network: Tailscale ACL today lets the server reach only `<Pi>:8888` (runbook § 14 step 1; archive
`2026-11-09-transcript-home-proxy/plan.md`); the server's UFW allows `tailscale0` (archive
`2026-11-12-portal-walking-skeleton/plan.md`). Pull needs **one new ACL rule: Pi → server:22** (maintainer).
Runbook mentions no SSH between server and Pi today.

### 6. Home device side

- The Pi (Debian-style: `apt`, systemd; runbook § 14) runs `tinyproxy`; nothing else is documented. Disk space is
  not documented: **unknown**; snapshots are ~0.5 MB today, so even 30 copies are small; the plan records the check
  `df -h` as a maintainer step.
- Recommended repo artefacts (installed by the maintainer, like `deploy/systemd`): `deploy/home/ai-digest-pull.sh`
  (for each name in `ssh ad-backup list` missing locally: `get` → extract into `<name>.partial` → `sha256sum -c` →
  rename → `ack`; then prune 14 daily + 8 weekly) and `deploy/home/ai-digest-pull.{service,timer}` (04:15 daily,
  `Persistent=true`, after `tailscaled`). Testable on the Mac with a fake `ssh` on `PATH` (pattern:
  `AI_DIGEST_RUN_TEST_PATH` in `ai-digest-run.sh` and its dry-run tests).
- The Pi side does not alarm itself (no mail credentials there); its silence surfaces as `pull_ok` stale on the
  server (§ 8).

### 7. Restore proof

- Automated: a Vitest test (temporary dirs only, profile § 4) that (1) builds a root with migrations applied and rows
  in `items`, `summaries`, `digests` (a sent week) and a `digest/` file, (2) runs `backup`, (3) copies the snapshot
  into a fresh temporary `AI_DIGEST_ROOT` (`data/ai-digest.db`, `sources.yaml`, `digest/`), (4) runs
  `check-sent` (expects `check: week=<label> sent at …`, exit 0) and `build-digest` (expects `already sent; nothing
  added`) through the real entry point, as in `src/core/run-check-sent.test.ts` › `describe("real entry point under
  tsx")` (`spawnSync(join(REPO, "node_modules/.bin/tsx"), [join(REPO, "src/core/cli.ts"), …])`). A deliberate break:
  corrupt one page of the snapshot → `integrity_check` fails and `backup` exits non-zero / the checksum check fails.
- Restore rule the runbook must state: stop the timers, remove `ai-digest.db-wal` and `ai-digest.db-shm` next to the
  target before placing the restored file (a stale WAL replayed onto a different file corrupts it), use an image
  whose migration count ≥ the snapshot's `user_version` (`migrate` refuses newer databases).
- Optional plan choice: a read-only `backup --verify <dir>` (sums, integrity, `user_version`) so the drill and the
  test share one check.
- Live drill (`[human]`, maintainer only): on the Mac, copy the newest snapshot from the Pi into an absolute
  temporary directory, `shasum -a 256 -c SHA256SUMS`, then `AI_DIGEST_ROOT=<abs path> pnpm run check-sent` and
  `pnpm run build-digest`; record the output in the runbook. Never `data/` (profile § 8: an empty
  `AI_DIGEST_ROOT` is refused since cdd0114).

### 8. Staleness signal

- Today: `mode_check` (`ai-digest-run.sh`) runs `timer_line` for the daily and friday timers and `stamp_line` for
  `last-daily-ok` (48 h); any failure sets exit ≥ 1 → `OnFailure=ai-digest-alert@%n.service` mails once. The check
  runs only `Fri 09:15` (catch-up Mon–Thu via `Persistent=true`).
- `ad-ops status` (`cmd_status` in `deploy/ops/ad-ops-root`) prints `app_tag`, `image`, `image_present`,
  `proxy_file`, `portal*` keys — no stamp key; `ad-ops runs` shows timer states and `run: mode=…` journal lines, so a
  `run: mode=backup …` line appears there without change.
- **Recommendation**: generalise `stamp_line` to a file + label + threshold; add `backup_ok` (48 h, root-owned
  stamp) and `pull_ok` (72 h, `ad-backup`-owned stamp, owner check = that user) lines and `timer_line
  ai-digest-backup.timer` to `mode_check`; the backup unit has `OnFailure=` like the others. Optionally add
  `backup_age_h=`/`pull_age_h=` to `ad-ops status` so preflight sees it. No new mail kind; the weekly check is the
  only periodic alarm (this avoids the gap of `2026-11-12-portal-walking-skeleton` follow-up #4).
- Limitation: weekly cadence → up to ~7 days before a silent stop is mailed (a failing backup run mails at once).
  Same accepted weakness as runbook § 15 ("Niezależna kontrola … na tym samym VPS").
- Rejected: a table in the backed-up database for backup state (cannot report its own loss; change.md "Migration
  expected? No" stands).

### 9. Maintainer / root steps (never the run)

Server, root: reinstall `deploy/` after the deploy (runbook § 15 order: `prod-verify` 0 first, Sat–Wed after 09:00);
`install -d -m 750 -o root -g ad-backup /opt/ai-digest/backups` (or the installer creates it — plan decision;
`install-ops.sh` today never creates data dirs); put the Pi's public key into `~ad-backup/.ssh/authorized_keys` with
`restrict,command=…,from="<Pi tailnet IP>"`; `systemctl enable --now ai-digest-backup.timer`; first run by hand
`systemctl start ai-digest-backup.service`.
Tailscale admin: ACL rule Pi → server:22.
Pi: account + directory (`df -h`), `ssh-keygen`, `known_hosts` for the server's tailnet name, install the pull script
and units, `systemctl enable --now`, first pull by hand.
Mac: the live restore drill (§ 7).

## Code References

- `src/core/db/open.ts` — `openDatabase` (WAL, migrate on open), `migrate` (refuses newer `user_version`)
- `src/core/cli.ts` — `main` command dispatch
- `src/core/run-build-digest.ts` — `runBuildDigest` (current week only; closed week early return)
- `src/core/run-send.ts` — `sendOneWeek` (mail composed from the stored `.md`)
- `src/core/run-check-sent.test.ts` — `describe("real entry point under tsx")`
- `deploy/systemd/ai-digest-run.sh` — `lock`, `step`, `HARDEN`, `mode_daily` (stamp write), `mode_check`,
  `stamp_line`, `timer_line`
- `deploy/systemd/units.test.ts` — "the directory holds exactly the eight units…"
- `deploy/systemd/*.timer` — schedule
- `deploy/ops/ad-ops`, `deploy/ops/ad-ops-root` (`cmd_status`, `cmd_runs`), `deploy/ops/install-ops.sh`,
  `deploy/ops/install-ops.test.sh`
- `node_modules/better-sqlite3/lib/methods/backup.js` — `backup`, `runBackup`
- `Dockerfile` — stage `runtime` (no `sqlite3`, user `node`, `AI_DIGEST_ROOT`)
- `deploy/README.md` — § 4, § 7, § 13, § 14, § 15

## Architecture Insights

- Everything privileged follows one shape: a validated shell entry point (shim or root wrapper), a fixed allowlist,
  stamps as root-owned one-line epoch files read with strict format checks, and units installed never-enabled by
  `install-ops.sh`, enabled by the maintainer.
- The engine container is unprivileged and stateless; the root wrapper owns everything outside `root/`. The backup
  keeps that split: the container makes and verifies the snapshot; the wrapper publishes it.

## Historical Context (from prior changes)

- `ai-digest-2-PLAN.md` — "backups of `data/` (nightly `sqlite3 .backup` + rsync)": nightly cadence **supported**;
  `sqlite3` CLI **contradicted** by the image (no binary); rsync **replaced** by a tar stream through a forced command.
- `context/archive/2026-11-09-transcript-home-proxy/plan.md` — Pi + tinyproxy, ACL server → Pi:8888 only.
- `context/archive/2026-11-12-portal-walking-skeleton/plan.md` — UFW default deny, `tailscale0` allowed.
- `context/foundation/prd-v2.md` — FR-016 Socrates resolution, Guardrails, Wymagania jakościowe na granicy portalu
  (same sentence as the roadmap F-02 outcome).

## Related Research

Not applicable (no earlier research on backups).

## Open Questions

- Pi free disk space and whether it can host an account with a key-only login: maintainer check (not on disk).
- Exact retention numbers (server 7; Pi 14 daily + 8 weekly) and the `pull_ok` threshold (72 h): plan decides.
- Whether `install-ops.sh` creates `/opt/ai-digest/backups` (it creates no data dirs today) — plan decides.
- Roadmap note (not this slice): S-01 may be the portal's first DB write → F-02 should precede it (`/10x-roadmap`).

## Proposed phase shape (for `/10x-plan`)

1. **Engine `backup` command + restore proof** — `src/core/db/backup.ts` (read-only open, `VACUUM INTO`, integrity,
   `user_version`, file set, `SHA256SUMS`), `src/core/run-backup.ts`, `cli.ts` branch; Vitest incl. the restore into
   a temp `AI_DIGEST_ROOT` and real-entry `check-sent`/`build-digest`. Driver: tdd.
2. **Wrapper mode `backup` + units + staleness** — `mode_backup` (lock, `step backup no no …`, publish, prune,
   `last-backup-ok`), `ai-digest-backup.{service,timer}` (03:30), `mode_check` `backup_ok` + timer line; dry-run tests
   in `ai-digest-run.test.ts`, `units.test.ts`, `systemd-analyze` in the container test. Driver: tdd.
3. **Pull account `ad-backup`** — shim (`list|get|ack`), sshd drop-in, `install-ops.sh`, `install-ops.test.sh`,
   `pull_ok` line in the check, optional `ad-ops status` keys, shellcheck. Driver: impl (container test).
4. **Home-device pull script + units** — `deploy/home/` script with verify/ack/prune, tested with a fake `ssh`.
   Driver: tdd.
5. **Runbook + docs + drill** — `deploy/README.md` new section (server, ACL, Pi, enable, restore procedure, drill),
   `AGENTS.md` command entry, `[human]` rows (install, first pull, live drill). Driver: impl.
