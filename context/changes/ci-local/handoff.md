# Handoff — `ci-local` (slice fix:ci-local)

The `/10x-tdd ci-local phase 1` step wrote this: Phase 1 (script frame, lock, cleanup, basic status, job `gate`) is committed, rows 1.1-1.8 ticked. The next agent (Phase 2, `tdd`) adds status hardening and reuse, stub-only; it must keep `ALL_JOBS=(gate)` semantics and never let a Docker object match CoiledSpring's names.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local` (cut from `main` at `53c7bb4`) |
| Commits | plan-stage commits + `test(ci-local): skrypt ci-local.sh, job gate i status (p1)` + a `docs(ci-local)` commit writing the sha into the Progress rows |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 26 (P1 1 `[reviewer]`, P2 5, P3 7, P4 13) |
| Working tree | clean after the commits (`.ci-local/` is gitignored) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/ci-local.sh` | the runner (mode 755): args, `--log`, lock, stale sweep, git archive, `ensure_image`, `start_runner`, `run_in`, `job_gate`, `post_status`/`finish`, EXIT cleanup |
| `scripts/ci-local/gate.sh` | in-container mirror of `ci.yml` job `gate` |
| `scripts/ci-local.test.ts` | 23 tests (stubbed `docker`/`gh`, throwaway git repos) |
| `context/changes/ci-local/plan.md` | Progress rows 1.1-1.8 ticked with sha |
| `context/changes/ci-local/change.md` | `status: implementing` |
| `context/changes/ci-local/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, `scripts/ci-local.sh` stubbed `exit 99`) | 21 failed / 2 passed; e.g. `AssertionError: expected [] to include 'ps -aq --filter label=ad-ci-local'`, `expected 0 to be greater than 0` (no `run ` calls) |
| GREEN | `vitest run scripts/ci-local.test.ts` 23/23 (one fixup: the CoiledSpring-name regex matched `ad-ci-local`; now `(?<![\w-])ci-local`) |
| `/bin/bash -n` + shellcheck `koalaman/shellcheck:v0.11.0` on both scripts | clean (after `SC2317,SC2329` and `SC2086` directives, same as the reference) |
| Real run `scripts/ci-local.sh --no-status --jobs gate <scratch 430e0ee>` (scratch commit object, no ref moved; sandbox disabled) | exit 0, 65 s; `--log` `gate success 65`; gate.log: Vitest 16 files / 248 tests (baseline 15/225, +1 file, +23), `next build` compiled (Google Fonts fetch worked in container) |
| Deliberate break (a) sweep filter `label=ad-ci-local` -> `label=ci-local` | red: sweep test, "removes only the ids it listed", CoiledSpring-name test; restored (`cmp` identical) |
| Deliberate break (b) as planned: `post_status` ignoring `--no-status` | stayed GREEN. Meta-check: the call sites (pending, `finish`) are already guarded by `status == 1`, so the guard inside `post_status` is redundant defence; the behaviour is protected by the parse. Re-broke where it matters: `--no-status) status=0` -> `status=1`: red `--no-status never invokes gh` (`expected true to be false`); restored |
| Deliberate break (c) scratch commit `d7e2061` adding `src/core/zz-break.ts` (`: any`) | `--no-status --jobs gate` exit 1, summary `gate failure 15`, gate.log names `no-explicit-any` in `/work/src/core/zz-break.ts`. Meta-check: the working tree never held the file (`git status src` clean), so the job reads the commit's tree |
| Leftovers | `docker ps -a --filter label=ad-ci-local -q` empty, `ad-ci-app` images none, `~/.cache/ad-ci-local.lock` absent, no `$TMPDIR/ad-ci.*`; `docker image inspect` ids of `ubuntu:24.04`, `node:22.22.3-bookworm`, `node:22.22.3-bookworm-slim` identical before/after (95d16d…, c8181c…, 9e23d6…) |
| `git diff --stat main -- src deploy Dockerfile scripts/image-smoke.sh` | empty |
| Local gate (contract order) | `pnpm lint` OK; typegen + `tsc` OK; Vitest 16 files / 248 tests (baseline 225/15, +23/+1); `pnpm build` OK. E2E skipped: phase says `Full e2e in phase gate: no` |
| Local DB reset | not applicable (no DB in this slice) |

## 4. Next command

`/10x-tdd ci-local phase 2`

## 5. Open

- Manual rows (human/reviewer checklist): 1.9 [reviewer], 2.5, 3.7, 4.10, 4.11 (CI at ship); 4.12 [human] optional `scripts/ci-local.sh *` in `sandbox.excludedCommands`; 4.13 [human] narrowed reuse rule.
- Phase 2 must add the test for "description cut to 140 chars" (not reachable in Phase 1: no path yields a long description before the Phase 2 `error: <reason>` status; the cut is already in `post_status`).
- Phase 1 `die` posts no `error` status after `pending` (Phase 2 scope). Real status runs must wait for Phase 2.
- `finish`/`post_status` have no retry yet (Phase 2); the `post_status` guard on `status` is redundant with its call sites (kept deliberately).
- Phase 2 tests first run under bash 5 in Phase 3's real run; the gate container already ran the Phase 1 file under bash 5 (248 tests green).
- Known risks and follow-ups unchanged (plan "Known risks"; Phase 4 writes `follow-ups/review-fixes.md`).

## 6. Autonomous decisions

- **Mixed-phase / gate prompts**: no implementation existed (`scripts/ci-local.sh` absent), phase is `Driver: tdd`; decided without asking, no redirect. Manual-confirmation gate, next-phase and commit-message prompts decided: commit the planned set only, stop after Phase 1, message `test(ci-local): skrypt ci-local.sh, job gate i status (p1)`. Would change: a dirty unrelated path (none existed).
- **RED made assertion-based** with a stub script (`exit 99`) instead of a missing file, per the step prompt.
- **Two commits instead of one**: the phase commit, then a `docs(ci-local)` commit that writes its sha into the Progress rows (the contract forbids `--amend`, and a dirty tree would fail `tree-clean.sh`). Would change: the orchestrator accepting an uncommitted sha write-back.
- **Description-cut test deferred to Phase 2** (see §5); **break (b) replaced** by the parse-level break (see §3). Rejected: removing the call-site guards just to make (b) bite (two layers are the safer code).
- **Stub detects the failing job by container name** (`-<job> timeout`), not by job-body content, so the fixture's real `gate.sh` is copied unchanged.
- **Job log gets an `ad-ci: <job>: running` first line** so `--log <sha> <job>` is non-empty even for stubbed runs.
- No sub-agent, no `AskUserQuestion`.
