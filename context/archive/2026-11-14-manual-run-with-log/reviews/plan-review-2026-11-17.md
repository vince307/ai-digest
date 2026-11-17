<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Manual run with log (M-2 S-08) — re-review after the `main` merge

- **Plan**: `context/changes/manual-run-with-log/plan.md`
- **Mode**: Deep (codebase checks done inline, no sub-agent: every risky claim sat in files read directly —
  `deploy/systemd/ai-digest-run.sh`, `src/core/chat/guards.ts`, `deploy/ops/ad-ops-root`, `playwright.config.ts`,
  `vitest.config.ts`, `src/app/dashboard/run-summary.tsx`, `tests/e2e/*.spec.ts`)
- **Date**: 2026-11-17 (the first review, 2026-11-14, stays in `reviews/plan-review.md`)
- **Branch / base**: `feat/manual-run-with-log`, `main` `e30c22d` merged as `5f16481`
- **Verdict**: REVISE → SOUND after the fixes applied to plan.md in this step
- **Findings**: 6 critical, 4 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | WARNING before fixes (F1: a second marker) → PASS |
| Architectural Fitness | FAIL before fixes (F1) → PASS |
| Blind Spots | FAIL before fixes (F5, F7) → PASS |
| Plan Completeness | FAIL before fixes (F2, F3, F4, F6) → PASS |

## Grounding

Grounding: 8/8 paths ✓ (`deploy/systemd/ai-digest-run.sh`, `deploy/systemd/units.test.ts`, `deploy/ops/install-ops.sh`,
`deploy/ops/install-ops.test.sh`, `deploy/ops/ad-ops-root`, `scripts/image-smoke.sh`, `src/app/dashboard/run-summary.tsx`,
`playwright.config.ts`), 12/12 symbols ✓ (`lock`, `write_marker`, `cleanup`, `MARKER_WRITTEN`, `LOCK_BUSY`, `step`
`OUT_FILE`, `mode_portal` `portal: start tag=`, `PORTAL_FLAGS`, `cmd_runs` per-mode `spec` loop, `runActiveMarker`,
`STALE_AGE_MS`, `loginRedirectUrl`), brief↔plan ✓ after the five brief edits. No `manual` code exists anywhere
(`grep -n manual deploy/systemd/ai-digest-run.sh` none; no `src/core/manual/`), so the `tdd` drivers hold. CI citation
re-read: `.ci-local/e30c22d7f0eab58a52eb2412637eda68faeada11/` holds `PASS: systemd units installed and verified`,
`PASS: timers not enabled by the installer`, `PASS: portal engine root read-only, data writable`, `ALL PASSED` (×2),
`✓ Compiled successfully in 4.6s`, `Test Files 150 passed (150)` (ANSI-coloured).

Drivers / e2e-gate lines (all checked, all right, unchanged): P1 `tdd`/`no`, P2 `impl`/`no`, P3 `tdd`/`no`, P4
`impl`/`yes` (renders `/`, adds `/api/manual-run`), P5 `e2e`/`yes` (feature built in P4, after P4's seam sweep,
contract `E2E=on`). Five phases, each one fresh agent (P2 and P4 are the largest; both are config/wiring over tested
cores). Progress↔criteria: 6+1, 5+4, 6+1, 9+3, 3+6 rows; one `## Progress`; no checkbox outside it; 42 rows open
(4.11 and 5.8 closed by the owner 2026-11-14).

## Drift D1–D12 (change.md `## Plan drift after main merge`) — disposition

| # | Disposition in plan.md |
|---|---|
| D1 | **Folded, half rejected** (F1): `state/scheduled` dropped everywhere; `runActiveMarker` moved to `src/core/status/run-active.ts`, returns `{ mode, started }`, re-exported by `guards.ts`. Rejected: manual writing `run-active` (wrong chat copy „z harmonogramu”, no Claude call in `fetch`/`build-digest`); decision 9 |
| D2 | **Folded** (F1): `lock_nowait` = `flock -n` + shared sweep, no `write_marker`, no `die`, no `LOCK_BUSY`. Rejected: `QUIET_WINDOWS` pre-disable in the portal (a second copy of the window rule) |
| D3 | **Folded** (F2): `manual:10` tail, `record=` kept, `manual_request` + `run_active=` heads, decision 10 rewritten |
| D4 | **Folded** (F3): criterion replaced by „only new client file” + `manual-imports.test.ts` |
| D5 | **Folded** (F4): `font-mono text-mono` (the 13 px token), both themes in the `[visual]` row |
| D6 | **Folded** (F8): own polite region `aria-label="Ręczny przebieg"`, `RunSummary` comment reworded; decision 17 |
| D7 | **Folded** (F5): own Playwright project `manual` after `usage`; `chromium` ignores the spec |
| D8 | **Folded** (F9): `loginRedirectUrl`, `formatWarsaw` from `src/lib/` |
| D9 | **Folded** (F6): baselines as „measured + delta”, scope from the merge base, CI lines re-cited from `e30c22d…` |
| D10 | **Folded** (O1): § 17 a check, not a parking reason (Current State, P2 runbook, 2.6/2.8, decision 7, Known risks, brief) |
| D11 | **Folded** (F10): AGENTS.md seam-sweep list; readiness line rejected, `portal: start … manual=<mounted\|absent>` instead (decision 18) |
| D12 | **Folded** (F10): `PORTAL_FLAGS`/`portal_flags` append-only note |

## Follow-ups whose trigger names this slice or fires on its edits

| Follow-up | Trigger | Take |
|---|---|---|
| run-and-source-status #3 (no live running state) | S-08 | **In** via `run-active` („Trwa: …”) and the manual state files; closed in P4 § 4 |
| run-and-source-status #8 (`cmd_runs` 30-line window) | next `cmd_runs` change / S-08 | Closed in substance by `portal-audit-fixes`; P2 § 4 appends the closing line with the manual tail |
| chat-share-obs-fixes OB-119 (`run_active=` filtered out) | next `cmd_runs` edit | **In** (P2 § 4) |
| portal-audit-fixes F4 (`docker:` head) | next `cmd_runs` edit | **In** (P2 § 4: `docker: Error response from daemon` or `docker: other`); AGENTS.md sentence in P4 § 4 |
| portal-backup-watch #4 (no portal identity line) | next `cmd_runs` edit | **Closed in substance**: the wrapper already prints `portal: start tag=<sha>`, which the allowlist passes; P2 § 4 appends the line |
| filters-prompts-model #13 (`settings_db=sources` word) | next edit of `settings-props.ts` or the `portal:` word list | **Deferred**: its fix renames words in `settings-props.ts`, untouched here; adding heads does not touch them; its first trigger half stays live |
| portal-audit-fixes F3 (`record_run` container name) | next edit of `record_run` | **Out**: S-08 does not edit `record_run` (it already returns early for `manual`) |
| automatic-friday-run #13 | next change to the wrapper / `ad-ops-root` | Already closed (audit-fixes-batch); its carried (d) lives in that batch's follow-ups |
| video-transcripts #12, video-verdict-summary, markdown-weekly-digest #3/#4, observability-fixes `Trigger: S-08` | M-1 S-08 | **Out**: M-1 ids, closed by `failed-item-retries` |
| db-offsite-backup #1 | S-04 or S-06 planning | **Out**: triggers passed, backups live |

## Findings

### F1 — A second scheduled-run marker beside the wrapper's existing `run-active`

- **Severity**: ❌ CRITICAL
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Architectural Fitness
- **Location**: Critical Implementation Details › „Scheduled marker”; P1 tests and contract; P3 `readManualStatus`, pickup; P4 `RunSummary`, `actionsDisabled`; decision 9
- **Detail**: The plan makes the four scheduled modes write `manual/state/scheduled` with its own stale map. Since the plan was written, `lock()` calls `write_marker`, which writes `$APP_DIR/root/data/run-active` (`mode=<m> started=<epoch>`, removed by `cleanup` under `MARKER_WRITTEN`), and `src/core/chat/guards.ts` `runActiveMarker` reads it with per-mode `STALE_AGE_MS`. Implementing the plan would create a second copy of one rule and edit every scheduled mode. change.md D1 suggested `mode_manual` also write `run-active` (`mode=manual`); checked against the code, that would make chat, share and preview refuse with „biegnie przebieg z harmonogramu” (`status-copy.ts`, `availability-copy.ts`) during a manual run — wrong words — and needs a `STALE_AGE_MS` entry, while the reason chat pauses (the scheduled `summarise` uses the subscription) does not apply to `fetch`/`build-digest`. `runActiveMarker` also returns only `{ mode }`, but „Trwa: … od <time>” needs `started`.
- **Fix A ⭐ Recommended** (applied): drop `state/scheduled`; move `runActiveMarker` + `STALE_AGE_MS` to `src/core/status/run-active.ts`, return `{ mode, started }`, re-export from `guards.ts`; `lock_nowait` (`flock -n`, shared sweep, no `write_marker`, no `die`) for `manual`; P1 tests assert `manual` never touches `run-active`.
  - Strength: one marker, one reader; scheduled modes untouched; chat semantics and copy stay right.
  - Tradeoff: chat stays available during a manual run (recorded, decision 9, with what would change it).
  - Confidence: HIGH — the wrapper and guard code read directly.
  - Blind spot: none significant; `guards.test.ts`, `turn.test.ts`, `share.test.ts`, `preview.test.ts` pin the re-export (P3 criterion runs them).
- **Fix B**: manual writes `run-active` via `lock()` (change.md D1).
  - Strength: chat never runs beside any engine run.
  - Tradeoff: wrong chat copy, a new stale entry, a copy change in three places.
  - Confidence: HIGH that it works, MEDIUM that it is wanted.
  - Blind spot: owner preference unknown.
- **Decision**: FIXED (Fix A)

### F2 — `cmd_runs` contract describes code that no longer exists

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: P2 § 4, Current State, decision 10
- **Detail**: „the run regex adds `manual`, `record=` lines are dropped, the count stays 30” — `cmd_runs` now tails per mode (`for spec in daily:20 check:14 friday:6 backup:8 alert:6`) and the portal allowlist is a `sed -nE` head list. Three follow-ups fire on any `cmd_runs` edit (OB-119, portal-audit-fixes F4, portal-backup-watch #4).
- **Fix**: `manual:10` in the spec list, `record=` kept, heads `manual_request` and `run_active=`, fixed `docker:` heads, four `ad-ops.test.ts` cases, the closing lines in the archive follow-up files; filters-prompts-model #13 deferred with its reason.
- **Decision**: FIXED

### F3 — Unpassable client-component criterion

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: P4 Automated (4.4), Current State
- **Detail**: „`git grep '"use client"' -- src/app` lists only the login leaves and `manual-run.tsx`” — 23 client files exist now (chat, share, settings, sources, theme…). The row could never go green.
- **Fix**: „the only new `"use client"` file is `manual-run.tsx`” (diff from the merge base) plus `src/app/dashboard/manual-imports.test.ts` in the style of `usage-imports.test.ts`; `manual-copy.ts`/`manual-run.tsx` take only `import type` from `src/core/manual/`; a deliberate break for it.
- **Decision**: FIXED

### F4 — `text-[13px]` breaks `scripts/ui-literals.test.ts`

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: P4 § 2 `<pre className>`
- **Detail**: Views may carry no bracketed arbitrary value (`scripts/ui-literals.test.ts`); the class would turn the unit gate red. `globals.css` already has `--text-mono: 0.8125rem` (13 px).
- **Fix**: `font-mono text-mono`; the `[visual]` row adds both themes and the board as the visual source (profile § 6).
- **Decision**: FIXED

### F5 — The manual spec would run beside the spec that writes `run-active`

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: P5 § 1 (project `chromium`), P4 § 3, Known risks
- **Detail**: `tests/e2e/item-chat.spec.ts` (project `chromium`) writes `<root>/data/run-active` during one test. After F1 that marker disables both manual buttons, so `manual-run.spec.ts` in `chromium` under `fullyParallel` would flake. The config now chains state-mutating specs as their own projects (`chromium → share → settings → usage`).
- **Fix** (applied): own project `manual` with `dependencies: ["usage"]`, `chromium`'s `testIgnore` gains `manual-run\.spec\.ts`; the pickup's `writeRunActive`/`clearRunActive` use the wrapper's grammar; „Trwa: …” rendered as a `<p>` (never an `<li>`) so the existing `listitem` filters in `run-and-source-status.spec.ts` stay unaffected.
  - Strength: the pattern the repo already uses for every state-mutating spec.
  - Tradeoff: the suite's tail gets one more serial project (a few seconds).
  - Confidence: HIGH — config and specs read.
  - Blind spot: none significant.
- **Decision**: FIXED

### F6 — Stale baselines, scope range and CI citations

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: P1/P4/P5 criteria, Key Discoveries
- **Detail**: `git diff --name-only f78356f..HEAD` now spans 255 merged commits, so the scope row 4.8 could never pass; „79 files / 1738 tests”, „e2e baseline 20” and the `73ffa33…` log citations are 2026-11-14 values (contract baseline after S-07: 132 files / 2710 tests, e2e 60).
- **Fix**: baselines „measured on the branch + delta”; scope from `$(git merge-base main HEAD)` (`5f16481` today) with the extra files this review adds; CI lines re-cited from `e30c22d7f0eab58a52eb2412637eda68faeada11` (seen).
- **Decision**: FIXED

### F7 — The pickup parity test would be run by Playwright and skipped by Vitest

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: P3 § 2 (`tests/e2e/support/manual-pickup.test.ts`), P4 Vitest row
- **Detail**: `vitest.config.ts` `include` covers `src/core`, `src/app`, `src/lib`, `deploy`, `scripts` only, so `vitest run tests/e2e/support/…` finds no file; Playwright's default `testMatch` (`testDir: ./tests/e2e`) would pick up a `*.test.ts` there as a browser test in `chromium`.
- **Fix**: the parity test lives at `src/core/manual/pickup-parity.test.ts` (imports the test-only `tests/e2e/support/manual-pickup.ts`); P3 criterion 3.3 and P4's Vitest row updated.
- **Decision**: FIXED

### F8 — Two `role="status"` regions on the dashboard, undecided

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architectural Fitness
- **Location**: P4 § 2
- **Detail**: `RunSummary` is documented as „the page's one `role="status"` region”; the plan adds another without saying so. Existing specs locate statuses by name (`Ostatnie przebiegi`) or by text (`/materiał/`), so a named second region breaks none of them.
- **Fix**: own polite region `aria-label="Ręczny przebieg"` (its state changes client-side; `RunSummary` is static after render), comment in `run-summary.tsx` reworded; decision 17.
- **Decision**: FIXED

### F9 — Dead `duplicate` copy, missing `stale` copy; hand-rolled helpers

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: P4 § 2 refusal copy and polling
- **Detail**: Since review F3 (2026-11-14) a duplicate request gets no state, so `duplicate` is not in `REASONS`, while `stale` is and had no copy (the UI would show a raw token or nothing). The 401 path used `location.assign("/login")` although `src/lib/login-redirect.ts` exists (D8); dates need a client-safe formatter.
- **Fix**: `stale` „żądanie czekało zbyt długo na serwer” replaces `duplicate`; a unit case iterates `REASONS` so a reason without copy is red; `loginRedirectUrl(location.pathname)`, `formatWarsaw` from `src/lib/warsaw-clock.ts`.
- **Decision**: FIXED

### F10 — Seam-sweep and flag-parity details left to the implementer

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: P2 § 3, P4 § 4 (D11, D12)
- **Detail**: AGENTS.md now documents each surface's journal words and `ad-ops` lines; the plan's sweep list missed the new ones. `PORTAL_FLAGS` grew (tmpfs homes, memory/CPU, `CLAUDE_*`), compared in full with `portal_flags`.
- **Fix**: P4 § 4 lists the AGENTS.md additions (`run-active.ts`, spool and mount, `manual_request`, `manual=` start word, `manual 10` tail, `docker:` heads, twelve units, chat sentence kept); P2 § 3 says append-only for both arrays and adds `manual=<mounted|absent>` to `portal: start` (no readiness line, decision 18).
- **Decision**: FIXED

### O1 — § 17 ordering is no longer a parking reason

- **Severity**: ℹ️ OBSERVATION
- **Dimension**: Blind Spots
- **Detail**: Backups and the public portal are live since 2026-11-14 (maintainer record; restore drill 5.14 closed). Reworded as a check in § 18 and the `[human]` rows; if `ssh ad-ops status` shows `backup=not-enabled` at ship time, row 2.8 waits. Not re-observed by this review (no server access in this step).
- **Decision**: FIXED (text)

### O2 — The portal can write the marker it reads

- **Severity**: ℹ️ OBSERVATION
- **Dimension**: Blind Spots
- **Detail**: `root/data` is rw for the portal, so it can forge or remove `run-active`. Effect limited to its own display and buttons; the root lock and `systemctl` checks remain the authority. Recorded under Known risks.
- **Decision**: ACCEPTED

## PRD check

FR-012 (action + log), FR-015 (same CLI command through the wrapper's `step`; `ssh ad-ops runs` fallback) and the
precedence rule (refuse while a scheduled run is active) are met. Choices beyond the literal PRD — window, cooldown,
bounded log, newest-10 history, no mail on engine failure, enabling with backups, build helper sentence — are the
owner-closed `[human]` row 5.8 (a)–(f). The one new product choice of this review, chat staying available during a
manual run, matches the PRD's literal rule (scheduled runs) and AGENTS.md; it is recorded as decision 9 with what would
change it, not a new `[human]` row.

## Triage (autonomous, no human in the loop)

```
Fixed:     F1 (Fix A), F2, F3, F4, F5, F6, F7, F8, F9, F10, O1   (11)
Accepted:  O2                                                    (1)
► Verdict after fixes: REVISE → SOUND
```

VERDICT: PROCEED — drift D1–D12 folded into plan.md (one marker reused, cmd_runs and E2E placement rewritten, unpassable criteria replaced); phases, drivers and the root/portal contract stand.
