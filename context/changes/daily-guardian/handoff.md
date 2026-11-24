# Handoff — `daily-guardian` (slice fix:daily-guardian)

Written by the `/10x-tdd daily-guardian phase 4` step (continued interactively after run `2026-11-24-audit-fixes-3`).
Phase 4 is committed (`26875bc`), rows 4.1–4.5 ticked with the sha; 4.6–4.8 are `[human]`. The next agent must not miss:
`deploy_line` now returns 0 current / 1 older / 2 unknown and `mode_check` maps them through `deploy_rc` (a `local` of
`mode_check`); every check that does not `die` ends with `run: mode=check alert=yes reasons=<list>` or `alert=no` just
before `finish`, and a failing `check-sent` step adds `check-sent-exit<rc>` / `check-sent-previous-exit<rc>`, so
`alert=no` implies exit 0. The docker stub names a step by the container command (`check-sent` for both the Friday and
the `--previous` call), so a harness row sets `STUB_EXIT_check_sent`.

## 1. State

| | |
|---|---|
| Branch | `feat/daily-guardian` |
| Commits | `9271d9c` (p1), `e069daf` (p2), `ad47dc2` (p3), `26875bc` (p4) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged, orchestrator owns it) |
| Phases done | 4 of 5 (Driver `tdd`, no redirect) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `portal_errors_line` writes/removes `portal-errors-unknown-since`; `mode_check` reads it (48 h, `portal-errors-unknown`), maps `deploy_line` rc 2 → `deploy-unknown`, adds `check-sent[-previous]-exit<rc>`, prints the reasons line |
| `src/core/run-notify-failure.ts` | `CHECK_REASONS_LINE_RE`; check mail intro gains `// DESIGN-GAP` „Powody: <tokens>.” from the last matching line (also in the dropped head) |
| `deploy/engine-line-fixtures.ts` | re-exports `CHECK_REASONS_LINE_RE` for tests |
| `deploy/systemd/ai-digest-run.test.ts` | default `deploy-history` names this image; the three `deploy=unknown` rows now alarm; describe „Phase 4 (daily-guardian)” (12 rows) |
| `src/core/run-notify-failure.test.ts` | describe „check mail: the reasons line” (4 rows) |

## 3. Verification

| Command | Result |
|---|---|
| GREEN | `ai-digest-run.test.ts` + `run-notify-failure.test.ts`: 474 passed (sandbox off: the tsx entry row needs its IPC pipe) |
| Break (a) `deploy=unknown` returns 0 | red: 3 deploy-history rows + the malformed-line parser row (4) |
| Break (b) `alert=no` branch dropped | red: „no reason: alert=no and exit 0” (1) |
| Break (c) `CHECK_REASONS_LINE_RE` without `$` | red: „the line pattern accepts … nothing looser” (1) |
| Gate (sandbox disabled) | lint OK; format:check OK; typegen + tsc OK; Vitest 201 files / 3710 tests (p3 3694, +16); `pnpm build` OK; smoke 3100 `portal-local: ok`; `bash -n` OK; `Dockerfile` unchanged; E2E skipped (`Full e2e in phase gate: no`) |
| Not run | Docker (`install-ops.test.sh`, shellcheck): Phase 5 |

## 4. Next command

`/10x-tdd daily-guardian phase 5`

## 5. Open

- `[human]` rows 1.8–1.10, 2.6–2.8, 3.7, 4.6–4.8; `[reviewer]` 3.8.
- `change.md` status still `plan_reviewed`.

## 6. Autonomous decisions

- The p4 harness row for weekday 2 used `STUB_EXIT_check_sent_previous`, which the stub never reads; corrected to
  `STUB_EXIT_check_sent` (test bug, not a behaviour change).
- Manual gate: only `[human]` owner-acceptance rows, left open for the Step 6 Q&A as in p1–p3.
