# Handoff — `portal-proc-lookup` (slice fix:portal-proc-lookup)

Phase 1 (tdd) is committed (`2d9aed0`): the health command and the smoke's SIGSTOP find the server as the only child of PID 1 (stat ppid after the last `)`), proven by executing the real JavaScript against fixture `/proc` trees. Phase 2 (impl, container proofs, runbook, seam sweep) is next.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-proc-lookup` |
| Commits | phase 1 `2d9aed0` on top of the plan-review commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 10 (1.6 [reviewer], 2.1-2.9) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.test.ts` | describe `ai-digest-run portal`: rewritten grep test, new describe "the lookup run against fixture /proc trees" (helpers `build`, `exec`) |
| `deploy/systemd/ai-digest-run.sh` | `mode_portal` `health_js`: ppid predicate |
| `scripts/image-smoke.sh` | `health_js` (byte-identical), `stop_js` (strict, exactly one match, `stopped pid=<n>` / `matched=<pids>`), new `fail` text |
| `context/changes/portal-proc-lookup/plan.md` | rows 1.1-1.5 ticked |

## 3. Verification

| Command | Result |
|---|---|
| RED (`vitest run deploy/systemd/ai-digest-run.test.ts -t portal`, old predicate) | 10 failed; first assertion: `expected [] to deeply equal [ [ 7, 'SIGKILL' ] ]` (health, native); also `expected '\nSIGNALS=[[7,"SIGSTOP"]]\n' to contain 'stopped pid=7'`, `expected '\nSIGNALS=[]\n' to contain 'matched=7,8\n'`. Rosetta health case green on old code, as planned. The no-counter test is green on old code by design (the first run's red there was a harness EEXIST, fixed with a per-run subdir) |
| GREEN `vitest run deploy/systemd` | 139 passed |
| Break 1: last-argument server.js predicate back in both health_js | red: native, docker exec, hostile-comm health cases + the grep test; Rosetta stayed green (meta-check: fixtures tell the two cmdline forms apart) |
| Break 2: ppid after the FIRST `)` | red: hostile-comm health, hostile-comm stop, grep test (it pins `lastIndexOf`) |
| Break 3: stop_js loosened to any match | red: two-children case |
| lint, format:check, typegen + tsc, build, `portal-local.sh smoke 3100` | OK |
| Vitest full | baseline 58 files / 1354 tests + 0 files / +10 tests = 58 / 1364 passed |
| shellcheck (AGENTS.md command) | exit 0 |
| E2E | skipped: phase says `Full e2e in phase gate: no` |

## 4. Next command

`/10x-implement portal-proc-lookup phase 2`

## 5. Open

- Row 1.6 [reviewer]; rows 2.7-2.9 CI at ship.
- Native amd64 proof is the Deploy `build` smoke after the merge (ship sub-step 6).
- Residual risk unchanged: an orphan reparented to docker-init also has ppid 1 (`stop_js` fails loudly with `matched=`).
- The old grep wording lingers in comments/runbook (`deploy/README.md` § 16, comment above `stop_js` partly updated): Phase 2 seam sweep.

## 6. Autonomous decisions

- Driver stays `tdd`; no mixed-phase scaffolding split needed. Skill prompts (manual gate, how to proceed, commit message) decided in place: commit the planned three files only, stop after phase 1, message `test(portal-proc-lookup): serwer portalu jako jedyne dziecko PID 1 (p1)`.
- `stop_js` and the test recorder print with `fs.writeSync(1, …)` (pipe stdout async on macOS). Would change: nothing.
- Test fixture dir is `lookupfx-*` under `os.tmpdir()` and cleaned in `afterAll` (prefix sweep).
