# Handoff — `usage-metering` (slice fix:usage-metering)

The `/10x-e2e usage-metering phase 6` step wrote this. Phase 6 automated rows (the E2E spec and its breaks) are committed as `22cc4ad`; the `[visual]` row 6.4 is the orchestrator's next step. The next agent must not get this wrong: the `usage` project lowers the day pool in the shared E2E root and restores it in `afterAll` and `finally`, so it must stay last in the project chain.

## 1. State

| | |
|---|---|
| Branch | `feat/usage-metering`, cut from `main` at `77468c8` |
| Commits | phase 1 `3004c90`, phase 2 `39cebf4`, phase 3 `eb9d9e2`, phase 4 `3d85a4c`, phase 5 `fd4c396`, phase 6 `22cc4ad`, plus handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 11 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/usage.spec.ts` | new, serial; UM-E1 heavy turn spends the thread pool (meter 300 200 / 200 000, `pool_thread` copy, Send disabled), UM-E2 a new thread is allowed, UM-E3 `/settings` lowers the day pool to 250 000 and the pane and the share page show the `pool_day` copy, restored in `finally` and `afterAll`, UM-E4 dashboard „Zużycie Claude” card with the not-a-bill sentence; `beforeAll` calls `clearChatPause()` |
| `playwright.config.ts` | project `usage` (depends on `settings`, owner storage state, no `webServer` field); `chromium` `testIgnore` gains `usage\.spec\.ts` |
| `context/changes/usage-metering/plan.md` | rows 6.1, 6.2 ticked |

## 3. Verification

| Command | Result |
|---|---|
| lint / format:check / typecheck | OK |
| unit (sandbox off) | 149 files / 2850 tests (unchanged, no unit code touched) |
| build / smoke 3100 | OK (built by the E2E webServer) / OK |
| e2e full suite, two runs in a row | 66 passed, 66 passed (baseline 62, +4); ports 3102 and 3103 free afterwards |
| Break 1: `threadPoolRefusal` returns ok | UM-E1 red (the `pool_thread` copy never appears). Meta-check: the fake `[e2e:heavy]` result is a success, so the refusal in the green run comes from the gate. Restored |
| Break 2: day pool counts `share`, `preview` only (chat dropped) | UM-E3 red. Restored. The plan's wording "chat rows only → share assertion red" would stay green with this spec: chat tokens alone (315 000) already cross 250 000, so I broke the other direction, which proves the chat rows feed the day pool the share page reads |
| Break 3: `setPool` saves 1 000 000 instead of the day size | UM-E3 red. Restored |
| Hooks | no findings |

## 4. Next command

`/10x-impl-review usage-metering`

## 5. Open

- Row 6.3 `[reviewer]` (spec restores the pool in `finally`, project order, seed deletes `usage.db`, serial, pause cleared first: all present in `usage.spec.ts`, `playwright.config.ts`, `tests/e2e/support/engine-seed.ts`).
- Row 6.4 `[visual]` is the orchestrator's next step. Rows 6.5 to 6.7 `[human]` stay.
- Phase 5 rows 5.5, 5.6 `[reviewer]`; Phase 1 to 3 open items (rows 1.4, 3.4) remain.
- The composer's textarea stays editable when the pool refuses; only „Wyślij” is disabled once text is typed (`src/app/items/[id]/chat/composer.tsx`). The spec asserts the button, not the textarea.
- Follow-ups: `context/changes/usage-metering/follow-ups/review-fixes.md`.

## 6. Autonomous decisions

1. **Refusal asserted through the disabled „Wyślij” button plus the copy block**, not a disabled textarea. Rejected: `toBeDisabled` on the textarea (it is not disabled, the first run proved it). Would change: the composer disabling its field.
2. **UM-E3 reaches the share page by the href of the „Podsumuj i wyślij” link captured in UM-E2** and asserts the `pool_day` copy in its region, rather than starting a generation. The share page renders the refusal instead of generating.
3. **Break 2 changed** as described in §3. Would change: a spec that fills the day pool with share tokens only.
4. **`afterAll` restores the default pool through a fresh browser context** with the owner storage state, so a failed test cannot leave 250 000 behind. The full suite ran twice green.
