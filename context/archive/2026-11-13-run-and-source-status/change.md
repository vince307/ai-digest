---
change_id: run-and-source-status
title: Stan ostatnich przebiegów, źródeł i tego, co czeka — w portalu, bez logowania na serwer
status: archived
created: 2026-11-13
updated: 2026-11-13
archived_at: 2026-11-13T22:13:59Z
---

## Notes

Roadmap M-2, slice **S-02** (`context/foundation/roadmap.md` § Slices › S-02, Backlog Handoff row S-02; the
milestone's north star). Outcome: after login the owner sees the state of the last runs (daily, Friday, check) with
their result and errors, the state of every source, and what waits for a transcript or a summary — without logging
in to the server. PRD refs (`context/foundation/prd-v2.md`): FR-002 (the view), US-01 (state without a terminal;
the item half is S-03), FR-014 (Friday digest and daily runs keep running from the timers without the portal),
FR-015 (the portal calls the same engine operations as the CLI, no copy of their logic), Success Criteria › Primary
step 2 (first increment, read-only), Constraints › Kompatybilność danych (forward-only, the previous image tolerates
it), Wymagania jakościowe na granicy portalu (no state without a session; < 1 s; readable on a phone).

Read-only slice: no action buttons. „Pobierz teraz” / „Zbuduj digest teraz” and the run log disclosure of the kit's
dashboard are S-08 (`manual-run-with-log`); the item list is S-03.

### Roadmap claim vs repo now (checked 2026-11-13 on `feat/run-and-source-status` at `c1409ce`)

Since the roadmap was written: F-01, F-02, S-01 shipped, plus fix slices portal-backup-watch, portal-proc-lookup,
portal-login-readiness and portal-readiness-classify (main `c1409ce`). Production portal unit installed, not enabled
(runbook `deploy/README.md` § 16 is the maintainer's).

| Roadmap claim (plan-time) | Repo now | Correction |
|---|---|---|
| Prerequisite S-01 | Done (archived `2026-11-13-owner-login-link`): `src/proxy.ts` gates every path except `/login`, `/login/verify`, `/api/health*`; `src/app/session.ts` `requireSession`; root page `src/app/page.tsx` is only the mark, wordmark and „Wyloguj” (DESIGN-GAP comments) | None. S-02 replaces the root page `/` with the dashboard; the gate already protects it (no new route exception) |
| Baseline: "brak zapisu przebiegów (są tylko w dzienniku systemowym)" | Still true. Run outcomes exist only as wrapper lines `run: mode=<daily\|friday\|check\|backup> …` (`deploy/systemd/ai-digest-run.sh` `step`, `finish`, `mode_daily` `alert=yes reasons=…`/`alert=no`, `mode_check` `timer_line`/`stamp_line`/`portal_line`) in the journal, plus root-owned stamps `/opt/ai-digest/last-daily-ok`, `last-backup-ok` outside the engine root. `ssh ad-ops runs` (`deploy/ops/ad-ops-root` `cmd_runs`) reads the journal and `systemctl show` | The portal container may never read the journal, `systemctl` or the stamps, and never calls ssh. The run record must be written by the run itself into storage the portal can read (see "Where run state comes from") |
| Risk: "silnik musi zacząć zapisywać przebiegi tam, gdzie portal je czyta … z tolerancją poprzedniego obrazu przy cofnięciu wdrożenia" | `src/core/db/open.ts` `migrate` throws `DB_TOO_NEW` when `user_version` > files shipped. The previous image (`c1409ce`, 8 engine migrations) would therefore refuse an `ai-digest.db` at version 9: after a rollback every engine step exits 2 (same known gap as 0006–0008; owner-login-link follow-up #2 never wrote a policy down) | A migration 0009 in `ai-digest.db` is **not** tolerated by the previous image. The slice keeps rollback safety by storing run records where the previous image never looks (Autonomous decision 2) |
| Implicit: the portal can read the engine data | `mode_portal` mounts only `$APP_DIR/portal-state` at `/srv/ai-digest/data/portal` (never `$APP_DIR/root`; header comment and `PORTAL_FLAGS` test-pinned against `scripts/image-smoke.sh` `portal_flags`); the portal opens only `portal.db` (`src/core/db/portal-auth.ts`) | New: a read-only mount of the engine root (or of `data/` plus `sources.yaml`) into the portal container, and a read-only open of `ai-digest.db` that never runs `openDatabase`/`migrate` (owner-login-link #1). SQLite WAL read through a read-only bind mount needs proof (the `-shm` file must be writable or the open must be `immutable`, which is unsafe while the engine writes) — research question. The wrapper change reaches the server only by the maintainer's reinstall of `deploy/` (runbook § 15/§ 16) |
| Outcome: "stan każdego źródła" | `source_health` (migration 0008, `src/core/db/source-health.ts`): per source `kind`, `last_checked_at`, `last_ok_at`, `problem` (`failed`/`empty`), `problem_since`, `last_reason`; store exposes only `record` and `failing(prev)`. A source added but never fetched has no row; removed ones are pruned. The source list itself is `sources.yaml` (`src/core/config/sources.ts` `loadSources`) | A read method listing every source joined with `sources.yaml` (never-checked = its own state). Per-source counts (new items, last item) come from `items` |
| Outcome: "to, co czeka na transkrypt lub streszczenie" | Already computed for the CLI: `transcripts.ts` `waitingVideos(now)`, `countExhausted()`; `summaries.ts` `waitingForSummary()`, `countNoTranscript()`, `waitingPosts()`, `countExhausted()`, `countPostsExhausted()`; `ATTEMPT_LIMIT`, `STUCK_AFTER_MS` in `attempts.ts`; `digests.ts` `eligible(now)` (held count, oldest) | Reuse these store functions (FR-015, AGENTS.md "same engine operation"), never re-implement the waiting rules in `src/app/` |
| Outcome: "z wynikiem i błędami" | Errors per step exist only as journal text; per-item failure reasons are in the DB (`transcripts.detail`, `summary_failures.reason`, `source_health.last_reason`) | The run record carries mode, start/end, exit, `alert` and its `reasons` (the wrapper's fixed vocabulary) and per-step exits — never raw engine output (secrets redaction stays where it is; test-plan risk #7) |
| Parallel with: S-03, F-02 | F-02 done; S-03 not started | S-02 makes the engine-DB read decision S-03 inherits (Backlog Handoff row S-03 says so) |
| Kit copy source = `designs/docs/SCREENS.md` | § „Dashboard `/`” + sketch `Dashboard` exist, but cover one "Ostatni przebieg", schedule, counts, actions and a log; nothing on per-source state or a waiting queue | DESIGN-GAPs below; S-08 parts out of scope |
| Test plan risks | `context/foundation/test-plan.md` is phase-1 only (#1–#7); #3 (held items after the attempt limit) and #7 (no secrets in logs/mail) touch this view | No S-02 risk id; plan names risks from the PRD (no state without a session; state matches the engine's own counts) and records the gap; `/10x-test-plan --refresh` stays the maintainer's (owner-login-link #4) |

### Where run state comes from (settled for this slice)

In the engine DB today (readable by a portal with a read-only open):
- `source_health` — the last `fetch` outcome per source (failed/empty/ok, since when, reason);
- `items` (+ `seen_at`), `transcripts` (status, attempts, `last_attempt_at`, `detail`), `summaries`,
  `summary_failures` (attempts, reason), `post_texts` (`complete`), `digests` (`built_at`, `send_started_at`,
  `sent_at`), `digest_items` — enough for "what waits", "held / exhausted", "last digest built/sent".

Only in the journal / host files (not readable by the portal):
- the run itself: which mode ran, when, its exit, `alert=yes|no reasons=…`, per-step exits and seconds, skipped
  steps (`transcripts skipped`, `send skipped`), `missed`/`late` lines;
- the check's liveness results (timers enabled/active, `daily_ok`/`backup_ok`/`pull_ok` stamp ages, `portal=` line);
- the timers' next elapse (`systemctl show`, only `ad-ops runs` reads it).

So **yes: the slice needs the run to record its outcome where the portal reads it.** The writer is the wrapper's
run (it alone knows the mode-level result, the alert decision and the check's liveness lines) through a new engine
CLI command run in the engine container (uid 1000, same mount as every step, no secrets), so all SQLite writes still
go through `src/core/db/` stores. A failure to record never changes the run's exit or its alert (FR-014: scheduled
behaviour unchanged) and is printed as one `run: mode=… record=failed` line. Exact command shape, the per-step vs
per-mode split and the wrapper call site are research/plan.

### Migration expected?

**Yes, but not in the engine track.** Profile § 4 + AGENTS.md "Database access" require forward-only migrations
that the current **and the previous image** tolerate; an engine-track 0009 in `ai-digest.db` is not tolerated by
`c1409ce` (`DB_TOO_NEW`). Expected: a separate run-record SQLite file with its own forward-only track
(`openDatabase(path, migrationsDir)` already supports tracks; precedent `portal.db` + `src/core/db/portal-migrations/`,
accepted by the owner as S-01 deviation 5.12), `0001_<name>.sql`, new tables only, written by the engine command,
read read-only by the portal. The previous image never opens it, so a rollback leaves engine steps working and only
the dashboard's run history stale. `ai-digest.db` stays at version 8 in this slice. Whether the file is backed up by
F-02 `backup` (it is history, not content) is a plan decision.

### Design kit binding (profile § 6)

Bound (read-only source; `designs/` never committed):
- view: `designs/docs/SCREENS.md` § „Dashboard `/`” and the sketch `Dashboard` (section id `dashboard`, title
  „Przegląd”, route `/`) in `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx`; contract
  `designs/DESIGN.md` (layout specifications, density, Empty/Loading state rows, Don't #4 "no wall of KPI tiles");
- layout: two text columns at ≥768 px (stack below), counts as one wrapping sentence between `border-y` rules,
  dates in Europe/Warsaw with the timezone shown, max width 1440 px, gutters 16/24/32 px;
- copy keys: „Przegląd”, „Następny digest”, „Ostatni przebieg”, result words „Zakończono / częściowy / błąd”,
  the counts sentence („nowych / warto obejrzeć / przejrzeć / pomiń / bez werdyktu”, „nowych” = received in the
  interval, not publication date), the sub-line pattern „1 materiał bez transkryptu; pozostałe przetworzone.”,
  „Europe/Warsaw · pobieranie codziennie o 07:00”; status announced in one `role="status"` region;
- components to copy into `src/components/` (S-01 pattern, header naming the source): `TopNav` + `ReadingDeskMark`
  (`designs/src/components/reading-desk/top-nav.tsx`, `appNavigation`), `EmptyState`, `LoadingState`, `SourceAvatar`
  (`designs/src/components/reading-desk/primitives.tsx`), existing `src/components/ui/button.tsx`;
- tokens: `src/app/globals.css` only, no raw hex.

Not bound here (S-08): „Pobierz teraz”, „Zbuduj digest teraz”, „Dziennik przebiegu” disclosure, queued/running
interaction contract.

DESIGN-GAPs (no kit view or copy; a `DESIGN-GAP` comment in code, never invented beyond minimal neutral wording):
1. three run kinds (dzienny, piątkowy, kontrola) — the kit shows a single „Ostatni przebieg”;
2. run error detail (alert reasons, failed/skipped step) without the log disclosure — kit has only „Zobacz dziennik” (S-08);
3. per-source state list (ok / failed / empty / never checked, since when, reason) — the kit's Settings „Źródła
   compact source rows” are management rows (S-06) with no state copy;
4. the waiting queue (waiting for transcript, for summary, posts, exhausted after the attempt limit, held for the
   digest) — kit has only the one sub-line;
5. "engine busy" (`SQLITE_BUSY`) vs "data unavailable" (no mount / file missing / newer DB) states — AGENTS.md
   requires a visible busy state; kit has only `LoadingState` (portal-login-readiness OB-52);
6. no run recorded yet (fresh install, or a wrapper not yet reinstalled) — `EmptyState` pattern exists, copy does not;
7. „Następny digest” schedule source: the portal cannot read `systemctl`; whether it shows the fixed timer schedule
   (`deploy/systemd/*.timer` `OnCalendar`) as text or omits it is a plan choice;
8. TopNav links to routes not built yet (Materiały S-03, Digesty FR-004 parked, Udostępnione S-05, Ustawienia S-06),
   and the S-01 „Wyloguj” placement inside the kit's nav.

### Production risks

1. **First engine-DB read by the long-running public process.** A read transaction held open blocks WAL checkpoints
   (the WAL grows during a long engine write); keep reads short, never across an await; `busy_timeout` and a visible
   busy state, never a 500. The portal must never migrate or create `ai-digest.db` (a read-write open by mistake
   would let the portal apply engine migrations right after a deploy).
2. **Read-only mount of the engine root.** Widens the public container's view: `sources.yaml`, digests, all item
   text. Mount read-only and only what the view needs; `secrets.env` lives in `$APP_DIR`, not in `root/`, and must
   stay out of the mount (research confirms the layout).
3. **Wrapper change under the scheduled runs.** The record call must not change exits, alerts, lock timing
   (`mode_check` time budget comment: 560 s of 600 s already used) or the daily stamp; a wrapper newer than a
   rolled-back image (no record command) must degrade to `record=failed`, not to an alarm storm. Reaches the server
   only with the maintainer's reinstall (runbook § 15), so S-02 ships inert until then (like F-01, S-01).
4. **Rollback.** Covered by Autonomous decision 2 (separate track); readiness (`/api/health/ready`) and
   `prod-verify` stay as they are (owner decision, PR #68).

### Follow-ups whose `Trigger:` names S-02 / run-and-source-status

Archives dated 2026-11-07…11 use **M-1** slice IDs; their `Trigger: S-02` means M-1's S-02, not this slice, except
where the text names the portal.

| Follow-up | Trigger | Take |
|---|---|---|
| owner-login-link #1: open `ai-digest.db` read-only, never via `openDatabase`; decide the mount of `/opt/ai-digest/root` | S-02 | **In** — the core of this slice |
| owner-login-link #6 / portal-readiness-classify (re-trigger): one `portal.db` handle per process in `src/core/portal/login.ts` (opened + migrated per request today) | S-02 | **In** — S-02 adds a second per-request database; one handle-per-path helper serves both |
| owner-login-link #2 / portal-readiness-classify (re-trigger): newer-database tolerance policy not written down | S-02 | **In as a decision** — write the policy (engine track still throws `DB_TOO_NEW`; run-record track is new; portal reads the engine DB without a version gate beyond refusing an unknown schema). Code change to `migrate` only if the plan finds it necessary |
| portal-login-readiness / portal-readiness-classify F3: `portalLog` dedup map in `src/core/portal/log.ts` never evicts | S-02 | **In** — S-02 adds new portal log keys (engine DB busy/unavailable); a bounded map is a few lines in the file it touches |
| portal-login-readiness OB-52: `unavailable` vs `busy` copy | S-02 | **In** — same states as DESIGN-GAP 5 for the engine DB; login-page wording changes only if the plan shares the component |
| audit-fixes-batch #4 PL-3: no `APP_SHA` in the image; pin bad output to a deploy | S-02 (first portal view of engine runs) | **In, narrowed** — each run record stores the wrapper's `app_tag`, shown on the run; `Dockerfile` `ARG APP_SHA` stays out (the scheduled path already knows the tag) |
| portal-login-readiness OB-54: login throttle counts failed sends | S-02 | **Out** — login flow, not this view; re-trigger: next change to `src/core/portal/login.ts` throttle |
| portal-login-readiness OB-55: `APP_TAG` in the portal env | S-02 | **Out** — owner decision: readiness/alarms unchanged; the `portal: start tag=` line already carries it. Re-trigger: S-08 |
| portal-login-readiness OB-56: no client context / Caddy access log | S-02 or `deploy/caddy/` | **Out** — access observability, not the status view; re-trigger: next change under `deploy/caddy/` |
| portal-login-readiness OB-57: `uncaughtException` only logged | S-02 | **Out** — process supervision; owner keeps readiness/alarms as they are. Re-trigger: next portal-supervision fix slice |
| first-video-fetch "Check what the first live run did not show" | first `upcoming`/`live` video, or (M-1) S-02 | **Out** — M-1 ID; condition trigger stays |
| first-video-fetch "Stale handle cache" | (M-1) S-02 | **Out** — M-1 `add-source` slice; S-06 (portal sources) is the natural owner now |

## Autonomous decisions

1. **Next step `/10x-research`, not the skill's default `/10x-plan`.** Chosen: the step prompt fixes it; the slice
   crosses `src/app` (dashboard), `src/core/db` (read-only engine open, new run-record track, source list read),
   a new engine CLI command, `deploy/systemd/ai-digest-run.sh` (record call, `mode_portal` mount), the image smoke
   flags, Playwright and the runbook. Rejected: `/10x-plan` (no code map for the WAL/read-only mount question),
   `/10x-frame` (scope is clear). Would change: nothing within this run.
2. **Run records go to a separate SQLite file with its own track, not engine migration 0009.** Chosen: AGENTS.md
   and profile § 4 require that the previous image tolerates the schema; `migrate` in `c1409ce` throws `DB_TOO_NEW`
   on version 9, so 0009 would break every engine step after a rollback; a file the previous image never opens is
   rollback-safe by construction, and the owner already accepted the same shape for `portal.db` (S-01 row 5.12).
   Rejected: (a) 0009 in `ai-digest.db` accepted like 0006–0008 (breaks the stated rule); (b) a JSON status file
   written by the root wrapper (bypasses `src/core/db/` stores and leaves S-08 without a DB record);
   (c) portal reads journal/stamps (forbidden). Would change: research showing a shared transaction between run
   records and engine data is needed (then 0009 plus a written tolerance policy), or the owner preferring 0009.
3. **The wrapper's run is the writer, through an engine command; recording never alters exits or alerts.**
   Chosen: only the wrapper knows the mode-level outcome (alert decision, check liveness). Rejected: each engine
   command recording itself only (misses `alert`, skipped steps and the check); the portal inferring runs from
   `source_health`/`digests` timestamps (no Friday/check result). Would change: research finding the per-command
   record covers FR-002 well enough to leave the wrapper's call to S-08.
4. **Read-only slice; S-08 actions and log stay out; root page `/` becomes the dashboard.** Chosen: PRD Success
   Criteria (first increment is read-only), roadmap S-08 scope. Would change: an owner request to merge S-02 and S-08.
5. **Follow-ups in/out as tabled.** In: the ones that touch the same files or the same read decision. Out: login
   flow, supervision and access-log items (owner decision PR #68: readiness/alarms stay as they are). Would change:
   the plan touching `login.ts` throttle or `deploy/caddy/` anyway (then the matching item rides along).
6. **No roadmap status edit in this step.** `/10x-new` does not change roadmap status (the S-01 precedent kept
   `proposed` until `/10x-archive`); nothing to commit for the roadmap. Would change: an orchestrator rule to mark
   slices in progress.
7. **Title from the roadmap outcome**, no intent string was passed. Would change: an owner-supplied intent.
