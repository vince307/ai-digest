# Handoff — `portal-error-counting` (slice fix:portal-error-counting)

Written by `/10x-tdd portal-error-counting phase 4` (run `2026-11-24-audit-fixes-3`). Phase 4 is implemented test-first and committed (`98d4880`). The next agent must not get wrong: the breaker lives in `src/core/usage/write-faults.ts` (`usageWriteState()` is what readiness must read for `usage_db=write_fault` when `count >= 3`); `restRefusal` throws `StoreFault("usage", UsageWriteClosed)`, so the readiness check must not call it. Phase 4 changed the engine image's imports only inside `src/core` (no Dockerfile change).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-counting`, from `main` at `02bd102` |
| Commits | phase 1 `d8c01d9`, phase 2 `fd4bd8f`, phase 3 `2ab3488`, phase 4 `98d4880`; this handoff in a follow-up docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | untouched (orchestrator owns it) |
| `## Progress` rows remaining | 25 (`grep -c '^- \[ \]' plan.md`); rows 4.1–4.4 ticked, 4.5 `[reviewer]`, 4.6–4.7 `[human]` open |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/usage/write-faults.ts` | breaker: `noteUsageWriteFault/Ok`, `usageWriteClosed`, `usageWriteState`, `resetUsageWriteFaults`, `UsageWriteClosed`; `globalThis` key |
| `src/core/usage/write-faults.test.ts` | breaker rows + `bindUsage feeds the breaker` (real `bindUsage`, fake `record`) |
| `src/core/usage/record.ts` | `bindUsage` notes fault / ok |
| `src/core/chat/guards.ts` | `restRefusal` throws `StoreFault("usage", UsageWriteClosed)` after the pool_day read |
| `src/core/chat/guards.test.ts`, `usage-capture.test.ts` | closed-guard rows; flipped write-fault row plus new „three write faults close the pool” row |
| `plan.md` | rows 4.1–4.4 ticked with `98d4880`; Phase 4 driver stays `tdd` |

## 3. Verification

| Command | Result |
|---|---|
| First RED (after a stub module) | `write-faults.test.ts`: `AssertionError: expected false to be true` (3 faults close); `AssertionError: expected +0 to be 2` (bindUsage wiring); guards: `expected AssertionError: expected not to be reached … to be an instance of StoreFault`; usage-capture: `AssertionError: expected true to be false` (the turn ran unmetered) |
| GREEN | chat + usage dirs 278 passed |
| Break (a) `noteUsageWriteOk()` removed from `bindUsage` | red: `AssertionError: expected 2 to be +0` (the bindUsage wiring row only; the module-level reset row stays green, as it calls `noteUsageWriteOk` itself); restored |
| Break (b) half-open time check removed | red: `AssertionError: expected true to be false` (15 min row); restored |
| Meta-check | (a) is caught by the real-`bindUsage` row, so it proves the wiring, not only the module; the gate row also depends on the `resetUsageWriteFaults()` in test hooks (the breaker is process-global) |
| lint, format:check, typegen + tsc | ok |
| Vitest (sandbox off) | baseline 205 files / 3780 tests → 206 / 3789 (+1 file, +9; main baseline 202 / 3751) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok |
| Full E2E | 113 passed (baseline 113) |
| Image | no Dockerfile change; new module only under `src/core/usage`, no `src/lib`/`deploy` import |
| Lessons | `lessons.md` absent; contract image lesson applied |
| Background processes | none started by me left (Playwright webServer exited with the run) |

## 4. Next command

`/10x-tdd portal-error-counting phase 5`

## 5. Open

- `[human]` rows: 1.7, 2.5, 3.5–3.10, 4.6, 4.7, 5.6, 5.7. `[reviewer]`: 4.5, 5.5, 6.4–6.7.
- The breaker is per process and is a refusal on every chat/share/preview route through the existing `unavailable` copy (no new sentence).
- The `fault` seam rows use literal lines per call site (not each real logger), so a future format change at a site is not
  caught by them; the allow-list is a snapshot (plan Open Risks).
- Docs (runbook/AGENTS.md mention of the new fields) belong to Phase 6.
- No DESIGN-GAP added.

## 6. Autonomous decisions

- **Skill prompts decided in place**: commit the planned set only, message `feat(portal-error-counting): zapis usage.db z błędem zamyka pulę (p4)`, stop after Phase 4, manual gate not waited for (rows 4.5–4.7 left open).
- **Gate: implementation absent** (no `write-faults.ts`): no `tdd → impl` redirect. A stub module was added first so RED is an assertion.
- **Test change**: the old fail-open row now calls `onUsage` once per turn (was twice) so it keeps proving "unchanged turn, one log line" below the threshold; the new row covers closing after three faulting turns.
- **Breaker reset in hooks**: guards and usage-capture tests call `resetUsageWriteFaults()` in beforeEach/afterEach because the state is process-global.
