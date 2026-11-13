# Handoff — `run-and-source-status` (slice S-02)

Written by the `/10x-new` step of run `2026-11-13-obsfix3-s02`. The change folder exists with `change.md` (status
`new`): roadmap claims checked against `c1409ce`, kit binding with 8 DESIGN-GAPs, the run-state data source settled,
follow-ups triaged. The next agent must not plan an engine-track migration 0009 in `ai-digest.db`: the previous
image refuses it (`migrate` → `DB_TOO_NEW`); run records go to a separate track (change.md Autonomous decision 2).

## 1. State

| | |
|---|---|
| Branch | `feat/run-and-source-status`, cut from `main` at `c1409ce` |
| Commits | `1f38a43` (change identity) and this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/run-and-source-status/change.md` | identity; "roadmap claim vs repo now" table (10 rows); "Where run state comes from"; "Migration expected?"; design kit binding + DESIGN-GAPs 1–8; production risks; follow-ups in/out; Autonomous decisions 1–7 |
| `context/changes/run-and-source-status/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/run-and-source-status` |
| Uniqueness: `context/changes/run-and-source-status`, `context/archive/*run-and-source-status` | absent before creation |
| Claims read from code: `src/core/db/open.ts` `migrate` (`DB_TOO_NEW`), `deploy/systemd/ai-digest-run.sh` `mode_portal`/`mode_daily`/`mode_check`/`PORTAL_FLAGS`, `deploy/ops/ad-ops-root` `cmd_runs`/`cmd_status`, store method lists in `src/core/db/{source-health,transcripts,summaries,digests,items}.ts`, migrations 0001–0008 | read in this step |
| Lint / typecheck / Vitest / build / smoke / E2E | not run: docs-only step, no code changed (baseline on main `c1409ce` from the contract, inherited, unverified) |

## 4. Next command

`/10x-research run-and-source-status`

## 5. Open

Research questions (from `change.md`):
- SQLite WAL read of `ai-digest.db` through a read-only bind mount in the portal container (`-shm` writability vs
  `immutable`), and the exact mount (`$APP_DIR/root` vs `data/` + `sources.yaml`); `secrets.env` stays out.
- Shape of the run-record writer: new engine CLI command called by `deploy/systemd/ai-digest-run.sh` (`finish` /
  per mode), per-step vs per-mode rows, `record=failed` never changing exit/alert; the `mode_check` time budget
  comment (560 s of 600 s).
- Run-record track location and whether F-02 `backup` (`src/core/db/backup.ts`) includes it.
- A read-only engine-DB open helper beside `openDatabase` (no migrate), one handle per path per process (also fixes
  `src/core/portal/login.ts` `open`, owner-login-link #6), short transactions, `SQLITE_BUSY` state.
- `source_health` list read joined with `sources.yaml` (`loadSources`); reuse of `waitingVideos`,
  `waitingForSummary`, `waitingPosts`, `countExhausted`, `countPostsExhausted`, `countNoTranscript`, `eligible`.
DESIGN-GAPs 1–8 (change.md § Design kit binding) — get `DESIGN-GAP` comments in code.
Follow-ups in scope: owner-login-link #1, #2 (policy), #6; portalLog F3 (`src/core/portal/log.ts` `seen`); OB-52;
PL-3 narrowed (run record stores `app_tag`). Out (re-triggered in change.md): OB-54, OB-55, OB-56, OB-57, M-1
`Trigger: S-02` items.
Maintainer-only later: reinstall `deploy/` after the deploy (runbook § 15/§ 16) — S-02 ships inert until then.

## 6. Autonomous decisions

See `change.md` § Autonomous decisions 1–7. Summary:
1. Next step `/10x-research` (step prompt fixes it). Would change: nothing in this run.
2. Run records in a separate SQLite track, not engine 0009 — previous image throws `DB_TOO_NEW`; `portal.db`
   precedent accepted by the owner. Rejected: 0009, root-written JSON file, journal reads. Would change: research
   needing one transaction across run records and engine data, or the owner preferring 0009.
3. Writer = the wrapper's run through an engine command; recording never alters exits/alerts. Would change: a
   per-command record proving sufficient for FR-002.
4. Read-only slice; S-08 actions/log out; `/` becomes the dashboard. Would change: owner merging S-02 and S-08.
5. Follow-ups in/out as tabled (owner decision PR #68: readiness/alarms unchanged). Would change: the plan touching
   the out-of-scope files anyway.
6. No roadmap status edit (`/10x-new` does not change it). Would change: an orchestrator rule.
7. Title from the roadmap outcome. Would change: an owner intent.
