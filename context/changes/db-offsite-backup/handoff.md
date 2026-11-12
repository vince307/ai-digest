# Handoff — `db-offsite-backup` (slice F-02)

Written by the `/10x-plan-review` step of run 2026-11-12-f01-f02: verdict PROCEED, five warnings fixed in `plan.md`,
two observations recorded under `## Known risks`; nothing is implemented. The next agent must not get this wrong: the
`backup` command opens the live database read-only (`VACUUM INTO`), never through `openDatabase`, and the restore
test must go red when the snapshot lacks the database, `digest/*.md` or `sources.yaml` (byte comparison + config load,
review F1).

## 1. State

| | |
|---|---|
| Branch | `feat/db-offsite-backup`, cut from `main` at `544f14e` |
| Commits | 5 on the branch after this step (identity, research, plan, handoff fix, `docs(db-offsite-backup): plan review`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 44 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (only the four files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/db-offsite-backup/reviews/plan-review.md` | Review report: 0 critical, 5 warnings (all fixed), 4 observations (2 fixed, 2 accepted); ends `VERDICT: PROCEED — …` |
| `context/changes/db-offsite-backup/plan.md` | Fixes: Critical Implementation Details (SHA256SUMS line validation, non-regular source refusal, sweep in `mode_backup` not `lock`); Phase 1 restore test intent (byte-equal digest/sources, config load, real-clock week label, genuine lower-version source) and deliberate break "digest/ left out"; Phase 2 test intent and break (absolute path in SHA256SUMS), `lock` on the unchanged list; Phase 3 adds `ad-ops-root` `cmd_runs` (+ `ad-ops.test.ts`), `scripts/ci-local.sh` and `.github/workflows/image.yml` shellcheck lists; Phase 5 seam sweep note; row 5.8 names D1/D4; new `## Known risks` |
| `context/changes/db-offsite-backup/change.md` | `status: plan_reviewed` |
| `context/changes/db-offsite-backup/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/db-offsite-backup` |
| Python check of plan.md after edits: Success Criteria bullets vs Progress rows per phase | 6/6 2/2, 6/6 2/2, 5/5 2/2, 5/5 1/1, 6/6 9/9; 0 checkboxes outside Progress; `Full e2e in phase gate: no` in all 5; drivers tdd ×4, impl ×1; 44 open rows |
| Grounding (`ls`, `grep`) | 9/9 paths, 10/10 symbols (`lock`, `step`, `HARDEN`, `stamp_line`, `timer_line`, `mode_check`, `mode_alert`, `migrate(db, migrationsDir)`, `UNITS`, `cmd_runs`) |
| `sha256sum -c --strict` on this Mac (`/sbin/sha256sum`) | accepted, rc 0 — the plan's Open-Risks shim may be unnecessary |
| Follow-up grep `context/archive/*/follow-ups/` for F-02/backup | only M-1 `Trigger: F-02` ids, all classified in `change.md`; none names this slice |
| Local gate | not run: docs-only step, no code changed (baseline 544f14e from the contract, inherited, unverified) |

## 4. Next command

`/10x-tdd db-offsite-backup` (Phase 1: Engine `backup` command and the automated restore proof, `Driver: tdd`)

## 5. Open

- `[human]` checklist (plan Progress 5.8–5.15): confirm Pi target + 7/30 retention and the deviations (backups inert
  until 5.9–5.14; S-04/S-06 wait; `backup=not-enabled` silent; weekly-only stop detection); reinstall `deploy/` after
  the verified deploy; Tailscale ACL Pi → server:22; Pi setup + key in `~ad-backup/.ssh/authorized_keys`; first backup
  + pull by hand; enable both timers and prove the check; live restore drill on the Mac; roadmap note.
- Known risks (plan `## Known risks`): server disk bounded by count not size (review F7); read-only open may leave
  `-wal`/`-shm` (F8).
- Follow-ups to be written in Phase 5 (`follow-ups/review-fixes.md`): not-enabled alarm, faster stop detection, Pi
  retention tiers, `ad-ops status` backup keys. Existing: `2026-11-11-audit-fixes-batch` #8 met (`secrets=no`), #10
  untriggered (`HARDEN` unchanged); `2026-11-08-vps-agent-ops` #6 recorded.
- No `context/foundation/lessons.md`; no lesson applies.

## 6. Autonomous decisions

1. **Verdict PROCEED, not RETHINK.** The approach is sound; every finding was a targeted gap. Would change: evidence
   that `VACUUM INTO` on a read-only WAL connection fails in the image (Phase 1 image smoke would show it).
2. **All warnings fixed in plan.md rather than deferred** (skill: fix if obvious). Rejected: Known-risks entries for
   F2/F3. Would change: none — each fix is narrow and testable.
3. **`cmd_runs` moved from Phase 5 to Phase 3**, not Phase 2. Why: Phase 3 already edits `deploy/ops/` and its tests;
   Phase 2 is the largest phase. Would change: Phase 3 proving too large for one agent.
4. **D1 (Pi pull) and D4 (03:30, 7/30) not overturned**; named in `[human]` row 5.8 instead. Why: PRD silent on target
   and cadence, choices are defensible (no credential on the shared server, RPO ≈ 1 day before any portal write).
   Would change: the maintainer naming another target or a tighter RPO.
5. **No review sub-agent** (skill's Step 3 suggests one). Why: the risky claims lay in five files read directly; the
   checks are cited in the report. Would change: a plan spanning more modules than could be read in place.
6. **Disk and side-file risks accepted** (F7, F8). Would change: the database approaching the 50 MB follow-up threshold.
