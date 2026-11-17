# Handoff — `usage-metering` (slice fix:usage-metering)

The `/10x-implement usage-metering phase 5` step wrote this. Phase 5 (backup opt-in, `deploy/` scripts, packaging, docs seam sweep) is committed as `fd4c396`. The next agent must not get this wrong: `usage.db` leaves the server in a snapshot only with `AI_DIGEST_BACKUP_USAGE=1`; the currently installed wrapper never sets it, so until the owner reinstalls `deploy/` and copies the Pi script a snapshot stays acceptable to the old regexes.

## 1. State

| | |
|---|---|
| Branch | `feat/usage-metering`, cut from `main` at `77468c8` |
| Commits | phase 1 `3004c90`, phase 2 `39cebf4`, phase 3 `eb9d9e2`, phase 4 `3d85a4c`, phase 5 `fd4c396`, plus handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 11 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-backup.ts` (+ test) | `RunBackupDeps.env`; `usage.db` snapshotted only when it exists and `AI_DIGEST_BACKUP_USAGE=1` (`countedTables: ["calls"]`); meta `usage_user_version`/`usage_calls`, else `usage_db=not_requested` (file, no flag) or `usage_db=absent` |
| `deploy/systemd/ai-digest-run.sh` (+ test) | `SNAP_FILE_RE`/`SUMS_LINE_RE` gain `usage`; `STEP_EXTRA_ENV` array appended to `envargs` in `step`, set to `-e AI_DIGEST_BACKUP_USAGE=1` for the backup step only |
| `deploy/home/ai-digest-pull.sh` (+ test) | `SUMS_LINE_RE` gains `usage` |
| `deploy/ops/ad-ops-root` (+ test) | `cmd_runs` allow-list gains `usage_db=` |
| `scripts/image-smoke.sh` | `PASS: usage track in the image`, backup off/on proof, readiness line pattern gains `usage_db=absent` (a Phase 4 miss the image smoke caught) |
| `AGENTS.md`, `deploy/README.md` §§ 13, 15, 16, 17 | seam sweep (store, surfaces, `usage` CLI, `set-pool`, journal words, opt-in and reinstall order, `pull-stamp` case, restore) |
| `context/changes/usage-metering/follow-ups/review-fixes.md` | new; five entries with `Trigger:` lines (F10 re-defer, backup-watch #4 met, shared runner, newer optional db, `utilization` gauge) |
| `next.config.ts` | already traced `usage-migrations` (Phase 1); no change |

## 3. Verification

| Command | Result |
|---|---|
| lint / format:check / typecheck | OK |
| unit (sandbox off) | 149 files / 2850 tests (Phase 4 count 2841: +9 tests, 0 files) |
| build / smoke 3100 | OK / OK |
| shellcheck v0.11.0 (all `deploy/*.sh`, `scripts/*.sh`, ad-* scripts) | clean |
| install-ops container test | ALL PASSED |
| `docker build --platform linux/amd64` + `scripts/image-smoke.sh ai-digest:local` | `PASS: usage track in the image`, `PASS: backup in the image: usage.db only with AI_DIGEST_BACKUP_USAGE=1`, ALL PASSED |
| e2e | skipped (`Full e2e in phase gate: no`) |
| Rollout proof | `run-backup.test.ts` "old wrapper (no flag)": a present `usage.db`, no flag; every snapshot name and SHA256SUMS line matches the OLD regexes (frozen from `main`'s `SNAP_FILE_RE`/`SUMS_LINE_RE`, checked equal to `git show main:` text); a second case shows the old regexes refuse `data/usage.db` |
| Break 1: `usageRequested` dropped from `runBackup` | red: old-wrapper case and "a flag other than 1" case. Restored |
| Break 2: `usage` dropped from `SNAP_FILE_RE` | red: "publishes a snapshot that also carries data/usage.db". Restored |
| Break 3 (extra): backup step without the flag | red: "only the backup step carries AI_DIGEST_BACKUP_USAGE=1". Restored |
| Break 4: a missing path in `AGENTS.md` | `validate-rule-files.sh` FAIL (exit 1), then PASS after restoring |
| Hooks | no findings left |

## 4. Next command

`/10x-e2e usage-metering phase 6`

## 5. Open

- Row 5.5 `[reviewer]` (seam sweep) and 5.6 `[reviewer]` (CI at ship: `image` log `PASS: usage track in the image` and `ALL PASSED`; `ops-check` log `systemd units installed and verified`).
- `[human]` rows 6.5–6.7 stay: 6.6 is the reinstall of `deploy/` (rsync + `install-ops.sh`, § 15) and the Pi copy of `ai-digest-pull.sh` (§ 17) in one sitting, no deadline; until then the flag is off and snapshots omit `usage.db`.
- Phase 1 to 3 open items (rows 1.4, 3.4) and the `[visual]` row 6.4 remain.
- The readiness pattern in `scripts/image-smoke.sh` lacked `usage_db=absent` since Phase 4; fixed here. No other consumer of that line exists (grep of `scripts` and `deploy`).

## 6. Autonomous decisions

1. **Driver `impl`** as the plan says; E2E skipped (`Full e2e in phase gate: no`).
2. **Old regexes frozen as literals in the test** instead of reading `git show main:` at test time. Rejected: a git call (fails after the branch merges and in a shallow checkout). Would change: the owner wanting the test tied to a ref. I verified the literals equal main's text by hand.
3. **The flag is read from `deps.env`** (default `process.env`), not from `process.env` inside `runBackup`, so tests set it without touching the process. Only the literal `1` opts in.
4. **`STEP_EXTRA_ENV` global array** (reset to empty right after the backup step), the shape the plan names, rather than a `step` parameter that would shift every call.
5. **Image smoke proves both modes in one container** (off, then on) with a migrated `usage.db`, and keeps the plan's `PASS: usage track in the image` line text.
6. **No status or Friday parser word** added, as the plan says; the `usage_db=` journal word only passes the `cmd_runs` allow-list.
7. **Phase commit `fd4c396`;** Progress ticks cite it in the handoff commit.
