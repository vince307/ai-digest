# Handoff — `manual-run-with-log` (slice S-08)

Written by `/10x-new manual-run-with-log` (run 2026-11-13-obsfix3-s02). The change folder exists with `change.md`
(status `new`); nothing else is built. The next agent must not treat this as a portal-only slice: the portal cannot
start an engine run or see the wrapper's lock, so the trigger and the mutual exclusion are server-side (root systemd
unit + wrapper mode) and are **not provable end-to-end in this run** (`change.md` `## Feasibility`).

## 1. State

| | |
|---|---|
| Branch | `feat/manual-run-with-log`, cut from `main` at `f78356f` |
| Commits | 1 docs commit (this step) on top of `f78356f` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/manual-run-with-log/change.md` | Identity, roadmap claim vs repo now (11 rows), migration expectation, Feasibility with the `PROVABLE IN RUN` line, kit binding + 5 DESIGN-GAPs, triggered follow-ups, risks, autonomous decisions |
| `context/changes/manual-run-with-log/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/manual-run-with-log` |
| Uniqueness: `context/changes/manual-run-with-log`, `context/archive/*manual-run*` | neither existed before |
| Local gate | not run: docs-only step, no code changed (baseline on main at `f78356f`: 79 files / 1738 tests, e2e 20, inherited, unverified) |
| Deliberate break | none: no test written |

## 4. Next command

`/10x-research manual-run-with-log`

## 5. Open

- **Feasibility (binding):** `PROVABLE IN RUN: no` — new root units (`ai-digest-manual.{path,service}` candidate) and a
  `manual` mode in `deploy/systemd/ai-digest-run.sh` can be proven only in dry-run (`AI_DIGEST_RUN_DRY_RUN=1`, fake
  `docker`) and `systemd-analyze verify` (`deploy/ops/install-ops.test.sh`); the orchestrator parks after plan-review.
- **Research questions:** request channel (file in `portal-state` vs. `portal.db` row); path unit on a uid-1000
  directory (symlink/TOCTOU, F-02 follow-up #6 class); state and log file grammar and size cap; precedence window
  before scheduled starts (`ai-digest-daily.timer` 05:00, `ai-digest-friday.timer` 06:00/07:30, backup 03:30, check
  Fri 09:15); recording manual runs (`runs.db` 0002 for `runs.mode` `CHECK` + `record-run` `MODES`, or state file only);
  whether an early `build-digest` changes membership (DESIGN-GAP 4); how `cmd_runs` in `deploy/ops/ad-ops-root` shows
  manual lines.
- **Risk — first portal-caused writes:** S-08 counts; § 17 backups are idle per the repo (runbook § 17 "Do kroku 8 kopia
  jest nieaktywna"; roadmap F-02 owner rows 5.8–5.15 pending). Recorded in `change.md` `## Risks`.
- **DESIGN-GAPs 1–5** in `change.md` § Design kit binding (refusal reasons, queued/not-installed, partial/failed wording,
  „podgląd”, scheduled run in progress).
- **Follow-ups in scope:** `context/archive/2026-11-13-run-and-source-status/follow-ups/review-fixes.md` #3 (no
  `started` row) and #8 (`cmd_runs` history).

## 6. Autonomous decisions

See `change.md` `## Autonomous decisions` (8 entries). Summary:
1. Next step `/10x-research` (prompt-fixed) — would change: nothing in this run.
2. Candidate mechanism: root path unit + wrapper `manual` mode under the existing `flock` on `/opt/ai-digest/.run.lock`;
   rejected Docker socket, in-process engine, polling timer, socket activation — would change: research finding a path
   unit on a uid-1000 dir unsafe.
3. `PROVABLE IN RUN: no` — would change: a maintainer run of the installed path, or an owner-accepted local systemd proof.
4. Precedence = refuse (`flock -n` + window before scheduled starts), not wait — would change: owner preferring a queue.
5. No `ai-digest.db` migration; side-track change only if needed — would change: dashboard needing one store for both.
6. S-08 counts as first portal-caused write; risk, not blocker for research/plan — would change: owner confirming § 17.
7. Follow-ups #3, #8 in; M-1 IDs out — would change: plan not touching `cmd_runs`.
8. No roadmap status edit — would change: an orchestrator rule to mark slices in progress.
