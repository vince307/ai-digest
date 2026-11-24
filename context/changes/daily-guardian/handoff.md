# Handoff — `daily-guardian` (slice fix:daily-guardian)

Written by the `/10x-tdd daily-guardian phase 2` step of run `2026-11-24-audit-fixes-3`. Phase 2 is committed (`e069daf`),
rows 2.1–2.5 ticked; 2.6–2.8 are `[human]`. The next agent must not miss: in `mode_daily` the two `timer_line` calls sit
after the backup reads and before `portal_errors_line`; `guardian-timer` is added once and an `unknown` answer is never a
`guardian-timer` (`timer_line` returns 0 on `unknown`); the harness stub gained `STUB_CHECK_ENABLED` and `STUB_FRIDAY_ACTIVE`.

## 1. State

| | |
|---|---|
| Branch | `feat/daily-guardian` |
| Commits | `9271d9c` (p1), `e069daf feat(daily-guardian): … (p2)`; this handoff follows in `docs(daily-guardian): handoff p2` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged, orchestrator owns it) |
| Phases done | 2 of 5 (Driver `tdd`, no redirect) |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`) incl. 6 `[human]` of phases 1–2 |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-check.timer` | `OnCalendar=*-*-* 09:15 Europe/Warsaw` |
| `deploy/systemd/ai-digest-run.sh` | `mode_daily` timer reads + `guardian-timer`; `only_advisory_reasons` +`guardian-timer`; `mode_check` weekday rc 0 prints `run: mode=check previous=sent`; header comments |
| `deploy/systemd/ai-digest-run.test.ts` | describe „Phase 2 (daily-guardian)…” (4 rows), weekday row renamed to `previous=sent`, stub vars |
| `deploy/systemd/units.test.ts` | check timer pin daily |
| `src/core/run-notify-failure.ts` / `.test.ts` | `guardian-timer` in `ADVISORY_REASONS` + DESIGN-GAP sentence; one mail row |
| `src/core/chat/guards.ts` | `QUIET_WINDOWS` comment only |
| `context/changes/daily-guardian/plan.md` | rows 2.1–2.5 ticked `— e069daf` |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, assertions) | `expected 'run: mode=check app_tag=0123456789abc…' to contain 'run: mode=check previous=sent\n'`; `expected [ 'Fri *-*-* 09:15 Europe/Warsaw' ] to deeply equal [ '*-*-* 09:15 Europe/Warsaw' ]`; `expected [ Array(7) ] to include 'guardian-timer'`; `expected 'run: mode=daily alert=no' to be 'run: mode=daily alert=yes reasons=gua…'`; 7 red |
| GREEN | `vitest run deploy/systemd src/core/run-notify-failure.test.ts`: 3 files / 469 tests passed |
| Break (a) `guardian-timer` dropped from `only_advisory_reasons` | red (5): both script-set parity rows in the harness, the notify parity row, and the two guardian rows (they assert `last-daily-ok` content / exit 2). Meta-check: the stamp rows read the stamp file, so the stamp rule is proven, not only the reasons line |
| Break (b) `late:` text restored | red: the weekday `previous=sent` row |
| Import guard | `engine-line-fixtures`, `manual-fixtures` only; `git diff --stat main -- Dockerfile .dockerignore` empty |
| Gate (sandbox disabled) | lint + format:check OK; typegen + tsc OK; Vitest 201 files / 3678 tests (baseline 201 / 3660, +18 incl. p1's 13); `pnpm build` OK; smoke 3100 OK; `bash -n` OK; E2E skipped (`Full e2e in phase gate: no`) |
| Not run | Docker (`install-ops.test.sh`, shellcheck): Phase 5 rows |

## 4. Next command

`/10x-tdd daily-guardian phase 3`

## 5. Open

- `[human]` rows 1.8–1.10, 2.6 (route R1), 2.7 (class of `guardian-timer`), 2.8 (its sentence), plus later-phase rows.
- Header comment of `mode_check` budget (580 s) and README `run: timer=`/Friday-only text are Phase 3/5 work.
- Existing manual-window rows stayed green with no code change (verified by the full suite).
- `change.md` status still `plan_reviewed`.

## 6. Autonomous decisions

- TDD gate: `guardian-timer`, `previous=sent` and the daily pin absent; Driver stays `tdd`, no mixed-phase question.
- Manual gate, commit message, next-phase prompt: decided in place (planned set only, stop after phase 2).
- Timer stubs: added `STUB_CHECK_ENABLED` and `STUB_FRIDAY_ACTIVE` (default to the shared vars) to distinguish the units in daily.
- Break (b) executed once by mistake with a failed restore copy; the file was restored from the backup and the green suite re-verified (full run after, 3678 pass).
