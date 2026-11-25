# Handoff — `daily-guardian` (slice fix:daily-guardian)

Written after `/10x-tdd daily-guardian phase 5` (continued interactively after run `2026-11-24-audit-fixes-3`). All five
phases are committed; every `#### Automated` row is ticked with its sha. Open are only `[human]` and `[reviewer]` rows.
The next agent must not miss: the new `ssh ad-ops status` key `portal_errors_unknown_since_age=` starts with `portal`,
so a consumer that groups keys by the `portal` prefix must skip it (the `ad-ops.test.ts` helper `portalLines` does);
`scripts/prod-verify.sh` reads none of the new keys (5.2 grep).

## 1. State

| | |
|---|---|
| Branch | `feat/daily-guardian` |
| Commits | `9271d9c` (p1), `e069daf` (p2), `ad47dc2` (p3), `26875bc` (p4), `b10031d` (p5) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged; set `implemented` at the epilogue) |
| Phases done | 5 of 5 (Driver `tdd`, no redirect) |

## 2. Artifacts (p5)

| Path | What it is |
|---|---|
| `deploy/ops/ad-ops-root` | `cmd_status`: four stamp ages and three timer words after `pull_ok_age=`; `cmd_runs` tails daily 40 / check 48 |
| `deploy/ops/ad-ops.test.ts` | systemctl stub knows `STUB_TIMER_<daily|check|friday>`; `EXTRA_NONE` gains the seven keys; new rows (ages, timer words, order, 40/48 of 60 lines); older tail rows moved to 40 |
| `deploy/systemd/ai-digest-run.sh` | quoted `"ai-digest-run-record-$MODE"` (shellcheck SC2086, introduced in p1); `portal_ready` comment says daily |
| `deploy/README.md` | §§ 8, 15, 16, 17: daily check, timer lines, `previous=sent`, reasons line and „Powody:”, advisory set + `guardian-timer`/`stamp-failed`, check reasons `portal-landing`/`deploy-unknown`/`portal-errors-unknown`, 595 s / 11min, `predates`, status keys, runs tails |
| `AGENTS.md` | check cadence and reasons, `ssh ad-ops runs` tails, new status keys, `portal_landing=` words incl. `predates` |
| `context/changes/daily-guardian/follow-ups/review-fixes.md` | closed/met follow-ups, carried to `fix:portal-error-counting`, new OB-248 |

## 3. Verification

| Command | Result |
|---|---|
| RED | 7 rows red (missing keys, tails `[30, 14]`), for the right reason |
| Break: `check:48` → `check:14` | red: 2 tail rows; meta-check: the row feeds 60 distinct numbered lines per mode |
| Greps (5.2) | `prod-verify.sh` reads none of the new keys; no `run: timer=` / `late: previous` in deploy, src, scripts, AGENTS.md (only the guard row in `ai-digest-run.test.ts` names it) |
| Gate (sandbox disabled) | lint, format:check, typegen + tsc OK; Vitest 201 files / 3714 tests (p4 3710, +4); `pnpm build`; smoke 3100 `portal-local: ok`; `bash -n` OK; `Dockerfile`/`.dockerignore` unchanged |
| Docker | `install-ops.test.sh`: `PASS: systemd units installed and verified`, `ALL PASSED`; shellcheck v0.11.0 clean (after quoting `$MODE`) |
| Not run | engine image build + `scripts/image-smoke.sh` (row 5.7, impl-review); ci-local (rows 3.8, 5.8, at ship) |

## 4. Next command

`/10x-impl-review daily-guardian`

## 5. Open

- `[human]` rows 1.8–1.10, 2.6–2.8, 3.7, 4.6–4.8 (owner acceptance), 5.9–5.10 (post-ship reinstall and first lines).
- `[reviewer]` rows 3.8, 5.6, 5.7, 5.8.
- `change.md` status still `plan_reviewed`.

## 6. Autonomous decisions

- Kept the plan's key name `portal_errors_unknown_since_age` and narrowed the test helper instead of renaming the key.
- Quoted `$MODE` in the record container name: a Phase 1 shellcheck finding, output unchanged (433 wrapper rows green).
- `change.md` not edited in p5: its follow-up table stays the research record; the outcome lives in the follow-ups file.
