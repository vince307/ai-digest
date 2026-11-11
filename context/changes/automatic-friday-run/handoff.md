# Handoff — `automatic-friday-run` (slice S-07)

Written by the `/10x-plan` step of autonomous run `2026-11-11-s07`: `plan.md` (5 coarse phases, 42 Progress rows) and
`plan-brief.md` are written; `change.md` is `planned`, the roadmap S-07 row is `planning`. The next agent must not
accept any plan change that installs, enables or starts units on the server, or that lets a timer call `send <week>`
or `--force` (activation is `[human]`, repeat-safety lives in the engine).

## 1. State

| | |
|---|---|
| Branch | `feat/automatic-friday-run`, cut from `main` at `ab831c5` |
| Commits | 3 on the branch (change identity, research, plan) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 42 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/automatic-friday-run/plan.md` | full plan: 5 phases (tdd, tdd, tdd, impl, impl), Critical Implementation Details (age bound, wrapper modes/exits, container line, proxy, lock, weekday gate, alert), Autonomous decisions, Progress |
| `context/changes/automatic-friday-run/plan-brief.md` | two-page brief with the key-decisions table |
| `context/changes/automatic-friday-run/change.md` | status `preparing` → `planned` |
| `context/foundation/roadmap.md` | S-07 `## At a glance` row and body `Status` → `planning` |
| `context/changes/automatic-friday-run/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/automatic-friday-run` |
| `scripts/ci-local.sh --log ab831c5bd8be797b2c9376662cf09a469c6072c8 ops-check` (sandbox off) | seen `::: shellcheck (14 files)`, `PASS: second run: no changes`, `ALL PASSED` — cited by Progress 4.7 |
| `scripts/ci-local.sh --log ab831c5bd8be797b2c9376662cf09a469c6072c8 image` | seen `PASS: summarise loads in the image: nothing waiting, exit 0`, `ALL PASSED` — cited by 4.8 |
| `scripts/ci-local.sh --log ab831c5bd8be797b2c9376662cf09a469c6072c8 gate` | seen `Test Files  41 passed (41)`, `Tests  881 passed (881)` (ANSI) — cited by 5.9 |
| `grep -c '^- \[ \]' plan.md` | 42; each phase's Success Criteria map 1:1 to its Progress rows (6, 6, 6, 9, 15) |
| `metadata-guard.mjs mark-planned` | `{"changed":true}` |

No gate commands run: docs-only step (no product code). Baseline on main inherited from the contract, unverified here.
No deliberate break in this step (nothing executable changed).

## 4. Next command

`/10x-plan-review automatic-friday-run`

## 5. Open

- `[human]` checklist (Progress 5.10–5.15): install units + `systemctl --version` ≥ 251 + enable timers; test alert
  mail; first real daily run with its journal (folds video-verdict-summary 5.9 `apiKeySource`, observability-fixes
  6.13 Pi egress, failed-item-retries #2 exhausted count); first Friday send by 09:00 + check; accept the same-VPS
  check vs FR-012; confirm times, missed-Friday policy, 7-day bound.
- `[reviewer] (CI at ship)` rows 4.7, 4.8, 5.9 cite lines seen in the ab831c5 logs.
- Phase 4 changes what CI job `ops-check` runs (installer test gains `systemd-analyze verify`, apt installs
  `systemd`) and the image smoke; command lines unchanged; profile § 2 note in Phase 5, `autonomous-run.env` unchanged.
- Carried risks: no alarm when the VPS/SMTP is down; check liveness unmonitored; `summarise` read-only with the real
  token unproven until the first daily run; SE-7 mails weekly until the batched audit fix.
- Deferred follow-ups get a new `follow-ups/review-fixes.md` in Phase 5 (metadata refresh before 2026-12-10,
  video-transcripts #9/#10, Pi health, probe hardening, separate uid, off-server check, SE-7, SDK version).

## 6. Autonomous decisions

- **P1 — No interview.** Chosen: decide every plan question from research, change.md and the contract. Rejected:
  the skill's complexity/budget/structure questions. Why: unattended run (contract rule 1). Would change it: a human
  in the loop.
- **P2 — Same-VPS check, weaker than FR-012 literally**, with `[human]` row 5.14. Why: owner decision at Step 0.
  Would change it: the owner asking for an off-server check.
- **P3 — Missed-slot policy**: Friday/check runs that start Mon–Thu (a `Persistent=true` catch-up) send nothing and
  mail `missed`. Rejected: catch up anyway (would send the new, almost empty week). Would change it: the owner wanting
  an automatic send of the previous week (row 5.15).
- **P4 — Age bound 7 days, batch only, no migration.** Why: owner left the threshold to the plan; single-id keeps rule
  4.9 (b). Would change it: owner wanting exact uncounted-time (migration 0007).
- **P5 — Installer never enables timers; `ad-ops runs` read-only added.** Why: D3; lets the next agent observe runs.
  Would change it: the owner refusing a wider `ad-ops`, or wanting one-command activation.
- **P6 — Proxy helpers copied verbatim with a byte-identity test**, not sourced. Would change it: a third copy.
- **P7 — Container memory 2g / pids 512 on every engine step**, tmpfs Claude home. Would change it: first daily run
  evidence.
- **P8 — observability #6 truncation stays report-only.** Would change it: truncation hiding new videos.
- **P9 — Five phases as research proposed** (three tdd, two impl; seam sweep in Phase 5). Would change it: plan
  review finding a phase too large for one agent.
