# Handoff — `automatic-friday-run` (slice S-07)

Written by the `/10x-implement automatic-friday-run phase 4` step of autonomous run `2026-11-11-s07`: Phase 4 (units,
installer, `ad-ops runs`, image smoke) is implemented and committed. Carry on with Phase 5 (runbook § 15, AGENTS.md,
profile note, follow-ups bookkeeping, seam sweep, `[human]` rows; `Driver: impl`). Keep plan-review fixes F1, F2, F6, F7;
no timer calls `send <week>` or `--force`; the run never installs, enables or starts units.

## 1. State

| | |
|---|---|
| Branch | `feat/automatic-friday-run`, cut from `main` at `ab831c5` |
| Commits | phase 1 `5585761`, phase 2 `3d9a353`, phase 3 `f0da74d`, phase 4 `72e29e1` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (status stamps left to the orchestrator) |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`; rows 4.1–4.6 ticked; 4.7–4.9 are `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-{daily,friday,check}.service` | oneshot, `ExecStart=/usr/local/sbin/ai-digest-run <mode>`, `OnFailure=ai-digest-alert@%n.service`, `SyslogIdentifier=ai-digest-run`, TimeoutStartSec 3h / 2h / 10min |
| `deploy/systemd/ai-digest-alert@.service` | template, `ai-digest-run alert %i`, no `OnFailure`, 10min |
| `deploy/systemd/ai-digest-{daily,friday,check}.timer` | `*-*-* 05:00`; `Fri 06:00` + `Fri 07:30`; `Fri 09:15`, all `Europe/Warsaw`, `Persistent=true`, `WantedBy=timers.target` |
| `deploy/systemd/units.test.ts` | 13 static cases (units, calendars, no `--force`/week label/`send`, installer `UNITS=(…)` list, installer never enables) |
| `deploy/ops/install-ops.sh` | installs wrapper (755) to `/usr/local/sbin/ai-digest-run` and units (644) to `/etc/systemd/system`; `daemon-reload` only when a unit changed and `/run/systemd/system` exists; never enables; sources read from `$src_dir/../systemd` |
| `deploy/ops/install-ops.test.sh` | installs `systemd` in the container; two new PASS lines plus `ad-ops runs` line; verify output grep for `Unknown key/section`, `Failed to`, `not found` |
| `deploy/ops/ad-ops-root` `cmd_runs` | `ad-ops runs`: `timer=<unit> enabled= active= next= last=` per timer (`systemctl show`, fixed argv) and the last 30 journal lines matching `^run: mode=(daily\|friday\|check\|alert) `, printable only, 300 chars; arguments exit 2. `ad-ops` itself needed no change (no command list) |
| `scripts/image-smoke.sh` | three new `PASS:` lines (check-sent, notify-failure, summarise under wrapper flags) |

Phase 5 notes: the `help` comment in README § 8 must list `runs`; the runbook install commands use `sudo bash deploy/ops/install-ops.sh` from a copy of the whole `deploy/` (installer needs `deploy/systemd/` next to `deploy/ops/`).

## 3. Verification

| Command | Result |
|---|---|
| `vitest run deploy/systemd/units.test.ts deploy/ops/ad-ops.test.ts` | 2 files, 79 passed (sandbox disabled) |
| Installer container test | ALL PASSED; `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer`, `PASS: ad-ops runs through the forced command…`, `PASS: second run: no changes` |
| Image build + `scripts/image-smoke.sh ai-digest:local` | ALL PASSED with the three new PASS lines |
| shellcheck v0.11.0 on the CI set (new files staged) | exit 0; list includes `deploy/systemd/ai-digest-run.sh` |
| actionlint 1.7.7 | exit 0 |
| Break A `25:00` in the Friday timer | installer test FAIL at verify: `Failed to parse calendar specification, ignoring` (meta-check: verify only warns on this, so it is the output grep, and the calendar assertion, that go red; restored) |
| Break B no `OnFailure=` in daily service | `units.test.ts` red (1 failed); restored |
| Break C `friday --force` in ExecStart | `units.test.ts` red (2 failed); restored |
| Break D installer enables the daily timer (symlink in `timers.target.wants`) | installer FAIL `a unit is enabled`; restored. Meta-check: the assertion finds symlinks by `find`, so a real `systemctl enable` would also be caught (no PID 1 here, a symlink is what it makes) |
| Break E `ad-ops runs` filter widened to `^run: ` | `ad-ops.test.ts` runs case red; restored |
| `pnpm lint` | clean (one unused eslint-disable removed) |
| typegen + `tsc --noEmit` | clean |
| `vitest run --passWithNoTests` (sandbox off) | 45 files passed (44 + 1 `units.test.ts`), 955 tests (936 + 19) |
| `pnpm build` | OK |
| E2E | skipped (`Full e2e in phase gate: no`, E2E=off) |

## 4. Next command

`/10x-implement automatic-friday-run phase 5`

## 5. Open

- `[reviewer]` rows 4.7, 4.8 (CI at ship: ops-check log with the wrapper under shellcheck and the units PASS line; image log with the summarise PASS line) and 4.9 (`ad-ops runs` prints only systemd state and `run:` lines; no ad-ops command installs/starts/triggers a unit).
- The installer's `daemon-reload` path (systemd as PID 1) is not exercised in the container; only the "not PID 1" note path is. Covered by the `[human]` install row.
- Phase 5 and all `[human]` rows (5.10–5.15), carried risks as in `plan.md` `## Known risks`.

## 6. Autonomous decisions

- **P1 — Skill prompts decided in place** (exec mode: in this context; commit message approved as proposed, Polish; no dirty unrelated paths; next phase: stop). Would change it: a human in the loop.
- **P2 — `ad-ops runs` uses the existing `run()` helper** so dry-run argv is testable; the 30-line cap applies to matching lines. `printf %q` escapes the commas in the `--property=` list in DRY output (test expects the escaped form).
- **P3 — Verify invocation**: the six run/timer units plus the alert instance `ai-digest-alert@ai-digest-daily.service.service` are passed to one `systemd-analyze verify --man=no`; failure = non-zero exit or output matching `Unknown key|Unknown section|Failed to|not found|No such file`, since verify only warns on a bad calendar. Would change it: a newer systemd making verify strict.
- **P4 — Units carry no `Requires=` between run services**; `OnFailure=` only on the three run services. Wrapper-side logic (weekday gate, locks) unchanged.
- **P5 — The installer fails (`die`) if `deploy/systemd/` is missing next to `deploy/ops/`**; the runbook must say to copy all of `deploy/`.
