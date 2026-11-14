# Handoff — `manual-run-with-log` (slice S-08)

Written by `/10x-research manual-run-with-log` (run 2026-11-13-obsfix3-s02). `research.md` answers the six questions;
no product code exists. The next agent must not plan a portal-only slice and must not put the request directory under
the uid-1000 `portal-state`: the recommended intake is a root-owned `manual/` parent with a uid-1000 `requests/` read
**by name only**, and root writes only into a root-owned, read-only-mounted `state/`. `PROVABLE IN RUN: no` stands.

## 1. State

| | |
|---|---|
| Branch | `feat/manual-run-with-log`, cut from `main` at `f78356f` |
| Commits | 2 docs commits after `f78356f` (`/10x-new`, this research step) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/manual-run-with-log/research.md` | Research: trigger + security posture, exclusion + window, log, `runs.db` decision, build-digest membership, provable vs `[human]`, design binding, 5-phase shape, open questions |
| `context/changes/manual-run-with-log/change.md` | Frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/manual-run-with-log/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/manual-run-with-log` |
| `which flock` (macOS) | not found — real-lock proofs must run in a Linux container |
| `metadata-guard.mjs mark-researched` | `{"changed":true}`, status `preparing` |
| Local gate | not run: docs-only step, no code changed (baseline on main at `f78356f`: 79 files / 1738 tests, e2e 20, inherited, unverified) |
| Deliberate break | none: no test written |

## 4. Next command

`/10x-plan manual-run-with-log`

## 5. Open

- **Feasibility (binding):** `PROVABLE IN RUN: no`. In-run proofs: dry-run Vitest of the wrapper's new `manual` mode
  (`deploy/systemd/ai-digest-run.test.ts` stub harness), a Linux container test with real `flock` and hostile
  `requests/` entries, `systemd-analyze verify` of `ai-digest-manual.{path,service}` in `deploy/ops/install-ops.test.sh`,
  Vitest + Playwright for the portal side. `[human]` checklist for the plan:
  - [ ] maintainer installs `deploy/` (new units, dirs) and enables `ai-digest-manual.path`, only after runbook § 17 steps 1–10
  - [ ] one manual fetch and one manual build from the live portal; state and log appear; `ssh ad-ops runs` shows `run: mode=manual`
  - [ ] a manual request during a running timer is refused with the reason shown
  - [ ] `systemctl show --timestamp=unix -P NextElapseUSecRealtime` and path-unit `TriggerLimit*` behave on the server's systemd
- **Recommended design (research.md Summary 1–4):** root `ai-digest-manual.path` (`DirectoryNotEmpty=`) →
  `ai-digest-run manual`; `flock -n` on `$APP_DIR/.run.lock` (wrapper `lock`), refuse when busy; start window before any
  timer (required: `mode_backup` waits 600 s, `mode_check` 300 s, a manual fetch holds up to ~930 s); cooldown; bounded,
  printable-only, secret-masked log copied from `step`'s `OUT_FILE`; newest 10 state/log pairs; `state/scheduled` marker
  (S-02 follow-up #3); no `runs.db` 0002, no `portal.db` migration.
- **Stale doc comments to fix in the plan:** `src/core/db/read-only.ts` header ("previous image never opens `runs.db`");
  `deploy/README.md` § 16 step 5 ("nie widzi … `/opt/ai-digest/root`").
- **DESIGN-GAPs 1–5** (change.md § Design kit binding); research adds the finding for 4: `build-digest` is not a preview
  (it writes the real week file and claims), membership unchanged.
- **Follow-ups in scope:** `context/archive/2026-11-13-run-and-source-status/follow-ups/review-fixes.md` #3 and #8.
- **Owner questions** (research.md Open Questions 1–4): „podgląd” copy; backup ordering (PRD ties it to threads/summaries,
  change.md reads it wider); mail on manual engine failure; window/cooldown values.

## 6. Autonomous decisions

1. **Research scope from change.md + the step prompt, no questions asked.** Chosen: questions (a)–(f) as the prompt
   fixed them. Would change: nothing in this run.
2. **Researched locally, no sub-agents.** Chosen: the evidence sits in ~15 known files (wrapper, units, stores, kit);
   delegating would have duplicated reads. Rejected: the skill's default 2–4 workers. Would change: a scope that needed
   searching unknown locations.
3. **Request dir under a root-owned parent, name-only intake.** Rejected: `portal-state/requests` (uid 1000 owns the
   parent and could swap it for a symlink, db-offsite-backup follow-up #6 class); a request file with content.
   Would change: the plan finding the extra mount unworkable in `mode_portal` (then a root-owned spool with a narrow
   uid-1000 writer is the fallback, still name-only).
4. **Refuse + start window, not wait.** Confirms change.md decision 4; the window is required, not optional (backup and
   check lock waits are shorter than a manual fetch). Would change: the owner preferring a queue.
5. **No `runs.db` 0002.** Rollback would blank the runs panel and fail every scheduled `record-run` (`DB_TOO_NEW`).
   Would change: the owner wanting manual runs in the same history store.
6. **Kept change.md's stricter backup ordering** although PRD-v2 Constraints names only threads/summaries. Would change:
   the owner relaxing it.
7. **5 phases, not 6** (docs ride with phases 2 and 4). Would change: plan-review asking for a separate docs phase.
