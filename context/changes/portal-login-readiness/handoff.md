# Handoff — `portal-login-readiness` (slice fix:portal-login-readiness)

Written by the `/10x-tdd` step, Phase 3, of run `2026-11-13-obsfix2`. Phases 1 (526ede3), 2 (c195dd8) and 3 (ebdd92f) are committed; Phase 4 is next. The
one thing the next agent must not get wrong: readiness is **reported, never wired to `health_js`**, and `prod-verify` (Phase 4) exits **1 only for
image-attributable faults** and **3 for config/state-dir faults** (plan review F1, D5 revised). The wrapper's check line now ends `ready=<yes|no|unknown> problems=<none|unknown|names>`; `ready!=yes` is exit 1 of the check.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-login-readiness`, cut from `main` at `72a0e4b` |
| Commits | Phase 1 `526ede3`, Phase 2 `c195dd8`, Phase 3 `ebdd92f` (+ handoff commits) on top of identity, research, plan, plan review |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 20 (rows 1.1-1.4, 2.1-2.6, 3.1-3.7 ticked; `[reviewer]` 1.5, 1.6, 2.7, 2.8, 3.8-3.10 and `[human]` 3.11 not mine) |
| Working tree | clean after the handoff commit |
| Roadmap | none: non-roadmap fix change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `health_js` writes `portal: health-kill pid= failures=` to `/proc/1/fd/2` before SIGKILL; `mode_portal` without `--rm`, prints `portal: start tag=`; new `mode_portal_stopped` (mode `portal-stopped`); `portal_line` + new `portal_ready` (readiness via `timeout 50 docker exec`, filtered words only); `unit_state_line` (three `systemctl show -p X --value` calls) is the first stdin line of `alert_container`; budget comment 560 s |
| `deploy/systemd/ai-digest-portal.service` | `ExecStopPost=-/usr/local/sbin/ai-digest-run portal-stopped` |
| `scripts/image-smoke.sh` | `health_js` equal to the wrapper's; `client_js` reads `/api/health/ready`; two new `ok` lines (readiness 503, health-kill line in `docker logs`) |
| `deploy/systemd/ai-digest-run.test.ts`, `units.test.ts` | 13 new tests; stubs gained `docker exec`, `inspect State.Status`, `systemctl show`; `timeout` stub now handles `timeout N cmd` as well as `--kill-after=…`; `lookupfx-` `afterAll` removes only its own dirs (portal-proc-lookup follow-up #1) |
| `Dockerfile` | `COPY src/instrumentation.ts` in `portal-build` (Phase 2 miss, see §6) |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-login-readiness` |
| RED (14 failed before the wrapper change) | e.g. `AssertionError: expected 'DOCKER run --rm --name ai-digest-port…' not to match / --rm( |$)/`; `expected '' to contain 'portal: stopped exit=running oom=fals…'`; `expected [ Array(1) ] to deeply equal [ Array(1) ]` (units.test `ExecStopPost`) |
| GREEN | `vitest run deploy/systemd`: 155 passed (2 files) |
| Break 1: `--rm` back in the run line | wrapper case `runs without --rm …` red; restored (cmp identical) |
| Break 2: `/proc/1/fd/2` write dropped from the smoke copy only | `PORTAL_FLAGS, the health command and the health flags equal the image smoke's exactly` red; restored. Meta-check: proves the pair stays one, not that the line reaches the log (the native proof does) |
| Break 3: `problems` name filter removed | planted-value case red; restored |
| Break 4: `portal-stopped` exit 1 on a missing container | `an absent or failing container … still exit 0` red; restored; 155 green |
| Native arm64 proof (scratchpad `plr-native/proof.sh`, `node:22-bookworm`, `--init`, uid 1000, `--read-only --cap-drop ALL`, wrapper's health flags + `health_js`, stand-in server SIGSTOPs itself) | with the write: `exit=137`, `healthkill_lines=1`, `portal: health-kill pid=7 failures=3`; with the write stripped: `exit=137`, `healthkill_lines=0` |
| Native `portal-stopped` on the stopped container (no `--rm`, name `ai-digest-portal`, real docker, wrapper in dry-run) | inspect `exited 137 false 3`; line `portal: stopped exit=137 oom=false health_streak=3 result=exit-code`; `docker rm -f` removed it; only `coiled-spring-run-db` left |
| `docker build --platform linux/amd64 -t ai-digest:local .` | first build FAILED (tsc: `startup.test.ts` cannot find `../../instrumentation`: the Dockerfile never copied `src/instrumentation.ts`); fixed, rebuilt exit 0 |
| `scripts/image-smoke.sh ai-digest:local` (Rosetta) | exit 0, new lines `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)` and `PASS: portal health kill leaves a health-kill line in the container log`, `ALL PASSED` (no exec format error) |
| `install-ops.test.sh` (container `ad-plr-install`) | `ALL PASSED`; shellcheck (AGENTS.md command) exit 0 |
| `pnpm lint && pnpm format:check`; typegen + `tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 65 files, 1487 tests = Phase 2 (65/1474) + 0 files / + 13 tests |
| `pnpm build`, `portal-local.sh smoke 3100` | OK, `PASS: /api/health/ready answers`; port 3100 free after |
| E2E | skipped: plan says `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd portal-login-readiness phase 4`

## 5. Open

- Manual rows: 3.11, 4.9, 4.10, 4.11, 4.12; `[reviewer]` rows 1.5, 1.6, 2.7, 2.8, 3.8, 3.9, 3.10 (+ 4.7, 4.8 at ship).
- Profile § 5 `PROD_VERIFY_CMD` lists exits 0/1/4 only; verify can exit 3 after this slice (maintainer `--setup` refresh).
- Phase 4 consumes the check line `… ready=<yes|no|unknown> problems=<…>` via `ad-ops status` (`portal_ready=`, `portal_problems=`) and `cmd_runs` must show the `portal: …` lines.
- Carried unproven: `OnFailure=` merge into a running alert; server Docker log driver relaying the health-kill line (4.11).
- `systemctl show` is called three times (not once with `-p A,B,C`) because the order of a multi-property `--value` answer is not promised; the plan's "one call" is therefore three.
- Plan Open Risks F6-F8 stand. Scratch files (`plr-*`, `plr-native/`) remain only in the scratchpad.

## 6. Autonomous decisions

- **TDD gate / mixed phase.** None of the new modes, lines or `ExecStopPost` existed; `Driver: tdd` kept. Inline (not TDD): unit file, smoke script, Dockerfile line, comments.
- **Manual-confirmation gate, commit-message, unrelated-paths and next-phase prompts** decided: commit the planned set only, proposed Polish message, stop after the phase.
- **Dockerfile `COPY src/instrumentation.ts` added** (not in the plan's file list): the image build failed type-checking without it, and without it the shipped image had no `instrumentation.ts`, so `portal: start config=` would never run in production. Would change: nothing; it is a Phase 2 miss. A Dockerfile guard test is not added (the image build is the proof).
- **`systemctl show` three calls** (see §5). Would change: a documented ordering promise.
- **Alert stdin = state line + last 5000 journal lines (5001)**; the existing 5000-line test was updated (first line, length 5001). `notify-failure` keeps its `run: ` head lines, so the state line survives the 500-line cut.
- **`timeout` test stub** now models `timeout N cmd`, because the old `shift 2` swallowed `docker` for the new `timeout 50 docker exec`.
- **`ready` words when not read**: `ready=unknown problems=unknown` (no exec unless active+healthy+current); a body without a `ready=` line is unknown too.
- **Existing portal check tests**: the `line()` helper no longer ends in `\n` (the line gained a suffix); `on` supplies a `ready=yes` body.
- **Native proof** used `node:22-bookworm` with a stand-in server, per plan; the `portal-stopped` native proof ran the real wrapper (dry-run env) against a real stopped container named `ai-digest-portal` (absent locally before), removed by the wrapper itself.
- **No `lessons.md`** exists; none applied.
