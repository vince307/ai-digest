# Handoff — `db-offsite-backup` (slice F-02)

Written by the `/10x-tdd db-offsite-backup phase 1` step of run 2026-11-12-f01-f02: Phase 1 (engine `backup` command and restore proof) is committed in 35d08bb; Phases 2–5 are untouched. The next agent must not get this wrong: the wrapper (Phase 2) calls `ai-digest-run backup` → `step backup` = `node src/core/cli.ts backup` with `secrets=no`, and the snapshot lands in `<root>/backup-staging/ai-digest-<UTC stamp>/` (root-owned publish treats it as untrusted).

## 1. State

| | |
|---|---|
| Branch | `feat/db-offsite-backup`, cut from `main` at `544f14e` |
| Commits | identity, research, plan, handoff fix, plan review, then `35d08bb` (feat, p1) and a docs commit with this handoff and the Progress shas |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 38 (`grep -c '^- \[ \]' plan.md`); 1.1–1.6 ticked, 1.7/1.8 are [reviewer] |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/backup.ts` | `snapshotDatabase(source, target, hooks?)`: read-only open, `VACUUM INTO ?`, re-open read-only, integrity + `user_version` checks; `SnapshotVerifyError`; `afterCopy` test seam |
| `src/core/db/open.ts` | new export `migrationCount(dir?)` |
| `src/core/run-backup.ts` | `runBackup`/`defaultRunBackupDeps`: staging cleared, `<name>.partial` → rename, files db, sources.yaml, digest/*.md, meta, SHA256SUMS; exit 0/1/2 |
| `src/core/cli.ts` | `backup` command, lazy import, usage line |
| `src/core/db/backup.test.ts`, `src/core/run-backup.test.ts` | 5 + 5 tests incl. restore through `tsx src/core/cli.ts` |
| `scripts/image-smoke.sh` | `PASS: backup in the image: snapshot verified` under the wrapper flags |
| `context/changes/db-offsite-backup/plan.md` | Progress 1.1–1.6 ticked with 35d08bb |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs throwing / returning 99) | `expected 99 to be +0 // Object.is equality` at `run-backup.test.ts` (`expect(r.code).toBe(0)`), 5 of 5 command/restore tests red; store tests red as `snapshotDatabase` threw "not implemented" |
| GREEN | `vitest run src/core/db/backup.test.ts src/core/run-backup.test.ts`: 10/10 (sandbox disabled: tsx needs it) |
| Break 1: source opened with `openDatabase` | red (3 tests: user_version moved, WAL rows/busy, missing-source). Meta-check: proves read-only because the source is genuinely at N-1; red via `user_version` assertion |
| Break 2: `VACUUM INTO` replaced by file copy | red (3 tests). Meta-check: red because committed rows are uncheckpointed in the WAL (`wal_autocheckpoint=0`) and the copy is not `journal_mode=delete` |
| Break 3: integrity check skipped | red: "a copy that fails verification throws" (`expected [Function] to throw`) |
| Break 4: `digest/` left out (review F1) | red: file-set test AND the restore test (byte-equal digest check). Meta-check: the restore test itself goes red, not only the file-set test |
| Restored after each break | yes (`git diff` showed only intended files) |
| `docker build` + `scripts/image-smoke.sh ai-digest:local` | `PASS: backup in the image: snapshot verified`, `ALL PASSED` |
| shellcheck (AGENTS.md command) | exit 0 |
| Gate: lint, format:check, typegen+tsc, vitest, build, portal smoke 3100 | all OK; Vitest 56 files / 1232 tests (baseline 54 / 1222, +2 files, +10 tests) |
| E2E | skipped: `Full e2e in phase gate: no`, the project has no E2E |

## 4. Next command

`/10x-tdd db-offsite-backup phase 2`

## 5. Open

- [reviewer] 1.7 backup.ts never opens the live DB for writing; 1.8 (CI at ship) image log has the backup PASS line.
- `[human]` checklist (plan Progress 5.8–5.15) unchanged from plan review.
- Known risks (plan `## Known risks`): disk bounded by count not size (F7); read-only open may leave `-wal`/`-shm` (F8) — the test asserts main-file size and mtime only.
- Phase 2 note: dry-run tests on the Mac need a `sha256sum` shim only if `--strict` is rejected (it is accepted on this Mac).
- Follow-ups to be written in Phase 5 (`follow-ups/review-fixes.md`) as listed in the plan.

## 6. Autonomous decisions

1. Manual gate / how to proceed / commit message prompts: committed the planned set only, stopped after Phase 1, took the proposed message. Would change: none.
2. Phase kept `Driver: tdd`; no driver redirect (no implementation existed). The image smoke script edit was done inline as scaffolding (not test-first; a shell smoke has no unit test seam).
3. `counts` in `SnapshotInfo` = items, transcripts, summaries, digests (missing tables skipped at lower `user_version`); `meta` carries them. Would change: Phase 2 needing other keys.
4. Corruption test uses an `afterCopy` seam that overwrites one 4096-byte page; `integrity_check` throwing is also a `SnapshotVerifyError`. Rejected: a global injectable verify function. Would change: a SQLite version whose `integrity_check` tolerates that page.
5. `runBackup` accepts an optional `snapshot` dep for the exit-1 test. The restore test retries once on an ISO-week crossing between seed and spawn.
6. Image smoke mounts the tracked `sources.yaml` read-only into the tmpfs root (backup requires it).
