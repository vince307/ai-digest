# Handoff — `two-weekly-editions` (slice S-06)

The `/10x-implement two-weekly-editions phase 3` step of run 2026-11-28-m3 wrote this. Phase 3 (ops) is built and committed (`dbbfaf7`): the Tuesday units, the wrapper mode, the check and guardian gates, the engine mode lists, `ad-ops-root`, the reinstall and deploy guards. The hard rule held: with `ai-digest-tuesday.timer` not enabled every existing mode prints and alarms exactly as before; the installer enables nothing.

## 1. State

| | |
|---|---|
| Branch | `feat/two-weekly-editions`, cut from `main` at `3d0a8d8` |
| Commits | `7faf7bd` phase 1, `1a6b910` phase 2, `dbbfaf7` phase 3, plus the docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged; the orchestrator moves it) |
| `## Progress` rows remaining | 17 (`grep -c '^- \[ \]' plan.md`): 3.1–3.9 ticked; open are the manual rows and Phase 4 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-tuesday.service`, `.timer` | new: the Friday pair's twin (`ai-digest-run tuesday`, `Tue 06:00` + `07:30` Warsaw, `Persistent=true`); installed, never enabled |
| `deploy/systemd/ai-digest-check.service` | `After=` gains the Tuesday service |
| `deploy/systemd/ai-digest-run.sh` | mode `tuesday` (`mode_friday` with `$MODE`, `--tuesday` on both steps, gate Tue–Thu), `record_run` maps `tuesday` to `--mode friday`, `tuesday_enabled` (quiet reader), check Tue–Thu `check-sent --tuesday` only when enabled (step `check-sent-tuesday`, reasons `tuesday-timer`, `check-sent-tuesday-exit<rc>`), `check_previous`, guardian line only when enabled, alert/manual lists |
| `deploy/ops/install-ops.sh`, `install-ops.test.sh`, `deploy/systemd/units.test.ts` | fourteen units in all three lists, the Tuesday calendars, the Tuesday `runs` line |
| `deploy/ops/ad-ops-root`, `ad-ops.test.ts` | `tuesday_timer=`, the Tuesday timer line and `tuesday:12` tail in `runs` |
| `scripts/prod-reinstall-local.sh`, `.test.ts` | six services and timers, per-timer `is-enabled` loop (`TIMER_CMD`, `not-found` for a missing unit), only `ai-digest-tuesday.timer` `not-found -> disabled` accepted, Tuesday 05:00–09:15 window |
| `scripts/prod-deploy-local.sh`, `.test.ts` | Tuesday window `20[5-9]`, five services, test seam `PROD_DEPLOY_LOCAL_NOW` |
| `src/core/db/runs.ts` | `slotOf`, `latestDigestSlots`, `friday` prune keeps twice (`RunMode`, `MODES`, `runs.db` unchanged) |
| `src/core/status/runs.ts` | `RunStatus.ok` gains `slots` (Friday's 8-day staleness each) for the Phase 4 runs card |
| `src/core/status/run-active.ts`, `src/core/chat/guards.ts` | `STALE_AGE_MS.tuesday`; `QUIET_WINDOWS` `days: [2, 5]` |
| `src/core/run-notify-failure.ts` | Tuesday intro, `FRIDAY_REASONS_LINE_RE` over `friday|tuesday`, „wydanie” wording in the check intro and two Friday sentences, guardian sentence names the Tuesday timer |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/two-weekly-editions` |
| `deploy/systemd/units.test.ts`, `ai-digest-run.test.ts` | 505 wrapper tests (baseline 483 rows in that file, +22 new: tuesday run, gate, alerts, record mode, check enabled/disabled/Monday/Fri–Sun/empty answer, guardian, manual lists); the existing rows stayed unchanged apart from the stub |
| `deploy/ops/ad-ops.test.ts`, `scripts/prod-reinstall-local.test.ts`, `scripts/prod-deploy-local.test.ts` | green |
| Engine rows | `runs.test`, `status/runs.test`, `run-active.test`, `guards.test`, `run-notify-failure.test`, `run-record-run.test`: green |
| `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` | `ALL PASSED`, with `PASS: systemd units installed and verified` and `PASS: timers not enabled by the installer` |
| shellcheck (AGENTS.md command) | clean |
| Deliberate break 1: `tuesday_enabled` always true | red: the daily and check rows that run with the timer off (timer lines, step lists, Monday–Thursday `--previous`); restored. Meta-check: proves the hard rule (Tuesday off changes nothing), not only the new rows |
| Deliberate break 2: `record_run` passes `--mode tuesday` | red: the `friday`-mode record row only; restored |
| Deliberate break 3: `timer_words` asks all timers in one call | red: the `MISSING` form first install, `MISSING to enabled`, the other-timer allowance and the per-timer argv row; restored. Meta-check: the `not-found` form stays green, since a single call returns six lines for it, so the `MISSING` stub form is what proves the loop |
| Deliberate break 4: the installer runs `systemctl enable ai-digest-tuesday.timer` | red: `install-ops.sh never enables or starts anything` in `units.test.ts`; restored |
| `pnpm lint && pnpm format:check` | clean |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | clean |
| `node_modules/.bin/vitest run --passWithNoTests` (last run, after the final edit) | 232 files / 4408 tests (baseline after p2: 232 / 4345, +63 tests, +0 files) |
| `pnpm build` / `scripts/portal-local.sh smoke 3100` | OK / `portal-local: ok` |
| E2E | not run: `Full e2e in phase gate: no`; the first full E2E is Phase 4 |

ADAPT notes:
- The wrapper test stub gained a `tuesday` branch (`STUB_TUESDAY_ENABLED` default `disabled`, `STUB_TUESDAY_ACTIVE`, `STUB_TUESDAY_SHOW_ACTIVE`) because its `*` fallback answered `enabled` for any unit, which would have turned the Tuesday timer on in every existing row; real systemd says `disabled` after an install.
- `prod-reinstall-local.test.ts`: the ssh stub runs the remote timer loop against a fake `systemctl` (`MISSING` and `not-found` forms); the old row „16 min before check 20859 goes on” became Wednesday 08:59 (the plan's Tuesday window makes `20859` refuse).
- `RunStatus` `ok` gained `slots`; the one existing `toEqual({ state: "ok", runs: {} })` row now also expects `slots: {}`.

## 4. Next command

`/10x-implement two-weekly-editions phase 4`

## 5. Open

- Manual-only Progress rows (human checklist), unchanged: `[reviewer]` 1.6, 3.10, 4.9, 4.10; `[visual]` 4.8; `[human]` 4.11–4.15.
- Phase 4 reads: `readRunStatus(...).slots.tuesday|friday` for the runs card („Wtorkowy” only when `slots.tuesday` exists); `STALE_AGE_MS`/`SCHEDULED_WORDS` for `tuesday`; the runbook and AGENTS.md must name `tuesday_timer=`, `ai-digest-tuesday.*`, `PROD_DEPLOY_LOCAL_NOW`, mode `tuesday`, reasons `tuesday-timer` and `check-sent-tuesday-exit<rc>`, and the enable-on-Friday–Monday rule (F5).
- Risk (F1 residue): with the Tuesday timer on, a manual dashboard `build-digest` on Monday or early Tuesday puts items into Friday's edition.
- Risk (F4): `QUIET_WINDOWS` `days: [2, 5]` pauses chat on Tuesday mornings even with the timer off. Accepted.
- Risk: the check on Tuesday–Thursday asks `--tuesday` the moment the timer reads `enabled`; enabling on Wednesday after the slot alarms that day (F5; runbook says enable Friday to Monday).
- Risk: `ad-ops-root status` prints a new line `tuesday_timer=`; `prod-verify.sh` ignores unknown keys, so a server on the new image with the old `ad-ops-root` just lacks it until the reinstall.
- QUESTION: Accept that after a rollback following a sent Tuesday edition the previous image skips that Friday's mail and the items wait a week, with no alarm? — `src/core/run-send.ts` `sendOne` (week-row mirror) — blocks: none
- QUESTION: Accept the edition label `YYYY-Www-d`, the subject `AI Digest W49 · wtorek — <n> warto obejrzeć` and the Tuesday slot 06:00 + 07:30 instead of FR-020's literal „05:00”? — `src/core/digest/edition.ts` `editionFor`, `src/core/mail/compose.ts` `composeDigestMail`, `deploy/systemd/ai-digest-tuesday.timer` — blocks: none

## 6. Autonomous decisions

1. **Phase 2 prompts decided in place:** commit only the planned set, stop after the phase, no clipboard hand-off; the phase keeps `Driver: tdd` (no implementation existed). The „TDD gate” had no mixed question to answer.
2. **`editionSendState` extended** with `startedByTheWeek` (symmetric to rule 3): a send the previous image started on the week after the edition was built is `uncertain`. Without it the unchanged „sent-week rule” build tests (week row marked started only) would have rebuilt a closed week. The mirror rule is symmetric as well: the week's `send_started_at` is set when null or equal to the edition's previous own `send_started_at`, and restored on a certain failure only if this send changed it. Rejected: leave rule 3 only, because a started-but-unconfirmed old send would then be re-mailed after a roll forward. Would change: the owner wanting the narrower plan text (started only when null).
3. **A missing edition covered by a previous-image send** (`missingEditionState` is `sent`) prints `already sent` in `send` (exit 0) and `check-sent`, so the Friday run does not alarm after a roll forward.
4. **Current send target:** a Friday run with no edition rows for the week and a legacy week row (or `editions.db` absent) sends the legacy week with today's lines; `--tuesday` always names an edition.
5. **The rollback test uses a fake `MailTransport` object** (no network, no SMTP host) for brevity instead of the in-process `smtp-server`; the edition `run-send.test.ts` rows use the in-process server. Would change: a reviewer wanting the server there too.
6. **`file=` on the build line stays the week file** (every other token in place, as the plan says); the Friday-only edition file has identical content.
7. **Follow-ups closed here** (`verdict-skim-narrowing` #1, `digest-email-delivery` #1): `summaryFailed` stays true for a `no_transcript` claim at the failure limit even after a by-id summary; this reads the plan's „keeps `summaryFailed: true`” as that case.
8. **Phase 3 prompts decided in place:** commit only the planned set, stop after the phase; driver stays `impl`.
9. **The Tuesday state is read by a quiet reader** (`tuesday_enabled`, exact word `enabled`, never sets `UNIT_EN` or `SYSTEMCTL_UNKNOWN`) instead of `unit_enabled`: an empty answer on a server where the unit is absent must not raise `systemctl-unknown` while the timer is off (hard rule). Rejected: `unit_enabled` (would alarm on an older install). Would change: the owner wanting an unknown Tuesday answer to alarm.
10. **Copy changes beyond the Tuesday intro** (named by the plan: „wydanie” in the check intro and `FRIDAY_SENTENCE`): check intro `Kontrola: wydanie digestu nie wyszło,…`, `recipients-rejected` „adres wysłanego wydania”, `recipients-ignored` `send <wydanie>`, and the owner-accepted `guardian-timer` sentence now says „piątkowego lub wtorkowego runu”. `[human-review]` (row 4.13 covers the copy). Would change: the owner keeping the old text (revert in `run-notify-failure.ts` and its test).
11. **Reinstall timer loop** runs on the server in one ssh call (`TIMER_CMD`, each timer asked alone, empty answer becomes `not-found`) rather than six ssh calls. Would change: a server shell that cannot run the loop (none known).
12. **`prod-deploy-local.sh` got the test seam `PROD_DEPLOY_LOCAL_NOW`** (like the reinstall script's) so the Tuesday window is tested without the real clock; the old tests keep their real-clock skip, widened to `Friday|Tuesday`.
13. **`slotOf` classifies Monday as `friday`** (only Tuesday to Thursday is the Tuesday slot): the wrappers' gates never record a Monday run, so the case is a fallback.
