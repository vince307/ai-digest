# Find the portal server process without relying on its cmdline — Implementation Plan

## Overview

`main` (`0daa4b2`) cannot deploy: the `Deploy` run 43416931216 failed in job `build`, step `Smoke`, with
`FAIL: cannot stop the portal server process (no /proc entry ending in server.js)`. Natively, Next.js rewrites the
server's `/proc/<pid>/cmdline` through `process.title` (`next-server (v\0`), so the last-argument `server.js` lookup in
the portal's health command and in the smoke's SIGSTOP step finds nothing; under ci-local's Rosetta emulation the
cmdline is untouched, which is why ci-local was green. This plan replaces the lookup with a criterion that reads nothing
Next or Rosetta controls — **the only child of PID 1 (docker-init)** — in `mode_portal` `health_js`
(`deploy/systemd/ai-digest-run.sh`) and in `scripts/image-smoke.sh` (`health_js`, `stop_js`), led by tests that
execute the real JavaScript against fixture `/proc` trees of both cmdline forms. No migration, no UI, no `src/` change.

## Current State Analysis

- `deploy/systemd/ai-digest-run.sh` `mode_portal`: `local health_js='…'` — fetch `/api/health` with
  `AbortSignal.timeout(4000)`, counter in `/tmp/hc`, at the third failure in a row scans `/proc/*/cmdline` and SIGKILLs
  every entry with `d!=="1"&&a[a.length-2]==="server.js"`. Runs with `PORTAL_FLAGS` (contains `--init`).
- `scripts/image-smoke.sh` portal section: byte-identical `health_js`; `stop_js` (same last-argument test, SIGSTOP of
  every match, exit 0 if any) through `docker exec "$pname" node -e "$stop_js" || fail "cannot stop the portal server
  process (no /proc entry ending in server.js)"`, then the 240 s wait for exit code 137 and
  `ok "portal health kills a hung server (exit 137)"`.
- `deploy/systemd/ai-digest-run.test.ts` describe `ai-digest-run portal`: "PORTAL_FLAGS, the health command and the
  health flags equal the image smoke's exactly (impl-review)" pins wrapper `health_js` == smoke `health_js` (stays);
  "runs the portal under --init … kills a hung server itself" asserts `js` contains `"server.js"`; "finds the server by
  its last argument, never PID 1 …" asserts `a[a.length-2]==="server.js"` in `health_js` and `stop_js`. Nothing
  executes the lookup — the grep tests pinned exactly the wrong predicate.
- Research (`research.md`, observed natively on arm64 and under Rosetta): server pid 7, ppid 1 in both; cmdline native
  `next-server (v\0`, Rosetta `node\0--no-opt\0-r\0/proc/.reset\0server.js\0`; comm `next-server (v` / `next-server (v1`
  (spaces and `(` inside the comm, so the `stat` ppid must be parsed after the LAST `)`); `docker exec` and healthcheck
  `/bin/sh` enter with ppid 0; the probe `node` has ppid = the shell's pid; `/proc/self` resolves to the reader. The ppid
  criterion in `health_js` and a strict `stop_js` killed the hung server with exit 137 after 102 s in both
  architectures.
- A full `scripts/image-smoke.sh` on a native arm64 image stops at `yt-dlp does not run` (`yt-dlp_linux` is amd64-only),
  so the native pre-merge proof is a scratch run of the portal section only; the authoritative native amd64 proof is
  the `Deploy` `build` smoke after the merge.
- The archived `context/archive/2026-11-13-portal-backup-watch/reviews/impl-review.md` F1 says "natively the cmdline is
  `node server.js`": wrong (research). The archive is immutable; `change.md` of this change records the correction.
- Baseline measured on this branch (`d564de9`, tree = main `0daa4b2` + docs): Vitest `58` files, `1354` tests passed.
- `context/foundation/lessons.md` does not exist; no lesson applies.

## Desired End State

- `health_js` (wrapper and smoke, still byte-identical and single-quote-free) SIGKILLs, at the third failure in a row
  after a first success, every `/proc` entry `d` with `d!=="1"` whose `stat` ppid (field after the last `)`) is `1` —
  the server under `--init`, whatever its cmdline says.
- `stop_js` collects the same matches and requires exactly one: it SIGSTOPs it and prints `stopped pid=<n>`, or prints
  `matched=<pids>` and exits 1; the smoke's `fail` text names the criterion (`not exactly one child of PID 1`), not
  `server.js`.
- `ai-digest-run.test.ts` runs both scripts' real bytes against fixture `/proc` trees (native and Rosetta cmdlines, a
  probe `sh`/`node`, a `docker exec` reader, `self`, a non-pid file, a comm containing `) S 1`) and asserts the recorded
  signals; the two grep tests pinning `server.js` are replaced.
- Native arm64 portal-section run and the amd64 (Rosetta) `scripts/image-smoke.sh` both print the kill PASS; after the
  merge the `Deploy` `build` smoke passes natively and the deploy proceeds.
- Runbook § 16 and comments describe the server as "the only child of PID 1", not "the `server.js` process".

### Key Discoveries:

- `node_modules/next/dist/server/lib/start-server.js` `startServer`: ``process.title = `next-server (v${"16.4.6"})` ``.
- The `health_js` equality test extracts with `/health_js='([^']*)'/`; `stop_js` is extractable the same way
  (`/stop_js='([^']*)'/`), so both must stay free of `'`.
- CI log lines seen in `scripts/ci-local.sh --log 11ab01ace1cc82efef255128d9300f0bb9750bdd <job>`: image
  `PASS: portal healthy under the server flags`, `PASS: portal health kills a hung server (exit 137)`, `ALL PASSED`;
  ops-check `PASS: systemd units installed and verified`, `ALL PASSED`; gate `Test Files  58 passed (58)`,
  `Tests  1354 passed (1354)`.
- `gh run view 43416931216 --log`, job `build`, step `Smoke`: `PASS: portal healthy under the server flags` then
  `FAIL: cannot stop the portal server process (no /proc entry ending in server.js)`; step `Push` skipped, job `deploy`
  skipped.
- `scripts/ci-local.sh` `job_image` builds with `docker buildx build --platform linux/amd64 -t ad-ci-app:<run> --load`
  and removes the image at exit; ci-local refuses a commit unknown to GitHub, so the unpushed branch cannot use it
  before the ship step.

## What We're NOT Doing

- No container-layout change: `--init` stays, `PORTAL_FLAGS`/`portal_flags` and the health flags are unchanged (the
  server as PID 1 could not be SIGKILLed from inside its namespace).
- No cmdline, `comm` or `exe` criterion, not even as an extra guard (all three differ between native and Rosetta or
  depend on Next's title).
- No portal-only mode in `scripts/image-smoke.sh` and no native-arch job in `scripts/ci-local.sh` (that would fire the
  `gated-server-deploy` "Reduced-env smoke" follow-up; the post-merge `Deploy` smoke is the native gate).
- No edit of anything under `context/archive/` (the wrong F1 sentence is corrected in this change's `change.md`).
- No triggered follow-up pulled in (change.md table: none fired), no `ad-ops`/`ad-deploy` change, no profile change,
  no migration, no `src/` change.

## Implementation Approach

Two phases. Phase 1 (tdd) writes executable lookup tests first — red on today's predicate for the native fixture — then
puts the ppid predicate into the three JavaScript strings. Phase 2 (impl) proves the committed bytes in real containers
(native arm64 portal section, amd64 Rosetta full smoke), updates the runbook and comments, and sweeps the seams. The
fix reaches production only through the merge → ci-local → `Deploy` path; its native amd64 proof is that run's `build`
smoke.

## Critical Implementation Details

- **The predicate** (identical in all three strings; the `stat` comm may contain spaces and `)`):
  `const s=fs.readFileSync("/proc/"+d+"/stat","utf8");if(d!=="1"&&s.slice(s.lastIndexOf(")")+2).split(" ")[1]==="1")…`
  inside the existing per-entry `try{…}catch{}` (non-pid entries have no `stat` and throw). `stat` after the last `)`
  is `<state> <ppid> …`, so field `[1]` is the ppid.
- **Tests must never touch the real `/proc` or signal real processes.** The gate's Vitest also runs in Linux containers
  (ci-local `gate`), where `/proc` exists: after substituting the fixture path and the counter path the test asserts the
  executed text contains no `/proc` and no `/tmp/hc` any more, and the preamble replaces `process.kill` with a recorder
  (printed on `exit`) and `fetch` with a rejecting stub before the script runs.
- **Harness traps (plan review F2).** Name the fixture dir and the counter file so the substituted text cannot
  contain `/proc` or `/tmp/hc` by accident (Linux `os.tmpdir()` is `/tmp`: no `mkdtemp(join(tmpdir(),"hc"))`, no
  `…/proc` leaf); replace every occurrence (`replaceAll`), then assert none is left. The preamble's recorder prints on
  `exit` with `fs.writeSync(1, …)` (stdout to a pipe is asynchronous on macOS, where the local gate runs).
- **`stop_js` stays strict** (exactly one match): a second ppid-1 process (research's inferred orphaned probe) makes the
  smoke fail loudly with `matched=<pids>`, never stop the wrong process silently. `health_js` keeps "kill every match"
  (killing a stale orphaned probe together with the server is harmless).
- **Both strings stay single-quote-free**, and the wrapper/smoke `health_js` stay byte-identical (the existing equality
  test is the pin).

## Phase 1: The server is the only child of PID 1

Driver: tdd
Driver why: the ppid lookup is absent and an executable fixture test of the native cmdline fails on today's predicate.
Full e2e in phase gate: no

### Overview

The health command and the smoke's SIGSTOP step find the server by its parent (docker-init), proven by running the real
JavaScript against fixture process tables of both architectures.

### Changes Required:

#### 1. Executable lookup tests (red first)

**File**: `deploy/systemd/ai-digest-run.test.ts` (describe `ai-digest-run portal`)

**Intent**: A helper builds a fixture `/proc` in a temp dir (directories `<pid>` with `stat` and `cmdline`, a `self`
entry, a plain file `cpuinfo`), extracts `health_js` from the wrapper and `stop_js` from the smoke, substitutes the
fixture dir for `/proc` and a temp file for `/tmp/hc`, asserts neither real path remains, prepends a preamble that
records `process.kill(pid, sig)` and stubs `fetch` to reject, runs it with `node -e` and returns exit code, stdout and
recorded signals. Fixture tables (from research): native (`1 (docker-init) S 0`, `7 (next-server (v) S 1` cmdline
`next-server (v\0`, `19 (sh) S 0`, `25 (node) S 19`), Rosetta (same, `7 (next-server (v1) S 1` cmdline
`node\0--no-opt\0-r\0/proc/.reset\0server.js\0`), `docker exec` (reader `25 (node) S 0`, no shell), a hostile entry
whose comm is `x) S 1 ` (trailing space; `stat` `30 (x) S 1 ) S 19 …`, so a first-`)` parse reads ppid `1` and the
first-paren break really goes red) with real ppid 19, a table with no ppid-1 child, a table with two. Cases:
- `health_js`, counter `2` (third failure): native, Rosetta and `docker exec` tables → exactly `[[7,"SIGKILL"]]`, exit 1;
  the hostile entry is never killed.
- `health_js`, counter absent → no signal, no counter written, exit 1; counter `0` → no signal, counter becomes `1`.
- `stop_js`: native and Rosetta → `[[7,"SIGSTOP"]]`, `stopped pid=7`, exit 0; no ppid-1 child or two → no signal,
  `matched=` line, exit 1.
- The two grep tests are rewritten: "runs the portal under --init … kills a hung server itself" drops
  `toContain("server.js")`; "finds the server by its last argument …" becomes "finds the server as the only child of
  PID 1, never by cmdline …": both strings contain `lastIndexOf(")")` and `d!=="1"`, neither contains `cmdline`,
  `/comm` or `/exe`.

**Contract**: the equality test "PORTAL_FLAGS, the health command and the health flags equal the image smoke's exactly
(impl-review)" is unchanged; the helper lives in the test file (no new test file).

#### 2. The predicate in the wrapper and the smoke

**File**: `deploy/systemd/ai-digest-run.sh` (`mode_portal` `health_js`), `scripts/image-smoke.sh` (`health_js`,
`stop_js`, the `fail` text after `docker exec … "$stop_js"`, the comment above `stop_js`)

**Intent**: Replace the cmdline read with the predicate of Critical Implementation Details in both `health_js` copies
(byte-identical) and in `stop_js`; `stop_js` collects matches, SIGSTOPs only when there is exactly one and prints
`stopped pid=<n>`, else prints `matched=<pids>` and exits 1. The `fail` text becomes
`cannot stop the portal server process (not exactly one child of PID 1)`.

**Contract**: `health_js` behaviour otherwise unchanged (abort 4 s, `/tmp/hc` arming and reset, threshold 3, exit 1 on
failure); the smoke's wait loop, its exit-137 check and every `ok` line unchanged.

### Success Criteria:

#### Automated Verification:

- Red first: on today's predicate the new native and `docker exec` `health_js` cases and the strict `stop_js` cases fail (the Rosetta case passes — expected), every other test file passes
- Green: `node_modules/.bin/vitest run deploy/systemd` passes (sandbox disabled)
- Deliberate breaks, each red then restored: put the last-argument `server.js` predicate back into both `health_js` copies (native fixture red, Rosetta green — meta-check: proves the fixtures tell the two cmdline forms apart, which the old grep tests could not); parse the ppid after the FIRST `)` (hostile-comm case red); loosen `stop_js` to "any match" (two-children case red)
- shellcheck command from `AGENTS.md` exits 0
- Local gate green (contract § Verification incl. `scripts/portal-local.sh smoke 3100`; Vitest baseline 58 files / 1354 tests + delta: +0 files, + the new cases)

#### Manual Verification:

- [reviewer] The three strings carry the same predicate, read only `/proc/<pid>/stat`, contain no `'`; `stop_js` never signals when the match count is not 1

---

## Phase 2: Real-container proof, runbook and seam sweep

Driver: impl
Driver why: verification in native and emulated containers plus runbook/comment edits; no new logic to lead with a test.
Full e2e in phase gate: no

### Overview

The committed bytes kill a hung server natively (arm64) and under Rosetta (amd64, full smoke); docs and comments stop
describing the server as "the `server.js` process"; the post-merge `Deploy` smoke is the native amd64 proof.

### Changes Required:

#### 1. Container proofs (scratchpad scripts, not committed)

**Intent**: Native: `docker buildx build -t ad-pplookup-arm64:local --load .` (no `--platform`), then a scratch script
that runs the portal section with `portal_flags`, the health flags, `health_js` and `stop_js` extracted from the
committed `scripts/image-smoke.sh` on an `--internal` network: waits for `healthy`, runs `stop_js` (expects
`stopped pid=…`), waits for exit 137. Break on the same native image: `stop_js` from `git show 0daa4b2:scripts/image-smoke.sh`
exits 1. Emulated: `docker buildx build --platform linux/amd64 -t ad-pplookup-amd64:local --load .` (the pattern of
`scripts/ci-local.sh` `job_image`) then `scripts/image-smoke.sh ad-pplookup-amd64:local`. Remove both images, the
containers and the network afterwards; `ai-digest:local` is not touched.

**Contract**: sandbox disabled (Docker); no `--platform` on a pull or run of a shared base image (profile § 8).

#### 2. Runbook and comments

**File**: `deploy/README.md` (§ 16 "Nadzór portalu": the hung-server bullet and the drill bullet),
`deploy/systemd/ai-digest-run.sh` (comment after `mode_portal`'s args), `scripts/image-smoke.sh` (comment above
`stop_js`), `deploy/systemd/ai-digest-run.test.ts` (comments of the rewritten tests)

**Intent**: § 16 says the health command kills "proces serwera — jedyne dziecko `docker-init` (PID 1)" and the drill
SIGSTOPs the same process (pointing to `stop_js` in `scripts/image-smoke.sh` as the command to copy); the wrapper
comment says `--init` makes the server the only child of PID 1, which is how `health_js` finds it, and why cmdline is
not used (Next's `process.title` rewrites it natively).

**Contract**: Polish runbook text; no host, address or domain.

#### 3. Seam sweep (all phases)

**Intent**: Read the diff of both phases for a duplicated predicate drifting between the three strings, stale comments
(`ending in server.js`, `last argument`, `node server.js` used as a lookup claim — `AGENTS.md` `src/app/` bullet and
`deploy/README.md` § 16 intro name `node server.js` as the entrypoint, which stays true), and the test helper's cleanup
of temp dirs; fix in place and list findings in handoff §3.

### Success Criteria:

#### Automated Verification:

- Native arm64 portal-section run of the committed bytes: `stopped pid=<n>` and container exit 137; with the `0daa4b2` `stop_js` the same image exits 1 (break, the native reproduction); images, containers and network removed
- `docker buildx build --platform linux/amd64 -t ad-pplookup-amd64:local --load .` then `scripts/image-smoke.sh ad-pplookup-amd64:local` prints `PASS: portal health kills a hung server (exit 137)` and `ALL PASSED`; image removed
- Seam sweep: `git grep -n -E 'ending in server\.js|last argument|a\[a\.length-2\]' -- deploy scripts AGENTS.md` finds nothing; findings listed in handoff §3
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` PASS
- Scope: `git diff --name-only main...HEAD` lists only `deploy/systemd/ai-digest-run.sh`, `deploy/systemd/ai-digest-run.test.ts`, `scripts/image-smoke.sh`, `deploy/README.md` and `context/changes/portal-proc-lookup/`
- Local gate green (contract § Verification incl. portal smoke; Vitest baseline 58 files / 1354 tests + Phase 1 delta)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> image` has `PASS: portal healthy under the server flags`, `PASS: portal health kills a hung server (exit 137)` and `ALL PASSED` (all seen in `scripts/ci-local.sh --log 11ab01ace1cc82efef255128d9300f0bb9750bdd image`)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has `PASS: systemd units installed and verified` and `ALL PASSED` (both seen in `scripts/ci-local.sh --log 11ab01ace1cc82efef255128d9300f0bb9750bdd ops-check`)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` shows `Test Files` 58 passed with none failed (seen as `Test Files  58 passed (58)` in `scripts/ci-local.sh --log 11ab01ace1cc82efef255128d9300f0bb9750bdd gate`)

---

### Ship-time proof (not a Progress row)

The native amd64 proof is the ship step's sub-step 6, not a plan row: `DEPLOY_CMD` (`scripts/prod-deploy.sh wait
<merge sha>`) exits 0 only when the status-triggered `Deploy` run's `deploy` job succeeded; that job `needs: build`,
and a status-triggered `build` always runs `Smoke` (`scripts/image-smoke.sh`) before `Push` (the "existing image"
skip applies to dispatches only, `.github/workflows/deploy.yml`). A failing native smoke therefore makes sub-step 6
exit 1 → `STATUS: BLOCKED`, production stays on its `prev_sha`. The ship report should quote the `build` `Smoke` lines
`PASS: portal health kills a hung server (exit 137)` and `ALL PASSED` from `gh run view <run> --log` for the record.
It cannot be a `[reviewer]` row: it lands after the archive is merged and the ship step commits nothing on `main`, and
the impl-review gate admits only `(CI at ship)` rows (plan review F1).

## Testing Strategy

### Unit Tests:

- `deploy/systemd/ai-digest-run.test.ts`: executable `health_js`/`stop_js` against fixture process tables (Phase 1);
  existing wrapper/smoke equality test unchanged.

### Integration Tests:

- Native arm64 portal-section run and amd64 (Rosetta) `scripts/image-smoke.sh` (Phase 2, scratchpad).
- ci-local jobs `gate`, `ops-check`, `image` on the PR head; `Deploy` `build` smoke on the merge sha (native amd64).

### Manual Testing Steps:

1. Maintainer's hung-server drill after runbook § 16 (already open as row 4.11 of the archived
   `portal-backup-watch` plan; the drill text changes in Phase 2).

## Performance Considerations

- None: one `stat` read per `/proc` entry instead of one `cmdline` read, only at the third failure; smoke time unchanged.

## Migration Notes

- None (no database change). Rollback: the previous image and wrapper come back with a rollback deploy and a reinstall
  of the previous `deploy/`; the portal unit is not enabled on the server yet (runbook § 16 pending).

## References

- Research: `context/changes/portal-proc-lookup/research.md`
- Change identity and claims: `context/changes/portal-proc-lookup/change.md`
- Format and precedent: `context/archive/2026-11-13-portal-backup-watch/plan.md`
- Code: `deploy/systemd/ai-digest-run.sh` `mode_portal`; `scripts/image-smoke.sh` `portal_flags`, `health_js`,
  `stop_js`; `deploy/systemd/ai-digest-run.test.ts` describe `ai-digest-run portal`;
  `node_modules/next/dist/server/lib/start-server.js` `startServer`
- Failed run: `Deploy` 43416931216 (merge `0daa4b2`, PR #62)

## Open Risks & Assumptions

- Native amd64 is not observed before the merge (arm64 native is); the `Deploy` `build` smoke is the proof. If it
  fails again, `main` stays undeployable and production stays on `d2e4ab3` (deploy skipped, no rollback needed).
- An orphan reparented to docker-init (a stalled probe whose shell Docker killed) would also have ppid 1: `health_js`
  kills it too (harmless), `stop_js` fails with `matched=…` (loud). Not observed.
- The criterion assumes `--init` and a server that spawns no children of PID 1; both pinned/observed today (test
  "runs the portal under --init …", research tables).

## Autonomous decisions

- **D1 — Criterion: `pid != 1` and `stat` ppid (after the last `)`) `== 1`.** Rejected: either cmdline form, `comm`
  prefix, `exe`, dropping `--init`. Why: research proved it on four process tables, native and emulated, and it reads
  nothing Next or Rosetta controls. Would change: the server spawning children, or a layout without `--init`.
- **D2 — `stop_js` requires exactly one match; `health_js` kills every match.** Rejected: strict `health_js` (a stale
  orphan would block the kill of a hung server). Why: the smoke must prove it stopped the server, the health command
  must never fail to kill it. Would change: an observed orphan probe in production.
- **D3 — Tests execute the real bytes against fixture trees, not grep.** Rejected: keeping grep pins with a new string.
  Why: the old grep tests pinned the broken predicate green. Would change: nothing short of moving the JS into files.
- **D4 — Two phases (tdd, impl), complexity LOW, 0 questions asked** (unattended run; research settles every choice).
  Would change: plan review asking to fold Phase 2 into Phase 1.
- **D5 — Pre-merge amd64 proof by a local `buildx --platform linux/amd64` build under a run tag, not by ci-local.**
  Rejected: `scripts/ci-local.sh --no-status` (refuses a commit unknown to GitHub; the branch is unpushed), rebuilding
  `ai-digest:local` (the maintainer's tag). Why: same build command as ci-local's `job_image`. Would change: the branch
  being pushed before implement.
- **D6 — No portal-only native smoke mode.** Why: the post-merge `Deploy` smoke is native and blocks the push; a mode
  would be a contract change outside this unblock fix. Would change: this fix failing in `Deploy` once more.
- **D8 — (plan review) The native amd64 `Deploy` proof is the ship step's sub-step 6, not a Progress row.** Rejected:
  a `[reviewer] (Deploy at ship)` row (cannot be ticked after the archive merges; the impl-review gate admits only
  `(CI at ship)`). Would change: the skill gaining a post-merge tick step.
- **D7 — The archived impl-review F1 error is corrected in `change.md`, not in the archive.** Why: archives are
  immutable. No PRD text is contradicted by this plan, so no `[human]` decision row.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: The server is the only child of PID 1

#### Automated

- [x] 1.1 Red first: native and docker-exec health cases and strict stop cases fail on today's predicate, other files pass — 2d9aed0
- [x] 1.2 Green: deploy/systemd tests pass — 2d9aed0
- [x] 1.3 Deliberate breaks (last-argument predicate back, first-paren parse, loose stop_js) go red and are restored — 2d9aed0
- [x] 1.4 shellcheck exits 0 — 2d9aed0
- [x] 1.5 Local gate green (baseline + delta) — 2d9aed0

#### Manual

- [x] 1.6 [reviewer] Same predicate in the three strings, stat only, no single quote; stop_js never signals unless exactly one match — impl-review

### Phase 2: Real-container proof, runbook and seam sweep

#### Automated

- [x] 2.1 Native arm64 portal section: stopped pid and exit 137; old stop_js exits 1; cleanup done — 90ea1b1
- [x] 2.2 amd64 build and image-smoke print the kill PASS line and ALL PASSED; image removed — 90ea1b1
- [x] 2.3 Seam sweep done and listed in handoff; no stale lookup text in deploy, scripts, AGENTS.md — 90ea1b1
- [x] 2.4 validate-rule-files PASS — 90ea1b1
- [x] 2.5 Scope: diff lists only the planned files — 90ea1b1
- [x] 2.6 Local gate green (baseline + delta) — 90ea1b1

#### Manual

- [x] 2.7 [reviewer] (CI at ship) image log has portal healthy, the kill PASS line and ALL PASSED — CI ci-local@3c07ae5
- [x] 2.8 [reviewer] (CI at ship) ops-check log has systemd units verified and ALL PASSED — CI ci-local@3c07ae5
- [x] 2.9 [reviewer] (CI at ship) gate log shows Test Files passed with none failed — CI ci-local@3c07ae5
