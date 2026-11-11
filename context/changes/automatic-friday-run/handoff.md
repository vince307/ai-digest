# Handoff — `automatic-friday-run` (slice S-07)

Written by the `/10x-tdd automatic-friday-run phase 1` step of autonomous run `2026-11-11-s07`: Phase 1 (stuck-video
age bound, send lines) is implemented test-first and committed. Carry on with Phase 2; keep the plan-review fixes
F1 (alert image fallback), F2 (Friday `flock -w 4800`), F6 (`secrets.env` only on `fetch`/`summarise`/`send`/
`notify-failure`), and never let a timer call `send <week>` or `--force`, or install/enable/start units.

## 1. State

| | |
|---|---|
| Branch | `feat/automatic-friday-run`, cut from `main` at `ab831c5` |
| Commits | phase 1 `5585761`, phase 2 (see `git log`) on top of identity, research, plan, plan review |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (status stamps left to the orchestrator) |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`; Phase 1 rows 1.1–1.5 and Phase 2 rows 2.1–2.5 ticked; 1.6 and 2.6 are `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-notify-failure.ts` | `runNotifyFailure(deps, args)`: `--unit`/`--status`, mail config, value masker (six mail variables via `redactor` + `YOUTUBE_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_API_KEY`), last 500 lines, intro line per unit (daily, friday, check) |
| `src/core/run-check-sent.ts` | `runCheckSent(deps, args)`: current Warsaw ISO week from the `digests` row; four states |
| `src/core/cli.ts`, `package.json` | both commands lazy-imported and allowlisted; scripts `notify-failure`, `check-sent` added (not named in the plan, needed for the `pnpm run` entries in AGENTS.md) |
| `AGENTS.md` | structure line and two command entries |
| Tests | `run-notify-failure.test.ts` (8 cases + tsx entry point), `run-check-sent.test.ts` (7 cases + tsx entry point); in-process `smtp-server` only |
| Friday unit name | the engine knows `ai-digest-friday.service` for its intro line; Phase 4 units must use exactly that name (any other `ai-digest-<x>.service` gets a generic intro) |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs returning 99) | 17 failed, first assertion `AssertionError: expected [] to deeply equal [ 'check: week=2026-W46 not built' ]`; notify: `expected 99 to be +0` |
| GREEN | 17 passed (tsx cases need the sandbox disabled: tsx pipe EPERM inside it) |
| Break yt-unredacted (masker loop removed) | `no secret value reaches the message or any output line` red; restored |
| Break uncertain-as-sent | `a started but unconfirmed send is uncertain, never sent` red; restored |
| Break week in UTC (crude UTC week number, since `isoWeek` itself is the Warsaw logic) | `uses the Warsaw week…` red; restored. Meta-check: proves the Monday-in-Warsaw case is asserted, not that `isoWeek` is tz-correct (that is `week.test.ts`) |
| Break any unit accepted | `a bad unit or a missing flag exits 2 and sends nothing` red; restored |
| `pnpm lint` | clean |
| typegen + `tsc --noEmit` | clean |
| `vitest run --passWithNoTests` (sandbox off) | 43 files passed (41 baseline + 2), 912 tests (895 after phase 1, +17) |
| `pnpm build` | OK |
| E2E | skipped (`Full e2e in phase gate: no`, E2E=off) |
| row 2.2 check-sent on an empty temporary root | covered by the tsx entry-point case: `check: week=<label> not built`, exit 1 |

## 4. Next command

`/10x-tdd automatic-friday-run phase 3`

## 5. Open

- `[reviewer]` row 2.6: no real SMTP host in tests (local `smtp-server`, fake credentials), `send`/`build-digest` untouched, no real secret values.
- Phase 3 wrapper must pipe the journal to `notify-failure` on stdin and pass `--unit ai-digest-daily|friday|check.service`; `check-sent` exit 1 covers not built, not sent and uncertain.
- All `[human]` rows (5.10–5.15) and carried risks as in `plan.md` `## Known risks`.

## 6. Autonomous decisions

- **P1 — Skill prompts decided in place** (manual gate, commit message, next phase: stop). Would change it: a human in the loop.
- **P2 — Phase stays `Driver: tdd`**; neither module existed, no redirect. Inline part: `cli.ts` allowlist, `package.json` scripts and `AGENTS.md`.
- **P3 — Message texts chosen here** (the plan fixed only the daily intro and two subjects): friday intro „Piątkowy run (build-digest → send) zakończył się błędem.”, check intro „Kontrola wysyłki: digest bieżącego tygodnia nie został wysłany.”, cut notice „(pominięto N wcześniejszych linii dziennika)”. Would change it: owner copy preferences.
- **P4 — Config before stdin**: a missing mail variable exits 2 without reading stdin. Failure line `notify-failure: failed unit=<unit> | <redacted error>`.
- **P5 — `package.json` scripts added** beyond the plan's file list; phase 5.7 scope check should expect them.
