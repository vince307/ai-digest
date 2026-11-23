# Handoff — `wrapper-alarm-gaps` (slice fix:wrapper-alarm-gaps, non-roadmap)

Written by the `/10x-plan` step of run `2026-11-23-audit-fixes-2`: `plan.md` has five phases (tdd ×4, impl ×1, all
`Full e2e in phase gate: no`) and `## Progress`; OB-230 (11-18) is deferred; `change.md` is `planned`. The next agent
must not get wrong: Friday reasons mail only because Phase 2 raises `WORST` to 1 in `mode_friday`, and new `sent`
fields go between `response="…"` and ` rejected=<n>` (Critical Implementation Details).

## 1. State

| | |
|---|---|
| Branch | `feat/wrapper-alarm-gaps`, cut from `main` at `a3d0cd7` |
| Commits | three: identity, research, `docs(wrapper-alarm-gaps): plan` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 35 (24 automated, 5 `[reviewer]`, 6 `[human]`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/wrapper-alarm-gaps/plan.md` | full plan: 5 phases, rollback-safety tables, Critical Implementation Details, Autonomous decisions, Progress |
| `context/changes/wrapper-alarm-gaps/plan-brief.md` | two-page brief |
| `context/changes/wrapper-alarm-gaps/change.md` | status `planned`; new section „OB-230 (11-18) deferred by the plan” with `Trigger:` |
| `context/changes/wrapper-alarm-gaps/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/wrapper-alarm-gaps` |
| spot-check of research anchors | `daily_alerts`, `friday_alerts`, `mode_friday`, `mode_check`, `manual_path_line`, `check_fail`, timers' `OnCalendar` (check Fridays 09:15 only), `run-notify-failure.ts` `ADVISORY_REASONS`/`ADVISORY_SENTENCE`/`FRIDAY_SENTENCE`/intro logic — match research |
| `metadata-guard.mjs inspect` / `mark-planned` | ok, `changed: true` |
| Progress mapping | 35 unchecked rows = Success Criteria bullets one-to-one; 5 `Driver:` lines, 5 `Full e2e in phase gate: no` |
| Gate | not run (docs-only step); baseline for the phases is the contract line on main `a3d0cd7`: 183 files / 3391 tests |

## 4. Next command

`/10x-plan-review wrapper-alarm-gaps`

## 5. Open

- `[human]` rows (owner wording, DESIGN-GAP): 2.8 `FRIDAY_SENTENCE["recipients-ignored"]`, 3.6
  `ADVISORY_SENTENCE["settings-lost"]`, 4.6 `ADVISORY_SENTENCE["systemctl-unknown"]`, 4.7
  `ADVISORY_SENTENCE["backup-stamp"]` (`src/core/run-notify-failure.ts`).
- `[human]` post-ship 5.5: reinstall `deploy/` after the verified deploy (runbook § 15), never Friday 05:00–09:15
  Warsaw; 5.6: first daily `run: mode=daily backup_ok=<N>h` and Friday 2026-11-27 `run: mode=friday alert=` line.
- `[reviewer]` 5.4 (CI at ship): ci-local `image` job green with `scripts/image-smoke.sh` PASS lines; impl-review
  builds the image and runs `scripts/image-smoke.sh` (binding lesson).
- Deferred: OB-230 (11-18) (`change.md`, Phase 5 writes it into `follow-ups/review-fixes.md` with `Trigger:`); retry
  count on `send: recipients=` (`src/core/settings/recipients.ts` `BUSY_RETRIES`).
- Image: Phases 1–4 change the engine image, none adds an import edge (`Dockerfile`/`.dockerignore` unchanged, guard row
  per phase); Phases 2–4 change `deploy/systemd/ai-digest-run.sh`.
- No lessons file in `context/foundation/`.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | OB-230 deferred (change.md + follow-up `Trigger:`) | read-write mount (forbidden by orchestrator); `:ro` mount; SQLite `immutable=1`; wrapper passing the list | `:ro` fails the WAL open through `openDatabase`; `immutable=1` misses un-checkpointed `-wal` pages; the wrapper never knows an address; no address reaches any line today | a read-only engine mount on the alert container for another reason, or an engine line that can carry recipient text |
| 2 | Five phases: P1 core words (tdd), P2 Friday recipients (tdd), P3 daily settings store (tdd), P4 ops units/backups (tdd), P5 docs + seam sweep (impl) | research's six (P5 masking) | the masking phase disappears with OB-230; token + sentence must share a phase (parity test) | plan review finding a phase too large |
| 3 | Tokens: alarms `recipients-ignored`, `settings-store-repeat`, `systemctl-unknown` (check); advisory `settings-lost`, `systemctl-unknown`, `backup-stamp` (daily) | `settings-lost` as alarm; reusing `settings-store` for a lost store | research recommendation; advisory keeps `last-daily-ok` written | owner wanting a lost store to withhold the stamp |
| 4 | No new check-mail sentence, no change to any accepted copy; OB-214 re-send step in the runbook only | extending `INTRO["ai-digest-check.service"]` or `FRIDAY_SENTENCE["recipients-store"]` | run contract: accepted copy stays; the check intro already points at the `run: mode=check` lines | owner asking for the sentence |
| 5 | No retry count on `send: recipients=` | adding it | not named by the audit (research Open Question 2) | an audit finding naming it |
| 6 | Skill's interactive steps (complexity, questions, phase approval, clipboard) skipped | asking | unattended run; answers from research, change.md, handoff, step prompt | none |
| 7 | Anchors by symbol, not `file:line` | skill's `file:line` | run contract hard rule | none |
