# Handoff — `automatic-friday-run` (slice S-07)

Written by the `/10x-tdd automatic-friday-run phase 3` step of autonomous run `2026-11-11-s07`: Phase 3 (root wrapper
`ai-digest-run`) is implemented test-first and committed. Carry on with Phase 4 (units, installer, `ad-ops runs`, image
smoke; `Driver: impl`); keep plan-review fixes F1, F2, F6, F7, and never let a timer call `send <week>` or `--force`,
or install/enable/start units.

## 1. State

| | |
|---|---|
| Branch | `feat/automatic-friday-run`, cut from `main` at `ab831c5` |
| Commits | phase 1 `5585761`, phase 2 `3d9a353`, phase 3 `f0da74d` on top of identity, research, plan, plan review |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (status stamps left to the orchestrator) |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`; rows 3.1–3.5 ticked; 3.6 is `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | the wrapper (mode 755; install to `/usr/local/sbin/ai-digest-run`): `daily`, `friday`, `check`, `alert <unit>`; `read_tag`/`read_proxy_file` copied byte for byte from `deploy/ops/ad-ops-root` |
| `deploy/systemd/ai-digest-run.test.ts` | 24 cases, bash + stub `docker`/`flock`/`timeout`/`date`/`journalctl`/`systemctl`, temp dir as server root |
| Units must call | `/usr/local/sbin/ai-digest-run daily|friday|check` and `ai-digest-run alert %i` (`%i` = full service name, e.g. `ai-digest-daily.service`; the wrapper accepts exactly those three) |
| Locks | daily `flock -w 1800`, friday `flock -w 4800` on `<app>/.run.lock`; `check`/`alert` none. Service `TimeoutStartSec`: daily 3 h, friday 2 h, check 10 min, alert 10 min |
| Exit codes | 0/1/2 worst step; 3 could not run (tag, image, secrets.env, lock busy, invalid proxy for transcripts); weekday gate (Mon–Thu) exits 1 with `missed` |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub script `exit 99`) | 23 failed; first assertion `AssertionError: expected 99 to be +0 // Object.is equality` (daily case) |
| GREEN | 24 passed (sandbox disabled) |
| Break A summarise gets the proxy env-file | `passes the proxy env-file only to transcripts…` red; restored. Meta-check: it reads the docker stub's argv per container |
| Break B chain stops after first non-zero step | `every step runs whatever an earlier step exited…` and identity case red; restored |
| Break C send after build exit 2 | `build exit 1 still sends; build exit 2 skips send…` red; restored |
| Break D no weekday gate | friday and check Monday cases red; restored |
| Break E one character changed in `read_proxy_file` | drift case red; restored |
| shellcheck v0.11.0 on the wrapper | exit 0 |
| `pnpm lint` | clean |
| typegen + `tsc --noEmit` | clean |
| `vitest run --passWithNoTests` (sandbox off) | 44 files passed (43 + 1), 936 tests (912 + 24) |
| `pnpm build` | OK |
| E2E | skipped (`Full e2e in phase gate: no`, E2E=off) |

## 4. Next command

`/10x-implement automatic-friday-run phase 4`

## 5. Open

- `[reviewer]` row 3.6: no proxy or `secrets.env` value printed or in an argument; nothing sourced; no `--force`/week label in docker argv (tests assert these on stub argv).
- Phase 4: `install-ops.sh` must install `deploy/systemd/ai-digest-run.sh` to `/usr/local/sbin/ai-digest-run` and the units; the installer test needs `systemd-analyze verify`. The `check` mode needs the `check-sent` image path only (no secrets.env).
- All `[human]` rows (5.10–5.15) and carried risks as in `plan.md` `## Known risks`.

## 6. Autonomous decisions

- **P1 — Skill prompts decided in place** (manual gate, commit message, next phase: stop; unrelated dirty paths: none). Would change it: a human in the loop.
- **P2 — Phase stays `Driver: tdd`**; the wrapper did not exist, no redirect, no inline scaffolding beyond the script itself.
- **P3 — Order of refusals**: weekday gate first (friday/check), then tag + image, secrets.env (daily, friday, alert only), lock. `check` needs no secrets.env. Would change it: owner wants check to refuse without secrets.
- **P4 — Alert details**: `MONITOR_EXIT_STATUS` must match `[A-Za-z0-9_.-]{1,32}` else `unknown`; `MONITOR_INVOCATION_ID` must be 32 hex else the fallback journal path; a step exit above 2 (e.g. timeout 124/137, docker 125) counts as 2 in the aggregate while its real code is printed on the `step=` line; proxy `invalid` sets the final exit to 3 even when other steps ended 0–2.
- **P5 — Stdout of the engine containers** passes through to the journal unchanged; `timeout`/`flock` are stubbed in tests (macOS has neither).
