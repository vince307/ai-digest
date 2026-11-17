# Handoff — `manual-run-with-log` (slice S-08)

Written by `/10x-tdd manual-run-with-log phase 1` (run 2026-11-17-landing-obs-s07-s08). Phase 1 (wrapper `manual` mode and
the shared grammar) is built test-first and committed; phases 2–5 are untouched. Do not let `mode_manual` write
`root/data/run-active` and do not add a `state/scheduled` marker (plan decision 1): the unit and installer wiring is phase 2.

## 1. State

| | |
|---|---|
| Branch | `feat/manual-run-with-log`, cut from `main` at `f78356f`; `main` `e30c22d` merged in as `5f16481` |
| Commits | docs commits + merge `5f16481` + `6850781` + `b3b6554` + the phase 1 commit (`test(manual-run-with-log): … (p1)`) + a docs commit with this handoff and the sha suffixes |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged by this step) |
| `## Progress` rows remaining | 36 (`grep -c '^- \[ \]' plan.md`); phase 1 rows 1.1–1.6 ticked, 1.7 is `[reviewer]` |
| Working tree | clean after the commits |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/manual-fixtures.ts` | New shared grammar: `REQUEST_NAME`, `KINDS`, `STATES`, `REASONS`, `STATE_FIXTURES` (every state and reason; one clock instant 1700000000 because the test stubs `date`), `truncationLine`, `logStartLine`, `logEndLine`, `LOG_MAX_LINES/BYTES` |
| `deploy/systemd/ai-digest-run.sh` | `mode_manual` and helpers (`manual_write_state`, `manual_finish`, `manual_abort`, `manual_refuse`, `manual_mask_cut`, `manual_log`, `manual_prune`), `lock_sweep` split out of `lock`, new `lock_nowait`, `step` sends a manual step's output to the capture file only (fd 7) and calls `manual_log`, `die`/`cleanup` call `manual_abort`, `mode_alert` allowlist and `usage` gain `manual`/`ai-digest-manual.service`, header documents the mode |
| `deploy/systemd/ai-digest-run.test.ts` | Stubs extended (`systemctl show` timers via `STUB_NEXT_<timer>`, `STUB_SYSTEMCTL_FAIL`, `STUB_REQ_WATCH`/`STUB_STATE_WATCH` request-vs-state recording in the `docker run` and `flock` stubs); new `describe("ai-digest-run manual …")` with 45 cases (intake, refusals, exits, hostile names, tree checks, log bounds, masking, retention, run-active, record-run) |
| `context/changes/manual-run-with-log/plan.md` | Progress rows 1.1–1.6 ticked with the commit sha |
| `context/changes/manual-run-with-log/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, wrapper without `manual`) | `vitest run deploy/systemd/ai-digest-run.test.ts -t manual`: 41 failed, first quoted assertion `AssertionError: expected 2 to be +0` (the wrapper answered usage exit 2 for `manual`); `deploy/manual-fixtures.ts` already existed, so not a missing-module failure |
| GREEN | `vitest run deploy/systemd`: 301 passed (baseline 256, +45); `vitest run deploy`: 670 passed |
| Full suite (sandbox off) | `vitest run --passWithNoTests`: 150 files, 2926 passed (+45 from this phase; main baseline 2852 + 2 skipped before later docker-space tests, not re-measured here) |
| lint / format / typecheck / build / smoke | `pnpm lint` OK, `pnpm format:check` OK, `next typegen` + `tsc --noEmit` OK (after typing the refusal table), `pnpm build` OK, `portal-local.sh smoke 3100` ok |
| Shellcheck v0.11.0 over the repo list | rc 0 (one SC1010 on `0) state=done` fixed by quoting) |
| E2E | skipped: the phase says `Full e2e in phase gate: no`; impl-review and CI run the full suite |
| Existing wrapper cases | all 256 pre-existing cases pass unchanged (stub additions are inert without `STUB_*` manual variables); outputs of the other modes untouched |
| Deliberate break 1 | `lock_nowait` `flock -n` to `flock -w 5`: red on `expected … to contain 'FLOCK -n'` (2 cases); restored |
| Deliberate break 2 | masking loop emptied (`for v in;`): red on `not to contain 'top-secret-mail-pass'` and `to contain 'leak *** end'`; restored. Meta-check: the failing text is the LOG FILE (`<id>.log`), because a manual step's raw output no longer reaches stdout (fd 7), so the break is proven through the file, not only stdout |
| Deliberate break 3 | the symlink branch disabled (`-f` follows the link): red on `not to contain 'DOCKER run'`; restored. Meta-check: this proves the `-L` check before `-f`; the `find -P` itself is only exercised through the same case (a glob variant is impossible under `set -f`, so the plan's "glob" wording was realised as "symlink followed") |
| Deliberate break 4 | `lock_nowait` calling `write_marker`: red on `expected true to be false` (run-active cases, 2); restored |
| Hooks | no hook output to fix at the commit |

## 4. Next command

`/10x-implement manual-run-with-log phase 2`

## 5. Open

- **`[reviewer]` 1.7** (not mine): no request file opened, read, sourced or passed; root writes only in `state/` or `$APP_DIR`; only two kinds; no secret value reachable. Reviewer hint: `step` for `manual` redirects tee to fd 7 (`/dev/null`), the capture file `.run-out.*` (root, 0600, removed by `step`/`cleanup`) holds the raw output.
- **Phase 2 must know:** the unit has no `SuccessExitStatus=`; `ai-digest-manual.service` is already accepted by `mode_alert`; the wrapper reads `$APP_DIR/manual/{requests,state}` and writes `$APP_DIR/last-manual-end`; `systemctl show --timestamp=unix -P NextElapseUSecRealtime` output `@<epoch>` is plan row 2.9 `[human]`.
- Behaviour choices worth a glance in P2/review: a directory entry in `requests/` is exit 3 on every pass (blocks later requests until the maintainer removes it); a SIGTERM during a manual step does not run the EXIT trap in every shell (unit timeout leaves the request until the portal's own "stale" view).
- Other `[human]` rows (2.8, 2.9, 4.10, 5.6, 5.7, 5.9) and follow-ups: unchanged from the previous handoff (`follow-ups/review-fixes.md`).

## 6. Autonomous decisions

1. **Mixed phase / manual gate / commit message / next phase:** no scaffolding was done inline; the whole phase is TDD'able. Chose to commit the planned set only (fixtures, wrapper, wrapper test, plan rows) and stop. Would change: a second dirty path appearing.
2. **Fixture clock is one instant (1700000000).** Why: the wrapper test stubs `date` to a constant, so requested, started and ended are equal and the fixture lines can be compared byte for byte. Rejected: a builder function in the fixtures (a second formatter to keep in sync). Would change: P3's parser tests wanting varied epochs (they can add cases).
3. **`manual` step output kept off stdout** (fd 7 to `/dev/null`, masked copy only in `<id>.log`). Why: the plan says no secret value reaches stdout/journal and the masking runs on the capture file. Rejected: tee to stdout then mask (journal would carry it). Would change: the maintainer wanting the manual step visible in the journal (add the masked log lines to stdout).
4. **State writes use `$d/.tmp.$$` + `mv`, not `mktemp`.** Why: a `mktemp` failure inside `step` must still leave a terminal `failed reason=wrapper` state. Would change: none.
5. **Window boundary `<=`:** a timer exactly 20 min (fetch) or 10 min (build-digest) away refuses `schedule-soon`; a past `NextElapse` also refuses. Rejected: `<`. Would change: the owner wanting the exact boundary to run.
6. **Per-line cap 2000 bytes and a 256-byte headroom under 64 KiB** for the truncation line and end line; lines are cut after masking. Would change: P4's log pane needing longer lines.
7. **Plan break 3 wording ("`find -P` replaced by a glob")** realised as disabling the symlink branch, because the script runs with `set -f` (no glob possible). Recorded in §3; would change: none.
