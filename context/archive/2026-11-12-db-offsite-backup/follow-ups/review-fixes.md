# Follow-ups — db-offsite-backup (F-02)

## 1. A backup timer never enabled stays silent

The check prints `backup=not-enabled` without an alarm (decision D5), so a forgotten step 8 of `deploy/README.md` § 17 is never mailed. Once § 17 is done, make `backup=not-enabled` an alarm.
Trigger: S-04 or S-06 planning

## 2. Silent stop is detected only weekly

A stopped nightly backup or pull is mailed only by the Friday check (D6), up to 7 days late (alarm thresholds 48 h backup, 72 h pull). Add a daily freshness check or a dead-man mail.
Trigger: an incident where backups stopped unnoticed > 3 days

## 3. Pi retention tiers

The home device keeps the newest 30 snapshots, the server 7. Replace with tiers (daily, weekly, monthly) when copies get large or an older copy is needed.
Trigger: database > 50 MB or a restore needing a copy older than 30 days

## 4. `ad-ops status` backup keys for preflight

`ssh ad-ops status` prints no backup keys (`backup_timer=`, `backup_ok_age=`, `pull_ok_age=`), so preflight cannot read backup health read-only.
Trigger: the next change to `cmd_status` in `deploy/ops/ad-ops-root`
Closed by silent-fallback-alarms (p4): `cmd_status` prints `backup_timer=`, `backup_ok_age=` and `pull_ok_age=`.

## 5. Name pattern is duplicated by necessity

The snapshot name pattern lives in `deploy/ops/ad-backup`, `deploy/home/ai-digest-pull.sh` (separate hosts, bash scripts without a shared library) and the wrapper's prune glob. A change must touch all three; tests cover each.
Trigger: any change to the snapshot name format

## 6. Root resolves the uid-1000 staging tree by path (impl-review F2)

`publish_backup` in `deploy/systemd/ai-digest-run.sh` checks, copies (`cp -PR "$src/."`) and finally removes (`rm -rf "$src"`) the staging snapshot by path. uid 1000 owns `root/backup-staging` and could swap a path component for a symlink between the checks and the copy (root then copies another tree into a root-only `.partial.*`, which the exact-set `SHA256SUMS` check discards: lock and disk held until `TimeoutStartSec`), or before the final `rm -rf` (pointing `backup-staging` at `/opt/ai-digest/backups` deletes the snapshot just published, while the stamp is still written). Nothing leaks; today uid 1000 is in group `docker` (root-equivalent, `deploy/README.md` § 7), so this adds no privilege. Fix: read and remove staging with uid-1000 rights (`setpriv --reuid=1000 --regid=1000 --clear-groups tar -cf - | tar -xf - --no-same-owner` into the partial; removal the same way or left to the next engine run's `rmSync`), keeping the post-copy checks.
Trigger: a separate uid for the engine (S-07 follow-up of `deploy/README.md` § 7) or uid 1000 leaving group `docker`

## 7. No byte bound on a staged snapshot (impl-review F6)

`publish_backup` copies and hashes the staged files without a size cap; a huge or sparse `data/ai-digest.db` holds the run lock until `TimeoutStartSec=20min` and doubles on the shared disk (plan Known risks F7). Add a cap (e.g. 10× the previous snapshot or a fixed MB limit) before and after the copy.
Trigger: database > 50 MB (same as § 3) or a backup unit timeout

Update 2026-11-13 (portal-backup-watch): the after-setup alarm is in (`backup=not-enabled after-setup` once a stamp exists, exit at least 1). The never-enabled case (no stamp) stays silent and open.
