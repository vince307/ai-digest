# Handoff — `portal-backup-watch` (slice fix:portal-backup-watch)

Written by the `/10x-plan` step. `plan.md` (4 phases: tdd, tdd, tdd, impl; all `Full e2e in phase gate: no`) and
`plan-brief.md` are written and `change.md` is `planned`. The next agent must not miss: the portal health command must
abort its own fetch after 4 s (Docker's 5 s probe timeout would otherwise kill it before it counts a failure), and this
Mac's amd64 emulation currently fails every amd64 container, so the local image smoke may be unprovable (plan row 1.5).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-backup-watch`, cut from `main` at `d2e4ab3` |
| Commits | 3 on the branch: change identity, research, `docs(portal-backup-watch): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (metadata-guard `mark-planned`) |
| `## Progress` rows remaining | 37 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-backup-watch/plan.md` | full plan: 4 phases, Critical Implementation Details, Autonomous decisions D1–D10, `## Progress` (37 rows) |
| `context/changes/portal-backup-watch/plan-brief.md` | two-page brief |
| `context/changes/portal-backup-watch/change.md` | status `preparing` → `planned` (frontmatter only) |
| `context/changes/portal-backup-watch/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-backup-watch` |
| `scripts/ci-local.sh --log 941bcec696ffaad6db38e09e2bf4c3543f62ae1d ops-check\|image\|gate` (tree main `d2e4ab3` reused) | log lines cited in the `(CI at ship)` rows seen there: `PASS: systemd units installed and verified`, the `ad-backup` and `ad-ops runs` PASS lines, `PASS: portal healthy under the server flags`, `ALL PASSED`, `Test Files  58 passed (58)` |
| `docker run --rm [--platform linux/amd64] [--init] --entrypoint node ai-digest:local -e …` (sandbox disabled) | amd64 image on this arm64 Mac: `exec format error` with **and without** `--init` → research's "`--init` fails under emulation" is a host emulation state; recorded as plan risk and row 1.5 fallback |
| `node metadata-guard.mjs inspect` / `mark-planned` | `changed: true`; roadmap has no `portal-backup-watch` entry (no roadmap edit, as the prompt fixes) |
| Plan structure | 4 `## Phase N:` bodies each with `Driver:`, `Driver why:`, `Full e2e in phase gate: no`; Success Criteria map 1:1 to Progress rows (8+3, 5+1, 6+2, 6+6) |
| Local gate | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan-review portal-backup-watch`

## 5. Open

- `[human]` rows (Phase 4): 4.8 confirm the new alarm paths vs PRD v1 Non-Goal "Brak alertów w czasie rzeczywistym" and
  PRD v2 Open Question 1; 4.9 reinstall `deploy/` after the verified deploy (runbook § 15) and check the next check's
  `not-enabled` lines; 4.10 record server Docker version / `live-restore` / docker-ce upgrade restart mode in § 16;
  4.11 portal drills after § 16; 4.12 pull lines and the after-setup disable alarm after § 17.
- `[reviewer] (CI at ship)` rows 1.10, 1.11, 3.8, 4.7 depend on `scripts/ci-local.sh` jobs; job `image` builds amd64 on
  this Mac, whose emulation currently fails (see §3) — infrastructure, not product.
- `deploy/home/` unchanged: nothing new for the Pi.
- Follow-ups to be written in Phase 4 (`follow-ups/review-fixes.md`): OB-33 check-alarm intro, rejected `ad-backup`
  lines in `runs`, server Docker version via `ad-ops`, OB-20 `run: mode=portal` under the right tag; FU-1 note in
  `context/archive/2026-11-12-db-offsite-backup/follow-ups/review-fixes.md`.
- Unchanged open follow-ups: db-offsite-backup FU-1 (never-enabled case), FU-2, FU-4; portal-walking-skeleton § 4, § 6.

## 6. Autonomous decisions

- **No questions asked, complexity MEDIUM, budget 0.** Why: unattended run; research and change.md settle each product
  question; the skill's question rounds and structure approval were decided in place. Would change: a human in the loop.
- **Four phases (tdd ×3, impl ×1)** as research proposed. Rejected: merging Phases 2 and 3 (different files, tests and
  CI proof). Would change: plan-review asking for 3 phases.
- **`cmd_runs` reads the `ad-backup` tag** (last 10 `^pull: (list|get|ack|store) ` lines; rejections excluded).
  Why: change.md's condition fired (`cmd_runs` read only `ai-digest-run`). Would change: a pull failing on a rejection.
- **Crash-loop mail volume: `StartLimitIntervalSec=3600`, burst 5.** Rejected: 300 s (kills ~2 min apart never reach
  the limit → endless mails), an alert-side rate limit. Would change: the maintainer wanting endless retries.
- **Health kill armed after first success, 3 consecutive failures, own 4 s fetch timeout.** Rejected: counting from
  container start (a slow cold start would be killed in a loop). Would change: a portal that hangs before its first answer
  becoming a real case (then the check's `starting` alarm is the only signal).
- **Smoke proves the kill (SIGSTOP → 137) and a native-arch scratchpad proof runs locally.** Why: the Mac cannot run the
  amd64 image now; the native `node:22-bookworm` proof covers `--init` + the health js semantics. Would change: emulation
  working again (then the local image smoke is the proof).
- **PRD deviation recorded as `[human]` row 4.8** (new alarm mails vs PRD v1's literal "no real-time alerts").
- **No `run: mode=portal` line, no new `/var/lib/ad-backup` state files, no `cmd_status` change.** Why in plan D6, D9.
