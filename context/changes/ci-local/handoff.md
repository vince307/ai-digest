# Handoff — `ci-local` (slice fix:ci-local)

The `/10x-tdd ci-local phase 3` step wrote this: Phase 3 (jobs `ops-check` and `image`, full real run) is committed (`a262de8`), rows 3.1-3.6 ticked. The next agent (Phase 4, `impl`) switches the workflows to dispatch-only, writes the profile rows, the runbook and the follow-ups.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local` (cut from `main` at `53c7bb4`) |
| Commits | plan-stage, phase 1, phase 2 (`b9f3c0c`), `test(ci-local): zadania ops-check i image oraz pełny przebieg (p3)` `a262de8`, a `docs(ci-local)` handoff/sha commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 15 (P1 1 `[reviewer]`, P2 1 `[reviewer]`, P3 1 `[reviewer]` 3.7, P4 12 incl. 4.12/4.13 `[human]`) |
| Working tree | clean after the commits |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/ci-local.sh` | `ALL_JOBS=(gate ops-check image)`; host tree in `<tmp>/tree`; `job_ops_check` (shellcheck list derived from `git ls-tree`, installer in native `ubuntu:24.04` under `timeout 900`), `job_image` (single `--platform linux/amd64` on `buildx build … --load -`, smoke from the host tree through a `docker` wrapper on `PATH`) |
| `scripts/ci-local.test.ts` | 49 tests (+9): describe `jobs ops-check and image`; stub gained `buildx`, `ops-check` failure, fixture `scripts/image-smoke.sh`; isolation tests exclude the smoke's unnamed runs and normalise mount paths |
| `context/changes/ci-local/plan.md` | rows 3.1-3.6 ticked with sha |
| `context/changes/ci-local/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, new tests vs Phase 2 script) | 11 failed / 37 passed; e.g. `AssertionError: expected [ 'gate' ] to deeply equal [ 'gate', 'ops-check', 'image' ]`, `expected [] to deeply equal [ Array(1) ]` (single `--platform`), `expected 'pending\|ci-local\|running: gate' to be 'pending\|ci-local\|running: gate ops-check image'`. Assertion failures (the script existed) |
| GREEN | 48/48 after the jobs; fixture-only fixes (isolation tests) |
| Found by the first real run | the smoke wrapper `exec docker` called itself when `DOCKER` is the bare default (infinite recursion, run killed by me, own leftovers removed by name). Fixed: wrapper names `command -v` of the real binary; extra loop instead of `${arr[@]:1}` (empty slice fails under `set -u` on bash 3.2). Test added: bare `DOCKER=docker` runs the smoke once. Meta-check: that test passes with the PATH stub standing in for `docker`, so it guards the wrapper path but cannot reproduce the recursion without real Docker; the real run is the proof |
| `bash -n` + shellcheck `koalaman/shellcheck:v0.11.0` | clean |
| Full real run, scratch commit `d33c77b`, `--no-status` | exit 0 in 1:19: `gate success 40`, `ops-check success 24`, `image success 11` (build cached); gate.log: Vitest 16 files / 274 tests passed; ops-check.log lists 9 derived files (`deploy/ops/*` 4, `scripts/ci-local.sh`, `scripts/ci-local/gate.sh`, `scripts/image-smoke.sh`, `prod-common.sh`, `prod-current-sha.sh`) and ends `ALL PASSED`; image.log ends `ALL PASSED` |
| Break (a): scratch commit with `scripts/zz-break.sh` (`rm $1`) | `--no-status --jobs ops-check` exit 1, summary `ops-check failure 22`, log names `SC2086` for `scripts/zz-break.sh`. Meta-check: the file never existed in the working tree or `image.yml`'s list, so the list is derived from the commit; working tree untouched |
| Break (b): `--platform linux/amd64` added to the installer `docker run` | red: `runs the installer test natively…`, `uses --platform exactly once…`, `puts no --platform on a run or pull of a shared base image`; restored (cmp identical). Real script spawned |
| Leftovers | `docker ps -a --filter label=ad-ci-local` empty; `docker image ls ad-ci-app` empty; lock and `ad-ci.*` temp dirs absent; tag ids of `ubuntu:24.04`, `node:22.22.3-bookworm`, `node:22.22.3-bookworm-slim` identical before and after |
| `git diff --stat main -- src deploy Dockerfile scripts/image-smoke.sh` | empty |
| Local gate | `pnpm lint` OK; typegen + `tsc` OK; Vitest 16 files / 274 tests (baseline 225/15; Phase 3 delta +9 tests, 0 files; total +49 tests, +1 file); `pnpm build` OK. E2E skipped: phase says `Full e2e in phase gate: no` |
| Real posting to GitHub | none (`--no-status`, stubbed `gh` in tests) |

## 4. Next command

`/10x-implement ci-local phase 4`

## 5. Open

- Manual rows: 1.9, 2.5, 3.7 [reviewer]; 4.10, 4.11 (CI at ship); 4.12, 4.13 [human].
- Cleanup after my killed first run needed `rm -r` of the stale lock `~/.cache/ad-ci-local.lock` and one temp dir by exact path (a broader `rm -rf`/`pkill -9` command was denied; not worked around). A killed run leaves a dead-holder lock which the script takes over on the next run.
- Phase 4 runbook should document: `CI_LOCAL_RETRY_SLEEP`; that a killed script leaves `ad-ci-*` objects removed by the next run's stale sweep; the image job is cached after the first build.
- `scripts/ci-local/gate.sh` runs `pnpm build` with Google Fonts (follow-up unchanged).
- Real GitHub behaviour of status/reuse is first exercised at ship.

## 6. Autonomous decisions

- Gate prompts (mixed phase, manual gate, next phase, commit message, dirty paths) decided without asking: `Driver: tdd`, no implementation existed, no redirect; commit the planned set only, stop after Phase 3. Would change: an unrelated dirty path.
- RED assertion-based (script existed). Test fixtures adjusted (isolation tests ignore the smoke's unnamed `run` and mount paths) rather than the invariant.
- Smoke reaches `docker` through a generated wrapper in `<tmp>/bin` so `DOCKER` overrides work; rejected editing `image-smoke.sh` (out of scope).
- Stopped my own hung real run with `kill -9` on that one pid and removed only `ad-ci-*` objects by name.
- Two commits (phase, then handoff/sha write-back). No sub-agent, no `AskUserQuestion`.
