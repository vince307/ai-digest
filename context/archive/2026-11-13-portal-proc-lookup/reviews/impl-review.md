<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Find the portal server process without relying on its cmdline

- **Plan**: context/changes/portal-proc-lookup/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-11-13
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## How the review was done

The code diff is four files (`deploy/systemd/ai-digest-run.sh`, `scripts/image-smoke.sh`,
`deploy/systemd/ai-digest-run.test.ts`, `deploy/README.md`), so the drift and safety passes were done inline rather
than by two subagents (autonomous decision, see the handoff §6). Every suite was re-run by the reviewer; nothing below
is inherited from the phase handoffs.

### Suites (reviewer's own runs, branch head `7e97e6b`)

| Suite | Result vs baseline (main `0daa4b2`: 58 files / 1354 tests; e2e 1) |
|---|---|
| `pnpm lint`, `pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | OK |
| Vitest full | 58 files / 1364 tests passed = 58 + 0 files, 1354 + 10 tests (4 health `it.each` + 1 counter + 2 stop + 3 stop-refusal; the rewritten grep test replaces one, net 0) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK (`portal-local: ok`) |
| `pnpm exec playwright test` (full suite, first run on the slice) | 1 passed = baseline 1 + 0 |
| install-ops container test | `PASS: systemd units installed and verified`, `ALL PASSED`, exit 0 |
| shellcheck (AGENTS.md command) | exit 0 |
| actionlint (three workflows) | exit 0 |
| Native arm64 (`ad-ir-arm64:local`, no `--platform`), committed `portal_flags` + health flags + `--internal` network, committed `stop_js` | `healthy`, `uname -m` = `aarch64`, process table `1 0 docker-init`, `6 1 "next-server (v\0"` (native cmdline rewrite observed), `stopped pid=6`, container exit **137** after 102 s |
| Native arm64, `health_js` kill path isolated from `stop_js` (server SIGSTOPped by `sh -c kill -STOP <pid>`) | container exit **137** after 102 s: the committed `health_js` alone finds and kills the native server |
| Native break: `stop_js` from `git show 0daa4b2:scripts/image-smoke.sh` on the same native image | exit 1 (the red Deploy failure reproduced natively) |
| `docker buildx build --platform linux/amd64 -t ad-ir-amd64:local --load .` + `scripts/image-smoke.sh ad-ir-amd64:local` | 28 PASS lines incl. `PASS: portal healthy under the server flags`, `stopped pid=7`, `PASS: portal health kills a hung server (exit 137)`, `ALL PASSED`, exit 0 |

A first amd64 smoke run was invalidated by the reviewer: a deliberate-break `sed` on `scripts/image-smoke.sh` ran while
bash was still reading the script, which ended in a parse error at line 264. That run is discarded; the clean re-run
above is the evidence.

### TDD red and deliberate breaks (re-executed)

- RED: the branch test file against `main`'s `ai-digest-run.sh` and `image-smoke.sh`: 9 failed / 111 passed. Failing:
  health native, docker exec, hostile comm; every `stop_js` case; the rewritten grep test. Health Rosetta passes, as
  the plan expects. The assertions are real (`expect(r.signals).toEqual([[7, "SIGKILL"]])`, `stopped pid=7`).
- Break: ppid parsed after the FIRST `)` in all three strings: 3 red (hostile-comm health, hostile no-child stop, the
  grep pin), restored green. Meta-check: the native comm `next-server (v` holds no `)`, so the hostile fixture is the
  only case that tells the two parses apart, and it does.

### Seams and boundaries

- `health_js` byte-identical in the wrapper and the smoke (extracted and compared; also pinned by the existing
  equality test). The predicate string is identical in all three JS strings, which read only `/proc/<pid>/stat`
  and contain no `'`.
- No stale lookup text: `git grep 'ending in server\.js|last argument|a\[a\.length-2\]'` over `deploy scripts AGENTS.md src`
  is empty; the remaining `server.js` mentions are the entrypoint.
- No `src/` change, no migration, no endpoint. No host, address or domain added (only `127.0.0.1` in the unchanged
  health URL). `.claude/`, `.env`, `data/` untouched; `.claude/settings.json` last modified 2026-10-10, hooks present;
  no `--no-verify` in the branch's commit messages.

## Findings

### F1 — Native amd64 is still observed only after the merge

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan.md "Ship-time proof (not a Progress row)"
- **Detail**: The two observed process tables (native arm64: cmdline `next-server (v`; amd64 under Rosetta: the
  `node … server.js` form) both give the server ppid 1 with no other ppid-1 process, and the predicate reads only the
  kernel's `stat` ppid, which neither Next nor the CPU architecture changes. The native amd64 run is the `Deploy`
  `build` Smoke, which blocks the push. Residual: an orphaned health probe reparented to docker-init (needs a probe
  surviving past `AbortSignal.timeout(4000)` and Docker's 5 s timeout) would make `stop_js` fail loudly with
  `matched=`.
- **Fix**: none now; the ship report quotes the `Deploy` `build` Smoke lines, as the plan says.
- **Decision**: ACCEPTED (record)

### F2 — Test cleanup removes every `lookupfx-*` dir in the temp dir

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: deploy/systemd/ai-digest-run.test.ts, describe "the lookup run against fixture /proc trees", `afterAll`
- **Detail**: `afterAll` deletes all `lookupfx-*` entries of `tmpdir()`, not only the ones this run created, so two
  Vitest runs of this file on one machine at the same time could delete each other's fixtures. ci-local runs in its own
  container, so only two local runs at once could meet it.
- **Fix**: keep the `mkdtempSync` results in an array and remove only those.
- **Decision**: ACCEPTED (record; follow-up in follow-ups/review-fixes.md)

### F3 — The runbook drill points at a string that is not on the server

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/README.md § 16, drill bullet
- **Detail**: The drill says `docker exec ai-digest-portal node -e "$stop_js"` with `stop_js` from
  `scripts/image-smoke.sh`; the server install copies only `deploy/`, so the maintainer copies the string from the
  repo by hand. It matches the plan's wording and works; it is one copy step for the maintainer.
- **Fix**: none now; revisit if the drill (row 4.11 of the archived portal-backup-watch plan) trips on it.
- **Decision**: ACCEPTED (record)

## Progress rows

- 1.6 [reviewer]: performed and ticked (same predicate in the three strings, `stat` only, no `'`; `stop_js` signals
  only in the `m.length===1` branch, proven by the no-child, two-children and hostile no-child cases).
- 2.7, 2.8, 2.9 [reviewer] (CI at ship): left open for the ship step. Each names its job (`image`, `ops-check`,
  `gate`) and its lines were seen in `scripts/ci-local.sh --log 11ab01ace1cc82efef255128d9300f0bb9750bdd <job>` by the
  reviewer: `PASS: portal healthy under the server flags`, `PASS: portal health kills a hung server (exit 137)`,
  `ALL PASSED`; `PASS: systemd units installed and verified`, `ALL PASSED`; `Test Files  58 passed (58)`.

MERGE: CLEAR — no critical or warning findings, every criterion met, all suites green (Vitest 58/1354+10, e2e 1, native arm64 and amd64 kill proofs exit 137)
