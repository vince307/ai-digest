<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Find the portal server process without relying on its cmdline

- **Plan**: context/changes/portal-proc-lookup/plan.md
- **Mode**: Deep (claims checked inline against the code; no sub-agent — four files, all read directly)
- **Date**: 2026-11-13
- **Verdict**: SOUND after fixes (REVISE before)
- **Findings**: 1 critical, 2 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F2, F3) |
| Plan Completeness | FAIL → fixed (F1) |

## Grounding

5/5 paths ✓ (`deploy/systemd/ai-digest-run.sh`, `scripts/image-smoke.sh`, `deploy/systemd/ai-digest-run.test.ts`,
`deploy/README.md`, `.github/workflows/deploy.yml`), symbols ✓ (`mode_portal` `health_js`, smoke `health_js`/`stop_js`,
`portal_flags`/`PORTAL_FLAGS` with `--init`, the equality test's `/health_js='([^']*)'/`, the two grep tests asserting
`server.js` / `a[a.length-2]==="server.js"`), brief↔plan ✓. The seam-sweep regex today hits exactly the lines the
plan rewrites (wrapper/smoke strings, the smoke `fail` text, the test at describe `ai-digest-run portal`).

## Questions the step prompt asked, answered against the code

- **Does the proof transfer to native amd64?** Yes. The new predicate reads only `/proc/<pid>/stat` and the ppid after
  the last `)`; nothing cmdline/comm/exe. The process tree (docker-init PID 1 → server) comes from Docker `--init`,
  identical on every arch; native arm64 differs from native amd64 only in CPU, not in an emulation layer, and the
  Rosetta run covers the emulated layout. Pinned: `--init` in both flag sets (test "runs the portal under --init …").
- **Health check's own process tree.** `--health-cmd "node -e '…'"` is CMD-SHELL: Docker execs `/bin/sh -c` into the
  namespace with a parent outside it (ppid 0); the probe `node` is the shell's child (or ppid 0 if dash execs it). The
  smoke's `docker exec … node -e "$stop_js"` reader has ppid 0. Neither is ever 1. The one way to reach ppid 1 —
  an orphaned probe reparented to docker-init — needs the shell killed by Docker's health timeout (default 30 s) while
  node lives; `health_js` aborts its fetch at 4 s. The plan records it (D2, Open Risks): harmless for `health_js`,
  loud `matched=…` for `stop_js`. Accepted.
- **Fake-/proc tests run the REAL JS?** Yes: the plan extracts `health_js` from the wrapper and `stop_js` from the smoke
  with the same regex the equality test uses, substitutes paths and asserts the real paths are gone. F2 tightens the
  substitution traps.
- **Deploy-at-ship row provable and placed right?** No → F1 (fixed).

## Findings

### F1 — `(Deploy at ship)` row 2.10 can never be ticked and fails the impl-review gate

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 Manual Verification / Progress 2.10
- **Detail**: The impl-review gate (`.claude/skills/10x-autonomous-run/references/gates.md`) admits open `[reviewer]`
  rows only when tagged `(CI at ship)`; a `(Deploy at ship)` row would fail it. Even with the right tag it cannot be
  ticked: the ship step archives and ticks CI rows on the PR head BEFORE the merge, the Deploy runs after the merge,
  and sub-step 7 commits nothing on `main`; the ship gate then finds an open `[reviewer]` row in the archived plan.
  The proof itself is already automatic: `DEPLOY_CMD` (`scripts/prod-deploy.sh wait <merge sha>`) exits 0 only when
  the `deploy` job succeeded; it `needs: build`, and a status-triggered `build` always runs `Smoke` before `Push`
  (`.github/workflows/deploy.yml`: the existing-image skip is dispatch-only).
- **Fix**: removed the bullet and row 2.10; added "### Ship-time proof (not a Progress row)" naming sub-step 6 as the
  native amd64 gate and asking the ship report to quote the `build` `Smoke` lines; decision D8.
- **Decision**: FIXED

### F2 — Fixture traps: hostile comm and path substitution

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 change 1; Critical Implementation Details
- **Detail**: (a) A comm merely "containing `) S 1`" does not make the first-`)` break go red: `30 (x) S 1) S 19`
  parsed after the first `)` yields field `1)`, not `1`; the break row 1.3 would stay green and prove nothing. The
  comm must be `x) S 1 ` (trailing space). (b) On Linux CI `os.tmpdir()` is `/tmp`, so a fixture or counter path like
  `/tmp/hc…` or a `…/proc` leaf would trip the "no real path left" assertion or, worse, satisfy it wrongly. (c) The
  recorder printed on `exit` with `console.log` writes to a pipe, asynchronous on macOS where the local gate runs.
- **Fix**: plan now fixes the hostile comm to `x) S 1 ` and adds a "Harness traps" bullet (path naming, `replaceAll`
  then assert, `fs.writeSync(1, …)` in the recorder).
- **Decision**: FIXED

### F3 — Scope check pinned to `0daa4b2`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 Automated Verification (row 2.5)
- **Detail**: `git diff --name-only 0daa4b2..HEAD` would list foreign files once the orchestrator merges a newer `main`
  into the branch.
- **Fix**: changed to `git diff --name-only main...HEAD`.
- **Decision**: FIXED

### F4 — Follow-ups triggered by "next edit of `scripts/image-smoke.sh`"

- **Severity**: 💬 OBSERVATION
- **Dimension**: Blind Spots
- **Location**: change.md follow-up table
- **Detail**: `2026-11-11-observability-fixes` #14, #25 and `2026-11-11-markdown-weekly-digest` #7 name this file;
  all three carry "Closed by digest-email-delivery (S-06)" lines (checked). No open follow-up's trigger fires; the
  `|| fail "<what>"` convention is kept by the plan (`stop_js` capture keeps its `|| fail`). Nothing to pull in.
- **Decision**: RECORDED

### F5 — Drivers, e2e lines and phase sizing are right

- **Severity**: 💬 OBSERVATION
- **Dimension**: Lean Execution
- **Location**: Phases 1–2
- **Detail**: Phase 1 `Driver: tdd` — the ppid lookup does not exist and the native fixture test fails on today's
  predicate (checked: native cmdline `next-server (v\0` gives `a[a.length-2]="next-server (v"`; Rosetta's gives
  `server.js`, so the plan's "Rosetta passes on old code" is right). Phase 2 `Driver: impl` (container proofs, docs,
  seam sweep, the last impl phase). Both `Full e2e in phase gate: no` — no rendered UI or route touched. Two phases,
  each one session; no PRD product decision involved, so no `[human]` row is needed.
- **Decision**: RECORDED

VERDICT: PROCEED — the ppid-after-last-paren criterion reads nothing Next or Rosetta controls and the health/exec trees never reach ppid 1; the unprovable Deploy row was replaced by the ship step's own DEPLOY_CMD gate and the fixture traps were fixed in plan.md
