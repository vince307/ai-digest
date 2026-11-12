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

## 5. Name pattern is duplicated by necessity

The snapshot name pattern lives in `deploy/ops/ad-backup`, `deploy/home/ai-digest-pull.sh` (separate hosts, bash scripts without a shared library) and the wrapper's prune glob. A change must touch all three; tests cover each.
Trigger: any change to the snapshot name format
