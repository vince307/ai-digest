<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Manual run with log (M-2 S-08)

- **Plan**: context/changes/manual-run-with-log/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-17
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 5 warnings, 5 observations (3 warnings and 1 observation fixed in `dfda698`)
- **Diff**: `5f16481..HEAD` (the merge of `main` `e30c22d`). Fix commit `dfda698` `fix(manual-run-with-log): poprawki z przeglądu implementacji`.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (after the F3 fix: the E2E fake and the wrapper now agree on the running log) |
| Scope Discipline | WARNING (F7: manual step output kept out of the journal, against the plan's text; `src/app/dashboard/manual-wire.ts` is unplanned but harmless, shared by the page and the route) |
| Safety & Quality | WARNING (F1, F2: availability of the feature, not security) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS (every automated suite re-run green in this step; `[reviewer]` rows performed) |

## Suites re-run in this step (sandbox disabled)

| Command | Result |
|---|---|
| `node_modules/.bin/vitest run --passWithNoTests` before the fixes | 158 files, 3034 passed. This equals the P5 handoff (+0). Against `main`: the `e30c22d` gate showed `Test Files 150 passed`, and 158 − 150 = 8 new test files (`manual-fixtures`, `route`, `manual-actions`, `manual-copy`, `manual-imports`, `manual`, `pickup-parity`, `run-active`) |
| the same after `dfda698` | 158 files, 3037 passed (3034 + 3 new wrapper cases) |
| `pnpm exec playwright test` (all projects) before the fixes | 74 passed. Baseline on main is 66; +8 = 7 in `manual-run.spec.ts` and 1 in `manual-run.anon.spec.ts`. No flake; the `team-summary-share` clipboard flake did not recur |
| the same after `dfda698` | 74 passed, no flake; ports 3102 and 3103 free |
| `pnpm lint && pnpm format:check`; `pnpm exec next typegen && pnpm exec tsc --noEmit` | OK both times |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; port 3100 free |
| `docker run … ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` | `ALL PASSED`, before and after the fix. It includes `PASS: systemd units installed and verified`, the three `PASS: manual intake: …` lines and `PASS: timers not enabled by the installer` |
| shellcheck (the AGENTS.md file list) | clean, before and after the fix |
| hook bypass | none. `.claude/settings.json` was last modified on 2026-10-10 and `.claude/hooks/*` on 2026-11-06/07, both before the slice; the hooks fired in this step (`related-tests` reported the red F3 test) |
| migrations | none. No file under `src/core/db/*migrations*` is in the diff |

Deliberate breaks re-executed:

1. **Phase 1 tdd break.** I replaced `flock -n 9` with `flock -w 5 9` in `lock_nowait`, and `vitest -t manual` went red on 2 tests (`refused: lock busy` and the fetch case) with `expected … to contain 'FLOCK -n'`. Restored: 49 passed. Meta-check: this proves the argv contract through the stub. The real non-waiting proof is the container case `manual intake: real flock refuses while the lock is held`, which I re-ran green.
2. **Fix F4.** I removed `manual_prune` from `manual_refuse`, and the new `retention: a refusal also keeps only the newest 10 state files` went red. Restored: green.
3. **Fix F3, red first.** The new test `while the step runs, <id>.log already holds the start line` failed with ENOENT (no log while docker ran) before `manual_log_start` existed, and passed after it.

## Findings

### F1 — A request nobody picks up blocks the feature, and the buttons invite it

- **Severity**: ⚠️ WARNING
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Safety & Quality
- **Location**: src/core/manual/request.ts `requestManualRun` (busy predicate `requestPresent && !hasStateFile`); src/app/dashboard/manual-copy.ts `actionsDisabled`; deploy/systemd/ai-digest-run.sh `mode_portal`
- **Detail**: `mode_portal` mounts the spool whenever `manual/` is a root-owned real directory. The installer always creates that directory and never enables `ai-digest-manual.path`. After a reinstall of `deploy/` and a portal restart, until the path unit is enabled (and again after the § 18 „Wyłączenie”), the dashboard shows both buttons enabled. One click writes a request that nobody serves. After 60 s the view is `not_picked_up` („Serwer nie podjął żądania.”) and polling stops. `actionsDisabled` keeps both buttons disabled, and every later request answers `busy`, because the portal never deletes files. Only root can clear it: remove the file, or enable the unit (the wrapper then refuses the request as `stale`). Before the slice is deployed and the deploy/ reinstall is done, the portal shows „Ręczne uruchamianie nie jest włączone na serwerze.” with the buttons disabled. That is correct and harmless. The runbook § 18 order (restart the portal, then `enable --now` at once) keeps the window to seconds when it is followed.
- **Fix A ⭐ Recommended**: Mount the spool only when `systemctl is-enabled --quiet ai-digest-manual.path` (in `mode_portal`), so a disabled unit reads as „not installed”.
  - Strength: The portal then never offers a run that nobody can serve, and root decides this at the place that already decides the mount.
  - Tradeoff: It changes the server contract. It needs new `ai-digest-run.test.ts` portal cases, a stub `systemctl` in the container test, and a portal restart after enabling (already in § 18).
  - Confidence: MED — `is-enabled` is cheap, but the trigger-limit stop (F2) is still not covered.
  - Blind spot: How `is-enabled` behaves on the server's systemd version (not recorded in the repo).
- **Fix B**: Make `not_picked_up` non-blocking (in `actionsDisabled` and the busy predicate), so the owner can retry.
  - Strength: Portal-only, with no server change.
  - Tradeoff: Requests pile up, the wrapper runs the oldest (which is `stale`) and drops the rest, and the E2E „not picked up” assertions change.
  - Confidence: MED.
  - Blind spot: How the newest-run view reads after the wrapper drops the owner's latest request.
- **Decision**: DEFERRED. Not cheap: it is a contract change across the wrapper, the tests and the runbook. Recorded in `follow-ups/review-fixes.md` item 5 (extended) with a Trigger. New `[human]` Progress row 5.10: at § 18, restart the portal and enable the unit in one sitting.

### F2 — The path unit's trigger limit can switch the feature off silently

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-manual.path (`TriggerLimitIntervalSec=60`, `TriggerLimitBurst=5`)
- **Detail**: The plan accepted the trigger limit only as protection against a compromised portal. But the owner can hit it himself: a refusal (for example `cooldown`) re-enables both buttons at once, so six clicks in a minute stop the path unit in `trigger-limit-hit`. Nothing alerts on that: the path unit has no `OnFailure=` and the Friday check does not look at it. Every later request then ends as in F1.
- **Fix**: Make the Friday check report the path unit's ActiveState/Result when `manual/` exists, and consider a larger burst.
  - Strength: It closes the silent part, and the rest of § 18's recovery is already written.
  - Tradeoff: It touches the check's parser and the installer's re-run.
  - Confidence: MED.
  - Blind spot: The server's systemd handling of `TriggerLimit*` (`[human]` row 2.9).
- **Decision**: DEFERRED. Follow-up 6 with a Trigger; covered by `[human]` row 5.10.

### F3 — The E2E fake showed a running log that production never writes

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence (seam P1↔P5)
- **Location**: tests/e2e/support/manual-pickup.ts `pickupRunning`; deploy/systemd/ai-digest-run.sh `mode_manual`
- **Detail**: `pickupRunning` (added in P5) wrote `<id>.log` with the start line while the run was `running`, and two specs asserted „W toku” with the log open. The wrapper wrote the log only after `step` ended, so in production the running state had no log and no `<details>`. The E2E therefore proved a state that never occurs. `pickupRunning` also sorted by full name rather than by id.
- **Fix**: The wrapper writes the start line as soon as the run is `running` (`manual_log_start`; `manual_log` replaces it at the end). `pickupRunning` now writes only that line and picks by id. A new wrapper test reads the log from inside the stub docker.
- **Decision**: FIXED in `dfda698`.

### F4 — Refusals were never pruned

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/systemd/ai-digest-run.sh `manual_refuse`
- **Detail**: `manual_prune` ran only after a step, so repeated refusals grew `state/` beyond `MANUAL_KEEP`, and the portal lists that directory every 2 s.
- **Fix**: `manual_refuse` calls `manual_prune`; there is a new retention test for a refusal.
- **Decision**: FIXED in `dfda698`.

### F5 — The AGENTS.md runs head list lacked the new portal heads

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence (P4 § 4)
- **Location**: AGENTS.md Commands, `ssh ad-ops runs` sentence
- **Detail**: `ad-ops-root` `cmd_runs` passes `manual_request`, `run_active=` and `usage_db=`, but the documented list omitted them.
- **Fix**: Added the three heads.
- **Decision**: FIXED in `dfda698`.

### F6 — Second copies of the grammar not pinned by a test

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: deploy/systemd/ai-digest-run.sh `MANUAL_REQ_RE`; `KINDS` / `MANUAL_KINDS` / `ManualRunKind`
- **Detail**: The shell regex was a second copy of `REQUEST_NAME` that no test compared. The kinds exist three times.
- **Fix**: A new test asserts that `MANUAL_REQ_RE='<REQUEST_NAME>'` appears byte for byte in the wrapper. The kinds go to follow-up 8.
- **Decision**: FIXED (regex, `dfda698`); kinds DEFERRED (follow-up 8).

### F7 — Manual step output never reaches the journal

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Scope Discipline
- **Location**: deploy/systemd/ai-digest-run.sh `step` (`exec 7>/dev/null` for `MODE == manual`)
- **Detail**: The step was implemented in P1 so that no unmasked secret value can reach the journal. This is stricter than the plan, whose Known risks and decision 5 say „the journal keeps everything”. The consequence: output past 400 lines or 64 KiB, and non-ASCII characters (`LC_ALL=C`), are lost for manual runs. The decision is sound for security; the plan text is stale.
- **Fix**: Keep it; record it. Follow-up 9 if the owner needs a longer log.
- **Decision**: ACCEPTED (follow-up 9).

### F8 — A dropped duplicate leaves a tab waiting

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/app/dashboard/manual-run.tsx `startedId`
- **Detail**: Two tabs can pass the busy check together. The wrapper drops the newer request without a state, so that tab polls „Czeka na serwer” until it is reloaded.
- **Fix**: Follow-up 7.
- **Decision**: DEFERRED.

### F9 — Masking and logging edges

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `manual_mask_cut`, `mode_portal`; src/core/manual/status.ts `readManualStatus`
- **Detail**: These are minor edges:
  - Values under 8 characters are not masked (this is the plan's own bound).
  - Overlapping values are masked in file order.
  - `readManualStatus` logs `kind=-`.
  - A symlinked `manual/requests` gives `manual=absent` instead of exit 3.

  The root side otherwise checks out:
  - The name regex is anchored.
  - Every arithmetic input is regex-validated before `$(( ))`.
  - No request is opened, sourced or redirected.
  - A symlink is removed without being followed.
  - Hard links across the mounts fail with EXDEV.
  - The kind reaches docker only through a fixed if/else.
- **Fix**: Follow-up 9.
- **Decision**: DEFERRED.

### F10 — Production-only proofs remain

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan.md Progress 2.7, 2.8, 2.9, 5.5, 5.6, 5.7, 5.10
- **Detail**: The following were proven only with stubs and the container, never against the server, which this step did not contact:
  - the path unit firing;
  - `systemctl show --timestamp=unix`;
  - the lock against a live timer;
  - the live log.

  The image-smoke line `PASS: portal manual requests writable, state read-only` is proven only by the CI `image` job; row 2.7 `[reviewer] (CI at ship)` names that job and that exact line, and stays open for the ship step.
- **Fix**: `[human]` rows at deploy (2.8, 2.9, 5.6, 5.7, 5.10); `(CI at ship)` rows 2.7 and 5.5.
- **Decision**: ACCEPTED (open rows).

## [reviewer] rows

- 1.7 ticked. Requests are only listed by name and removed with `rm -f --` (never opened, read, sourced or redirected). Root writes go to `state/` (temp + mv) and to `$APP_DIR/last-manual-end`. Only the two `step` calls run. Secrets are masked by builtins, with no argv, and raw output stays out of the journal (F9 edges noted).
- 2.6 ticked. The container test shows `PASS: timers not enabled by the installer`. `mode_portal` mounts only for a root-owned real `manual/` and refuses a symlink. § 18 makes enabling the maintainer's step after the `backup=` check and names no host or address.
- 3.7 ticked. `git grep -nE "mkdir|rmSync|unlink" -- src/core/manual` matches only `*.test.ts`. The writer uses `writeFileSync(…, { flag: "wx" })` inside `requests/` only. The reader touches only `requests/` names, `<id>.state` (513 B), `<id>.log` (64 KiB) and `run-active`.
- 4.12 ticked. `startManualRun` calls `requireSession()` first. The route checks `readSessionCookie` plus `hasSession` and answers 401 `{error:"unauthorized"}` with `no-store`. The client leaf has type-only `src/core` imports (`manual-imports.test.ts`). The log is `<pre>{log}</pre>` text. No literals (`ui-literals.test.ts`). The buttons are `h-11` (44 px).
- 5.4 ticked. The specs use role-based locators for the buttons and the status (`<details>` is located by text), `expect`/`toHaveText` waits and no sleeps. The lines come from `deploy/manual-fixtures.ts` through `manual-pickup.ts` (`pickup-parity.test.ts`). No product test hook. The spec runs only in project `manual`.
- 2.7 and 5.5 (`(CI at ship)`) stay open for the ship step. 4.10 `[visual]` belongs to the orchestrator.

MERGE: CLEAR — no CRITICAL, every suite re-run green (unit 3037 = P5 3034 + 3 new, e2e 74 = main 66 + 8, container ALL PASSED, shellcheck clean); the two open warnings (F1, F2) are availability risks of a feature the maintainer enables by hand, carried as follow-ups 5–6 and `[human]` row 5.10
