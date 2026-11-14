# Handoff — `manual-run-with-log` (slice S-08)

Written by `/10x-plan manual-run-with-log` (run 2026-11-13-obsfix3-s02). `plan.md` (5 phases) and `plan-brief.md`
exist; no product code yet. The next agent must check the plan against the CODE (wrapper `step`/`lock`, `mode_portal`,
`units.test.ts`, `install-ops.test.sh`) and must not let any phase install, enable or start units or trigger a run on
the server: every server-side step is a `[human]` row (`PROVABLE IN RUN: no`).

## 1. State

| | |
|---|---|
| Branch | `feat/manual-run-with-log`, cut from `main` at `f78356f` |
| Commits | 3 docs commits after `f78356f` (`/10x-new`, research, this plan step) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 43 of 43 (28 automated, 7 `[reviewer]`, 1 `[visual]`, 7 `[human]`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/manual-run-with-log/plan.md` | Plan: 5 phases (P1 tdd wrapper `manual` mode + marker + `deploy/manual-fixtures.ts`; P2 impl units, installer, portal mounts, `cmd_runs`, runbook § 18, container proof; P3 tdd `src/core/manual/`; P4 impl dashboard action, `/api/manual-run`, client leaf, E2E seed + fake pickup, seam sweep; P5 e2e specs), `## Autonomous decisions` 1–16, `## Progress` |
| `context/changes/manual-run-with-log/plan-brief.md` | Two-page brief with the key decisions table |
| `context/changes/manual-run-with-log/change.md` | Frontmatter only: `status: preparing → planned` |
| `context/foundation/roadmap.md` | S-08 status `proposed → planning` (At a glance row and S-08 body) |
| `context/changes/manual-run-with-log/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/manual-run-with-log` |
| Success Criteria ↔ Progress mapping (awk count per phase) | 7/7, 9/9, 6/6, 12/12, 9/9 |
| `grep -nE '^(Driver|Driver why|Full e2e in phase gate):' plan.md` | 15 lines: P1 tdd/no, P2 impl/no, P3 tdd/no, P4 impl/yes, P5 e2e/yes |
| `metadata-guard.mjs mark-planned` | `{"changed":true}` |
| CI log lines cited in `[reviewer] (CI at ship)` rows | seen in `.ci-local/73ffa33bc6eb538a4bee4a8d9e733dee10f22598/{ops-check,image,gate}.log`: `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer`, `ALL PASSED`, `PASS: portal engine root read-only, data writable`, `Test Files  79 passed (79)`, `✓ Compiled successfully`; new lines are given as regexes |
| Local gate | not run: docs-only step (baseline on main at `f78356f`: 79 files / 1738 tests, e2e 20, inherited, unverified) |
| Deliberate break | none: no test written |

## 4. Next command

`/10x-plan-review manual-run-with-log`

## 5. Open

- **`[human]` checklist (Progress):** 2.8 install after runbook § 17 steps 1–10 and enable `ai-digest-manual.path`;
  2.9 `systemctl show --timestamp=unix -P NextElapseUSecRealtime` prints `@<epoch>` and `TriggerLimit*` accepted on the
  server; 4.11 DESIGN-GAP copy 1–6 (with S-02 row 5.10); 5.6 one live fetch and one live build; 5.7 refusal against a
  running timer; 5.8 decisions beyond the literal PRD/kit (window + cooldown, bounded log, newest-10 history, no mail on
  engine failure, § 17 ordering, build helper sentence); 5.9 test-plan refresh.
- **Risks** (plan `## Open Risks & Assumptions`): fail-closed `schedule-unknown` if the server's `systemctl` output
  differs; residual race with a `Persistent=true` catch-up; first owner-triggered engine writes before § 17 (parking
  rule).
- **Plan-review targets:** whether P4 (action, route, client leaf, copy map, seed + pickup, seam sweep) fits one agent;
  the `dirname(engineRoot)/manual` fallback (`src/core/manual/config.ts` `manualDir`); the rollback note that an older
  wrapper's usage exit 2 is hidden by `SuccessExitStatus=1 2` (plan `## Migration Notes`).
- **DESIGN-GAPs** 1–5 from change.md plus 6 (section heading „Ręczny przebieg”), recorded in plan P4 § 2.
- **Follow-ups in scope:** run-and-source-status #3 (P4) and #8 (P2); new follow-ups file planned in P4.

## 6. Autonomous decisions

1. **No questions asked; every open choice decided in plan `## Autonomous decisions` 1–16** (contract rule 1).
   Would change: nothing in this run.
2. **Research's recommendations taken except the cooldown (5 min instead of 10)** — retries after a failure stay cheap,
   still about 12 starts an hour at most. Would change: the owner tuning it.
3. **Decisions beyond the literal PRD/kit** (window and cooldown, bounded log, no mail on engine failure, § 17
   ordering stricter than PRD Constraints, „podgląd” replaced) are named and gathered in `[human]` row 5.8 (plus 4.11).
   Would change: the owner's answers.
4. **Spool path fallback `dirname(engineRoot)/manual`** so E2E needs no change to the `/10x-e2e-setup`-owned
   `webServer` entry. Would change: `/10x-e2e-setup` adding `AI_DIGEST_MANUAL_DIR` there.
5. **No sub-agents** in this step: research had mapped the files; the few checks (wrapper functions, unit tests,
   installer, `cmd_runs`, dashboard, session, CI logs) were direct reads. Would change: an unmapped area.
6. **Roadmap status edit committed with the plan** (step prompt). Would change: none.
