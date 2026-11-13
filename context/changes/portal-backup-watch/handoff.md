# Handoff — `portal-backup-watch` (slice fix:portal-backup-watch)

Written by the `/10x-plan-review` step: verdict PROCEED (SOUND, 0 critical, 3 warnings fixed in `plan.md`), `change.md`
is `plan_reviewed`. The next agent must not miss: the portal's `is-enabled` stub answer in `ai-digest-run.test.ts` gets
its own variable defaulting to `disabled` (today every unit but the backup timer answers `enabled`), or every existing
check case turns red; and the health probe must abort its own fetch after 4 s (Docker's 5 s timeout would kill it uncounted).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-backup-watch`, cut from `main` at `d2e4ab3` |
| Commits | 4 on the branch after this step: change identity, research, plan, `docs(portal-backup-watch): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 37 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-backup-watch/reviews/plan-review.md` | plan review report (F1–F8, verdict line) |
| `context/changes/portal-backup-watch/plan.md` | edited in place: Phase 2 § 1 stub default (F2), Critical Implementation Details logger `>/dev/null 2>&1` (F4), Phase 1 § 3 smoke pid lookup + `|| fail` (F5), Phase 4 § 1 runbook intent (F1 stamps on revocation and steps 6–8 in one sitting, F3 start limit / `reset-failed` / `systemctl stop`), Open Risks emulation probe note (F6). No phase, row or driver changed |
| `context/changes/portal-backup-watch/change.md` | status `planned` → `plan_reviewed` |
| `context/changes/portal-backup-watch/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-backup-watch` |
| `ls -l` of 12 plan paths; grep of `PORTAL_FLAGS`, `health_js`, `mode_check`, `stamp_line`, `cmd_runs`, `exec tar`, `need_store`, `portal_restart`, test names | all present, claims match the code (see review § Grounding) |
| Progress↔Phase | 8+3, 5+1, 6+2, 6+6 rows map 1:1 to Success Criteria; one `## Progress`; no checkboxes in phase bodies |
| Drivers / `Full e2e in phase gate` | tdd, tdd, tdd, impl / `no` ×4 — all correct (no `src/app/`, UI or route touched) |
| `grep -n platform scripts/ci-local.sh` | only job `image` builds amd64; shared images pulled natively → no local phase row needs amd64 (row 1.5 has its recorded fallback) |
| Local gate | not run: docs-only step, no code changed |

## 4. Next command

`/10x-tdd portal-backup-watch phase 1`

## 5. Open

- Ship-time infrastructure: `scripts/ci-local.sh` job `image` builds `linux/amd64`; Docker Desktop on this Mac currently
  fails every amd64 container (`exec format error`) → rows 1.10 (and the ship's green `ci-local`) wait for emulation.
- `[human]` rows (Phase 4): 4.8 PRD v1 Non-Goal / PRD v2 OQ 1 (review: decision sound, FR-012 already mails failures);
  4.9 reinstall `deploy/` after the verified deploy; 4.10 server Docker version / `live-restore` / docker-ce restart
  mode; 4.11 portal drills after § 16 (`reset-failed` between drills, F3); 4.12 pull lines and after-setup alarm after § 17.
- `[reviewer] (CI at ship)` rows 1.10, 1.11, 3.8, 4.7.
- Follow-ups to write in Phase 4 (`follow-ups/review-fixes.md`): OB-33, rejected `ad-backup` lines in `runs`, server
  Docker version via `ad-ops`, OB-20; FU-1 note in the db-offsite-backup archive.
- Unchanged open follow-ups: db-offsite-backup FU-1 (never-enabled), FU-2, FU-4; portal-walking-skeleton § 4, § 6;
  audit-fixes-batch #8 (`step`) and #10 (`HARDEN`) not fired (neither edited).

## 6. Autonomous decisions

- **Verdict PROCEED, no RETHINK.** Why: every risky claim (exit codes, `SuccessExitStatus`/`RestartForceExitStatus`
  semantics, `PartOf=`, `--init` kill) is backed by research's experiments and matches the code. Would change: the
  native proof (row 1.4) or the image smoke showing `--init` breaks the planned-stop 143.
- **PRD deviation kept, not overturned.** Why: failure mails already exist (FR-012, portal `OnFailure=` since F-01);
  new ones are the same kind, capped hourly; `[human]` 4.8 present. Would change: the owner answering 4.8 "no mails".
- **F1/F3 fixed in the runbook intent, not in code** (rejected: an opt-out file for the after-setup alarm). Why: the
  deliberate states are maintainer actions already in § 17/§ 16; removing the stamps on revocation is one line.
  Would change: a revocation happening without the runbook (then a marker file).
- **No sub-agent for Step 3 of the skill.** Why: the surface is six shell/unit files read directly. Would change: a
  plan spanning more modules.
