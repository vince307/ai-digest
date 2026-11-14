# Handoff — `manual-run-with-log` (slice S-08)

Written by `/10x-plan-review manual-run-with-log` (run 2026-11-13-obsfix3-s02). The plan is reviewed (PROCEED) and
fixed in place: 2 CRITICAL, 6 WARNING applied to `plan.md`; no product code yet. The next agent must follow the
corrected `Critical Implementation Details` (portable `find -print0`, the picked request removed only after its first
state, `stale` and active-service refusals, exit 0 for recorded outcomes, `mode_alert` accepting the manual unit,
bash-builtin masking) — not the research's earlier sketch — and must never install, enable or start units on the server.

## 1. State

| | |
|---|---|
| Branch | `feat/manual-run-with-log`, cut from `main` at `f78356f` |
| Commits | 4 docs commits after `f78356f` once this step's commit lands (`/10x-new`, research, plan, plan review) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 44 of 44 (`grep -c '^- \[ \]' plan.md`; 7 `[human]`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/manual-run-with-log/reviews/plan-review.md` | Review report F1–F10, security verdict, `VERDICT: PROCEED` |
| `context/changes/manual-run-with-log/plan.md` | Fixed in place: Critical Implementation Details (order, exit/mail, masking), P1 tests and contract, P2 units/installer test/runbook recovery, P3 gains the fake pickup (`tests/e2e/support/manual-pickup.ts`), P4 seed empty + `actionsDisabled`, P5 spool ownership, Migration Notes, decision 6, `## Known risks`, Progress 3.3–3.7, 4.3, 4.6 |
| `context/changes/manual-run-with-log/plan-brief.md` | Mail row and P3/P4 rows aligned with the fixes |
| `context/changes/manual-run-with-log/change.md` | `status: planned → plan_reviewed` |
| `context/changes/manual-run-with-log/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/manual-run-with-log` |
| `/usr/bin/find /tmp -maxdepth 0 -printf '%f\0'` (Mac) | `find: -printf: unknown primary or operator` → F1 |
| `deploy/systemd/ai-digest-run.sh` `mode_alert` case | allowlist lacks `ai-digest-manual.service` → F2 |
| `deploy/ops/install-ops.test.sh` `UNITS` + verify list | own copy of the unit list → F8 |
| CI citations in `.ci-local/73ffa33bc6eb538a4bee4a8d9e733dee10f22598/{ops-check,image,gate}.log` | all cited lines present (gate `Test Files` line carries ANSI codes, so the regex form is right) |
| Progress ↔ criteria (awk per phase) | 7/7, 9/9, 7/7, 12/12, 9/9; one `## Progress`; no checkbox outside it |
| `grep -nE '^(Driver\|Full e2e in phase gate):' plan.md` | P1 tdd/no, P2 impl/no, P3 tdd/no, P4 impl/yes, P5 e2e/yes — all judged right |
| Local gate | not run: docs-only step (baseline on main `f78356f` inherited, unverified) |
| Deliberate break | none: no test written |

## 4. Next command

`/10x-tdd manual-run-with-log` (Phase 1, `Driver: tdd`)

## 5. Open

- **`[human]` checklist (Progress):** 2.8 install after runbook § 17 steps 1–10 and enable `ai-digest-manual.path`;
  2.9 `systemctl show --timestamp=unix -P NextElapseUSecRealtime` prints `@<epoch>` and `TriggerLimit*` accepted on the
  server; 4.11 DESIGN-GAP copy 1–6 (with S-02 row 5.10); 5.6 one live fetch and one live build; 5.7 refusal against a
  running timer; 5.8 decisions beyond the literal PRD/kit; 5.9 test-plan refresh.
- **Known risks** (plan `## Known risks`): feature denial by a compromised portal (trigger limit, directory entry);
  ASCII-only log under `LC_ALL=C`; `--timestamp=unix` on the server's systemd; shared E2E spool under `fullyParallel`.
- **PROVABLE IN RUN: no** stands; the orchestrator's parking rule applies (first portal-caused engine writes before
  § 17 backups are live).
- **Follow-ups:** run-and-source-status #3 (P4) and #8 (P2) in scope; video-transcripts #12 (M-1 `Trigger: S-08`)
  open and out of scope (review F9).

## 6. Autonomous decisions

1. **VERDICT PROCEED, not RETHINK.** Chosen: no path lets the portal make root do more than start `fetch`/
   `build-digest`; every finding has a local fix. Would change: finding root reading request bytes or a uid-1000
   parent of `requests/`.
2. **All CRITICAL and WARNING findings fixed in plan.md** (no triage questions, contract rule 1). Would change: the owner
   preferring a queue or other refusal rules.
3. **Duplicates get no state file** (rather than a portal-side "skip duplicates" rule). Why: keeps the portal's
   "newest by id" rule simple and bounds a flood. Would change: the owner wanting each refused click listed.
4. **`stale` bound 120 s / 60 s future** (above the portal's 60 s "not picked up"). Would change: real pickup latency on
   the server over 60 s.
5. **Engine failures exit 0 into the state; no `SuccessExitStatus=`.** Keeps decision 6 (no mail on engine failure)
   while a usage error fails the unit. Would change: the owner wanting mail on every failed manual run.
6. **Five phases kept; fake pickup moved P4 → P3** instead of a sixth phase. Would change: a P4 agent still running out
   of budget (then split the seam sweep off).
7. **PRD-beyond decisions not overturned** (window, cooldown, bounded log, history, mail, § 17 ordering, build copy):
   none clearly wrong; all already named in `[human]` 5.8 / 4.11. Would change: the owner's answers.
