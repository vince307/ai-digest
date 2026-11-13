# Handoff — `run-and-source-status` (slice S-02), phase 3 done

Written by the `/10x-tdd phase 3` step of run `2026-11-13-obsfix3-s02`. Phase 3 (`record-run` command and the wrapper's run
record) is committed as `281dd61`; rows 3.1–3.5 ticked, 3.6 is `[reviewer]`.

## 1. State

| | |
|---|---|
| Branch | `feat/run-and-source-status` |
| Commits | earlier steps, `7d18264` (P1), `9bf3728` (P2), `281dd61` (P3), plus this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 32 (P3 only 3.6 `[reviewer]` open) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-record-run.ts` (+test) | `runRecordRun(deps, args)`, `defaultRunRecordRunDeps(root)`: fixed grammar (mode enum, epochs, exit 0-255, 40-hex tag, `--alert yes|no`, tokens `^(?!sk-)[a-z0-9-]{1,40}$`, <= 16 reasons, <= 32 steps `name:exit:seconds[:skipped]`); opens `runs.db` through `openDatabase`; `record-run: ok mode=<m> steps=<n>`; exit 2 on usage or `record-run: failed | <cause>` |
| `src/core/cli.ts` | `record-run` whitelisted, lazy import, usage string extended |
| `deploy/systemd/ai-digest-run.sh` | `record_run <exit> [wrapper]` called from `finish` and `die` (after `FINISHED=1`, before the final line); globals `RUN_STARTED`, `RUN_STEPS`, `RUN_REASONS`, `RUN_ALERT`; `check_fail <token>` replaces `live=1`; bounds `timeout 2 rm`, `timeout --kill-after=3 12 run`, on 124/137 `timeout 3 rm`; line `run: mode=<m> record=ok|failed record_exit=<rc>`; `mode_check` comment re-summed to 580 s |
| `deploy/systemd/ai-digest-run.test.ts` | harness: `wrap().steps` hides `record-run`, new `record` field, docker stub notes `RECORD stamp=present|absent`; new describe "the run record" |

## 3. Verification

| Command | Result |
|---|---|
| RED CLI (stub returning 99) | `AssertionError: expected [] to deeply equal [ 'record-run: ok mode=daily steps=2' ]`, `expected 99 to be 2`; 16 red |
| RED wrapper | `AssertionError: record container: expected undefined to be defined` (17 red, 156 existing cases green) |
| `vitest run` (sandbox off) | `Test Files 73 passed (73)`, `Tests 1684 passed` = baseline 72/1650 + 1 file / +34 tests (16 CLI, 18 wrapper) |
| `pnpm lint && format:check`, `next typegen && tsc --noEmit` | clean |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | ok |
| shellcheck `ai-digest-run.sh` | exit 0 |
| `install-ops.test.sh` | `ALL PASSED`; no container of mine left |
| E2E | skipped (phase says `Full e2e in phase gate: no`; no `src/app`, `src/proxy.ts`, `tests/e2e`, `playwright.config.ts` change) |
| Break 1: record failure folded into the run exit (`record_run … \|\| set -- 2`) | red: 4 failing-record cases, `expected 2 to be +0`; restored (cmp) |
| Break 2: `record_run` before the daily alert decision | red: `expected [] to deeply equal [ 'no' ]` / `[ 'yes' ]` (6 cases); restored (cmp) |
| Break 3: record call unguarded (no `if`/`\|\| true`) | red: `expected 2 to be +0`, `expected 124 to be +0`; restored (cmp) |
| Break 4: reason token grammar `.{1,40}` | red: space, `=`, `sk-`, URL cases `expected +0 to be 2`; restored (cmp) |
| Meta-check | the failing-record cases first run a clean daily (exit 0, `alert=no`, stamp), then the same run with record exit 2 / Unknown command / 124 / 137 and compare exit, alert line, stamp bytes and absence of `db-write`; break 1 and 3 prove they detect an exit change. The stub `timeout` is a pass-through, so a real hang is modelled as the 124/137 exit the bound would give, plus the bounded `rm` asserted; the real 12 s bound itself is not exercised |

## 4. Next command

`/10x-implement run-and-source-status phase 4`

## 5. Open

- 3.6 `[reviewer]` left for impl-review (no secrets or proxy env in the record container, cannot raise `WORST`/alert, <= 20 s, budget 580 s).
- Check reasons live in `RUN_REASONS`; daily uses `ALERT_REASONS`; a `die` adds `wrapper` and, in daily with no decision yet, `--alert yes`.
- The record container is not run under `step`; it still sits under the run lock and `TimeoutStartSec`.
- P4 still has to rewrite the runbook's old 510 s sum and mount the portal read-only (`mode_portal`).
- `AGENTS.md` command list not yet mentioning `record-run` (P4 docs).

## 6. Autonomous decisions

1. **Driver stays `tdd`** (no `record-run`, `record_run` or `RUN_STEPS` existed; grep before the first edit).
2. **Manual gate / commit message / next phase prompts**: committed the planned set only, proposed message, stopped after P3.
3. **`sk-` prefix refused in tokens** although it fits the alphabet, to meet "secret-shaped value like `sk-…` -> exit 2".
4. **Harness change**: `wrap().steps` filters the `record-run` container so existing step-list assertions stay unchanged; `record` exposes it.
