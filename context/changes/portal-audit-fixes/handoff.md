# Handoff — `portal-audit-fixes` (slice fix:portal-audit-fixes)

Written by the `/10x-tdd portal-audit-fixes phase 4` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phases 1 (`b30d9a8`), 2 (`6b78f9d`), 3 (`e1953e2`) and 4 (`60c5fee`) are committed and green; phases 5–6 are untouched. Phase 5 is the `ad-ops runs` tails and the Deploy portal gate (`deploy/ops/ad-ops-root` `cmd_runs`, `.github/workflows/deploy.yml`).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-audit-fixes`, cut from `main` at `682c8ce` |
| Commits | earlier docs commits, `b30d9a8` (p1), `6b78f9d` (p2), `e1953e2` (p3), `60c5fee` (p4 code and tests), then the docs commit with this handoff and the Progress ticks |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (`plan_reviewed`) |
| `## Progress` rows remaining | 24 (`grep -c '^- \[ \]' plan.md`); phase 4 rows 4.1-4.4 ticked, 4.5 `[reviewer]`, 4.6 `[visual]`, 4.7 `[human]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `RUN_STARTED` set before `lock` in all four modes; `lock` failure sets `LOCK_BUSY=1` so `record_run` adds reason `lock-busy` before `wrapper`; `cleanup` wrapper-error branch sets `FINISHED=1` and calls `record_run 3 wrapper` (`record_run` clears `RUN_STARTED`, so it records once); `record_run` captures the container output, cause = trailing `^[A-Z][A-Z0-9_]{0,40}$` after the last ` | ` else `other`, line `record=failed record_exit=<n> cause=<word>`, stamp `$APP_DIR/last-record-failed` (epoch, 600) removed on `record=ok`; `record_failed_line` + `check_fail record-failed` (stamp under 7 days) |
| `deploy/systemd/ai-digest-run.test.ts` | lock-busy per mode, wrapper-error once, cause words, stamp alarm and expiry, stamp removal; "no record for a busy check lock" case flipped |
| `src/core/status/runs.ts` (+ test) | `isStale(mode, endedAt, now)` (daily 30 h, friday and check 8 days, invalid date stale), `RunView = RunRecord & { stale }`, `readRunStatus(env, { now })` |
| `src/app/dashboard/run-summary.tsx`, `src/app/page.tsx` | detail line „Brak nowszego przebiegu — zapis przebiegów mógł się zatrzymać” (warning icon, DESIGN-GAP 9 in `change.md`); `page.tsx` passes `now` |

## 3. Verification

| command | result |
|---|---|
| RED | wrapper: `AssertionError: record container: expected undefined to be defined` (lock-busy, 4 modes), `expected [] to have a length of 1 but got +0` (wrapper error), `expected 'run: mode=daily app_tag=0123456789abc…' to contain 'run: mode=daily record=failed record_…'` (cause), `expected +0 to be 1` (record-failed alarm), `expected true to be false` (stamp removal); `isStale`: `expected false to be true` (stubbed returning false first) |
| GREEN | `ai-digest-run.test.ts` and `runs.test.ts` all pass; one existing case adjusted (check after a failed friday record now starts with the stamp removed) |
| Deliberate break: `RUN_STARTED` after `lock` in `mode_daily` | 2 red: daily lock-busy (`record container: expected undefined to be defined`, no record is made, asserted before the reason token) and the wrapper-error case; restored. Meta-check: red because no record is made, not because of the token |
| Shellcheck (docker, sandbox off) | exit 0 |
| Installer container test | `ALL PASSED` |
| `pnpm lint && pnpm format:check`; `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 81 files / 1803 tests (after p3: 81 / 1788: +0 files, +15 tests) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; ok |
| `pnpm exec playwright test` | 25 passed (no seeded line stale) |
| Hooks | no complaints |

## 4. Next command

`/10x-tdd portal-audit-fixes phase 5`

## 5. Open

**Manual rows**: `[reviewer]` 4.5 (CI at ship also 3.7, 3.8); earlier 1.5, 1.6, 2.5, 2.6, 1.7 `[visual]`; new `[visual]` 4.6 (stale Piątkowy line, both themes, desktop and ~400 px); `[human]` 3.9, 3.10, 4.7, 5.8.

**Carried risks**: a lock-busy daily run is now recorded and shows as the latest run (no `latestByMode` filter, per plan). `started` of a lock-busy run includes the lock wait. A record failure inside the check run itself alarms only on the next check. `deploy/README.md` not yet updated for `record=failed ... cause=` and `last-record-failed` (phase 5/6 docs pass or reviewer).

## 6. Autonomous decisions

- **TDD gate**: nothing of phase 4 existed, `Driver: tdd` kept, no redirect. Manual-gate, next-phase and commit-message prompts decided: planned set only, stop after this phase, proposed message.
- **`LOCK_BUSY` flag instead of pre-filling the reason arrays**: one place (`record_run`) orders `lock-busy` before `wrapper` for every mode. Rejected: appending to `ALERT_REASONS`/`RUN_REASONS` in `lock` (would leak into the daily alert decision).
- **Stale rule in `readRunStatus` via `deps.now`**, so `RunView` carries `stale` and tests inject the time; `page.tsx` reuses its existing `now`.
- **Existing test adjusted**: "a failing record in friday and check keeps their exits" removes the stamp before the check (a fresh stamp is now an alarm by design).
