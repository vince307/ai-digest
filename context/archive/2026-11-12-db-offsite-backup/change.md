---
change_id: db-offsite-backup
title: Regularna kopia bazy poza serwerem ze sprawdzonym odtworzeniem
status: archived
created: 2026-11-12
updated: 2026-11-12
archived_at: 2026-11-12T22:28:03Z
---

## Notes

Roadmap M-2, foundation **F-02** (`context/foundation/roadmap.md` § Foundations › F-02). Outcome: the database has a
regular copy off the server, and restoring from that copy is proven, before the portal writes anything.
PRD refs (`context/foundation/prd-v2.md`): FR-016 (existing items, summaries and digests survive every database
change; Socrates resolution adds "regular off-server copy with a proven restore before the portal writes threads and
summaries"), Wymagania jakościowe na granicy portalu (the same sentence), Guardrails ("Baza i jej dane przetrwają bez
strat"). Unlocks S-04 and S-06 (roadmap), see the claim table for S-01.

**No UI in this slice.** Nothing is rendered; no design binding (profile § 6, `designs/` untouched).

### Roadmap claim vs repo now (checked 2026-11-12 on `feat/db-offsite-backup` at `544f14e`, right after F-01 shipped)

| Roadmap claim (plan-time) | Repo now | Correction |
|---|---|---|
| Baseline › Data: one SQLite database, migrations 0001–0008 (`src/core/db/`) | True: `src/core/db/migrations/0001_items.sql` … `0008_source_health.sql`; `openDatabase` in `src/core/db/open.ts` sets `journal_mode = WAL`, `busy_timeout = 5000`, `foreign_keys = ON` | None. WAL means a plain file copy of `ai-digest.db` without `-wal` is not a consistent snapshot: the copy must use SQLite's online backup (better-sqlite3 `Database#backup`) or `VACUUM INTO`, not `cp` |
| Baseline › Deploy/infra: "brak … kopii bazy poza serwerem" | True: no backup code anywhere (`grep -ri backup src deploy scripts Dockerfile` finds nothing); no `sqlite3` CLI in the `Dockerfile` (only `better-sqlite3` in Node) | None. Any backup tool on the server either runs inside the engine image (Node + better-sqlite3, no new binary) or needs a host package = root step |
| Data location (runbook § 7, not in the roadmap) | `/opt/ai-digest/root/` mounted as `/srv/ai-digest`, owned by uid 1000 (likely CoiledSpring's `deploy` user): `sources.yaml`, `data/ai-digest.db` (+ `-wal`, `-shm`), `digest/<YYYY>-W<ww>.md` | Scope question for the plan: the database alone does not restore the product. `send` composes the mail from `digest/*.md` and the engine reads `sources.yaml` (still the source of truth until S-06). Recommend the copy covers the DB snapshot **plus** `sources.yaml` and `digest/` (small files) |
| Outcome: "regularną kopię" | The engine runs only from systemd timers (`deploy/systemd/ai-digest-run.sh`, modes daily 05:00, friday 06:00/07:30, check 09:15; one `flock` lock) | A backup must not race a running step: take it under the same wrapper lock (a new wrapper mode + timer, installed never-enabled by `install-ops.sh`, runbook § 15 pattern), at a time no other unit runs (e.g. after the daily run). Changing `ai-digest-run.sh` triggers follow-ups (see below) |
| Outcome: "poza serwerem" + Unknown "Gdzie leży kopia … decyzja w planie" | Not decided by the maintainer (owner input). The only off-server host the project already uses is the always-on home device on the tailnet (transcript proxy, runbook § 14) | Plan decides with a reversal condition. Anything needing root on the server or on the home device is a maintainer runbook step; the run never performs it |
| Outcome: "odtworzenie z kopii jest sprawdzone" / Risk: an untested restore | No restore command, no integrity check (`PRAGMA integrity_check` is never run) | In scope: an automated restore proof (restore into a temporary root, open with `openDatabase`, integrity check, row counts, `user_version` = migration count) in Vitest, **plus** a `[human]` row for one live restore drill from the off-server copy (needs the maintainer's device) |
| Prerequisites: — ; Parallel with: F-01, S-01, S-02, S-03 | F-01 is `done` (merged in `544f14e`); S-01–S-03 not started | Stale parallel list; nothing blocks F-02. Note: S-01 (login with a one-time code) will most likely store codes/sessions — possibly the portal's **first write**, earlier than S-04/S-06 that the roadmap names. If S-01 writes to the database, F-02 should precede it (roadmap correction for `/10x-roadmap`, not this slice) |
| Unlocks: S-04 and S-06 | Unchanged; the portal does not open the database yet (F-01 serves no data) | None beyond the S-01 note |
| "jak często powstaje" (Unknown) | Data changes once a day (daily run) and on Fridays (digest, send) | Plan picks the cadence; daily after the 05:00 run is the natural fit (RPO ≈ 1 day) plus a retention count |

### Migration expected?

**No** (profile § 4). A backup reads the database through SQLite's own snapshot API and writes a file; the restore
proof reads it. Backup state (last success) is better kept like the existing stamp `/opt/ai-digest/last-daily-ok`
or in the `run:` journal lines than in a table inside the database being backed up. A migration would appear only
if the plan chose to record backups in SQLite — the plan must justify it (a table in the backed-up DB cannot report
its own loss).

### Follow-ups whose `Trigger:` this slice meets

M-1 also had an F-02 (`gated-server-deploy`, archived 2026-11-09). Every literal `Trigger: F-02` line in
`context/archive/*/follow-ups/review-fixes.md` is an **M-1 ID** (they predate M-2 and talk about image delivery and
deploy). None names `db-offsite-backup` or M-2's F-02.

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-07-first-video-fetch-review` #3 "Cron line needs no `cd`" | F-02 (M-1) | Not this slice; obsolete (no cron, the engine runs from systemd in the image). Leave |
| `2026-11-08-ci-local` "Retire or rework the Image workflow when F-02 delivers images" | F-02 (M-1) | Not this slice (image delivery). Leave |
| `2026-11-08-ci-local` "Run the image smoke with a reduced environment" | F-02 (M-1) or a foreign commit | Not this slice. Leave |
| `2026-11-07-first-video-fetch` "Confirm the server's `better-sqlite3` prebuild" | F-02 (M-1) | Already closed by `gated-server-deploy` |
| `2026-11-08-vps-agent-ops` #3 (deploy.env, retention, pull) and #4 | F-02 (M-1) | Already closed by `gated-server-deploy` |
| `2026-11-08-vps-agent-ops` #6 "Engine uid on the shared VPS" (uid 1000 = CoiledSpring's `deploy`) | F-02 (M-1) | **Relevant, not in scope to fix:** the backup reads `/opt/ai-digest/root` owned by uid 1000, so the backup job's identity and the copy's owner on the home device follow the same question. Plan records it; re-chowning the data dir stays a separate decision |
| `2026-11-11-audit-fixes-batch` #8 (every step gets every secret of `secrets.env`) | a new secret in `secrets.env`, or the next change to `ai-digest-run.sh` `step` | **Triggered if** the plan adds a backup mode that calls `step` or adds a secret (e.g. a destination). Take: the backup step needs **no** engine secret — run it without `--env-file secrets.env`; a destination credential lives in its own root-only file (like `/opt/ai-digest/transcript-proxy`), never in `secrets.env` |
| `2026-11-11-audit-fixes-batch` #10 (`image-smoke.sh` copy of the hardened flags) | next change to `HARDEN` in `ai-digest-run.sh` | Only if the plan changes `HARDEN` (it should reuse it unchanged). Not triggered otherwise |
| `2026-11-11-automatic-friday-run` #12 (late Friday 06:00 run merging the 07:30 elapse) | a late Friday run | Relevant to scheduling only: the backup timer must not sit in the Friday 05:00–09:15 window. Not triggered |
| `2026-11-12-portal-walking-skeleton` #4 (the check does not alarm on a disabled portal) | portal enabled 2 weeks | Not triggered; analogous gap to avoid here: a stale backup must alarm (the check unit, like `last-daily-ok` > 48 h) |
| `2026-11-07-first-video-fetch` "Data retention against FR-014" | S-04 (M-1 ID) | Not this slice; note that DB size drives backup size and transfer time |

### Owner inputs for this run (from `context/runs/2026-11-12-f01-f02/agent-contract.md`)

- Off-server target: **not decided by the maintainer**. Candidate: the always-on home device on the tailnet that
  already serves as the transcript proxy (`deploy/README.md` § 14). The plan decides and records a reversal condition.
- Anything needing root on the server (unit install, a key, a host package, a firewall/ACL rule) or on the home
  device (an account, a directory, a key, a timer) is a **maintainer runbook step**, installed like the systemd units
  (`deploy/README.md` § 15); the run never performs it.
- The SQLite database is live (WAL) and written by the engine on a schedule (daily 05:00, Friday 06:00/07:30, check
  09:15): a **consistent** copy matters — online backup API / `VACUUM INTO` under the wrapper lock, never a raw `cp`.

## Autonomous decisions

1. **Next step `/10x-research`, not the skill's default `/10x-plan`.** Chosen because the step prompt fixes it and
   the slice crosses `deploy/systemd/ai-digest-run.sh` (lock, modes, `HARDEN`), `deploy/ops/install-ops.sh` and
   `ad-ops-root` (status/stamps), `src/core/db/open.ts`, the check unit's staleness rules and the home-device setup
   in runbook § 14. Rejected: `/10x-plan` (no code map yet), `/10x-frame` (the outcome is clear). Would change:
   none within this run — the orchestrator fixes the sequence.
2. **Title written from the roadmap outcome** (no intent string passed). Rejected: the mechanical "Db offsite
   backup". Would change: an owner-supplied intent.
3. **Scope note: database snapshot plus `sources.yaml` and `digest/`**, recorded as a recommendation for the plan,
   not a fixed decision. Chosen because a DB without the digest files cannot re-send a week and `sources.yaml` is the
   source list until S-06. Rejected: DB only (the literal roadmap wording). Would change: research showing the
   digest files are fully reproducible from the DB (`build-digest` re-renders them) — then DB + `sources.yaml` suffice.
4. **Destination left to the plan, home device as the working candidate** (owner input). Leaning: a **pull** from the
   home device over the tailnet into a restricted account, so a compromised server cannot delete old copies.
   Rejected for now: push from the server (needs a credential on the shared server that can write the backup store),
   a cloud bucket (new account and secret; not offered by the owner). Would change: the maintainer naming another
   target, or research showing the device cannot take a forced-command SSH account.
5. **Old `Trigger: F-02` lines classified as M-1 IDs** (`gated-server-deploy`). Rejected: treating them as triggered
   here. Would change: a follow-up whose text names the backup or the database copy.
6. **Restore proof split**: automated (Vitest, temporary files, profile § 4 "live-DB experiments only on a temporary
   file") plus one `[human]` live drill from the off-server copy. Rejected: claiming a proven restore from tests
   alone (the risk named in the roadmap is exactly an untested real restore). Would change: nothing short of a
   maintainer-run drill — the live row cannot be ticked by the run.
