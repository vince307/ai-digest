# Handoff — `portal-proc-lookup` (slice fix:portal-proc-lookup)

Written by the `/10x-research` step of run `2026-11-13-obsfix-s01`: research is complete, nothing is implemented. The native cmdline rewrite was reproduced on a native arm64 build (server cmdline `next-server (v\0`), and the chosen criterion — `pid != 1` and the ppid field of `/proc/<pid>/stat` (parsed after the LAST `)`) equals `1` — killed the hung server with exit 137 both natively and under Rosetta. The next agent must not reintroduce any cmdline/comm/exe dependency, and must keep `health_js` byte-identical between the wrapper and the smoke.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-proc-lookup`, cut from `main` at `0daa4b2` |
| Commits | 2 on top of `0daa4b2` (`e806a02` identity, this research commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-proc-lookup/research.md` | raw native vs Rosetta `/proc` tables, health-probe and `docker exec` ppids, candidate table, executed kill test, test design, proposed phases |
| `context/changes/portal-proc-lookup/change.md` | frontmatter only: `status: preparing`, `updated` |
| `context/changes/portal-proc-lookup/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `docker build -t pplookup-arm64:local .` (native arm64, no `--platform`) | exit 0 |
| `/proc` dump via `docker exec` in native and Rosetta portal containers (smoke's `portal_flags`) | server pid 7, ppid 1 in both; cmdline native `next-server (v\0`, Rosetta `node\0--no-opt\0-r\0/proc/.reset\0server.js\0`; exec'd reader ppid 0 |
| old last-argument lookup (count) | native exit 1, Rosetta exit 0 (reproduces the `Deploy` failure natively) |
| healthcheck process table | `/bin/sh` ppid 0, probe `node` ppid = sh pid (19), both architectures |
| kill test with ppid criterion (scratch script, smoke flags + health flags) | arm64 and amd64: `stopped pid=7`, `exited after 102s code=137 health=unhealthy` |
| `scripts/image-smoke.sh pplookup-arm64:local` | exit 1 at `FAIL: yt-dlp does not run` (`rosetta error: failed to open elf at /lib64/ld-linux-x86-64.so.2`): full native smoke impossible here |
| cleanup | all `pplookup-*` containers, the `pplookup-net` network and the `pplookup-arm64:local` image removed; `ai-digest:local` (maintainer's amd64 image) only used, not changed |

Research-only step: lint, typecheck, Vitest, build and smoke not run (no code changed). Native amd64 not observed (inferred equal to native arm64; authoritative proof stays the post-merge `Deploy` `build` smoke).

## 4. Next command

`/10x-plan portal-proc-lookup`

## 5. Open

- Plan: phase 1 Driver `tdd` — executable tests in `deploy/systemd/ai-digest-run.test.ts` running the real `health_js`/`stop_js` bytes against fixture `/proc` trees (both cmdline forms, probe `sh`/`node`, `docker exec` reader, `self`), red on today's predicate; then the ppid predicate in `mode_portal` `health_js`, `scripts/image-smoke.sh` `health_js` and `stop_js` (exactly one match, new `fail` text); replace the two grep tests pinning `server.js`. Phase 2 Driver `impl` (verification; may fold in): native arm64 scratch run of the portal section + amd64 `scripts/image-smoke.sh`. `Full e2e in phase gate: no`.
- Residual risk (inferred): an orphaned probe `node` reparented to docker-init would also match ppid 1; `health_js` would kill it too (harmless), a strict `stop_js` would fail loudly with `matched=…`.
- Superseded statement kept: archived `portal-backup-watch` impl-review F1 "natively the cmdline is `node server.js`" is contradicted by this research (archive not edited).
- `main` stays undeployable until this ships; production on `d2e4ab3` (inherited, not observed).

## 6. Autonomous decisions

- Chosen criterion ppid==1 && pid!=1 over comm prefix, exe, and either-cmdline-form matching. Why: the only predicate identical across native and Rosetta that reads nothing Next or Rosetta controls; observed on four process tables. Would change: the server spawning children or a container layout without `--init`.
- Rejected dropping `--init` (server as PID 1): the health command could not SIGKILL its namespace's init. Would change: a different hung-server strategy (e.g. external watchdog), out of this fix's scope.
- Used the maintainer's existing amd64 `ai-digest:local` image read-only for the Rosetta side instead of rebuilding amd64 (avoids `--platform` on shared base images, profile § 8). Would change: that image being from a different Dockerfile than the branch (portal layout same since F-01; acceptable for a process-table check).
- No portal-only mode added to the smoke in the proposal (contract change not needed for the fix). Would change: the plan wanting a repeatable native pre-merge gate.
- No subagents: a narrow single-area question; reproduction needed sequential Docker runs.
