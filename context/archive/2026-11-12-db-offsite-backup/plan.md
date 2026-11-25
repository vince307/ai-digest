# Off-server database backup with a proven restore (M-2 F-02) — Implementation Plan

## Overview

A nightly, consistent snapshot of the engine's state (SQLite database, `sources.yaml`, `digest/*.md`) is taken on the
server by a new engine command `backup` under the wrapper's run lock, published by the root wrapper into a
root-owned store, and **pulled** by the maintainer's always-on home device (the Raspberry Pi that already serves as
the transcript proxy) through a narrow, no-sudo forced-command account `ad-backup`. A Vitest test proves a restore
end to end through the real CLI; the weekly check alarms when backups or pulls go stale. The run ships code that is
**inert until the maintainer installs and enables it**: production verify, the daily and Friday runs and the Friday
check behave exactly as today on a server that has not been reinstalled, and the check stays silent about backups
until the backup timer is enabled.

## Current State Analysis

- No backup code anywhere (`grep -ri backup src deploy scripts Dockerfile`), no `sqlite3` CLI in the image
  (`Dockerfile` stage `runtime`: Node 22, `better-sqlite3`, user `node` uid 1000, `AI_DIGEST_ROOT=/srv/ai-digest`).
- `openDatabase` (`src/core/db/open.ts`) sets WAL and runs `migrate`, which **writes** (`user_version`, pending
  migrations) and refuses a database newer than the code. A backup must never go through it.
- The engine runs only from systemd through `deploy/systemd/ai-digest-run.sh` (modes `daily`, `friday`, `check`,
  `portal`, `alert`): `lock` (`flock` on `$APP_DIR/.run.lock`), `step` (one hardened container, `HARDEN`, mount
  `$APP_DIR/root:/srv/ai-digest`, `secrets` yes/no), `stamp_line` (`last-daily-ok`, 48 h), `timer_line`, `mode_check`.
  Timers: daily 05:00, Friday 06:00/07:30, check Friday 09:15, all `Europe/Warsaw`, `Persistent=true`.
- Narrow accounts follow one pattern (`deploy/ops/`): forced-command shim (`ad-ops`), root helper with allowlist
  (`ad-ops-root`), sudoers rule, sshd `Match User` drop-in, all written by `install-ops.sh` and proven in
  `install-ops.test.sh` (Ubuntu 24.04 container, `ALL PASSED`). No command streams a file today.
- The Pi is on the tailnet; the Tailscale ACL lets the server reach only `<Pi>:8888` (runbook § 14); nothing connects
  from the Pi to the server today.
- `runBuildDigest` cannot re-render a closed week and `sendOneWeek` mails the stored `.md`, so `digest/` must be in
  the copy; `sources.yaml` is the source list until S-06 (research § 4).
- `context/foundation/lessons.md` does not exist; no lesson applies.

## Desired End State

- `pnpm run backup` (and `ai-digest-run backup` on the server) writes `<root>/backup-staging/ai-digest-<UTC
  yyyymmddThhmmssZ>/` holding `data/ai-digest.db` (a `VACUUM INTO` copy from a read-only connection, `integrity_check`
  = `ok`, `user_version` equal to the source's), `sources.yaml`, `digest/<YYYY>-W<ww>.md`, `meta` and `SHA256SUMS`;
  the live database file and its `user_version` are untouched.
- A snapshot directory is a valid `AI_DIGEST_ROOT`: `check-sent` and `build-digest` run against a restored copy
  through `tsx src/core/cli.ts` (Vitest).
- `ai-digest-backup.timer` (03:30 daily) → `ai-digest-run backup`: lock, `step backup no no …`, publish into
  `/opt/ai-digest/backups/<name>/` (`root:ad-backup`, dirs 0750, files 0640, checksums re-verified as root), keep 7,
  stamp `/opt/ai-digest/last-backup-ok`; `OnFailure=` mails like the other units. Installed, never enabled, by
  `install-ops.sh`.
- `ai-digest-run check`: when `ai-digest-backup.timer` is not `enabled` it prints `run: mode=check backup=not-enabled`
  and nothing about backups counts; once enabled it adds the backup timer line, `backup_ok=<N>h[ stale]|missing|invalid`
  (48 h) and `pull_ok=…` (72 h, stamp owned by `ad-backup`), any failure → exit ≥ 1 → the existing alarm mail.
- Account `ad-backup` with forced command `/usr/local/sbin/ad-backup` (`list`, `get <name>` = tar stream, `ack
  <name>`), no sudo rule, sshd drop-in `63-ai-digest-backup.conf`; proven in the container test.
- `deploy/home/` holds the Pi's pull script and units (fetch missing snapshots, verify `SHA256SUMS`, keep 30, ack the
  newest); runbook `deploy/README.md` § 17 lists every maintainer step, the restore procedure and the live drill.

### Key Discoveries:

- `VACUUM INTO` is consistent under a concurrent uncommitted writer, produces a self-contained `journal_mode=delete`
  file and refuses an existing target (research § 2 experiment); it accepts a bound parameter as its target.
- `user_version` of the live database can be **below** the code's migration count (a new image deployed before the
  next daily run migrates). The snapshot check is therefore "equal to the source's and not newer than the code", not
  "equal to the migration count".
- The staging tree lives inside `/opt/ai-digest/root`, owned by uid 1000 (possibly CoiledSpring's `deploy` user,
  follow-up `2026-11-08-vps-agent-ops` #6). The root wrapper must treat it as untrusted input when publishing (see
  Critical Implementation Details).
- The wrapper's existing tests run with `AI_DIGEST_RUN_DRY_RUN=1` and `AI_DIGEST_RUN_TEST_PATH` fakes
  (`deploy/systemd/ai-digest-run.test.ts`); `ad-ops.test.ts` runs the shim and root script with `AD_OPS_TEST_PATH`.
- `units.test.ts` "the directory holds exactly the eight units" and the installer's `UNITS` array pin the unit set;
  `mode_alert` allowlists unit names; `cmd_runs` (`ad-ops-root`) lists three timers and greps
  `^run: mode=(daily|friday|check|alert) `.
- The reinstall order of runbook § 15 applies: the new wrapper calls `backup`, which the old image does not know, so
  the reinstall comes after `prod-verify.sh <merge sha>` exit 0.

## What We're NOT Doing

- No change to `ad-ops-root` `cmd_status`, `ad-deploy-root`, `prod-verify.sh`, `prod-deploy.sh` or `deploy.yml`:
  production verify reads exactly what it reads today.
- No change to `HARDEN`, `step` or the daily/Friday modes (follow-up `2026-11-11-audit-fixes-batch` #10 stays
  untriggered); no new secret in `secrets.env` (#8: the backup step runs with `secrets=no`).
- No migration and no backup table: backup state lives in root-/account-owned stamp files (a table in the backed-up DB
  cannot report its own loss).
- No push from the server, no cloud bucket, no `rsync`/`rrsync`, no credential for the Pi on the server.
- No root action by the run on the server, the Pi or the Tailscale ACL; no live restore by the run.
- No alarm on the Pi (no mail credentials there); its silence surfaces as `pull_ok` stale on the server.
- No re-chown of `/opt/ai-digest/root` (follow-up `vps-agent-ops` #6 recorded, not fixed); no encryption of the copy
  (it stays on the owner's own device inside the tailnet).
- No weekly/monthly retention tier on the Pi (newest 30 only); no `backup --verify` command.
- No `/10x-roadmap` edit beyond the status sync (the S-01-may-write note is for the roadmap skill).

## Implementation Approach

Five coarse phases, each green on its own: the engine command with its restore proof first (the only part touching
the database), then its server wrapper/timer/check (inert until enabled), then the pull account, then the Pi's pull
script, then runbook, docs, follow-ups and the seam sweep. Every server-side change reaches production only through
the maintainer's reinstall; until then the merged image merely carries an extra command nobody calls.

## Critical Implementation Details

- **Never write the live database.** `src/core/db/backup.ts` opens the source with
  `new Database(path, { readonly: true, fileMustExist: true })` plus `busy_timeout`, never `openDatabase`, and runs
  `VACUUM INTO ?` with the target bound. The proof test uses a source at `user_version` below the migration count, so
  a regression to `openDatabase` would visibly migrate it. Tests never touch `data/` (temporary roots only).
- **Untrusted staging.** The wrapper (root) publishes only: the staging entry must be a real directory (not a
  symlink) named `^ai-digest-[0-9]{8}T[0-9]{6}Z$`, and it is the only such entry; it copies only the fixed file set
  (`data/ai-digest.db`, `sources.yaml`, `meta`, `SHA256SUMS`, `digest/` entries matching `^[0-9]{4}-W[0-9]{2}\.md$`)
  with `cp -P` (a symlink source is copied as a link, never followed) into a root-owned `mktemp -d` under
  `/opt/ai-digest/backups/`, refuses the publish if any source entry is not a regular non-symlink file before the copy
  (a FIFO or device would block `cp`) or any destination entry is a symlink or not a regular file, then validates
  `SHA256SUMS` itself before handing it to `sha256sum`: every line must match
  `^[0-9a-f]{64}  (data/ai-digest\.db|sources\.yaml|meta|digest/[0-9]{4}-W[0-9]{2}\.md)$` and the listed names must be
  exactly the copied file set (no absolute path, no `..`, nothing missing or extra — root never hashes a path the
  uid-1000 tree chose), then re-runs `sha256sum -c --strict SHA256SUMS` on the copy, sets owner/mode, and only then
  renames it to the final name. Removing the staging tree uses `rm -rf` on the fixed path (does not follow links).
  The sweep of leftover `backups/.partial.*` directories runs in `mode_backup` after the lock, not in the shared
  `lock` function (daily/Friday/check code paths stay byte-identical).
- **Check gating keeps production quiet.** In `mode_check`, the backup lines run only when `systemctl is-enabled
  ai-digest-backup.timer` prints `enabled`; anything else prints `run: mode=check backup=not-enabled` and leaves
  `live` unchanged. The maintainer enables the timer as the **last** setup step, after the first pull was acked, so
  the first check after enabling already finds both stamps.
- **Lock timing.** Backup lock wait 600 s, step timeout 300 s (+30 s kill-after); `TimeoutStartSec=20min` on the
  service covers lock + step + publish. 03:30 lies outside every other slot and exists on both DST change days.

## Phase 1: Engine `backup` command and the automated restore proof

Driver: tdd
Driver why: no backup store or command exists; restore, read-only and corruption tests can fail first.
Full e2e in phase gate: no

### Overview

A new engine command produces a verified, self-contained snapshot directory that is itself a valid
`AI_DIGEST_ROOT`; tests prove the live file stays untouched and a restored copy works through the real CLI.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/db/backup.test.ts` (new), `src/core/run-backup.test.ts` (new)

**Intent**: Store level: a populated WAL database (rows in `items`, `summaries`, `digests` with a sent week) with a
second connection holding committed-but-uncheckpointed rows and an open uncommitted write → the snapshot has the
committed rows, not the uncommitted one, `integrity_check` ok, `journal_mode` `delete`; a source at `user_version`
below the migration count keeps its `user_version`, size and mtime and gets no `-wal` created by us beyond SQLite's
own read; a target that exists is refused; an injected verify failure (corrupt page via a seam) yields an error and
leaves no file under the final name. Command level: `backup` on a temp root writes exactly the fixed file set,
`SHA256SUMS` matches every file (and lists all of them), `meta` has `user_version=` and counts; missing database →
exit 2; an argument → usage exit 2; stale `backup-staging/` content is cleared first. Restore: copy the snapshot dir
to a second temp dir, run `check-sent` (expects `check: week=<label> sent at …`, exit 0) and `build-digest` (expects
`already sent; nothing added`) through `node_modules/.bin/tsx src/core/cli.ts` with `AI_DIGEST_ROOT` set (pattern
`run-check-sent.test.ts` › `describe("real entry point under tsx")`). The restore must fail without each copied
part: the restored root's `sources.yaml` and every `digest/*.md` are byte-equal to the originals and `sources.yaml`
loads through the engine's config reader (`src/core/config/`), so a snapshot missing the database (`not built`), the
digest files or the source list goes red. The tsx child uses the real clock: seed the `digests` row for the week
label computed at test time with `src/core/digest/week.ts` and recompute it after the spawn (a Sunday-midnight
crossing retries once instead of flaking). The lower-`user_version` source is built genuinely with
`migrate(db, <temp dir holding the first N-1 migration files>)`, so its schema matches its version.

#### 2. Snapshot store

**File**: `src/core/db/backup.ts` (new)

**Intent**: Read-only open, `VACUUM INTO` a fresh path, re-open the copy read-only, require `integrity_check` = `ok`
and `user_version` equal to the source's and ≤ the migration count; return `{ userVersion, bytes, counts }`.

**Contract**: `snapshotDatabase(sourcePath: string, targetPath: string): SnapshotInfo` throws on any failure and
removes a partial target. The migration count comes from the same directory `migrate` reads (export a small helper
from `open.ts` rather than a second directory listing).

#### 3. Command

**File**: `src/core/run-backup.ts` (new), `src/core/cli.ts`

**Intent**: `backup` (no argument): clear `<root>/backup-staging/`, build `<name>.partial/` (database via the store,
`sources.yaml` required, `digest/*.md` matching the week pattern, `meta`, `SHA256SUMS` last, two-space
`sha256sum` format), rename to `<name>/`, print one line. Lazy-imported in `cli.ts` like `check-sent`; added to the
usage line.

**Contract**: stdout `backup: name=<name> user_version=<n> integrity=ok db_bytes=<n> files=<n>`; stderr
`backup: failed | <cause>`. Exit 0 created and verified; 1 the copy failed verification (integrity or version; no
directory left under the final name); 2 usage, no database, no `sources.yaml`, or a write error. No secret, no
network, no `.env` value needed.

#### 4. Image smoke

**File**: `scripts/image-smoke.sh`

**Intent**: Under the server's container flags (`--read-only`, uid 1000, mounted temp root), `build-digest` then
`backup` succeed and the staging dir holds `SHA256SUMS` and `data/ai-digest.db`; prints
`PASS: backup in the image: snapshot verified`.

### Success Criteria:

#### Automated Verification:

- Red first: the new `backup.test.ts` and `run-backup.test.ts` cases fail before the implementation, other files pass
- Green: `node_modules/.bin/vitest run src/core` passes (sandbox disabled: spawns `tsx`)
- Deliberate breaks, each red then restored: open the source with `openDatabase` (meta-check: the source is at a lower `user_version`, so the test sees a migration — it proves read-only, not just "no error"); replace `VACUUM INTO` by a file copy of the main file (meta-check: red only because committed rows sit in the WAL — the test must keep them uncheckpointed); skip the integrity check (the corruption seam test goes red); leave `digest/` out of the snapshot (meta-check: the restore test, not only the file-set test, goes red — it proves the restore needs the copied files)
- `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` prints `PASS: backup in the image: snapshot verified` and `ALL PASSED` (sandbox disabled)
- shellcheck command from AGENTS.md exits 0
- Local gate green (contract § Verification + `scripts/portal-local.sh smoke 3100`; Vitest baseline 54 files + 2)

#### Manual Verification:

- [reviewer] `backup.ts` never calls `openDatabase` or `migrate`; nothing under `data/` was created or changed by the phase (`git status --ignored data/` unchanged)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> image` ends `ALL PASSED` (seen in `scripts/ci-local.sh --log cf2af52e34dddf1e11ca913e465d73575ca4c53c image`) and includes the new backup PASS line

---

## Phase 2: Wrapper mode `backup`, its timer, and the gated staleness check

Driver: tdd
Driver why: no backup mode, unit or check line exists; `ai-digest-run.test.ts` and `units.test.ts` dry-run cases can fail first.
Full e2e in phase gate: no

### Overview

The root wrapper runs the command nightly under the run lock, publishes the snapshot into a root-owned store readable
by `ad-backup`, prunes and stamps; the weekly check reports backup and pull freshness only once the timer is enabled.

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/systemd/ai-digest-run.test.ts`, `deploy/systemd/units.test.ts`

**Intent**: `backup` mode: lock with 600 s; one container `ai-digest-run-backup` with exactly `HARDEN`, the root
mount, **no** `--env-file`, no proxy, argv `backup`; on exit 0 the staging snapshot appears under `backups/<name>`
with the fixed file set, the staging dir is gone, `last-backup-ok` is one epoch line (mode 600), line `run:
mode=backup published=<name> kept=<n>`; eight existing snapshots → seven kept (oldest removed, non-matching names
untouched); step exit ≠ 0 → nothing published, no stamp, exit = step exit; a symlink anywhere in the staging snapshot,
two staging snapshots, a bad name, a checksum mismatch, a FIFO in place of a file, a `SHA256SUMS` line naming an
absolute path, a `..` path or a file outside the fixed set, a file missing from `SHA256SUMS`, or a missing `backups`
dir → no publish, no stamp, exit 3; leftover `backups/.partial.*` dirs are swept only by the backup mode.
Check: timer not enabled → `backup=not-enabled`, exit and other lines as today; enabled → backup timer line,
`backup_ok` and `pull_ok` lines with the 48 h / 72 h thresholds, missing/stale/invalid/foreign-owner stamps → exit 1.
Alert accepts `ai-digest-backup.service`. Daily and Friday argv and lines unchanged (existing tests stay green
untouched). Units: ten units; `ai-digest-backup.service` oneshot, `ExecStart=/usr/local/sbin/ai-digest-run backup`,
`OnFailure=`, `SyslogIdentifier=ai-digest-run`, `TimeoutStartSec=20min`; timer `*-*-* 03:30 Europe/Warsaw`,
`Persistent=true`.

#### 2. Wrapper, units, installer

**File**: `deploy/systemd/ai-digest-run.sh`, `deploy/systemd/ai-digest-backup.service` (new),
`deploy/systemd/ai-digest-backup.timer` (new), `deploy/ops/install-ops.sh`

**Intent**: `mode_backup` per Critical Implementation Details (it sweeps leftover `backups/.partial.*` directories
after taking the lock; `lock` itself is unchanged); `stamp_line` generalised to file, label, threshold and expected owner (`last-daily-ok` behaviour and
line text unchanged); `mode_check` gains the gated block; header and usage document the mode. `install-ops.sh` adds
both units to `UNITS` (still never enables).

**Contract**: new line formats `run: mode=backup published=<name> kept=<n>`, `run: mode=check backup=not-enabled`,
`run: mode=check backup_ok=<N>h[ stale]|missing|invalid`, `run: mode=check pull_ok=<N>h[ stale]|missing|invalid`.
Exit codes as the other modes (0/1/2 step, 3 wrapper). The pull stamp path is `/var/lib/ad-backup/last-pull` (owner
`ad-backup`; dry-run: invoking user).

### Success Criteria:

#### Automated Verification:

- Red first: the new wrapper and unit cases fail before the implementation, other files pass
- Green: `deploy/systemd` and `deploy/ops` tests pass (sandbox disabled)
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED` incl. `PASS: systemd units installed and verified` (sandbox disabled)
- Deliberate breaks, each red then restored: check printing backup lines with the timer disabled (meta-check: this is the case that keeps the un-reinstalled-then-reinstalled server quiet); backup step given `secrets.env`; publish following a symlink in staging; `SHA256SUMS` line with an absolute path accepted; prune keeping 8; stamp written after a failed step
- shellcheck command from AGENTS.md exits 0
- Local gate green (Vitest baseline 54 files + 2 from Phase 1, +0 here; tests + delta)

#### Manual Verification:

- [reviewer] `HARDEN`, `step`, `lock`, `mode_daily`, `mode_friday` unchanged in the diff; `daily_ok` line text unchanged
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has `PASS: systemd units installed and verified` and `ALL PASSED` — both seen in `scripts/ci-local.sh --log cf2af52e34dddf1e11ca913e465d73575ca4c53c ops-check`

---

## Phase 3: Pull account `ad-backup` (forced command, no sudo)

Driver: tdd
Driver why: no `ad-backup` shim or account exists; a Vitest shim test and the container test can fail first.
Full e2e in phase gate: no

### Overview

The home device reaches the server only as `ad-backup`, which can list, stream and acknowledge snapshots and nothing
else; it has no sudo rule, cannot write or delete snapshots, and its sshd config is forced like `ad-ops`.

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/ops/ad-backup.test.ts` (new), `deploy/ops/install-ops.test.sh`

**Intent**: Shim (run with a test store dir and test stamp path): `list` prints valid names oldest first and skips
other entries; `get <name>` writes a tar of exactly that directory to stdout (readable by `tar -t`); `get ../x`,
`get` with a bad or absent name, extra words, metacharacters, empty command → exit 2 and a `logger -t ad-backup`
line; `ack <name>` of an existing snapshot writes one epoch line atomically; `ack` of an absent one → exit 2, stamp
unchanged; `help` lists the verbs. Container test: user `ad-backup` exists without password, no `/etc/sudoers.d`
rule for it, `sudo -l -U ad-backup` grants nothing, drop-in forces `/usr/local/sbin/ad-backup` with forwarding and TTY
off, effective sshd config of `ops`, `root`, `ad-ops`, `ad-deploy` unchanged, `/opt/ai-digest/backups` is
`root:ad-backup 750`, `/var/lib/ad-backup` is owned by `ad-backup`, `get` of a fixture snapshot piped to `tar -t`
works through the forced command, `scp -t` is refused, second run `no changes`, CoiledSpring fixture identical.
`deploy/ops/ad-ops.test.ts` › `runs`: `cmd_runs` lists `ai-digest-backup.timer` as a fourth timer line and its journal
grep keeps `run: mode=backup ` lines (`status` output unchanged).

#### 2. Shim and installer

**File**: `deploy/ops/ad-backup` (new), `deploy/ops/install-ops.sh`, `deploy/ops/ad-ops-root` (`cmd_runs` only),
`scripts/ci-local.sh` (`ops-check` shellcheck `case` list), `.github/workflows/image.yml` (job `ops-check` shellcheck
file list)

**Intent**: `cmd_runs` gains the backup timer and `backup` in its mode grep (`cmd_status` untouched). Both CI
shellcheck file lists gain `deploy/ops/ad-backup` (otherwise the shim is never linted in CI; `deploy/home/*.sh` is
already matched by the `deploy/*.sh` pattern in both). Shim with the `ad-ops` validation (character allowlist, word limit, C locale, `logger` on rejection) but
no sudo: it serves the three verbs itself from `/opt/ai-digest/backups` (`tar -C … -cf - <name>`) and writes the
stamp in `/var/lib/ad-backup/` (`mktemp` + `mv`). Installer: user and group `ad-backup`, `~/.ssh` with empty
`authorized_keys`, the shim, drop-in `/etc/ssh/sshd_config.d/63-ai-digest-backup.conf` with the same snapshot/restore
guard as the other two drop-ins, `/opt/ai-digest/backups` and `/var/lib/ad-backup`, and a closing note when
`authorized_keys` is empty (pointing at runbook § 17).

**Contract**: verbs `list | get <name> | ack <name> | help`; names `^ai-digest-[0-9]{8}T[0-9]{6}Z$`; exit 0 ok, 2
rejected/usage, 3 store missing. Test hooks only under an explicit dry-run variable (like `AD_OPS_DRY_RUN`), which
`ForceCommand` cannot set.

### Success Criteria:

#### Automated Verification:

- Red first: `ad-backup.test.ts` fails before the shim exists; other files pass
- Green: `deploy/ops` tests pass; `install-ops.test.sh` in Docker ends `ALL PASSED` with the new ad-backup PASS lines (sandbox disabled)
- Deliberate breaks, each red then restored: `get ../x` accepted; a sudo rule installed for `ad-backup` (meta-check: the container test, not the Vitest shim test, is what catches it); `ack` without the name check; drop-in without `DisableForwarding yes`
- shellcheck (with `deploy/ops/ad-backup` added to the file list, as in `scripts/ci-local.sh` and `image.yml`) exits 0; `git grep -c 'deploy/ops/ad-backup' scripts/ci-local.sh .github/workflows/image.yml` finds both
- Local gate green (Vitest baseline 54 files + 3; tests + delta)

#### Manual Verification:

- [reviewer] `ad-backup` can read but not write or delete snapshots; no sudoers file for it; no new secret anywhere
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has `PASS: second run: no changes` and `ALL PASSED` — both seen in `scripts/ci-local.sh --log cf2af52e34dddf1e11ca913e465d73575ca4c53c ops-check`

---

## Phase 4: Home-device pull script and its units

Driver: tdd
Driver why: no `deploy/home/` exists; a Vitest test with a fake `ssh` can fail first.
Full e2e in phase gate: no

### Overview

The Pi fetches every snapshot it does not hold, verifies it before keeping it, prunes to 30 and acknowledges the
newest it holds, so the server's `pull_ok` means "the off-server copy is current and verified".

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/home/ai-digest-pull.test.ts` (new)

**Intent**: With a fake `ssh` on `PATH` serving a fixture store (tar built by the test): new snapshots are extracted
through `<name>.partial`, verified with the checksum tool, renamed, and the newest is acked; an already-held snapshot
is not fetched again; a checksum mismatch, an extra file not in `SHA256SUMS`, a symlink or a path outside `<name>/`
in the tar → that snapshot is discarded, not acked, exit 1; `ssh` unreachable (exit 255) → exit 3, nothing changed;
31 held → 30 kept (oldest removed, foreign files untouched); a bad name from `list` is ignored.

#### 2. Script and units

**File**: `deploy/home/ai-digest-pull.sh` (new), `deploy/home/ai-digest-pull.service` (new),
`deploy/home/ai-digest-pull.timer` (new), `deploy/systemd/units.test.ts` or the new test (static unit checks)

**Intent**: Bash 3.2-compatible script; host is the fixed ssh alias `ai-digest-backup` (the Pi user's
`~/.ssh/config` names the server, user `ad-backup` and key — nothing about the host in the repo); destination
`AI_DIGEST_PULL_DIR` (default `$HOME/ai-digest-backups`); checksum via `sha256sum` or `shasum -a 256`. Units: oneshot
service as the unprivileged Pi user, `After=`/`Wants=` `tailscaled.service network-online.target`; timer daily 04:15
`Persistent=true`.

**Contract**: lines `pull: name=<name> verified`, `pull: name=<name> rejected | <cause>`, `pull: held=<n> new=<n>
pruned=<n> acked=<name|none>`. Exit 0 all ok (also nothing new), 1 some snapshot rejected, 2 usage, 3 server
unreachable.

### Success Criteria:

#### Automated Verification:

- Red first: the pull test fails before the script exists; other files pass
- Green: the pull test passes on the Mac (bash 3.2, `shasum`) and in the CI gate container (sandbox disabled locally)
- Deliberate breaks, each red then restored: skip the checksum verification; ack before verification; accept a symlink from the tar (meta-check: the fixture tar really contains the symlink, so the test proves the refusal, not tar's default)
- shellcheck (with `deploy/home/*.sh` covered by the `deploy/*.sh` glob or added explicitly) exits 0
- Local gate green (Vitest baseline 54 files + 4; tests + delta)

#### Manual Verification:

- [reviewer] The script needs no root, holds no server address, and acks only after a verified copy exists

---

## Phase 5: Runbook, docs, follow-ups, seam sweep and owner rows

Driver: impl
Driver why: runbook, agent docs and follow-up bookkeeping plus a diff review; no new logic.
Full e2e in phase gate: no

### Overview

Everything the maintainer must do (server, Tailscale, Pi, enable, drill) and the restore procedure are written down;
the docs name the new command and files; the seam sweep removes stale comments and duplicates.

### Changes Required:

#### 1. Runbook

**File**: `deploy/README.md` (new § 17 „Kopia bazy poza serwerem (M-2 F-02)”, § 1 listing, § 15 table)

**Intent**: Order: (1) deploy of the merge sha verified; (2) reinstall `deploy/` in the § 15 window (`changed:` for
`ai-digest-run`, the two backup units, `ad-backup`, the drop-in; `done`); (3) Tailscale ACL: Pi → server tailnet IP
port 22 only; (4) Pi: `df -h`, unprivileged user, `ssh-keygen -t ed25519`, `~/.ssh/config` alias `ai-digest-backup`
(HostName = server's tailnet name, `User ad-backup`, `IdentitiesOnly yes`, `StrictHostKeyChecking yes`),
`known_hosts` from the server's host key, install script and units from `deploy/home/`; (5) server: the Pi key in
`~ad-backup/.ssh/authorized_keys` with `restrict,command="/usr/local/sbin/ad-backup",from="<IP Pi w tailnecie>"`;
(6) first backup by hand `systemctl start ai-digest-backup.service` → `run: mode=backup published=…`; (7) first pull
by hand on the Pi → `acked=<name>`; (8) `systemctl enable --now ai-digest-backup.timer`, Pi `systemctl enable --now
ai-digest-pull.timer`; (9) proof: `systemctl start ai-digest-check.service` → `backup_ok`/`pull_ok` lines, no alarm.
Restore procedure: stop timers (and the portal), keep the broken files aside, remove `ai-digest.db-wal`/`-shm` before
placing the restored `data/ai-digest.db`, `sources.yaml`, `digest/`, `chown -R 1000:1000`, image whose migration
count ≥ the snapshot's `user_version` (from `meta`), `check-sent` through `ai-digest-run check`, re-enable. Live drill
on the Mac: copy the newest Pi snapshot to an absolute temp dir, `shasum -a 256 -c SHA256SUMS`,
`AI_DIGEST_ROOT=<abs path> pnpm run check-sent` and `pnpm run build-digest`; record date and output lines in § 17.
Placeholders only (`<IP Pi w tailnecie>`, `<host>.<tailnet>.ts.net`); no address in the repo.

#### 2. Agent docs

**File**: `AGENTS.md`

**Intent**: `pnpm run backup` command entry (output line, exit codes, read-only rule, snapshot layout); project
structure: `src/core/db/backup.ts`, `run-backup.ts`, `deploy/home/`, `ad-backup`, ten units, `last-backup-ok`; shellcheck
file list gains `deploy/ops/ad-backup` (and `deploy/home/*.sh` if not covered).

#### 3. Follow-ups

**File**: `context/changes/db-offsite-backup/follow-ups/review-fixes.md` (new)

**Intent**: (a) a backup timer never enabled stays silent — make `backup=not-enabled` an alarm once § 17 is done
(`Trigger: S-04 or S-06 planning`); (b) weekly-only detection of a silent stop (`Trigger: an incident where backups
stopped unnoticed > 3 days`); (c) Pi retention tiers (`Trigger: database > 50 MB or a restore needing a copy older
than 30 days`); (d) `ad-ops status` backup keys for preflight (`Trigger: the next change to cmd_status`).

#### 4. Seam sweep (all phases)

**Intent**: Read the diff of Phases 1–4 for duplicated helpers (a second stamp reader, a second name regex not shared
between wrapper and shim, a second migration-count listing), stale comments (headers of `ai-digest-run.sh`,
`install-ops.sh` unit count and account list, `units.test.ts` "eight units", `image-smoke.sh` header, `cmd_runs`
mode list) and stale docs (`deploy/README.md` § 1, § 15 "osiem"), fix them in place; list findings in handoff §3.
(`cmd_runs` itself changes in Phase 3, under test.)

### Success Criteria:

#### Automated Verification:

- `validate-rule-files.sh` PASS; deliberate break: a bogus path `deploy/home/nothing.sh` in `AGENTS.md` makes it FAIL, restored
- No address leaked: `git grep -n -E '100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.[0-9]+\.[0-9]+' -- deploy AGENTS.md` finds only documented placeholders (none)
- Seam sweep done: findings and fixes listed in handoff §3; `grep -rn 'eight units\|osiem' deploy/ops/install-ops.sh deploy/systemd/units.test.ts deploy/README.md` finds nothing stale
- Follow-ups file has at least 4 `Trigger:` lines
- Scope: `git diff --name-only 544f14e..HEAD` lists only files named in this plan (plus `context/changes/db-offsite-backup/`, `context/foundation/roadmap.md`)
- Local gate green (contract § Verification + portal smoke; Vitest baseline 54 files + 4)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` shows `Test Files` passed with none failed (seen as `Test Files  54 passed (54)` in `scripts/ci-local.sh --log cf2af52e34dddf1e11ca913e465d73575ca4c53c gate`); expected 58 files
- [human] Confirm decisions against the PRD/roadmap literal text: the off-server target is the home Raspberry Pi pulling over the tailnet (D1) with daily 03:30, 7 kept on the server and 30 on the Pi (D4); F-02 merges with backups **inert** until rows 5.9–5.14 are done, so "the database has a regular off-server copy with a proven restore" is true only after them — S-04 and S-06 (first portal writes) must not start before row 5.14; the check reports a never-enabled backup as `backup=not-enabled` without alarm (D5); a silent stop is mailed only by the weekly check (D6)
- [human] After the deploy of the merge sha (`scripts/prod-verify.sh <merge sha>` exit 0 first), in the § 15 window: reinstall `deploy/` (§ 17 steps 1–2): `install-ops.sh` ends `done` with `changed:` for `ai-digest-run`, the backup units and `ad-backup`; `systemctl list-timers 'ai-digest-*'` shows the old timers still enabled and the backup timer not enabled; the next Friday check prints `backup=not-enabled` and no alarm
- [human] Tailscale ACL: Pi → server tailnet IP, port 22 only (§ 17 step 3); from another tailnet host `ssh ad-backup@<server>` is refused
- [human] Pi setup (§ 17 step 4): free space checked, user, key, ssh alias, `known_hosts`, script and units installed; server: Pi key in `~ad-backup/.ssh/authorized_keys` with `restrict,command=…,from=…` (step 5)
- [human] First backup and first pull by hand (§ 17 steps 6–7): `run: mode=backup published=<name> kept=1`; on the Pi `pull: name=<name> verified` and `acked=<name>`; `ls -l /var/lib/ad-backup/last-pull` fresh
- [human] Enable both timers (§ 17 step 8) and prove the check (step 9): `ai-digest-check.service` prints the backup timer line `enabled=enabled active=active`, `backup_ok=<h>h`, `pull_ok=<h>h`, no alarm mail; after the next night, a second snapshot on the server and on the Pi
- [human] Live restore drill on the Mac from the Pi copy (§ 17 drill): checksums ok, `check-sent` prints the last sent week `sent at …`, `build-digest` prints `already sent; nothing added` or builds the current week from the copy only; date and output recorded in § 17
- [human] Roadmap: `/10x-roadmap` records that S-04/S-06 wait for rows 5.9–5.14 and checks whether S-01 writes to the database (then S-01 waits too)

---

## Testing Strategy

### Unit Tests:

- `src/core/db/backup.test.ts`: consistency under a concurrent writer, read-only source, refused existing target,
  corruption seam.
- `src/core/run-backup.test.ts`: file set, checksums, `meta`, usage and missing-input exits, staging cleanup, restore
  through the real entry point.
- `deploy/systemd/ai-digest-run.test.ts`: backup mode argv, publish rules, prune, stamp, check gating and lines.
- `deploy/systemd/units.test.ts`: the two backup units; ten units.
- `deploy/ops/ad-backup.test.ts`: verbs, rejections, ack.
- `deploy/home/ai-digest-pull.test.ts`: fetch, verify, reject, prune, ack, unreachable.

### Integration Tests:

- `scripts/image-smoke.sh` backup block (CI job `image`).
- `install-ops.test.sh` in Docker with `systemd-analyze verify` and the forced-command `get` (CI job `ops-check`).

### Manual Testing Steps:

1. The maintainer's § 17 steps and proofs (`[human]` rows 5.9–5.13).
2. The live restore drill (row 5.14).

## Performance Considerations

The database is ~0.5 MB today; `VACUUM INTO` of 5 MB took 13 ms in the experiment, so the step is dominated by the
container start. Thirty copies on the Pi and seven on the server are a few tens of MB. Size grows with `post_texts` and
`transcripts` (follow-up "Data retention against FR-014", trigger S-04).

## Migration Notes

No database migration. Rollout is safe in both orders: an un-reinstalled server never calls `backup` (the image only
gains a command); a reinstalled server with the timer not enabled runs no backup and the check prints
`backup=not-enabled`. Rollback: `systemctl disable --now ai-digest-backup.timer` (and the Pi timer); an image rollback
below this slice makes a manual `ai-digest-run backup` fail with the engine's usage exit 2 (alarm), nothing else.

## References

- Research: `context/changes/db-offsite-backup/research.md`
- Identity and claim table: `context/changes/db-offsite-backup/change.md`
- Roadmap: `context/foundation/roadmap.md` § F-02; PRD: `context/foundation/prd-v2.md` FR-016, Wymagania jakościowe na granicy portalu
- Patterns: `deploy/systemd/ai-digest-run.sh` (`lock`, `step`, `stamp_line`, `timer_line`, `mode_check`, `mode_daily` stamp write); `deploy/ops/ad-ops` + `install-ops.sh` (forced-command account); `src/core/run-check-sent.test.ts` › "real entry point under tsx"
- Format example: `context/archive/2026-11-12-portal-walking-skeleton/plan.md`

## Open Risks & Assumptions

- The Pi may lack space or an account the maintainer wants to give; snapshots are small (row 5.11 checks `df -h`).
- Until rows 5.9–5.14 are done there is no off-server copy; the gate for S-04/S-06 is a `[human]` row, not code.
- A compromised Pi key can fake acks (`pull_ok` fresh with no copy); it cannot read anything but snapshots or write
  the store. Accepted.
- uid 1000 (possibly CoiledSpring's `deploy`) can already write the live database; the publish rules stop it from
  using the root wrapper to read or chown other files, not from corrupting the data itself (follow-up
  `vps-agent-ops` #6).
- `sha256sum --strict` and `cp -P` are GNU coreutils behaviours on the server; the dry-run tests on the Mac need a
  `sha256sum` shim on the test `PATH` (Phase 2).
- A server off for more than 7 days loses the oldest snapshots before the Pi sees them; the newest is always pulled.

## Known risks

From the plan review (`reviews/plan-review.md`), accepted rather than fixed:

- **Disk on the shared server is bounded by count, not size** (F7): 7 snapshots + one staging copy ≈ 8× the database
  (~4 MB today). No free-space guard before `VACUUM INTO`; a database near the follow-up (c) threshold of 50 MB means
  ~400 MB on a disk CoiledSpring shares. Revisit with follow-up (c) or the "Data retention against FR-014" follow-up.
- **Read-only open leaves `-wal`/`-shm` behind** (F8): a read-only connection on a WAL database may create an empty
  `-wal` and a `-shm` (owned by uid 1000, the same as the engine) when none exist at 03:30; it cannot checkpoint. The
  next engine open handles both; the Phase 1 test asserts the main file's bytes, size and mtime, not the side files.

## Autonomous decisions

- **D1 — Target: the home Raspberry Pi, pulling over the tailnet** (owner input left it open). Rejected: push from
  the server (a credential on the shared server that can overwrite the store), a cloud bucket (new account and secret,
  not offered), the maintainer's Mac (not always on). Would change: the maintainer naming another target, or the Pi
  being unable to host an account/disk space — then the same `ad-backup` account serves any puller.
- **D2 — `VACUUM INTO` from a read-only connection, inside the engine image, as a new CLI command.** Rejected:
  `Database#backup` (copies the WAL flag, overwrites in place), a host `sqlite3` (root install), `cp` (inconsistent
  under WAL). Would change: a database large enough to need incremental copies.
- **D3 — Scope: database + `sources.yaml` + `digest/`, snapshot laid out as an `AI_DIGEST_ROOT`.** Why: closed weeks
  cannot be re-rendered and `send` mails the stored file; the layout makes the drill a plain `AI_DIGEST_ROOT`.
  Would change: a re-render command for past weeks, or S-06 moving sources into the database.
- **D4 — Cadence and retention: daily 03:30 (RPO ≈ 24 h), server keeps 7, Pi keeps 30.** PRD silent on frequency.
  Rejected: a step at the end of `mode_daily` (would tie backup to the daily alert rule and miss Friday's `sent_at`
  until Saturday); a weekly tier on the Pi (date math in bash 3.2 for little gain). Would change: portal writes
  (S-04) making a day of loss too much (then a second slot), or the database growing past ~50 MB.
- **D5 — Check gated on the backup timer being enabled; `backup=not-enabled` never alarms.** Why: production must
  stay green on a server that is not reinstalled or not yet set up (step prompt); the maintainer enables the timer last.
  This deviates from the roadmap outcome's literal "regular copy exists" at merge time → `[human]` row 5.8 and
  follow-up (a). Would change: § 17 done — then the follow-up turns `not-enabled` into an alarm.
- **D6 — Staleness through the weekly check (backup 48 h, pull 72 h) + `OnFailure=` of the backup unit; no new mail
  kind, no `ad-ops status` keys, no DB table.** Why: reuses the one alarm path; status/verify stay byte-identical for
  production. Would change: the maintainer wanting faster detection of a silent stop (follow-up (b)), or preflight
  needing backup age (follow-up (d)).
- **D7 — The installer creates `/opt/ai-digest/backups` and `/var/lib/ad-backup`** (it created no data dirs before).
  Why: both belong to the account it installs; the container test proves owner and mode. Would change: the maintainer
  preferring a different disk for the store (then a runbook step and a configurable path).
- **D8 — `ad-backup` has no sudo; the shim serves files itself through group read access.** Why: the smallest
  privilege that works; the Pi copies stay out of the server's reach. Would change: snapshots needing root to read
  (they do not).
- **D9 — Pull ack = the newest snapshot the Pi holds verified, sent every run.** Why: `pull_ok` then means "the
  off-server copy is current", not "a transfer happened". Would change: nothing foreseeable.
- **D10 — Five phases (tdd ×4, impl ×1), complexity HIGH, 0 questions asked** (autonomous run; research, change.md
  and owner inputs settle every product question). Would change: a plan review asking to split Phase 2 (wrapper +
  check) or merge Phases 3 and 4.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Engine `backup` command and the automated restore proof

#### Automated

- [x] 1.1 Red first: new backup store and command tests fail, other files pass — 35d08bb
- [x] 1.2 Green: src/core tests pass including the restore through the real entry point — 35d08bb
- [x] 1.3 Deliberate breaks (openDatabase on the source, plain file copy, integrity check skipped, digest/ left out) go red and are restored — 35d08bb
- [x] 1.4 Image build and image-smoke print the backup PASS line and ALL PASSED — 35d08bb
- [x] 1.5 shellcheck exits 0 — 35d08bb
- [x] 1.6 Local gate green (baseline + 2 files + delta) — 35d08bb

#### Manual

- [x] 1.7 [reviewer] backup.ts never opens the live database for writing; data/ untouched — e3ba5ee (impl-review: no openDatabase/migrate call; data/ mtimes unchanged since 2026-11-11)
- [x] 1.8 [reviewer] (CI at ship) image log ends ALL PASSED and includes the backup PASS line — CI ci-local@2468b94

### Phase 2: Wrapper mode `backup`, its timer, and the gated staleness check

#### Automated

- [x] 2.1 Red first: new wrapper and unit cases fail, other files pass — 9607bbb
- [x] 2.2 Green: deploy/systemd and deploy/ops tests pass — 9607bbb
- [x] 2.3 install-ops.test.sh in Docker ends ALL PASSED with systemd units verified — 9607bbb
- [x] 2.4 Deliberate breaks (ungated check, secrets to backup, symlink followed, absolute path in SHA256SUMS, prune keeps 8, stamp after failure) go red and are restored — 9607bbb (the pre-copy non-regular-file check alone stays green: independent layers catch it; see handoff §3)
- [x] 2.5 shellcheck exits 0 — 9607bbb
- [x] 2.6 Local gate green (baseline + 2 files, tests + delta) — 9607bbb

#### Manual

- [x] 2.7 [reviewer] HARDEN, step, lock, daily and friday modes and the daily_ok line unchanged — e3ba5ee (impl-review: function bodies byte-identical to main; daily_ok tests green)
- [x] 2.8 [reviewer] (CI at ship) ops-check log has systemd units verified and ALL PASSED — CI ci-local@2468b94

### Phase 3: Pull account `ad-backup` (forced command, no sudo)

#### Automated

- [x] 3.1 Red first: ad-backup shim test fails, other files pass — c7bf340
- [x] 3.2 Green: deploy/ops tests pass; install-ops.test.sh ends ALL PASSED with the ad-backup lines — c7bf340
- [x] 3.3 Deliberate breaks (path traversal, sudo rule, unchecked ack, forwarding allowed) go red and are restored — c7bf340
- [x] 3.4 shellcheck with the shim exits 0; both CI shellcheck lists name the shim — c7bf340
- [x] 3.5 Local gate green (baseline + 3 files, tests + delta) — c7bf340

#### Manual

- [x] 3.6 [reviewer] ad-backup reads but cannot write or delete snapshots; no sudoers file; no new secret — e3ba5ee (impl-review: install-ops.test.sh ALL PASSED incl. read-only store and no sudo; drop-in gains PermitUserRC no)
- [x] 3.7 [reviewer] (CI at ship) ops-check log has second run no changes and ALL PASSED — CI ci-local@2468b94

### Phase 4: Home-device pull script and its units

#### Automated

- [x] 4.1 Red first: pull script test fails, other files pass — 93fdf98
- [x] 4.2 Green: pull test passes on the Mac and in the gate container (Mac, bash 3.2 + shasum; gate container node:22-bookworm, bash 5.2 + GNU sha256sum: 13/13 in impl-review) — 93fdf98
- [x] 4.3 Deliberate breaks (no checksum check, ack before verify, symlink accepted) go red and are restored — 93fdf98
- [x] 4.4 shellcheck covering deploy/home exits 0 — 93fdf98
- [x] 4.5 Local gate green (baseline + 4 files, tests + delta) — 93fdf98

#### Manual

- [x] 4.6 [reviewer] Pull script needs no root, holds no server address, acks only verified copies — e3ba5ee (impl-review: ack now only the server's newest when held)

### Phase 5: Runbook, docs, follow-ups, seam sweep and owner rows

#### Automated

- [x] 5.1 validate-rule-files PASS; bogus path break FAILs and is restored
- [x] 5.2 No tailnet address in deploy/ or AGENTS.md
- [x] 5.3 Seam sweep findings listed in handoff; no stale unit-count text — 3528be0
- [x] 5.4 Follow-ups file has at least 4 Trigger lines — 3528be0
- [x] 5.5 Scope: diff since 544f14e lists only planned files — 3528be0
- [x] 5.6 Local gate green (baseline + 4 files + delta) — 3528be0

#### Manual

- [x] 5.7 [reviewer] (CI at ship) gate log shows Test Files passed with none failed — CI ci-local@2468b94
- [x] 5.8 [human] Confirm the Pi target and 7/30 retention, and the deviations: backups inert until rows 5.9-5.14, S-04/S-06 wait for them, not-enabled never alarms, weekly-only stop detection — decyzja właściciela 2026-11-13: retencja 7 (serwer) / 30 (urządzenie domowe) potwierdzona; cel Pi i pozostałe odstępstwa do potwierdzenia przy § 17 — zweryfikowane 2026-11-25: § 17 działa, Pi pobiera co noc (backup_ok_age=17h, pull_ok_age=16h, backup_timer=enabled), retencja 7/30 potwierdzona 13.11 (H-003)
- [x] 5.9 [human] Reinstall deploy/ after the verified deploy; check prints backup=not-enabled without alarm — zamknięty z dowodem 2026-11-14: reinstalacja deploy/ z main f78356f (install-ops: 16 zmian), etap backup=not-enabled pominięty (timer kopii włączony w tej samej sesji); kontrola po włączeniu exit=0 z backup_ok=0h pull_ok=0h
- [x] 5.10 [human] Tailscale ACL allows only Pi to server port 22 — decyzja właściciela 2026-11-14: reguły ACL bez zmian (urządzenia członka, w tym Pi, mają tcp:22/443 serwera; ścisła lista Mac+Pi odrzucona, bo odcięłaby nowe urządzenia); dodany test polityki `ai-digest-pi` → `tag:server:22`, zapis przeszedł; granicą konta kopii jest klucz z from= adresu Pi; po zapisie Mac → serwer i Pi → `ai-digest-backup list` działają
- [x] 5.11 [human] Pi user, key, ssh alias, known_hosts, script and units installed; Pi key in ad-backup authorized_keys — zamknięty z dowodem 2026-11-14: Pi (użytkownik z linger, klucz ai-digest-backup, alias, known_hosts z odciskiem zgodnym z serwerem, skrypt i jednostki); klucz w ad-backup authorized_keys z from= adresu Pi (1 linia, 600)
- [x] 5.12 [human] First backup and first pull by hand; pull stamp fresh — zamknięty z dowodem 2026-11-14: backup ai-digest-20261114T085946Z integrity=ok kept=1; pull verified held=1 new=1 acked; /var/lib/ad-backup/last-pull świeży; `ssh ad-ops runs` z pull: list/get rc=0/ack
- [x] 5.13 [human] Both timers enabled; check shows backup_ok and pull_ok without alarm; second night's copy on both sides — decyzja właściciela 2026-11-18: oba timery włączone; `mode=backup exit=0`; `pull: get`/`ack` za 15–18.11; kopie po obu stronach
- [x] 5.14 [human] Live restore drill on the Mac from the Pi copy recorded in runbook § 17 — zamknięty z dowodem 2026-11-14: próba odtworzenia na Macu z kopii z Pi zapisana w runbooku § 17 krok 10
- [x] 5.15 [human] Roadmap records S-04/S-06 waiting for the backup rows and checks S-01 writes — zamknięte 2026-11-13: roadmapa (F-02 Unlocks: S-04 i S-06; strumienie B i C) zapisuje oczekiwanie; S-01 pisze tylko do portal.db, które celowo nie jest kopiowane (decyzja S-01 5.12)
