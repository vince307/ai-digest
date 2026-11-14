---
change_id: manual-run-with-log
title: Ręczne pobranie lub budowa digestu z portalu z dziennikiem, nigdy równolegle z harmonogramem
status: plan_reviewed
created: 2026-11-14
updated: 2026-11-14
archived_at: null
---

## Notes

Roadmap M-2, slice **S-08** (`context/foundation/roadmap.md` § Slices › S-08, Backlog Handoff row S-08). Outcome: the
owner can start a fetch or a digest build from the portal and see its log; a manual run never runs in parallel with a
scheduled run (it waits or refuses), and the portal says why. PRD refs (`context/foundation/prd-v2.md`): FR-012 (the
action and the log), FR-015 (the portal calls the same engine operation as the CLI; the CLI stays the fallback
entry), Business Logic Changes (the precedence rule: scheduled runs win, a manual run waits or refuses with a visible
reason), Constraints (forward-only schema changes both images tolerate; the shared server: no memory/CPU/port taken
from the other project; backup verified before the portal starts writing).

This is the **first portal action that causes writes**: a manual `fetch` writes `ai-digest.db` (items, source
health), a manual `build-digest` writes `digests`/`digest_items` and `digest/<week>.md`. The portal itself still never
writes `ai-digest.db`; the engine does, through the same command the timer runs.

### Roadmap claim vs repo now (checked 2026-11-14 on `feat/manual-run-with-log` at `f78356f`)

Since the roadmap was written: F-01, F-02, S-01, S-02 and S-03 shipped (main `f78356f`, PR #71).

| # | Roadmap claim (plan-time) | Repo now | Correction |
|---|---|---|---|
| 1 | Prerequisite S-02 ("korzysta z zapisu przebiegów") | Done: `data/runs.db` (track `src/core/db/runs-migrations/0001_runs.sql`), sole writer `record-run` (`src/core/run-record-run.ts`), called once per scheduled run by the wrapper; read by `src/core/status/runs.ts` `readRunStatus` (latest run per mode) and shown by `src/app/dashboard/run-summary.tsx` | None on the prerequisite. But `runs.mode` has `CHECK (mode IN ('daily','friday','check','backup'))` and `record-run` `MODES` is the same fixed list: recording a manual run needs a new mode token, i.e. a **runs.db migration 0002** (table rebuild, SQLite cannot alter a CHECK) or a separate store (see Migration expected?) |
| 2 | Outcome: "uruchomić z portalu pobranie lub budowę digestu" | The portal container has **no way to start an engine run**: no Docker socket, no systemd access, no `secrets.env` (it reads only `portal.env`, runbook § 16; `fetch` needs `YOUTUBE_API_KEY`), the engine root mounted read-only at `/srv/engine` with only `root/data` read-write; scheduled runs are root systemd units through `deploy/systemd/ai-digest-run.sh` (modes `daily|friday|check|portal|portal-stopped|backup|alert`, no manual mode) | The slice needs a **new server-side mechanism** (a root unit that picks up a portal request and runs the engine command through the wrapper). See `## Feasibility`. Not a portal-only slice |
| 3 | Outcome: "nigdy równolegle z harmonogramem (czeka albo odmawia)" | Mutual exclusion today is the wrapper's `lock()`: `flock` on `$APP_DIR/.run.lock` (`/opt/ai-digest/.run.lock`), waits daily 1800 s, friday 4800 s, backup 600 s, check 300 s; portal and alert take no lock. The lock file lives outside every portal mount, so the portal can neither take nor see it | Exclusion must be enforced **by the wrapper on the server**, under the same `flock`, not by the portal. The portal learns "a scheduled run is active" only from what the wrapper writes back (state file) — it cannot check beforehand |
| 4 | Outcome: "zobaczyć log" | Engine output reaches only the journal (`journalctl -t ai-digest-run`), visible through `ssh ad-ops runs` (last 30 `run:` lines, `deploy/ops/ad-ops-root` `cmd_runs`). `runs.db` holds fixed tokens only ("never engine output", schema header). No log file exists that the portal can read | The wrapper must write the manual run's output somewhere the portal mounts (its own state dir `portal-state`, or `root/data`), bounded in size, with secrets impossible by construction (the engine already redacts mail secrets; `fetch`/`build-digest` print none). `runs.db` keeps its no-free-text rule |
| 5 | Risk: "kolizja z timerem — wzajemne wykluczenie jest warunkiem" | Holds, and is sharper: a manual run holding the lock makes the 05:00 daily wait (up to 1800 s) and the Friday 06:00 build wait (up to 4800 s; `fetch` step timeout 900 s, `build-digest` 300 s). PRD: scheduled runs have precedence | Plan must state the precedence rule in wrapper terms: manual takes the lock without waiting (refuse when busy), and is refused (not queued) inside a window before a scheduled start so it can never delay one beyond its step timeout. See Autonomous decision 4 |
| 6 | Unknowns: — | Real unknowns exist: request channel (file vs. row), status/log file format, path-unit vs. timer pickup, how the portal shows "running" (S-02 follow-up #3), refusal copy | Research questions, and one owner-proof gap (Feasibility) |
| 7 | Kit: "Zbuduj digest teraz" is a preview ("Budowanie tworzy podgląd. Wysyłka wymaga osobnej akcji.") | `build-digest` is not a dry preview: it **claims** items into the current ISO week (`digest_items`), writes `digest/<week>.md`, and for an already-sent or send-started week adds nothing. It never sends | The "no send" half holds (manual build never calls `send`). The "preview" wording is a DESIGN-GAP: a manual build commits membership early for the current week (the same items the Friday build would claim; Friday appends). Plan keeps the kit copy only if research confirms membership is unchanged by an earlier build |
| 8 | Parallel with: S-03 … S-09 | S-03 done; S-04, S-06 wait for live F-02 backups (roadmap Backlog Handoff) | S-08 runs alone in this run. Backlog Handoff marks it ready "yes", but see `## Risks` › first writes |
| 9 | FR-015 "te same operacje silnika co wiersz poleceń" | `src/core/cli.ts` commands `fetch` and `build-digest`; the wrapper's `step` runs them in the engine image with `secrets.env` | The manual run calls the **same CLI command in the same engine container** via the wrapper (no portal copy of engine logic, no in-process engine call from the portal) |
| 10 | Test plan covers the slice | `context/foundation/test-plan.md` is phase-1 only; no portal risk ids (S-02 follow-up #1 open) | Plan names risks descriptively (never parallel with a timer; the request file is untrusted input to root; no secret in the log; refusal visible) |
| 11 | Portal live on the server | `scripts/prod-verify.sh` on `f78356f` gave the notice `portal=missing` (run log 2026-11-14): § 16 steps not yet done by the maintainer | Even the read-only portal is not live yet; S-08's server half adds more maintainer steps behind § 16 |

### Migration expected?

**Not in `ai-digest.db`** (engine track stays at 8): the manual run uses the existing `fetch`/`build-digest`.
**Likely one in a side track**, chosen in research/plan:
- `runs.db` 0002 adding a manual mode (table rebuild for the `CHECK`), recorded by `record-run`; tolerance cost: the
  S-02/S-03 portal image opens `runs.db` read-only with the exact-length check, so after a rollback it shows the runs
  panel "unavailable" (no crash), and an older `record-run` refuses the newer file (a line, never an alarm). The
  `read-only.ts` header claim "the previous image never opens `runs.db`" is no longer true since S-02 shipped.
- or no `runs.db` change: manual runs recorded only in the wrapper's state file in `portal-state` (disposable, like
  `portal.db`), keeping `runs.db` for scheduled runs.
- `portal.db` (0002) only if the request/history is kept as rows; a file request needs none.

### Feasibility

How a portal-triggered run would start on the server (candidate, for research to confirm):
1. The portal (Server Action behind `requireSession`) writes one request file atomically (temp + `rename`) into its own
   state dir (`/srv/ai-digest/data/portal/…` = host `/opt/ai-digest/portal-state/…`), content from a fixed grammar
   (`fetch|build-digest` + a request id). It never writes `ai-digest.db`.
2. A root `ai-digest-manual.path` unit (`PathExists=`/`PathChanged=` on that file) starts `ai-digest-manual.service`
   → `ai-digest-run manual`. The wrapper treats the file as untrusted (uid-1000 dir: no symlinks, regular file, size
   cap, strict regex, consumed before the run), then takes the **same `flock` on `/opt/ai-digest/.run.lock`** without
   waiting (`flock -n`): busy → state `refused reason=scheduled-run-active`; inside a window before a scheduled start →
   `refused reason=schedule-soon`; else runs the one engine step through the existing `step` function (engine image,
   `secrets.env` only for `fetch`), writes a bounded log and a fixed-grammar state file back into `portal-state`, and
   records the run (`record-run`).
3. The portal polls the state file by request id (refresh reconnects, kit contract) and shows queued → running →
   done/partial/failed/refused with the reason.

Rejected: a Docker socket in the portal (root-equivalent); the portal running the engine in-process (no
`YOUTUBE_API_KEY`, makes the portal a writer of `ai-digest.db`, cannot take the wrapper's lock); a minute timer polling
for requests (latency, journal noise); a socket-activated root service (larger root attack surface).

What the run can prove: the wrapper `manual` mode in `AI_DIGEST_RUN_DRY_RUN=1` with a fake `docker` on
`AI_DIGEST_RUN_TEST_PATH` (Vitest, `deploy/systemd/ai-digest-run.test.ts` pattern), including lock contention against a
held `flock`; the new units with `systemd-analyze verify` in `deploy/ops/install-ops.test.sh` (`units.test.ts`); the
portal side (request write, state/log read, refusal copy) with Vitest and Playwright against a fake engine root.
What it cannot: a path unit actually firing, the real lock against a live timer, the engine container started by
root on the server, the log reaching the portal there — that needs installing and enabling units and triggering
engine runs on the server, which this run is forbidden to do, and the portal itself is not yet live (`portal=missing`).

PROVABLE IN RUN: no — the trigger and the mutual exclusion live in new root systemd units and a new wrapper mode on the server; the run can prove them only in dry-run/container tests, never end-to-end, because installing/enabling units and triggering engine runs on the server is the maintainer's step (runbook §§ 15–16), and the portal is not yet enabled there.

### Design kit binding (profile § 6)

Bound (read-only source; `designs/` never committed):
- **Dashboard actions and log:** `designs/docs/SCREENS.md` § „Dashboard `/`” (buttons „Pobierz teraz” and „Zbuduj
  digest teraz” as distinct actions; manual build never silently sends; the interaction contract idle → queued →
  running → success / partial success / failed; conflicting actions disabled while active; an existing run shown
  instead of a duplicate; refresh reconnects by run id; no progress percentages; log disclosure „Dziennik przebiegu”
  open after a manual start, max-height 256 px, mono 13 px, copyable; secrets redacted server-side; announce state
  transitions only; failures keep „Zobacz dziennik”).
- **Sketch:** `Dashboard` in `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx` (section `dashboard`,
  route `/`): `Button variant="outline"` „Pobierz teraz”, `Button` „Zbuduj digest teraz”, helper „Budowanie tworzy
  podgląd. Wysyłka wymaga osobnej akcji.”, `<details open>` „Dziennik przebiegu” with `<pre class="max-h-64 …">`,
  running text „W toku”.
- **Components:** `src/components/ui/button.tsx` (already copied), tokens `src/app/globals.css` only; S-02's
  `RunSummary` (`src/app/dashboard/run-summary.tsx`) for the last result.

DESIGN-GAPs (no kit view or copy; `DESIGN-GAP` comment in code, minimal neutral wording, never invented beyond it):
1. **Refusal reasons** (the precedence rule): copy for "a scheduled run is in progress" and "a scheduled run starts
   soon" — the kit has no conflict state at all.
2. **Queued / waiting for the server** copy (request written, wrapper not yet started) and **state not available**
   (manual mechanism not installed on the server: no state file ever appears).
3. **Partial / failed** wording for a manual run (the kit shows only „Zakończono”), and the log's truncation marker.
4. **„podgląd” for build** (claim #7): whether „Budowanie tworzy podgląd” stays true for the engine's `build-digest`.
5. **Scheduled run in progress** on the dashboard (S-02 follow-up #3: no `started` row; the kit's „W toku” applies to
   manual runs only).

### Follow-ups whose `Trigger:` names S-08 / manual-run-with-log

Archives dated 2026-11-07…11 use **M-1** slice IDs; their `Trigger: S-08` meant M-1's S-08 (`failed-item-retries`,
archived 2026-11-11) and are all marked closed by it.

| Follow-up | Trigger | Take |
|---|---|---|
| run-and-source-status #3: no `started` row, a run in progress is invisible until it ends | S-08 | **In (manual half)**: the manual run's state file gives the portal a live „W toku” for manual runs. Scheduled-run "running" (a `started` row from the wrapper) is **in if cheap**: the wrapper already holds the lock and could write the same state for scheduled modes; plan decides, otherwise it stays open with DESIGN-GAP 5 |
| run-and-source-status #8: `ad-ops-root` `cmd_runs` keeps 30 `run:` lines; each run adds a `record=` line | next change to `cmd_runs`, or S-08's run log | **In (light)**: manual runs add `run: mode=manual …` lines to the same journal tag, so `cmd_runs` history shrinks further; plan either raises the line count or filters `record=` lines, and adds manual lines to the `ssh ad-ops runs` view (the CLI fallback, FR-015) |
| video-verdict-summary #4, video-transcripts #1 / #10 / #12, observability-fixes #5 / #23, markdown-weekly-digest #3 / #4 | (M-1) S-08 | **Out**: M-1 IDs, closed by `failed-item-retries`; markdown-weekly-digest #4's remaining half is the `[human]` row 4.13, not this slice |
| db-offsite-backup #1: `backup=not-enabled` never alarms | S-04 or S-06 planning | **Out (watch)**: not named for S-08, but S-08 is the first slice whose action causes writes; see `## Risks` |

### Risks

- **First portal-caused writes vs. § 17 backups.** The maintainer's rule: first portal writes wait for the § 17
  backups. S-08 **counts** as such: the portal does not write `ai-digest.db` itself, but its action makes the engine
  write it at a time the owner chooses (a manual `fetch`, an early `build-digest` claim). Repo state: F-02 is done in
  code (`ai-digest-run backup`, `ai-digest-backup.{service,timer}`, `deploy/ops/ad-backup`, `deploy/home/`) but
  **idle**: runbook § 17 says "Do kroku 8 kopia jest nieaktywna", the Friday check prints `backup=not-enabled`, and the
  roadmap's F-02 row lists owner rows 5.8–5.15 (restore drill 5.14) as pending; nothing in the repo records them done.
  Mitigation: the writes are the same operations the timers already run daily, the server half goes live only through
  the maintainer's install/enable steps, and the runbook step that enables the manual path is ordered after § 17 step 8
  and the restore drill. The orchestrator's parking rule decides whether the slice ships before that.
- **Root reads a uid-1000 file.** The request file is untrusted input to a root wrapper (same class as F-02
  follow-up #6, path swaps under `backup-staging`): no symlink following, fixed names, strict grammar, size cap.
- **Starving or delaying a scheduled run** (precedence): bounded by refuse-when-busy plus a no-start window before
  scheduled starts and the existing step timeouts.
- **Log content**: engine output is the owner's own data but must never carry a secret; bounded size, written only by
  the wrapper.
- **Shared server resources**: one manual run at a time, under the same lock as scheduled runs, so no new concurrency.

## Autonomous decisions

1. **Next step `/10x-research`, not the skill's default `/10x-plan`.** Chosen: the step prompt fixes it, and the
   server-side mechanism (request channel, path unit vs. alternatives, state/log format, precedence window) needs
   repo-grounded investigation. Rejected: `/10x-plan` (mechanism unproven); `/10x-frame` (the outcome is clear; the
   doubt is feasibility, recorded here). Would change: nothing within this run.
2. **The manual run is started by a root systemd path unit picking up a portal-written request file, run through a new
   wrapper mode under the existing `flock`** (candidate for research, not a plan). Chosen: the only option that keeps
   the portal without Docker, systemd, secrets or engine writes, and reuses the one lock the timers already share.
   Rejected: Docker socket, in-process engine call, polling timer, socket-activated root service (see `## Feasibility`).
   Would change: research finding a systemd or permission constraint that makes a path unit on a uid-1000 directory
   unsafe (then a root-owned spool dir with a narrow writer, or the slice parks).
3. **PROVABLE IN RUN: no.** Chosen: the end-to-end proof requires installing/enabling units and triggering engine runs
   on the server, forbidden to this run; the portal is not even enabled there yet. Rejected: claiming dry-run tests as
   end-to-end proof. Would change: the maintainer installing the units and running the manual path once (a `[human]`
   row), or a local booted-systemd container proof accepted as sufficient by the owner.
4. **Precedence = refuse, not wait.** A manual run takes the lock with `flock -n` and is refused when the lock is busy
   or a scheduled start is near; it never queues behind a timer. Chosen: PRD allows "czeka albo odmawia"; refusing
   keeps the portal request short-lived, gives a visible reason at once, and can never delay a scheduled run beyond
   today's waits. Rejected: waiting on the lock (a held request across a scheduled run; the owner waits blind).
   Would change: the owner preferring a queued manual run that starts after the timer finishes.
5. **No `ai-digest.db` migration; a side-track change only if research needs it** (`runs.db` 0002 for a manual mode,
   or no change with manual history in `portal-state`). Would change: research showing the dashboard must list manual
   runs beside scheduled ones from one store (then `runs.db` 0002 with its stated tolerance cost).
6. **S-08 counts as the first portal-caused write** and the § 17 backup state is recorded as a risk, not a blocker for
   research/plan. Chosen: the step prompt asks for the state, and the orchestrator parks after plan-review anyway when
   the slice is not provable. Rejected: stopping now (the research and plan are useful whenever the owner enables it).
   Would change: the owner confirming § 17 done (rows 5.8–5.15) or explicitly exempting engine-run writes.
7. **Follow-ups in/out as tabled.** Would change: the plan not touching `cmd_runs` (then #8 stays open).
8. **No roadmap status edit in this step** (`/10x-new` precedent). Title from the roadmap outcome; no intent string.
