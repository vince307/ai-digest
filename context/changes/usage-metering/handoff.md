# Handoff — `usage-metering` (slice fix:usage-metering)

The `/10x-implement usage-metering phase 4` step wrote this. Phase 4 (surfaces: `/settings` „Pula czatu”, chat pane meter, dashboard „Zużycie Claude”, `usage` CLI, readiness `usage_db=`) is committed as `3d85a4c`. The next agent must not get these wrong: every surface degrades to „niedostępne” on a store fault and never throws, an unknown count is „—” (never 0), and every USD figure says it is the API-price estimate, not a bill.

## 1. State

| | |
|---|---|
| Branch | `feat/usage-metering`, cut from `main` at `77468c8` |
| Commits | phase 1 `3004c90`, phase 2 `39cebf4`, phase 3 `eb9d9e2`, phase 4 `3d85a4c`, plus handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 17 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/usage.ts` | read side added: `withUsageRead` (read-only handle, `none|busy|unavailable`), `totalsSince`, `totalsBySource`, `failedSince`, `totalsForItems` |
| `src/core/db/week-cost.ts` | `weekSummaryCost(db, week)`: the week's stored `summaries.cost_usd` through `digest_items` (sections summary and post); NULL is unknown |
| `src/core/status/usage.ts` | `readUsageStatus(env, now)` → `ok|none|busy|unavailable`, never throws; `readWeekCost` |
| `src/core/run-usage.ts`, `src/core/cli.ts`, `package.json` | `pnpm run usage [--week <YYYY-Www>]`, lazy-imported |
| `src/core/portal/readiness.ts` (+ test, `deploy/readiness-fixtures.ts`, `tests/e2e/portal-readiness.anon.spec.ts`) | informational `usage_db=absent|ok version=<v>/<t>|<word>` after `share_db=`; `probeUsageDb` dep |
| `src/app/settings/` `pool-form.tsx`, `page.tsx`, `actions.ts` (`savePoolAction`), `copy.ts`, `types.ts` (`PoolView`), `settings-props.ts` (`poolView`) | the „Pula czatu” card |
| `src/app/items/[id]/chat-props.ts` (`usageView`), `chat/types.ts` (`UsageView`), `chat/usage-meter.tsx`, `chat/chat-pane.tsx` | the thread and day meter |
| `src/app/dashboard/usage-card.tsx`, `src/app/page.tsx` | the „Zużycie Claude” card |
| `src/lib/usage-format.ts` | client-safe token and USD formatting |
| tests | `status/usage.test.ts`, `run-usage.test.ts`, `usage-card.test.ts`, `usage-meter.test.ts`, `usage-imports.test.ts` (the client/engine boundary), `usage-format.test.ts`; additions in `chat-props`, `settings-props`, `settings/actions`, `portal/readiness`; E2E additions in `item-chat`, `run-and-source-status`, `settings` specs |
| `change.md` | `## DESIGN-GAP usage-metering (Phase 4)` |

## 3. Verification

| Command | Result |
|---|---|
| lint / format:check / typecheck | OK |
| unit (sandbox off) | 149 files / 2841 tests (baseline 143/2801: +6 files, +40 tests); incl. `scripts/ui-literals.test.ts` and `settings-imports.test.ts` green |
| build / smoke 3100 | OK / OK |
| e2e | 62 passed (baseline 60, +2 new tests, +assertions in the chat spec); 3100/3102/3103 free afterwards |
| Break 1: `readUsageStatus` catch removed | the too_new case stayed green (readers classify it themselves, so it did not prove the catch); added a case with an env whose reads throw, red `Error: boom`. Restored. Meta: only the throwing-env case proves the catch |
| Break 2: unknown count rendered 0 (`known` in `chatProps`, `meterText`) | red: "unknown count is null, never 0" (chat-props) and "unknown count is „—”" (meter). Restored |
| Break 3: `requireSession` removed from `savePoolAction` | red: "every action checks the session before it does anything". Restored. Meta: the case also asserts no `settings.db` was created |
| Hooks | no findings left |

## 4. Next command

`/10x-implement usage-metering phase 5`

## 5. Open

- Row 4.4 `[reviewer]`: no `src/core` import in client files (`usage-imports.test.ts` checks it); not-a-bill note on every USD figure; DESIGN-GAP 18 comments match `change.md`; no literal colour (`ui-literals` green).
- `pnpm run usage` per-source lines cover the last 7 days (the plan did not name a window); `--week` selects only the digest-cost week.
- Dashboard „ostatni nocny przebieg” = summarise calls since the newest `daily` run start in `runs.db` (24 h before now when none is recorded); „failed” counts calls with an outcome other than `ok`.
- The meter's cost is the day's USD estimate (chat+share+preview). A settings.db fault in `usageView` is logged as `usage_db=error` (the guards already log the exact word on the same request).
- `[visual]` row 6.4 and human rows 6.5–6.7 remain; Phase 1 to 3 open items (row 1.4, 3.4, 5.6) remain. `AGENTS.md`, `deploy/` parsers and runbook are Phase 5.

## 6. Autonomous decisions

1. **Driver `impl`** as the plan says; the full E2E suite ran (`Full e2e in phase gate: yes`).
2. **Read side through `withUsageRead`/`readOnlyHandle`** (read-only, never creating or migrating) instead of the store's read-write `readHandle`, for the dashboard and the CLI. Rejected: reusing `sumTokensSince` (a read-write handle; would migrate on read). Would change: a need for one shared handle per path (then route the guards through it too).
3. **Last nightly batch window = newest `daily` run start**, else 24 h. Rejected: "last day of summarise rows" (blurs two runs). Would change: the owner wanting per-run ids in `usage.db`.
4. **Week all-attempts total by item ids** of the week's digest (`totalsForItems`), not by call time, so a retried item counts whole. Would change: a digest that spans a very large item count (SQLite variable limit).
5. **Meter shows the thread line only when a thread is open**; an unknown count is „—”. `usageView` fails to „niedostępne” alone (item-chat F6) while the guard still fails closed.
6. **Added 2 E2E tests and chat-spec assertions** (dashboard card, settings pool card, chat meter), no save in `/settings`.
7. **Phase commit `3d85a4c`;** Progress ticks cite it in the handoff commit.
