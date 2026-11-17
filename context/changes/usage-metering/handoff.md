# Handoff — `usage-metering` (slice fix:usage-metering)

The `/10x-tdd usage-metering phase 1` step wrote this. Phase 1 (the `usage.db` track, store and extractor) is committed
as `3004c90`; nothing calls the store yet. The next agent must not get these wrong: a recorder fault never changes an
outcome or an exit code, and a zeroed SDK error result is `measured: "none"`, never a measured 0.

## 1. State

| | |
|---|---|
| Branch | `feat/usage-metering`, cut from `main` at `77468c8` |
| Commits | 5 on top of `77468c8`: identity, research, plan, plan review, `feat(usage-metering): … (p1)` = `3004c90`, plus this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 27 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/usage-migrations/0001_usage.sql` | `calls` table, all `IF NOT EXISTS`, no text column for prompts or answers |
| `src/core/db/usage.ts` | lazy store: `usageDbPath`, `usageMigrationsDir`, `recordCall` (only creator), `sumTokensSince`, `sumThreadTokens`, `usageReport`, `closeUsageDbs` |
| `src/core/db/usage.test.ts` | 9 cases (absent creates nothing, sums, too_new, second 0001 apply, CHECK, Warsaw midnight) |
| `src/core/usage/extract.ts` | `usageOfResult`, `accumulateStream`, `usageOfStream`, `poolTokens`, `CallUsage`, `UsageRecorder` |
| `src/core/usage/extract.test.ts` | 8 cases |
| `src/core/usage/warsaw-day.ts` | `warsawMidnight` copy, so the store imports no chat module (a later `chat/guards.ts` import of the store cannot form a cycle) |
| `next.config.ts` | `usage-migrations/*.sql` in `outputFileTracingIncludes` (found in `.next/standalone`) |
| `plan.md` | rows 1.1–1.3 ticked with `3004c90`; row 1.4 left |

## 3. Verification

| Command | Result |
|---|---|
| RED | stubs with wrong values first. First red assertion: `expected { tokens: -1, costUsd: -1, …(2) } to deeply equal { tokens: +0, costUsd: +0, …(2) }`; 16 of 16 new cases failed on assertions |
| GREEN | 17/17 after the implementation (one test's own data fixed: summed `costUSD` now matches `total_cost_usd`) |
| lint / format:check / typecheck | OK |
| unit | 134 files / 2727 tests (baseline 132/2710, +2 files, +17 tests) |
| build / smoke 3100 | OK / OK (4 PASS); `usage-migrations/0001_usage.sql` is in `.next/standalone` |
| e2e | skipped: `Full e2e in phase gate: no` |
| Break 1: `readHandle` without `existsSync` | red: "readers answer zeros and create nothing" (`expected true to be false`). Restored. Meta-check: the case asserts the file is absent after the reads, so it proves the no-create rule, not only the zeros |
| Break 2: extractor returns 0 counts for no usage | red: "a result with neither field is none … never 0". Restored. Meta-check: it proves the none rule; the zeroed-error case is guarded separately by the `is_error` + all-zero branch (not broken here) |
| Break 3: day reader catches and returns 0 | red: "a too_new file makes readers throw". Restored. Meta-check: it proves fail closed, since the zeros are what a swallowed fault would answer |
| Hooks | no findings left; the first break run of break 1 used a failing `sed` (macOS) and was redone with Python, green evidence above is from the redo |

## 4. Next command

`/10x-tdd usage-metering phase 2`

## 5. Open

- Row 1.4 `[reviewer]`: migration is one transaction, no prompt or answer text column, only `recordCall` creates the file.
- `usageReport` shape (not fixed by the plan): `{ today: Totals (chat+share+preview since Warsaw midnight), bySource: last 7 days }`. Phase 4 may reshape it.
- `sumThreadTokens` has no `created_at` guard (plan Known risks, thread id reuse); still optional in Phase 3.
- `StreamSample`/`accumulateStream` is the exported shape Phase 2's chat adapter should use for the `partial` sample.
- Everything else from the plan-review handoff stays open: `## Known risks`, the human rows 6.5–6.7, `[visual]` 6.4, `[reviewer]` 5.6, the DESIGN-GAP copy, the Phase 5 follow-ups.

## 6. Autonomous decisions

1. **`warsawMidnight` copied into `usage/warsaw-day.ts`, not imported from `chat/guards.ts`.**
   - Rejected: exporting it from guards (guards will import the store in Phase 3, a cycle).
   - Would change: moving the one definition there and making guards import it.
2. **`usageReport` shape chosen here** (see §5); the plan only says "the totals Phase 4 needs".
3. **Cost with `modelUsage` is the sum of `costUSD`, falling back to `total_cost_usd` when none is present.**
   - Would change: the first metered week showing the two disagree.
4. **TDD gate:** no existing implementation, so the driver stays `tdd`. The migration SQL was written before the tests (the inline part); stubs returned wrong values so RED was an assertion.
