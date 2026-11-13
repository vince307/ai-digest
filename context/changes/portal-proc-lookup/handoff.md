# Handoff — `portal-proc-lookup` (slice fix:portal-proc-lookup)

Phase 2 (impl) is committed (`90ea1b1`): native arm64 and amd64 container proofs passed, runbook and wrapper comment updated, change status `implemented`. Next is `/10x-impl-review`; the native amd64 proof is the `Deploy` build smoke after the merge, do not claim it earlier.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-proc-lookup` |
| Commits | phase 1 `2d9aed0`, phase 2 `90ea1b1` (plus docs and handoff commits) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 4 (1.6 [reviewer], 2.7-2.9 [reviewer] CI at ship) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/README.md` | § 16: hung-server bullet and drill bullet describe the only child of `docker-init` and point at `stop_js` |
| `deploy/systemd/ai-digest-run.sh` | comment after `mode_portal` args: ppid lookup, why not cmdline |
| `context/changes/portal-proc-lookup/plan.md` | rows 2.1-2.6 ticked |
| `context/changes/portal-proc-lookup/change.md` | status `implemented` |

## 3. Verification

| Command | Result |
|---|---|
| Native arm64 (`ad-pplookup-arm64:local`, no `--platform`, portal flags, `--internal` network) | healthy; committed `stop_js`: `stopped pid=7` exit 0; container exit **137** |
| Break: `stop_js` from `git show 0daa4b2:scripts/image-smoke.sh` on the same native image | exit 1 (no entry ends in server.js); meta-check: reproduces the red Deploy failure, so the native proof discriminates |
| `docker buildx build --platform linux/amd64 -t ad-pplookup-amd64:local --load .` then `scripts/image-smoke.sh` | `PASS: portal healthy under the server flags`, `PASS: portal health kills a hung server (exit 137)`, `ALL PASSED` |
| Cleanup | both images, containers and networks removed (`docker ps -a`/`network ls` grep empty); `ai-digest:local` untouched |
| Seam sweep | `git grep -E 'ending in server\.js\|last argument\|a\[a\.length-2\]' -- deploy scripts AGENTS.md` empty; three JS strings carry the same predicate; remaining `server.js` mentions are the entrypoint (true); test helper cleans `lookupfx-*` in `afterAll`. Fixed: README § 16 two bullets, wrapper comment |
| validate-rule-files | PASS |
| lint, format:check, typegen+tsc, build, `portal-local.sh smoke 3100` | OK |
| Vitest full | baseline 58 files / 1354 tests + 0 files / +10 tests = 58 / 1364 passed |
| E2E | skipped: phase says `Full e2e in phase gate: no` |
| Scope | diff vs main: the planned files plus `scripts/image-smoke.sh` and the test from phase 1 |

## 4. Next command

`/10x-impl-review portal-proc-lookup`

## 5. Open

- Row 1.6 [reviewer]; rows 2.7-2.9 [reviewer] (CI at ship).
- Native amd64 proof is the `Deploy` `build` Smoke after the merge (ship sub-step 6); quote its PASS lines in the ship report.
- Maintainer drill (row 4.11 of the archived portal-backup-watch plan) text now in `deploy/README.md` § 16.
- Residual risk: an orphan reparented to docker-init also has ppid 1 (`stop_js` fails loudly with `matched=`).

## 6. Autonomous decisions

- Skill prompts (manual gate, how to proceed, commit message) decided in place: one commit of the planned files, stop after phase 2, message `docs(portal-proc-lookup): dowód w kontenerach i opis wyszukiwania serwera (p2)` (docs dominates: no code changed in this phase). Would change: nothing.
- Container proof via scratchpad scripts extracting `portal_flags`, `health_js`, `stop_js` from the committed smoke (not committed), as the plan says.
- Sha fill-in for the ticked rows and this handoff go in a separate follow-up commit (amend forbidden).
