# Follow-ups — portal-backup-watch

## 1. Check-alarm mail intro is digest-oriented (OB-33)

A portal or backup alarm from `ai-digest-check.service` arrives under the intro „digest not out, no successful daily run for over 2 days, timer off". Make the intro name the failing line (`portal=`, `backup=`, `pull_ok=`) or add a generic variant.
Trigger: the first portal or backup alarm mail, or the next edit of `notify-failure`

## 2. Rejected `ad-backup` lines are not in `ad-ops runs`

`runs` prints only the `pull: …` result lines; a `rejected …` line carries client text and is deliberately not matched. A pull failing on a rejection stays visible only in the server journal (`journalctl -t ad-backup`).
Trigger: a pull failing on a rejection

## 3. Server Docker version and `live-restore` are not readable through `ad-ops`

Runbook § 16 asks the maintainer to record them by hand (row 4.10); the run cannot read them, so a dockerd restart policy is assumed, not observed.
Trigger: a dockerd incident or a docker-ce upgrade

## 4. No `run: mode=portal` line (OB-20)

The portal wrapper writes no identity line, and under the `ai-digest-portal` tag `runs` would not read it anyway (decision D9).
Trigger: the next edit of `cmd_runs` in `deploy/ops/ad-ops-root`
Closed in substance: the wrapper prints portal: start tag=<sha> (checked by manual-run-with-log)
