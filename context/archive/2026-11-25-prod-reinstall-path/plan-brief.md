# prod-reinstall-path — Plan Brief

> Full plan: `context/changes/prod-reinstall-path/plan.md`

## What & Why

A merge that changes `deploy/systemd/` or `deploy/ops/` reaches the server only after someone reruns the installer; until
now that was the owner, by hand. The owner authorised the agent on 2026-11-25 („masz zezwolenie na reinstalację deploy/
teraz i w następnych runach”) and delegated the planning choices.

## Starting Point

`scripts/prod-deploy-local.sh` already ships images over the root ssh target from `.env`, with a Friday-window and
idle-unit guard. The reinstall is the runbook's `rsync … /root/ai-digest-deploy/` + `install-ops.sh`, done by hand.

## Desired End State

`scripts/prod-reinstall-local.sh <sha>` installs the sha's `deploy/` tree when it changed, refuses when unsafe, proves
the timers kept their state, and verifies production. The autonomous run chains it after every deploy.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) |
| --- | --- | --- |
| Hook into the run | chain in `DEPLOY_CMD` (`deploy && reinstall`) | the skill has no post-deploy slot; a failed reinstall then blocks without a rollback |
| Transfer | `git archive` tar over ssh, atomic swap, old kept as `.prev` | exact tree of the sha, no rsync `--delete`, one tool |
| When to install | tree-id stamp on the server; equal → skip | idempotent, safe to run after every deploy |
| Ordering | refuse unless production `app_tag` = sha and sha = `origin/main` | a new wrapper may need the new image |
| Safety windows | Friday 05:00–09:15 and 15 min before 03:30/05:00/09:15; five services idle | a unit never starts mid-replacement |
| Post-check | timer `is-enabled` words before = after, then `prod-verify.sh` | the installer must never change the schedule |

## Scope

**In scope:** the script and its tests, runbook and AGENTS.md lines, the profile's `DEPLOY_CMD` and limits via `--setup`.

**Out of scope:** enabling timers, portal restart, secrets/`*.env`, Caddy, the Pi, changes to `install-ops.sh` or the skill.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Reinstall script (TDD) | `prod-reinstall-local.sh` + Vitest rows | the remote extract/swap command must be right first time |
| 2. Docs + profile | runbook, AGENTS.md, profile `DEPLOY_CMD` | profile only through `--setup` |

**Prerequisites:** root ssh target in `.env` (present); production on the merge sha.
**Estimated effort:** one session.

## Open Risks & Assumptions

- `install-ops.sh` may reload sshd; it validates first, as in the manual path today.
- The auto-mode classifier must accept the new script as it accepts `prod-deploy-local.sh`.

## Success Criteria (Summary)

- After a merge touching `deploy/`, the server runs the new wrapper/units without the owner.
- A rerun installs nothing; timers never change state.
