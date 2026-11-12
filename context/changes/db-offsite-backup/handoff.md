# Handoff — `db-offsite-backup` (slice F-02)

Written by the `/10x-new` step of run 2026-11-12-f01-f02: the change folder exists with `change.md` (status `new`),
a roadmap-claim correction table, the follow-ups this slice meets and the owner inputs. Nothing is researched or
planned yet. The next agent must not get this wrong: the database is live SQLite in WAL mode written on a schedule —
a copy is consistent only through SQLite's online backup / `VACUUM INTO` under the wrapper's `flock`, never a raw
`cp`; and every root step on the server or on the home device is a maintainer runbook step.

## 1. State

| | |
|---|---|
| Branch | `feat/db-offsite-backup`, cut from `main` at `544f14e` |
| Commits | 1 on the branch: `docs(db-offsite-backup): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below were staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/db-offsite-backup/change.md` | Identity, roadmap claim vs repo table, "Migration expected? No", triggered follow-ups, owner inputs, `## Autonomous decisions` |
| `context/changes/db-offsite-backup/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/db-offsite-backup` |
| change-id kebab-case + uniqueness (`context/changes/`, `context/archive/`) | ok, no collision |
| `grep -ri backup src deploy scripts Dockerfile` | no hit (no backup code exists) |
| `src/core/db/open.ts` `openDatabase` | `journal_mode = WAL` confirmed |
| `ls src/core/db/migrations` | `0001`…`0008`, matches the roadmap baseline |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed (baseline on main at 544f14e inherited, unverified) |

## 4. Next command

`/10x-research db-offsite-backup`

## 5. Open

- **Destination undecided** (owner input): candidate = the always-on home device on the tailnet (`deploy/README.md`
  § 14). Research should check what that device can host (an account with a forced command for pull, disk space,
  its own timer) and how the server reaches it (Tailscale ACL today allows the server only to the proxy port).
- **Consistency**: research the wrapper lock in `deploy/systemd/ai-digest-run.sh` (`flock`), a backup mode/timer
  slot outside the Friday 05:00–09:15 window, and better-sqlite3 `Database#backup` vs `VACUUM INTO` inside the image
  (no `sqlite3` CLI in the `Dockerfile`).
- **Scope**: DB snapshot + `sources.yaml` + `digest/` recommended (change.md decision 3); confirm whether `digest/`
  is reproducible from the DB.
- **Alarm on a stale copy**: the check unit (`ai-digest-check`) already alarms on a stale `last-daily-ok`; a backup
  stamp could follow the same rule (avoid the gap of portal-walking-skeleton follow-up #4).
- **Restore proof**: automated in Vitest on temporary files + one `[human]` live drill from the off-server copy.
- **Roadmap note for `/10x-roadmap`** (not this slice): S-01 may be the portal's first DB write (one-time codes,
  sessions); if so F-02 should precede S-01. Stale "Parallel with: F-01".
- **Follow-ups** touched (details in change.md table): `2026-11-11-audit-fixes-batch` #8 (backup step must not get
  `secrets.env`; destination credential in its own root-only file) and #10 (only if `HARDEN` changes);
  `2026-11-08-vps-agent-ops` #6 (engine uid 1000 owns the data — record, not fix). All literal `Trigger: F-02` lines
  are M-1 (`gated-server-deploy`) IDs.

## 6. Autonomous decisions

See `context/changes/db-offsite-backup/change.md` `## Autonomous decisions` (6 entries, each with a reversal
condition). In short: next step `/10x-research` (step prompt fixes it; would change only if the orchestrator does);
title from the roadmap outcome (would change with an owner intent); scope DB + `sources.yaml` + `digest/` as a
recommendation (would change if `digest/` is reproducible from the DB); destination left to the plan, leaning pull
from the home device (would change if the maintainer names another target or the device cannot host a restricted
account); old `Trigger: F-02` lines read as M-1 IDs (would change if one names the backup); restore proof = Vitest +
`[human]` live drill (only a maintainer drill can tick the live row).
