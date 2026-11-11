# Handoff — `automatic-friday-run` (slice S-07)

Written by the `/10x-plan-review` step of autonomous run `2026-11-11-s07`: the plan is reviewed (verdict PROCEED,
0 critical, 6 warnings fixed in `plan.md`, 3 observations, two of them under `## Known risks`) and `change.md` is
`plan_reviewed`. The next agent must not drop the review fixes that look small but close failure paths: the alert's
image fallback (F1), the Friday `flock -w 4800` (F2), and `secrets.env` only on `fetch`/`summarise`/`send`/
`notify-failure` (F6); nor accept any change that installs, enables or starts units, or lets a timer call
`send <week>` or `--force`.

## 1. State

| | |
|---|---|
| Branch | `feat/automatic-friday-run`, cut from `main` at `ab831c5` |
| Commits | 4 on the branch (change identity, research, plan, plan review) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 42 (`grep -c '^- \[ \]' plan.md`; the review added no row) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/automatic-friday-run/reviews/plan-review.md` | review report: grounding, F1–F9 with decisions, `VERDICT: PROCEED` |
| `context/changes/automatic-friday-run/plan.md` | fixes F1–F7 in Current State, Critical Implementation Details, Phases 1–5 contracts; F8/F9 and the corrected lock risk in `## Known risks`; one Autonomous-decisions line |
| `context/changes/automatic-friday-run/plan-brief.md` | one phrase: secrets env-file only for steps that read a secret (F6) |
| `context/changes/automatic-friday-run/change.md` | status `planned` → `plan_reviewed` |
| `context/changes/automatic-friday-run/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/automatic-friday-run` |
| `scripts/ci-local.sh --log ab831c5bd8be797b2c9376662cf09a469c6072c8 ops-check` (sandbox off) | `::: shellcheck (14 files)`, `PASS: second run: no changes`, `ALL PASSED`; the job prints each shellchecked path, so Progress 4.7 is observable |
| `… --log ab831c5… image` | `PASS: summarise loads in the image: nothing waiting, exit 0`, `ALL PASSED` (cited by 4.8) |
| `… --log ab831c5… gate` | `Test Files  41 passed (41)` (cited by 5.9) |
| `grep -c '^- \[ \]' plan.md` | 42 (6/6/6/9/15, 1:1 with each phase's Success Criteria) |
| `grep -n 'Driver:\|Full e2e' plan.md` | five phases: tdd, tdd, tdd, impl, impl; all `Full e2e in phase gate: no` |
| Code check (sub-agent + direct reads) | confirmed `read_tag`, `read_proxy_file`, `cmd_probe_transcripts`, `install_file`, `job_ops_check`, `unsentOlder`, `RunSendDeps.openDatabase`, `isoWeek`, `digest()`, `items.seen_at NOT NULL`, Dockerfile `USER node`/`AI_DIGEST_ROOT`; contradicted and fixed in the plan: `AGENTS.md` `send` entry not stale, `redactor(config)`, no batch `catch` in `runTranscripts`, no `counted=` on summarise lines |

No gate commands run: docs-only step (no product code). Baseline on main inherited from the contract, unverified here.
No deliberate break (nothing executable changed).

## 4. Next command

`/10x-tdd automatic-friday-run phase 1`

## 5. Open

- `[human]` checklist (Progress 5.10–5.15): install units (`deploy/README.md` § 15) + `systemctl --version` ≥ 251 +
  enable the three timers; test alert mail; first real daily run with its journal (answers video-verdict-summary 5.9,
  observability-fixes 6.13, failed-item-retries #2); first Friday send by 09:00 + check; accept the same-VPS check vs
  FR-012 (5.14); confirm times, missed-Friday policy, 7-day bound (5.15).
- `[reviewer] (CI at ship)` rows 4.7, 4.8, 5.9 cite lines re-observed in the ab831c5 logs.
- Carried risks (`plan.md` `## Known risks`): silent alert with no local image / no `secrets.env` / SMTP down / alert
  unit failing; age bound counts from collection (F8); Phase 4 is the heaviest phase (F9: hand `ad-ops runs` to a
  continuation if needed); no alarm when the VPS is down; `summarise` read-only with the real token unproven; SE-7.
- Deferred follow-ups get `follow-ups/review-fixes.md` in Phase 5 (list in `plan.md` Phase 5 § 4).

## 6. Autonomous decisions

- **R1 — Triage in place, no AskUserQuestion.** Chosen: apply every WARNING whose fix is obvious (F1–F6) and the
  cheap observation F7; record F8, F9 as Known risks. Rejected: the skill's interactive triage. Why: contract rule 1,
  step prompt. Would change it: a human in the loop.
- **R2 — F1 alert fallback to the newest local image** of `ghcr.io/vince307/ai-digest`. Rejected: host-side mail
  (no MTA on the VPS, new package) and accepting the silence. Why: the exit-3 causes of a run are exactly what the
  alert needs. Would change it: the owner preferring the alert to fail closed on an unexpected image.
- **R3 — F2 Friday lock wait 4800 s.** Why: a timer elapse during an activating oneshot is merged and lost. Would
  change it: other Friday times from `[human]` 5.15.
- **R4 — F6 least-privilege secrets per step.** Rejected: one env-file for all (simpler). Would change it: a step
  that starts needing a secret (then its argv test changes with it).
- **R5 — Phase sizes kept (F9).** Rejected: splitting Phase 4 into two phases (more Progress churn, its parts share
  the installer test). Would change it: the Phase 4 agent returning NEEDS_CONTINUATION.
- **R6 — Owner decisions not overturned**: same-VPS check (5.14), missed-Friday `missed` policy and 7-day bound
  (5.15) stay as planned; each has its `[human]` row. Would change it: the owner's answer to those rows.
- **R7 — Verdict PROCEED** (skill scale REVISE → SOUND after fixes). Would change it: the wrapper approach proving
  impossible on the server's systemd (< 251 and the fallback too noisy).
