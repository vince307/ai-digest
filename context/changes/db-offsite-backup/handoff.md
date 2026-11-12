# Handoff — `db-offsite-backup` (slice F-02)

Written by the `/10x-plan` step of run 2026-11-12-f01-f02: `plan.md` (5 phases, tdd ×4 + impl ×1) and `plan-brief.md`
are written; nothing is implemented. The next agent must not get this wrong: production must stay green on a server
that is not reinstalled — no change to `ad-ops-root` `cmd_status`, `prod-verify.sh`, deploy, `HARDEN`, `step` or the
daily/Friday modes, and the check's backup lines are gated on `ai-digest-backup.timer` being enabled
(`backup=not-enabled` never alarms); the `backup` command opens the live database read-only (`VACUUM INTO`), never
through `openDatabase`.

## 1. State

| | |
|---|---|
| Branch | `feat/db-offsite-backup`, cut from `main` at `544f14e` |
| Commits | 3 on the branch after this step: change identity, research, `docs(db-offsite-backup): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 47 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (only the five files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/db-offsite-backup/plan.md` | Full plan: 5 phases with drivers, criteria (baseline + delta, deliberate breaks + meta-checks), Autonomous decisions D1–D10, Progress (47 rows: 8 `[human]`) |
| `context/changes/db-offsite-backup/plan-brief.md` | Two-page brief |
| `context/changes/db-offsite-backup/change.md` | Frontmatter `status: planned` |
| `context/foundation/roadmap.md` | F-02 `ready` → `planning` (At a glance row and item body) |
| `context/changes/db-offsite-backup/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/db-offsite-backup` |
| Python check of plan.md: per phase, Success Criteria bullets vs Progress rows (automated/manual) | 6/6 2/2, 6/6 2/2, 5/5 2/2, 5/5 1/1, 6/6 9/9; every phase has `Driver:` lines; 8 `[human]` rows |
| `scripts/ci-local.sh --log cf2af52e34dddf1e11ca913e465d73575ca4c53c ops-check` | contains `PASS: systemd units installed and verified`, `PASS: second run: no changes`, `ALL PASSED` (cited in rows 2.8, 3.7) |
| `scripts/ci-local.sh --log cf2af52e34dddf1e11ca913e465d73575ca4c53c image` / `gate` | `ALL PASSED` (row 1.8); `Test Files  54 passed (54)` (row 5.7) |
| `metadata-guard.mjs inspect` / `mark-planned` | ok, `changed: true` |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed (baseline 544f14e from the contract, inherited, unverified) |

## 4. Next command

`/10x-plan-review db-offsite-backup`

## 5. Open

- `[human]` checklist (plan Progress 5.8–5.15): confirm deviations (backups inert until 5.9–5.14; S-04/S-06 wait;
  `backup=not-enabled` silent; weekly-only stop detection); reinstall `deploy/` after the verified deploy; Tailscale
  ACL Pi → server:22; Pi setup + key in `~ad-backup/.ssh/authorized_keys`; first backup + pull by hand; enable both
  timers and prove the check; live restore drill on the Mac; roadmap note (S-04/S-06 wait, S-01 writes?).
- Risks for review: untrusted staging tree under uid 1000 (plan › Critical Implementation Details, publish rules in
  `mode_backup`); GNU `sha256sum --strict`/`cp -P` vs Mac dry-run tests (shim on the test `PATH`); snapshot
  `user_version` may be below the migration count (check is "equal to source, ≤ code").
- Follow-ups to be written in Phase 5 (`follow-ups/review-fixes.md`): not-enabled alarm, faster stop detection, Pi
  retention tiers, `ad-ops status` backup keys. Existing: `2026-11-11-audit-fixes-batch` #8 met (backup `secrets=no`),
  #10 not triggered (`HARDEN`/`step` unchanged); `2026-11-08-vps-agent-ops` #6 recorded.
- No `context/foundation/lessons.md`; no lesson applies.

## 6. Autonomous decisions

1. **Off-server target: the home Raspberry Pi pulling over the tailnet** (owner left it open). Rejected: push, cloud
   bucket, the Mac. Would change: the maintainer naming another target or the Pi lacking space/account.
2. **`VACUUM INTO` from a read-only connection as engine command `backup`; snapshot laid out as an `AI_DIGEST_ROOT`
   (DB + `sources.yaml` + `digest/`).** Would change: a large DB needing incremental copies; a past-week re-render
   command.
3. **Daily 03:30, server keeps 7, Pi keeps 30** (PRD silent on frequency). Would change: portal writes making a day
   of loss too much, or the DB passing ~50 MB.
4. **Check gated on the backup timer being enabled; `backup=not-enabled` never alarms** — against the roadmap
   outcome's literal "regular copy exists" at merge time; `[human]` row 5.8 and a follow-up. Would change: § 17 done.
5. **No `ad-ops status`/`prod-verify` change; staleness only through the weekly check + `OnFailure=`.** Would change:
   preflight needing backup age or faster detection.
6. **Installer creates `/opt/ai-digest/backups` and `/var/lib/ad-backup`; `ad-backup` has no sudo.** Would change: a
   different disk for the store.
7. **Five coarse phases, complexity HIGH, 0 questions asked; no `AskUserQuestion`** (research, change.md and owner
   inputs settle the product questions). Would change: plan review asking to split Phase 2 or merge 3 and 4.
