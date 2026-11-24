# Handoff — `daily-guardian` (slice fix:daily-guardian)

Written by the `/10x-tdd daily-guardian phase 1` step of run `2026-11-24-audit-fixes-3`. Phase 1 is committed (`9271d9c`),
rows 1.1–1.7 ticked; 1.8–1.10 are `[human]`. The next agent must not miss: `unit_enabled` sets the globals `UNIT_EN` and
`SYSTEMCTL_UNKNOWN` and is never called inside `$( … )`; in `mode_check` the `systemctl-unknown` token is now added after
`portal_line`; the accepted `systemctl-unknown` mail sentence is unchanged.

## 1. State

| | |
|---|---|
| Branch | `feat/daily-guardian` |
| Commits | `9271d9c feat(daily-guardian): … (p1)` on top of `a4ce53c` (plan review); the handoff follows in a `docs(daily-guardian): handoff p1` commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged; the tdd skill's `implementing` flip was not applied, docs-only metadata, left for the orchestrator) |
| Phases done | 1 of 5 (Driver `tdd`, no redirect) |
| `## Progress` rows remaining | 37 (`grep -c '^- \[ \]' plan.md`) incl. 3 `[human]` of phase 1 |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `unit_enabled`, `place_stamp`, `stamp_failed`, new `write_stamp`; `timer_line` prints `run: mode=$MODE timer=…`; readers `portal_line`, `portal_errors_line`, `manual_path_line`, daily/check backup reads use the helper; `record_run` container `ai-digest-run-record-$MODE`, symlink-safe `last-record-failed`; `stamp-failed` in `only_advisory_reasons` |
| `deploy/systemd/ai-digest-run.test.ts` | describe „Phase 1 (daily-guardian)…” (10 rows) + one row in „ai-digest-run backup”; stub: `STUB_PORTAL_ENABLED` and `STUB_ENABLED` now honour set-but-empty, new `STUB_DAILY_ENABLED`; timer assertions `run: mode=check timer=`; `REC_NAME` per mode |
| `src/core/run-notify-failure.ts` / `.test.ts` | `stamp-failed` in `ADVISORY_REASONS` + DESIGN-GAP sentence; two rows (stamp-failed mail, systemctl-unknown sentence byte for byte) |
| `context/changes/daily-guardian/plan.md` | rows 1.1–1.7 ticked with `— 9271d9c` |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, assertions) | `expected 'run: mode=check app_tag=0123456789abc…' to contain 'run: mode=check portal=unknown\n'`; `expected 'run: mode=daily alert=no' to be 'run: mode=daily alert=yes reasons=systemctl-unknown'`; `expected [ Array(6) ] to include 'stamp-failed'`; `expected 'DOCKER image inspect …' to contain 'TIMEOUT 2 docker rm -f ai-digest-run-…'`; 11 new rows red, 2 green |
| GREEN | `vitest run deploy src/core/run-notify-failure.test.ts`: 12 files / 913 tests passed |
| Break (a) `UNIT_EN=""` instead of `unknown` | red: the two check rows (portal unit, daily timer) |
| Break (b) `stamp=failed` echo removed | red: the directory-at-`settings-configured` row |
| Break (c) symlink `rm -f` removed | red: all four symlink rows (settings-configured, last-daily-ok, last-backup-ok, last-record-failed). Meta-check: rows read the linked directory's contents, so a write through the link fails them (BSD `mv -f` onto a link to a directory moves the file into it) |
| Import guard | `from …deploy/…` in `src` prints `engine-line-fixtures`, `manual-fixtures`; `git diff --stat main -- Dockerfile .dockerignore` empty; `grep -c 'run: timer=' ai-digest-run.sh` = 0 |
| Gate (sandbox disabled) | lint + format:check OK; typegen + tsc OK; Vitest 201 files / 3673 tests (baseline 201 / 3660 + 13 tests); `pnpm build` OK; `scripts/portal-local.sh smoke 3100` OK; E2E skipped (`Full e2e in phase gate: no`) |
| Not run | Docker (`install-ops.test.sh`, shellcheck): Phase 5 rows |

## 4. Next command

`/10x-tdd daily-guardian phase 2`

## 5. Open

- `[human]` rows 1.8 (class of `stamp-failed`), 1.9 (its sentence), 1.10 (widen `systemctl-unknown`), plus the later-phase rows listed in the plan.
- README still says `run: timer=` in §§ 15/17 (lines for the check); Phase 5 rewrites the runbook and greps for leftovers.
- `change.md` status still `plan_reviewed`.
- Reason order changed: daily adds `systemctl-unknown` after `portal-errors` (just before the alert line); check adds it after `portal`. No existing test depended on it.
- A Friday `stamp-failed` has no `FRIDAY_SENTENCE` (accepted risk, plan Open Risks).

## 6. Autonomous decisions

- TDD gate: implementation absent (`grep unit_enabled` empty), phase testable; no mixed-phase question arose, Driver stays `tdd`.
- Manual gate, commit message, next-phase prompt: decided in place (planned set only, plan's commit title style in Polish, stop after phase 1).
- `change.md` left at `plan_reviewed` (no `implementing` flip): not a gate input, orchestrator owns state. Would change: the orchestrator wanting the flip.
- The backup-symlink row lives inside the „ai-digest-run backup” describe because `stageSnapshot` is local to it.
- `record_run` last-record-failed write: mktemp + `place_stamp`, still best effort and reasonless, as the plan says.
