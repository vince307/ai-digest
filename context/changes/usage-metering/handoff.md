# Handoff — `usage-metering` (slice fix:usage-metering)

The `/10x-impl-review usage-metering` step (full plan, phases 1–6) wrote this. The verdict is APPROVED with `MERGE: CLEAR`. Three findings were fixed in `d83e31c`, two go to follow-ups, and the rest are recorded. The next agent must not get this wrong: row 6.4 `[visual]` is still open and is the orchestrator's next step. Row 5.6 is checked at ship (CI logs).

## 1. State

| | |
|---|---|
| Branch | `feat/usage-metering`, cut from `main` at `77468c8` |
| Commits | phases 1–6 `3004c90`, `39cebf4`, `eb9d9e2`, `3d85a4c`, `fd4c396`, `22cc4ad`; review fix `d83e31c`; plus docs and handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 5 (`grep -c '^- \[ \]' plan.md`): 5.6 (CI at ship), 6.4 `[visual]`, 6.5–6.7 `[human]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/usage-metering/reviews/impl-review.md` | the review report: 0 critical, 3 warnings, 7 observations, decisions, reviewer-row evidence, `MERGE: CLEAR` |
| `src/core/usage/extract.ts`, `extract.test.ts` | F1: `usageOfResult` is total; a malformed `modelUsage` entry or `usage` no longer throws into an adapter's outcome |
| `src/core/chat/guards.ts` | F2: `warsawMidnight` comes from `src/core/usage/warsaw-day.ts` (re-exported); the duplicate copy is removed |
| `src/app/items/[id]/chat/availability-copy.ts`, `status-copy.test.ts` | F4: `stateBlock` pool sizes are formatted with `formatTokens` (200 000) |
| `tests/e2e/item-chat.spec.ts` | stale comment about the fake fixed (comment only) |
| `context/changes/usage-metering/follow-ups/review-fixes.md` | #6 (week cost, F3) and #7 (`migrate` re-read, F7), each with `Trigger:` |
| `context/changes/usage-metering/plan.md` | rows 1.4, 2.5, 3.4, 4.4, 5.5 and 6.3 ticked `— impl-review` |
| `context/changes/usage-metering/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| lint + format:check | OK |
| typecheck (typegen + tsc) | OK |
| unit (sandbox off), before the fixes | 149 files / 2850 tests |
| unit (sandbox off), after the fixes | 149 files / 2852 tests (baseline 2850, +2) |
| build / smoke 3100 | OK / OK (`portal-local: ok`) |
| full E2E after the fixes | 66 passed (branch baseline 66, +0); ports 3102 and 3103 free before and after |
| F1 test-first | the new case `usageOfResult never throws (impl-review F1)` was red (`TypeError` on a null `modelUsage` entry), then green after the fix. Meta-check: it asserts that a success stays `measured: "full"` with the valid entry's counts, not only that nothing throws |
| F4 test-first | `status-copy.test.ts` expected grouped digits: 2 red, then green after the fix |
| F2 | no new case. The existing DST and `until` cases in `src/core/chat/pool.test.ts` and the guard cases stay green on the shared helper |
| Hooks | no findings |

## 4. Next command

`visual gate (orchestrator)`

## 5. Open

- Row 6.4 `[visual]`: dashboard „Zużycie Claude” card (data, none, unavailable); pane meter (normal, unknown, `pool_thread`, `pool_day`); `/settings` „Pula czatu” (default, saved, out of range); light and dark, 1280 and 400 px. Since F4, the refusal copy shows the size grouped („200 000 tokenów”).
- Row 5.6 `[reviewer]` (CI at ship): `scripts/ci-local.sh --log <sha> image` and `ops-check`.
- `[human]` rows:
  - 6.5: tune the pool values and the DESIGN-GAP 17 copy.
  - 6.6: reinstall `deploy/` and copy the Pi script in one sitting.
  - 6.7: decide whether the digest mail gets a cost line.
- Follow-ups in `follow-ups/review-fixes.md`:
  - #6: `src/core/db/week-cost.ts` `weekSummaryCost` gives a partial sum when some costs are NULL.
  - #7: `src/core/db/open.ts` `migrate` reads `user_version` outside the transaction.
  - #1 to #5 are unchanged.
- Recorded, not fixed:
  - `src/core/db/usage.ts` `usageReport` has no production caller.
  - `src/core/status/usage.ts` `readUsageStatus` reads `readRunStatus` a second time.
  - `src/core/db/usage.ts` keeps two handles (read-write for the guards, read-only for the views).
  - `src/core/settings/pool.ts` `readPoolSizes` falls back per key.

## 6. Autonomous decisions

1. **Composer on a pool refusal: recorded, not changed** (Phase 6 product note). `chat-pane.tsx` passes `disabled={!available}` for every non-ok state, so `budget`, `window`, `paused` and `run_active` already behave the same way: the draft stays editable and „Wyślij” is disabled. Rejected: disabling the textarea for pool states only, which would make the pool the one refusal that drops the draft, even though „Nowa rozmowa” is the documented way out of `pool_thread`. Would change: the owner asking for every refusal to lock the field (one change in `chat-pane.tsx` for all states).
2. **F3 (partial week cost) became a follow-up, not a fix.** The fix changes visible copy on the dashboard card and the CLI line, which the visual gate reviews next, and it only affects rows with a NULL `cost_usd`. Would change: production rows with NULL costs in the current week.
3. **F2 was fixed by making the guard import `warsaw-day.ts`**, not the other way round. `warsaw-day.ts` imports nothing, so no cycle can form, and the store, status and portal importers keep their paths. Would change: a cycle appearing (the typecheck and the build would show it).
4. **F1 was fixed in the extractor, not with a try/catch in each adapter.** That is one place, and the extractor is pure, so the case proves it directly. Would change: an adapter computing other numbers outside the extractor.
5. **Verdict APPROVED and `MERGE: CLEAR`.** There are no critical findings, the two code warnings are fixed, and the remaining warning is a display gap with a follow-up.
