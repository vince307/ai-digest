# Handoff — `db-offsite-backup` (slice F-02)

Written by the `/10x-tdd db-offsite-backup phase 2` step of run 2026-11-12-f01-f02: Phases 1 and 2 are committed (35d08bb, 9607bbb); Phases 3–5 are untouched. The next agent must not get this wrong: `ad-backup` (Phase 3) reads `/opt/ai-digest/backups/<name>/`, which the wrapper publishes as `root:ad-backup`, dirs 0750, files 0640, and the Phase 2 installer does NOT create `backups/` or the group yet (D7 and Phase 3 own them); the wrapper exits 3 while `backups/` is missing.

## 1. State

| | |
|---|---|
| Branch | `feat/db-offsite-backup`, cut from `main` at `544f14e` |
| Commits | identity, research, plan, plan review, `35d08bb` (p1), docs handoff, `9607bbb` (feat, p2), then a docs commit with this handoff and the Progress shas |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 32 (`grep -c '^- \[ \]' plan.md`); 2.1–2.6 ticked, 2.7/2.8 are [reviewer] |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | new `mode_backup`, `publish_backup`, `publish_fail`, `prune_backups`; `stamp_line` generalised (`<file> <label> <max hours> <owner>`); gated `backup`/`pull` lines in `mode_check`; `ai-digest-backup.service` accepted by `mode_alert`; `PULL_STAMP` (dry-run override `AI_DIGEST_RUN_PULL_STAMP`); header and usage |
| `deploy/systemd/ai-digest-backup.service`, `deploy/systemd/ai-digest-backup.timer` | new units: oneshot `ai-digest-run backup`, `OnFailure=`, `TimeoutStartSec=20min`; timer `*-*-* 03:30 Europe/Warsaw`, `Persistent=true` |
| `deploy/ops/install-ops.sh` | `UNITS` lists the two new units (still never enables) |
| `deploy/ops/install-ops.test.sh` | container test lists, verifies and calendar-checks the new units |
| `deploy/systemd/ai-digest-run.test.ts` | new describes `ai-digest-run backup` and `ai-digest-run check: backup and pull freshness (gated on the backup timer)`, alert case for the backup unit; stub `systemctl` answers `disabled` for `ai-digest-backup.timer` unless `STUB_BACKUP_ENABLED` (existing cases untouched); `spawnSync` gets a 30 s timeout |
| `deploy/systemd/units.test.ts` | ten units, `backup` in `RUN_SERVICES`, timer calendar, backup timeout test |
| `context/changes/db-offsite-backup/plan.md` | Progress 2.1–2.6 ticked with 9607bbb |

## 3. Verification

| Command | Result |
|---|---|
| RED (before any implementation) | 35 tests red, all new ones, existing 77 green. First assertion: `AssertionError: expected 2 to be +0 // Object.is equality` at `expect(r.code).toBe(0)` in "publishes the staged snapshot under backups/<name>…" (the wrapper answered usage exit 2); also `expected 'run: mode=check app_tag=0123…' to contain 'run: mode=check backup=not-enabled\n'` |
| GREEN | `vitest run deploy`: 7 files, 287 tests pass (sandbox disabled) |
| Break: check ungated (`if true`) | red, 5 tests (the `not-enabled` case and four existing check cases that assume no stamps). Meta-check: this is the break that keeps the not-yet-reinstalled server quiet, and the existing check tests go red too |
| Break: backup step given `secrets.env` | red, 1 test (no `--env-file`) |
| Break: symlink followed (pre-copy and post-copy checks off, `cp -RL`) | red, "refuses a symlinked file in the snapshot". Meta-check: the FIFO case stayed green because `SHA256SUMS`/file-set comparison still refuses it |
| Break: pre-copy non-regular-file check removed alone | GREEN (94/94): not red. The post-copy check and the file-set comparison catch a symlink or FIFO independently, so this one layer is defence in depth and no test isolates it. Not ticked as "went red" for it |
| Break: `SHA256SUMS` shape regex opened and set comparison off (absolute path, `..`) | red, 3 tests (absolute path, `..` path, file missing from sums) |
| Break: set comparison off alone | red, 1 test (file missing from `SHA256SUMS`); the shape regex alone refuses absolute and `..` lines |
| Break: prune keeps 8 | red, "keeps the newest seven" |
| Break: stamp written after a failed step | red, 3 tests (exit 1, 2, 124) |
| Restored after each break | yes, `cmp` against a saved copy ("restored") |
| shellcheck (AGENTS.md command, plus the wrapper path) | exit 0 |
| `docker run … ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` | `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer`, `ALL PASSED` |
| Gate: lint, format:check, typegen+tsc, vitest, build, portal smoke 3100 | all OK; Vitest 56 files / 1266 tests (baseline 56 / 1232, +0 files, +34 tests). Smoke started and stopped its own server; no stray process on 3100 |
| E2E | skipped: `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd db-offsite-backup phase 3`

## 5. Open

- [reviewer] 2.7 HARDEN, `step`, `lock`, `mode_daily`, `mode_friday` unchanged in the diff (`stamp_line` call in `mode_check` changed signature only, line text `daily_ok=` identical; `cleanup`, `usage` text and `mode_alert` allow-list gained the backup mode/unit); 2.8 (CI at ship) ops-check log has the two PASS lines.
- Behaviour note for the reviewer: a check on a server without the backup timer now prints one extra line `run: mode=check backup=not-enabled` (plan D5); exit code and every other line are as before.
- `publish_backup` accepts only `data`/`digest` directories and the fixed file names, and refuses an existing `backups/<name>`. `chown -R root:ad-backup` is skipped in dry-run; on a server without the `ad-backup` group the publish fails exit 3 (Phase 3 creates the group).
- Phase 3/4 hooks: the wrapper expects `backups/` to exist (the installer must create it, D7) and the pull stamp at `/var/lib/ad-backup/last-pull` owned by `ad-backup`.
- `[human]` checklist (plan Progress 5.8–5.15) unchanged. Known risks F7/F8 unchanged. Follow-ups to be written in Phase 5.

## 6. Autonomous decisions

1. Manual gate / how to proceed / commit message prompts: committed the planned set only, stopped after Phase 2, took the proposed message. Would change: none.
2. Phase kept `Driver: tdd`; no driver redirect and no inline scaffolding (units, installer lines and test-container list were written with the tests). Would change: none.
3. Existing `systemctl` stub answered `enabled` for every unit, so the gated check would have turned existing check cases red; the stub now answers `disabled` for `ai-digest-backup.timer` unless `STUB_BACKUP_ENABLED` is set. Rejected: editing the existing cases. Would change: a decision that a server must alarm on a never-enabled backup timer.
4. Pre-copy rejection of non-regular files kept although no test isolates it (see §3); rejected removing it: it stops `cp` from ever opening a FIFO on a real Linux root run, where the post-copy check would come too late. Would change: a way to test it on Linux in CI.
5. Staging with any extra file or directory is refused (stricter than "copy only the fixed set"): an unknown file means the engine and the wrapper disagree. Would change: the engine adding a new snapshot file (then both lists change together).
6. `backups/` missing is checked before the step runs (exit 3, no container), not after. Would change: wanting the snapshot taken even when the store is absent.
7. Pull stamp path is overridable in dry-run only (`AI_DIGEST_RUN_PULL_STAMP`), production path fixed. Would change: the Phase 3 account using another path.
