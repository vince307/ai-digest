# Handoff — `run-and-source-status` (slice S-02), phase 2 done

Written by the `/10x-tdd phase 2` step of run `2026-11-13-obsfix3-s02`. Phase 2 (`runs.db` track, store, reader) is
committed as `9bf3728`; rows 2.1–2.6 ticked, 2.7 is `[reviewer]`.

## 1. State

| | |
|---|---|
| Branch | `feat/run-and-source-status` |
| Commits | earlier steps, `7d18264` (P1), `9bf3728` (P2), plus this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 37 (P2 only 2.7 `[reviewer]` open) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/runs-migrations/0001_runs.sql` | `runs` (mode CHECK enum, ISO UTC times, `alert` NULL for non-daily, `reasons` comma tokens) + `run_steps` (ON DELETE CASCADE), index `(mode, started_at)` |
| `src/core/db/runs.ts` (+test) | `runsDbPath(root)`, `runsMigrationsDir`, `RUNS_KEEP = 100`, `RunRecord`/`RunStep`/`RunMode`, `createRunStore(db)` with `record(run, keep)` (one immediate transaction: run, steps, per-mode prune) and `latestByMode()` |
| `src/core/status/runs.ts` (+test) | `readRunStatus(env)` (`ok`/`none`/`busy`/`unavailable`; no file is `none`, never created), `runOutcome(run)`, `RunView = RunRecord` |
| `next.config.ts` | `outputFileTracingIncludes["/*"]` gains `runs-migrations/*.sql` |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs with wrong values) | `runOutcome` cases: `AssertionError: expected 'done' to be 'partial'`, `expected 'done' to be 'failed'`; `readRunStatus`: `expected { state: 'none' } to deeply equal { state: 'unavailable', … }`; `db/runs.test.ts` all red at `SqliteError: unable to open database file` (stub path) before the code |
| `pnpm lint && pnpm format:check` | clean |
| `next typegen && tsc --noEmit` | clean |
| `vitest run` (sandbox off) | `Test Files 72 passed (72)`, `Tests 1650 passed` = P1 70/1634 + 2 files / +16 tests |
| `pnpm build` + `ls .next/standalone/src/core/db/runs-migrations/0001_runs.sql` | present; `scripts/portal-local.sh smoke 3100` `portal-local: ok` |
| E2E | skipped (phase says `Full e2e in phase gate: no`; no `src/app`, `src/proxy.ts`, `tests/e2e` change) |
| Break 1: prune without the mode filter (`? IS NOT NULL`) | red: `expected +0 to be 3` (the friday rows lost); restored (cmp) |
| Break 2: `runsDbPath` → `ai-digest.db` | red: path case `expected '/r/data/ai-digest.db' to be '/r/data/runs.db'`, and the tolerance case `database version 8 is newer than the code (1 migrations)`; restored (cmp) |
| Meta-check | break 2 went red through the version refusal, not through bytes; added a control in the test (a real write to a copy makes `readFileSync` differ) so the byte-identical proof is shown to detect a write, not only a version change |

## 4. Next command

`/10x-tdd run-and-source-status phase 3`

## 5. Open

- 2.7 `[reviewer]` (UTC ISO times, one synchronous transaction, no free text stored) left for impl-review.
- `readRunStatus` returns `RunView` = `RunRecord` (ISO strings, `alert: boolean|null`, `reasons: string[]`); P5 renders from it.
- `record` is `.immediate()`; `record-run` (P3) opens through `openDatabase(runsDbPath(root), runsMigrationsDir)`.
- The reader checks `existsSync` first so a missing file is `none`; in the build phase it goes through the opener, which answers `BUILD_PHASE`.

## 6. Autonomous decisions

1. **Driver stays `tdd`** (implementation absent; checked by grep for `runs.ts`, `runs-migrations`).
2. **Manual gate / commit message / next phase prompts**: committed the planned set only, proposed message accepted, stopped after P2.
3. **Pruning order** is `started_at DESC, id DESC`, per mode, inside the record transaction.
