# Handoff — `db-offsite-backup` (slice F-02)

Written by the `/10x-implement db-offsite-backup phase 5` step of run 2026-11-12-f01-f02: all five phases are committed and `change.md` is `implemented`. The next agent must not get this wrong: backups are INERT after merge until the [human] rows 5.9–5.14 are done (runbook `deploy/README.md` § 17), and S-04/S-06 must not start before row 5.14.

## 1. State

| | |
|---|---|
| Branch | `feat/db-offsite-backup`, cut from `main` at `544f14e` |
| Commits | identity, research, plan, plan review, `35d08bb` (p1), `9607bbb` (p2), `c7bf340` (p3), `93fdf98` (p4), `3528be0` (docs, p5), then a close-out docs commit with this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 9 (`grep -c '^- \[ \]' plan.md`): 5.7 [reviewer] and 5.8–5.15 [human], plus 4.6 [reviewer] and earlier [reviewer]/[human] rows if any |
| Working tree | clean after the close-out commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/README.md` | new § 17 (steps 1–10: deploy, reinstall, Tailscale ACL, home device, key with `restrict,command,from`, first backup, first pull, enable timers, check proof, restore drill; server restore; rollback); § 1 table rows, § 15 timer row, "osiem" -> "dziesięć" |
| `AGENTS.md` | `pnpm run backup` entry, structure entries (`run-backup.ts`, `db/backup.ts`, `ad-backup`, backup units, `deploy/home/`), shellcheck command now names `deploy/ops/ad-backup` |
| `package.json` | script `backup` (the plan and AGENTS.md promised `pnpm run backup`; the script was missing) |
| `deploy/ops/install-ops.sh`, `deploy/ops/ad-ops-root` | stale comments fixed (ten units; `cmd_runs` mode list gains `backup`) |
| `context/changes/db-offsite-backup/follow-ups/review-fixes.md` | 5 follow-ups with `Trigger:` lines |
| `context/changes/db-offsite-backup/plan.md`, `change.md` | rows 5.1–5.6 ticked, status implemented |

## 3. Verification

| Command | Result |
|---|---|
| `validate-rule-files.sh` | PASS (174 paths) |
| Break: appended a bogus `deploy/home/nothing.sh` to `AGENTS.md` | FAIL (missing: 1); restored from a copy, PASS again. Meta-check: the validator counts exactly the added path, so it proves path checking on AGENTS.md |
| Tailnet-address grep on `deploy` + `AGENTS.md` | only pre-existing documented ranges/fixtures (`100.64.0.0/10`, `100.64.0.1` in tests and `install-ops.sh` MATCH); none added by F-02 |
| `grep 'eight units\|osiem'` | nothing stale (README § 15 and the `install-ops.sh` header fixed) |
| Seam sweep | stale: `install-ops.sh` header "eight units", README § 15 "osiem", `ad-ops-root` mode list; fixed. `units.test.ts` already says ten; `image-smoke.sh` header has no backup line but the check is commented inline (left). Snapshot name regex exists in `ad-backup`, `ai-digest-pull.sh` and the wrapper glob: separate hosts and shells, cannot share; recorded as follow-up 5. No second stamp reader or migration-count listing found |
| Follow-ups file | 5 `Trigger:` lines |
| Scope `git diff --name-only 544f14e..HEAD` | only plan files plus `package.json` (`backup` script, a minor adaptation), `context/changes/db-offsite-backup/` and `context/foundation/roadmap.md` |
| Gate: lint, format:check, `next typegen` + `tsc`, `vitest run`, `pnpm build` | all OK. Vitest 58 files / 1327 tests (baseline 58 / 1327, +0: docs phase) |
| shellcheck v0.11.0 (AGENTS.md command incl. `ad-backup`) | exit 0 |
| `install-ops.test.sh` in the Ubuntu container | ALL PASSED |
| E2E | skipped: `Full e2e in phase gate: no` (E2E off in this run) |
| Portal smoke | not run in this step (no `src/app` change) |

## 4. Next command

`/10x-impl-review db-offsite-backup`

## 5. Open

- [reviewer] 4.6 and 5.7 (CI at ship, `ci-local --log <sha> gate`, expected 58 files).
- [human] 5.8 confirm Pi target, 7/30 retention and deviations (inert until 5.9–5.14; S-04/S-06 wait; not-enabled never alarms; weekly-only stop detection).
- [human] 5.9 reinstall `deploy/` after the verified deploy (§ 17 steps 1–2); 5.10 Tailscale ACL (step 3); 5.11 home device and key (steps 4–5); 5.12 first backup and pull (steps 6–7); 5.13 enable timers and check proof (steps 8–9); 5.14 live restore drill, record date and output in § 17 step 10; 5.15 roadmap: `/10x-roadmap` records S-04/S-06 waiting and checks whether S-01 writes to the DB.
- § 17 step 10 has an empty placeholder for the drill record (maintainer fills it).
- Home units are systemd USER units (`%h`); `After=`/`Wants=` on system units do not order in user mode (documented in § 17 step 4).
- Follow-ups: `follow-ups/review-fixes.md`. Pull script and runbook not run on real hardware.

## 6. Autonomous decisions

1. Manual gate, commit message and between-phase prompts: took the proposed message, committed once, stopped after Phase 5. Would change: none.
2. Home units documented as user units with `loginctl enable-linger`, because `%h` in a system unit resolves to root's home. Rejected: system units with a `User=` drop-in (`%h` still root). Would change: moving to system units with absolute paths.
3. Added the missing `backup` script to `package.json` so `pnpm run backup` is real (plan and AGENTS.md name it). Rejected: documenting `tsx src/core/cli.ts backup` only. Would change: reviewer wanting no `package.json` change.
4. Restore drill record left as a placeholder in § 17 (needs the maintainer's real run). Would change: none.
5. Snapshot name regex duplication across `ad-backup`, pull script and wrapper left as is (separate hosts, bash); logged as follow-up 5. Would change: a shared library.
6. Rows 5.1–5.6 ticked after observing each; 5.7–5.15 untouched.
