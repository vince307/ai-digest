<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Manual run with log (M-2 S-08)

- **Plan**: `context/changes/manual-run-with-log/plan.md`
- **Mode**: Deep (codebase checks done inline; no sub-agent — the risky claims were all in five files read directly)
- **Date**: 2026-11-14
- **Verdict**: REVISE → SOUND after the fixes applied to plan.md in this step
- **Findings**: 2 critical, 6 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING (F3, F4) |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F1, F6) |
| Blind Spots | FAIL before fixes (F2, F5) → PASS after |
| Plan Completeness | WARNING (F7, F8) |

## Grounding

Grounding: 7/7 paths ✓ (`deploy/systemd/ai-digest-run.sh`, `deploy/systemd/units.test.ts`, `deploy/ops/install-ops.sh`,
`deploy/ops/install-ops.test.sh`, `deploy/ops/ad-ops-root`, `src/core/status/engine-root.ts`, `playwright.config.ts`),
8/9 symbols ✓ (`lock`, `step`, `OUT_FILE`, `record_run`, `mode_portal`, `PORTAL_FLAGS`, `cmd_runs`, `engineRoot`; ✗
`mode_alert` does not accept the new unit — F2), brief↔plan ✓. CI citations ✓: `.ci-local/73ffa33…/ops-check.log`
holds `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer`, `ALL PASSED`;
`image.log` holds `PASS: portal engine root read-only, data writable`, `ALL PASSED`; `gate.log` holds `Test Files … 79
passed (79)` (with ANSI codes, so the plan's regex form `Test Files .*passed` is the right citation) and
`✓ Compiled successfully in 3.8s`. Driver / `Full e2e in phase gate:` lines: P1 tdd/no, P2 impl/no, P3 tdd/no, P4
impl/yes, P5 e2e/yes — all right (no implementation exists for P1/P3; P2 is unit/config; P4 renders `/` and adds
`/api/manual-run`; P5 is the e2e phase after P4's seam sweep). Progress↔criteria: 7/7, 9/9, 7/7, 12/12, 9/9 after the
edits; one `## Progress`; no checkboxes outside it. No phase installs, enables or starts units or contacts the server.

## Security verdict

The core design holds: the portal (uid 1000, `--cap-drop ALL`, no socket) can only create names in a uid-1000
`requests/` whose parent `manual/` is root-owned, so it cannot swap the directory; root never opens, reads or passes a
request's bytes, validates the name against one regex, unlinks with `rm -f --` (a symlink is unlinked, never
followed; a FIFO is never opened; a hardlink across the separate bind mount is `EXDEV`, and unlinking a link harms
nothing), and maps the two kinds to two fixed `step` calls with no argument, environment or image from the portal.
State and log live in a root-owned directory mounted read-only, so the portal cannot forge them. **No path was found
by which the portal makes root do more than start `fetch` or `build-digest`.** Remaining portal-caused harm is denial
of the feature (Known risks). The fixes below close: a secret leak through root's argv (F6), the state lying to the
owner (F3, F4), a silent failure mail (F2), the rollback masking (F5).

## Findings

### F1 — `find -printf` does not exist on the Mac where the dry-run tests run

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Critical Implementation Details › Order inside `mode_manual`; Phase 1
- **Detail**: The plan lists requests with `find -P … -printf '%f\0'`. `ai-digest-run.test.ts` stubs `find` as
  `exec /usr/bin/find "$@"`, and the local gate runs Vitest on macOS, whose BSD `find` answers
  `-printf: unknown primary or operator` (observed). P1's own gate could never be green locally. The wrapper today uses
  only portable `find` primaries (`-maxdepth`, `-user`, `-perm`, `-delete`).
- **Fix**: `find -P "$req" -mindepth 1 -maxdepth 1 -print0` read with `read -r -d ''`, name `${p##*/}`, type with
  `[[ -L ]]`/`[[ -f ]]`; never `-printf` or `stat -c`.
- **Decision**: FIXED (plan.md Critical Implementation Details)

### F2 — The manual unit's failure mail is refused by `mode_alert`

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 § 3, Phase 2 § 1 (`OnFailure=ai-digest-alert@%n.service`)
- **Detail**: `mode_alert` in `deploy/systemd/ai-digest-run.sh` accepts only `ai-digest-{daily,friday,check,portal,
  backup}.service` and exits 2 `unknown unit` otherwise. The plan's only mail for the manual path (a wrapper failure,
  exit 3, decision 6) would therefore never be sent. Promise gap: "only a wrapper failure (exit 3) mails".
- **Fix**: P1 adds `ai-digest-manual.service` to the `mode_alert` allowlist and `usage`, with a test.
- **Decision**: FIXED (P1 tests and wrapper contract)

### F3 — The portal can be shown the previous run as the newest (gap, duplicates, flood)

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Critical Implementation Details (order, grammar); Phase 3 `readManualStatus`; Phase 4 polling
- **Detail**: (a) The order removes every request, then checks cooldown/window/lock and only then writes `running`: in
  that gap neither the request nor a state exists, so `readManualStatus` ("newest by id across pending requests and
  state files") returns the previous run, which is terminal, and the client stops polling. (b) Duplicates are newer ids
  than the picked (oldest) one and got `refused reason=duplicate` state files, so they would become "latest" and hide
  the running run. (c) A compromised portal creating many valid names would get one state file and journal line each.
- **Fix**: the picked request is removed only after its first state file (or a terminal one on any exit path,
  including the EXIT trap); other valid names are removed with no state file and counted in one summary line; the
  client also polls until the newest id reaches the id `startManualRun` returned. `duplicate` leaves the reason set.
- **Decision**: FIXED (Critical Implementation Details, P1 tests, P3 test, P4 client contract)

### F4 — A stale request runs long after the portal said „Serwer nie podjął żądania”; boot catch-up race

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Critical Implementation Details › order; Open Risks (residual race)
- **Detail**: A request left while the path unit is disabled, stopped by its trigger limit, or across a reboot is
  picked when the unit starts again (`DirectoryNotEmpty=` fires at once, `WantedBy=paths.target` at boot) — hours after
  the portal showed "not picked up", and at boot right beside the `Persistent=true` catch-up of a missed timer, which
  is still before its own `lock` (`resolve_tag` first) so `flock -n` succeeds; backup (600 s wait) or check (300 s)
  then dies `lock busy` and mails.
- **Fix**: refuse `stale` when the request epoch is more than 120 s old or more than 60 s in the future, and refuse
  `scheduled-run-active` when any of the four scheduled services is `activating|active|deactivating|reloading`
  (`systemctl show -P ActiveState`; unreadable → `schedule-unknown`). The residual race is narrowed to a unit started
  by hand after the manual run took the lock.
- **Decision**: FIXED (order, P1 test cases, constants)

### F5 — Unit exit semantics: `SuccessExitStatus=1 2` hides usage errors; no recovery path in the runbook

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2 § 1 and § 4; Migration Notes; decision 6
- **Detail**: With `SuccessExitStatus=1 2` a rolled-back wrapper's usage exit 2 is a success, silently, and the path
  unit loops until its trigger limit. A directory in `requests/` (exit 3) also loops: up to 5 alert mails, then the
  path unit sits in `trigger-limit-hit` with nothing telling the maintainer how to bring it back.
- **Fix**: the wrapper writes the engine outcome into the state and exits 0 for every recorded outcome (engine
  failures still mail nothing, decision 6 kept); the service has no `SuccessExitStatus=`; § 18 gains the recovery steps
  (`reset-failed`, restart) and keeps "disable before reinstalling an older `deploy/`" (an older `mode_alert` refuses
  the manual unit, so that case still mails nothing).
- **Decision**: FIXED (P2 units, runbook contract, Migration Notes, decision 6, brief)

### F6 — Secret masking could leak through root's argv or a cut before the mask

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Critical Implementation Details › Masking; P1 tests
- **Detail**: The plan names what to mask but not how. Passing a `secrets.env` value to `sed`/`awk`/`grep` puts it in
  `/proc/<pid>/cmdline` (readable by every host user) and misreads regex metacharacters; truncating to 64 KiB before
  masking can leave half a value; an ANSI escape inside a value defeats a literal match unless stripped first. The
  wrapper's header already forbids secrets as arguments for the proxy value.
- **Fix**: per line strip → mask (bash builtins, quoted literal) → cut; tests plant a split and a straddling value and
  assert it never appears in the stubs' argv log.
- **Decision**: FIXED

### F7 — Phase 4 too large, and its E2E pieces fight the shared spool

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Phase 4 § 3 and deliberate breaks; Phase 5 anon spec
- **Detail**: P4 carried action, route, client leaf, copy map, `RunSummary` change, seed, fake pickup + test, seam
  sweep, AGENTS.md and a 24-screenshot visual row. Its break "a seeded running state shows both buttons disabled" in
  `seed.spec.ts` contradicts P5's idle precondition (the seed would start in `running`). `playwright.config.ts` is
  `fullyParallel`: the anon spec's "`requests/` unchanged" races the chromium spec writing there, and a marker written
  by P5 shows „Trwa: …” in `RunSummary` while `run-and-source-status.spec.ts` runs.
- **Fix**: move `manual-pickup.ts` + its Vitest test to P3 (pure TS over the fixtures, TDD-able); P4's seed creates an
  empty spool; the disabled rule becomes a unit-tested `actionsDisabled(status)` and the break targets it; the P5
  chromium spec owns the spool (`resetSpool` before each test, `clearMarker` afterAll, marker test last); the anon spec
  drops the `requests/` assertion; „Trwa: …” is an extra element. Five phases kept; P4 is now one agent's size.
- **Decision**: FIXED (P3 § 2, P4 § 2–3, P5 contract, Progress 3.3/3.7, 4.3, 4.6)

### F8 — Phase 2 leaves the installer test's own unit list and the `cmd_runs` test file unnamed

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 § 2, § 4
- **Detail**: `install-ops.test.sh` has its own `UNITS` variable and an explicit `systemd-analyze verify` argument list;
  without adding the manual pair there, `PASS: systemd units installed and verified` stays green without verifying
  them (and the `TriggerLimit*` keys would go unchecked). "`ad-ops-root` tests (where `cmd_runs` is tested)" is vague:
  the file is `deploy/ops/ad-ops.test.ts`, `describe("runs")`.
- **Fix**: name both in P2.
- **Decision**: FIXED

### F9 — Follow-up audit: one M-1 `Trigger: S-08` row is still open

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: change.md › Follow-ups whose `Trigger:` names S-08
- **Detail**: `context/archive/2026-11-10-video-transcripts/follow-ups/review-fixes.md` #12 (`runChain` detail cap,
  `Trigger: S-08, or the first stored detail…`) has no `Closed by` line, unlike change.md's "all marked closed". It is
  an M-1 slice id (M-1 S-08 = `failed-item-retries`) and unrelated to this slice; deferral is justified and its second
  trigger stands. run-and-source-status #3 and #8 are in (P4, P2); #5 (Playwright not a ci-local job) keeps its own
  trigger and is re-listed by P4's follow-ups.
- **Fix**: none in this slice.
- **Decision**: ACCEPTED

### F10 — Portability notes kept as Known risks

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details › log grammar; `[human]` 2.9
- **Detail**: Under the wrapper's `LC_ALL=C`, `[:print:]` keeps ASCII only, so Polish characters disappear from
  `<id>.log`. `systemctl show --timestamp=unix` needs a recent systemd; the server's version is not in the repo (fail
  closed as `schedule-unknown`, checked by `[human]` 2.9). The PRD decisions beyond the literal text (window,
  cooldown, bounded log, newest-10 history, no mail on engine failure, § 17 ordering, build sentence) are already named
  in `[human]` 5.8 and 4.11 — none is clearly wrong against FR-012/FR-015/Business Logic Changes, so none is overturned.
- **Fix**: recorded under plan.md `## Known risks`.
- **Decision**: ACCEPTED

## Triage summary

Fixed: F1, F2, F3, F4, F5, F6, F7, F8 (8). Accepted: F9, F10 (2). Verdict after fixes: SOUND.

VERDICT: PROCEED — the root-side name-only spool design gives the portal no way to make root do more than start fetch or build-digest; the two CRITICALs (BSD find, alert allowlist) and six warnings are fixed in plan.md, and phase sizing is rebalanced within five phases.
