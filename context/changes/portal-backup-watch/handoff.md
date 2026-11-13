# Handoff — `portal-backup-watch` (slice fix:portal-backup-watch)

Written by the `/10x-implement` Phase 4 step (last phase): all four phases are committed (p1 `8b08a98`, p2 `5319410`, p3 `498d222`, p4 `c6f4668`) and `change.md` is `implemented`. The next agent must not miss: row 1.5 (amd64 image smoke) and the shellcheck/install-ops container proofs for p4 could not run (Docker was down), so the CI at ship must show them.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-backup-watch`, cut from `main` at `d2e4ab3` |
| Commits | p1 `8b08a98`, p2 `5319410`, p3 `498d222`, p4 `c6f4668`, plus handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 13 (`grep -c '^- \[ \]' plan.md`): 1.5, [reviewer] 1.9-1.11, 2.6, 3.7, 3.8, 4.7, [human] 4.8-4.12 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/README.md` | § 15 check lines (`portal=`, `backup=not-enabled after-setup`, 510 s budget, `pull:` lines in `runs`, `deploy/home/` unchanged); § 16 new "Nadzór portalu" (stop/restart/hang behaviour, hourly start limit, `reset-failed`, drill, placeholders for Docker version / live-restore); § 17 step 6-8 one-sitting warning, "Linie pobrania", "Odwołanie" also removes both stamps |
| `AGENTS.md` | `deploy/systemd/` bullet (check lines, portal supervision), `ssh ad-ops runs` pull lines |
| `context/changes/portal-backup-watch/follow-ups/review-fixes.md` | 4 entries (OB-33 intro, rejected lines in `runs`, Docker version/live-restore, OB-20), each with `Trigger:` |
| `context/archive/2026-11-12-db-offsite-backup/follow-ups/review-fixes.md` | one appended line under FU-1 |
| `deploy/systemd/ai-digest-run.sh`, `deploy/ops/ad-backup`, `deploy/ops/ad-ops-root`, `deploy/systemd/units.test.ts`, `scripts/image-smoke.sh` | comments only (seam sweep) |
| `plan.md`, `change.md` | rows 4.1-4.6 ticked with `c6f4668`; status implemented |

## 3. Verification

| Command | Result |
|---|---|
| validate-rule-files | PASS (186 paths); break: bogus `deploy/ops/nothing.sh` in `AGENTS.md` -> FAIL (missing: 1); restored -> PASS. Meta: proves the validator sees a new bogus path in AGENTS.md, not that my doc paths are right (they are PASS) |
| tailnet-address grep | only pre-existing hits (the `100.64.0.0/10` range text, test fixtures, installer match); none added by this diff (`git diff` grep: 0) |
| stale-comment grep | `only the wrapper's own identity lines` count 0 |
| follow-ups Trigger lines | 4 |
| scope | `git diff --name-only d2e4ab3` = only files named in the plan plus `context/changes/portal-backup-watch/` |
| Seam sweep findings | (1) `ai-digest-run.sh` header: `check` lacked backup/pull/portal lines, `portal` lacked `--init`/kill, `backup` said "never an alarm" -> fixed; (2) `cmd_runs` comment claimed only wrapper identity lines -> now names the `pull:` lines too; (3) `ad-backup` header: the result-line note sat between `get` and `ack` -> moved under the verb list; (4) `image-smoke.sh` header lacked the hang/kill check -> added; (5) `units.test.ts` SuccessExitStatus comment -> points at the supervision test; `mode_check` budget comment already updated in p1. Duplicated helpers: none (one `portal_line` with fixed sets, one `note()`); `portal_state` in `ad-ops-root` is a separate reader on a different host side, no drift in sets |
| Local gate | lint OK, format OK, typegen+tsc OK, vitest 58 files passed (baseline 58, +0; 1353 tests, +0 vs p3), build OK, smoke 3100 OK, no server left. E2E skipped: phase says `Full e2e in phase gate: no` |
| shellcheck / install-ops container test | NOT RUN: Docker daemon socket absent (maintainer's Docker restart); `bash -n` OK on the four touched scripts; only comments changed. Left to CI at ship (rows 1.11, 3.8) |

## 4. Next command

`/10x-impl-review portal-backup-watch`

## 5. Open

- Row 1.5 un-ticked (amd64 emulation); `[reviewer]` rows 1.9-1.11, 2.6, 3.7, 3.8, 4.7.
- `[human]` checklist: 4.8 confirm alarm paths against PRD v1 Non-Goal "no real-time alerts" and PRD v2 Open Question 1; 4.9 reinstall `deploy/` after the verified deploy; 4.10 record Docker version, live-restore, docker-ce upgrade behaviour in `deploy/README.md` § 16 (placeholders there); 4.11 drills after § 16; 4.12 pull lines and the backup-timer disable drill after § 17.
- Follow-ups: `follow-ups/review-fixes.md` (4 entries); db-offsite-backup FU-1 never-enabled case, FU-2, FU-4 unchanged.
- Shellcheck and installer container test for the p4 comment edits not run (Docker down); re-run when Docker is back.

## 6. Autonomous decisions

- Execution mode in context (no subagent), commit message proposed Polish, stopped after Phase 4; epilogue done: `change.md` implemented, with the handoff in a follow-up commit instead of a separate epilogue `chore` commit. Would change: a maintainer wanting the literal epilogue commit.
- Runbook values for row 4.10 left as `<wersja>`/`<tak/nie>`/`<opis>` placeholders: only the maintainer can read the server.
- The hung-server drill is described with `…SIGSTOP…` rather than a full command, to avoid a second copy of the smoke's JavaScript; would change: a drill that needs a copy-paste command.
- Docker unavailable: recorded, not retried by starting Docker (forbidden).
