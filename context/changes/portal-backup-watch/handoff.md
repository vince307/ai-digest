# Handoff — `portal-backup-watch` (slice fix:portal-backup-watch)

Written by the `/10x-new` step. The change identity exists: a non-roadmap fix of audit 2026-11-12 OB-15, OB-16,
OB-28, OB-29 (+ OB-17 taken in), shell + systemd under `deploy/`, no UI, no migration. The next agent must not
assume the exit code of `docker run` under `docker stop`/dockerd restart (OB-16): research settles it from sources.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-backup-watch`, cut from `main` at `d2e4ab3` |
| Commits | 1 on the branch: `docs(portal-backup-watch): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-backup-watch/change.md` | identity: source (audit file, OB ids, PR #59), outcome, audit claim / repo now / correction table, follow-ups in/out, hard constraints, `## Autonomous decisions` |
| `context/changes/portal-backup-watch/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-backup-watch` |
| `grep` of the audit claims against `deploy/systemd/ai-digest-portal.service`, `ai-digest-run.sh` `mode_portal`/`mode_check`, `deploy/ops/ad-backup`, `ad-ops-root` `portal_state`/`cmd_runs`, `ad-deploy-root` `portal_restart`, `scripts/prod-verify.sh` | every claim holds at `d2e4ab3`; one detail added (`ad-backup` `get` `exec`s `tar`) |
| `git log 39f9de9..d2e4ab3 --stat` | no change under `deploy/` or `scripts/prod-verify.sh` since the audit |
| Local gate | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research portal-backup-watch`

## 5. Open

- Unverified premise (audit § 8): `docker run` client exit code on `docker stop` / dockerd restart, `OnFailure=` on
  auto-restart, `PartOf=docker.service` vs `Restart=always` + `RestartPreventExitStatus=` — research
  (`deploy/systemd/ai-digest-portal.service`, `ai-digest-run.sh` `mode_portal`).
- Alarms must stay silent while the portal is not enabled and before the first backup/pull stamp exists
  (`mode_check`), or every Friday mails.
- The plan needs `[human]` rows: maintainer re-runs `install-ops.sh` after the verified deploy (runbook § 15) and
  checks `ssh ad-ops status`/the check; `deploy/home/` changes reach the Pi only by the maintainer (§ 17).
- Follow-ups kept open: db-offsite-backup FU-1 (never enabled), FU-2 (cadence), FU-4 unless `cmd_status` is
  touched; portal-walking-skeleton #4, #6 (`context/archive/*/follow-ups/review-fixes.md`).
- No `lessons.md` in `context/foundation/` (nothing to apply).

## 6. Autonomous decisions

Recorded in `context/changes/portal-backup-watch/change.md` `## Autonomous decisions`: next step research (prompt
fixed; would change: another step named); OB-17 in (OB-15's check-side receiver, same `mode_check` edit; would
change: plan picks OB-15 direction (a) alone and proves repeated mails); FU-1 partial (alarm only after a stamp;
would change: § 17 step 8 done); OB-31/OB-20 out except an optional `run: mode=portal start` line (would change:
`ad-backup` lines unreachable for the maintainer without `cmd_runs`); no migration (would change: SQLite-stored
alarm state). The skill's clipboard copy of the next command was skipped (unattended run).
