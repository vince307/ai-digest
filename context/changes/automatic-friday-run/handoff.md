# Handoff — `automatic-friday-run` (slice S-07)

Written by the `/10x-implement automatic-friday-run phase 5` step of autonomous run `2026-11-11-s07`: Phase 5 (runbook § 15,
AGENTS.md, profile note, follow-ups bookkeeping, seam sweep) is implemented and committed; all five phases are done and
`change.md` is `implemented`. Next is the implementation review. Keep plan-review fixes F1, F2, F6, F7; no timer calls
`send <week>` or `--force`; the run never installs, enables or starts units.

## 1. State

| | |
|---|---|
| Branch | `feat/automatic-friday-run`, cut from `main` at `ab831c5` |
| Commits | phase 1 `5585761`, phase 2 `3d9a353`, phase 3 `f0da74d`, phase 4 `72e29e1`, phase 5 `b435118` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`; open: `[reviewer]` 4.7-4.9, 5.9; `[human]` 5.10-5.15 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/README.md` § 15 „Harmonogram (S-07)” | timers table, exit/alert rules, missed-Friday rule, FR-012 limit, exact install, test alert, first-run observation, disable; §1, §3 note, §8 (`runs`), §10 updated |
| `AGENTS.md` | Project Structure line for `deploy/` (`ad-ops runs`, `deploy/systemd/`, whole-`deploy/` copy); `install-ops.test.sh` line notes unit verification; `notify-failure` and `check-sent` commands were already present |
| `context/foundation/autonomous-run.md` § 2 | one-line `ops-check` note (systemd-analyze verify, shellcheck of the wrapper); `.env` unchanged |
| `context/archive/*/follow-ups/review-fixes.md` (9 files) | 17 `Closed by automatic-friday-run, …` lines |
| `context/changes/automatic-friday-run/follow-ups/review-fixes.md` | 10 deferred items, each with `Trigger:` |

## 3. Verification

| Command | Result |
|---|---|
| Seam sweep `rg` on unit names | only the seven unit names (+ the test-only `alert@x`); wrapper, units, `run-notify-failure.ts`, README agree; step timeouts (daily 900+3600+3600 plus 1800 lock wait, Friday 600 plus 4800 lock wait, check 120) sit under `TimeoutStartSec` 3h / 2h / 10min |
| `rg "never sent automatically\|unsent older week"` | matches only the accurate phrase "certainly unsent older week" in `AGENTS.md` and in tests; the stale text `send: unsent older week` / `never sent automatically` is gone (see §6 P2) |
| Follow-ups | 17 Closed lines; new file 10 `Trigger:` lines |
| Runbook / profile greps | heading `## 15. Harmonogram` and the `enable --now ai-digest-daily.timer` line present; profile note present; `.env` diff empty |
| `validate-rule-files.sh` | PASS (15 files, 0 missing) |
| Deliberate break (docs) | `send: unsent older week=<label>` added to `AGENTS.md`: the narrowed `rg "send: unsent older"` printed it; restored. Meta-check: it proves the sweep command, not the prose |
| Scope | diff vs main limited to `src/core/**`, `deploy/**`, `scripts/image-smoke.sh`, `AGENTS.md`, profile, roadmap, archived follow-ups, change dir, plus `package.json` (two scripts `notify-failure`, `check-sent` added in earlier phases; outside the plan's list, in line with the new commands) |
| `pnpm lint` / typegen + `tsc` / `pnpm build` | clean / clean / OK |
| `vitest run --passWithNoTests` (sandbox off) | 45 files, 955 tests: same as the end of phase 4 (docs-only phase); baseline 41 files, +4 files this slice |
| E2E | skipped (`Full e2e in phase gate: no`, E2E=off) |

## 4. Next command

`/10x-impl-review automatic-friday-run`

## 5. Open

- `[reviewer]` rows 4.7-4.9 and 5.9 (CI at ship: ops-check log, image log, gate log `Test Files 45 passed`).
- `[human]` rows 5.10-5.15: server install per § 15 (`systemctl --version`, enable three timers, `list-timers`), test alert mail, first real daily run (answers video-verdict-summary 5.9, observability-fixes 6.13, failed-item-retries #2), first Friday, acceptance of the same-VPS check vs FR-012, confirmation of schedule times / missed-Friday policy / 7-day stuck-video bound.
- The installer's `daemon-reload` path (systemd as PID 1) is not exercised in tests; the `[human]` install row covers it.
- Carried follow-ups: `follow-ups/review-fixes.md` of this change (10 items with triggers).

## 6. Autonomous decisions

- **P1 — Skill prompts decided in place**: exec mode in this context, commit message as proposed (Polish), no dirty unrelated paths, epilogue: status `implemented` and handoff in a follow-up commit. Would change it: a human in the loop.
- **P2 — Sweep regex narrowed**: the plan's `unsent older week` also matches the correct current wording ("certainly unsent older week") and negative test assertions, so the check uses `send: unsent older` and `never sent automatically`. Would change it: a reviewer wanting that phrase gone from AGENTS.md.
- **P3 — Runbook install uses `rsync` of the whole `deploy/` then `bash …/install-ops.sh` as root on the server**, the same copy path as § 3 (the plan's `sudo bash` form assumed a logged-in non-root user; § 3 already uses root over ssh). Hosts stay placeholders.
- **P4 — Closed lines** are inserted after the paragraph of each item; item texts were not edited. Evidence claims: `waitingSince`/`STUCK_AFTER_MS` (7 days), `sources.ts` `schema` (`youtube` `.min(1)`), the wrapper's `run: … app_tag=` lines, `read_proxy_file` copy.
- **P5 — `package.json` outside the plan's scope list** is accepted: earlier phases added the two scripts for the new commands.
