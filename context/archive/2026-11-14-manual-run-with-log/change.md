---
change_id: manual-run-with-log
title: Ręczne pobranie lub budowa digestu z portalu z dziennikiem, nigdy równolegle z harmonogramem
status: archived
created: 2026-11-14
updated: 2026-11-17
archived_at: 2026-11-17T21:49:06Z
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

### Roadmap claim vs repo now (re-checked 2026-11-17 on `feat/manual-run-with-log` at `5f16481`)

Since the first check (2026-11-14, `f78356f`): S-04 `item-chat`, S-05 `team-summary-share`, S-06 `portal-sources`,
S-07 `filters-prompts-model`, `portal-landing-page`, two audit-fix changes (`portal-audit-fixes`,
`chat-share-obs-fixes`, `audit-fixes-ob158`) and `usage-metering` shipped; `main` (`e30c22d`) was merged into this
branch as `5f16481`. Every row below was re-verified against the files named in it; the 2026-11-14 table is replaced.

| # | Roadmap claim (plan-time) | Repo now (2026-11-17) | Correction |
|---|---|---|---|
| 1 | Prerequisite S-02 ("korzysta z zapisu przebiegów") | Done and unchanged: `runs.db` still one migration (`src/core/db/runs-migrations/0001_runs.sql`, `CHECK (mode IN ('daily','friday','check','backup'))`), `src/core/run-record-run.ts` `MODES` the same four; `record_run` in `deploy/systemd/ai-digest-run.sh` returns early for any other mode | Holds. Recording a manual run in `runs.db` still needs a 0002 (the plan keeps "no 0002", decision 4) |
| 2 | Outcome: "uruchomić z portalu pobranie lub budowę digestu" | Portal still cannot start an engine run: `PORTAL_FLAGS` gained tmpfs homes, `CLAUDE_CONFIG_DIR`, `--memory 1g --cpus 1`, `AI_DIGEST_ENGINE_ROOT=/srv/engine`, but no Docker socket, no systemd, `portal.env` only (now also `CLAUDE_CODE_OAUTH_TOKEN`, `YOUTUBE_API_KEY` as owner options, never `secrets.env`). Wrapper modes unchanged (`daily|friday|check|portal|portal-stopped|backup|alert`) | Holds: a root-side pickup is still required. The portal now **writes** into `root/data` (`chat.db`, `share.db`, `settings.db`, `usage.db`, `data/sources.yaml`), so the slice is no longer the first portal write path (see row 12) |
| 3 | "nigdy równolegle z harmonogramem (czeka albo odmawia)" | Same `flock` on `$APP_DIR/.run.lock`, same waits. **New:** `lock()` now also sweeps leftovers and calls `write_marker`, which writes `$APP_DIR/root/data/run-active` (`mode=<m> started=<epoch>`, tmp + mv, 644) for every locked mode; `cleanup` removes it (`MARKER_WRITTEN`). The portal reads it through `src/core/chat/guards.ts` `runActiveMarker` (per-mode `STALE_AGE_MS`) to refuse chat turns, share generations and previews | Exclusion still lives in the wrapper. The portal **can now see** a scheduled run before refusing (run-active), which the plan's own `state/scheduled` marker duplicates — plan drift D1 |
| 4 | "zobaczyć log" | Unchanged: engine output only in the journal; `runs.db` fixed tokens only. `ssh ad-ops runs` (`deploy/ops/ad-ops-root` `cmd_runs`) was rewritten: one 14-day journal read, a tail **per mode** (`daily:20 check:14 friday:6 backup:8 alert:6`), plus a portal-line allowlist | The wrapper must still write a bounded log the portal mounts. `cmd_runs` change is now "add `manual:<n>` to the spec list", not the plan's "regex + drop `record=` + keep 30" — drift D3 |
| 5 | Risk: kolizja z timerem | Holds. Timers unchanged (03:30 backup, 05:00 daily, Fri 06:00 friday, 09:15 check). The portal also has `QUIET_WINDOWS` (`src/core/chat/guards.ts`) mirroring them with margins | Root-side window stays the authority; the portal may reuse `QUIET_WINDOWS`/`runActiveMarker` to disable the buttons ahead of the wrapper (drift D2) |
| 6 | Unknowns: — | Answered by research/plan (path unit on a root spool, name-only requests, state/log files, polling) | None |
| 7 | Kit: „Budowanie tworzy podgląd” | `src/core/run-build-digest.ts` still claims items and writes `digest/<week>.md`; owner accepted the replacement copy (plan Progress 4.11, 5.8 (f), 2026-11-14) | Closed by owner decision |
| 8 | Parallel with S-03 … S-09 | S-03…S-07 done; S-09 `proposed`; roadmap S-08 `planning` | S-08 runs alone in this run |
| 9 | FR-015 same CLI operation | `src/core/cli.ts` `fetch` / `build-digest` unchanged in shape; `fetch` now reads the effective `data/sources.yaml` (`resolveSources`) and S-07 filters; neither makes a Claude call (no `usage.db` row) | Holds: the wrapper's `step` runs the same command |
| 10 | Test plan covers the slice | `context/foundation/test-plan.md` still has no portal risk ids | Holds: risks named in the plan, `[human]` 5.9 refresh |
| 11 | Portal live on the server | Portal public since 2026-11-14 (§ 16 done; maintainer record, outside the repo; the repo shows it indirectly: `scripts/prod-verify.sh` and `ad-ops status` grew `portal_ready=`/`portal_chat*` checks used at every ship since), prod runs `ai-digest-portal` with readiness lines; `scripts/prod-verify.sh` checks `portal=enabled` | Corrected: the portal is live; the manual path's units are still not installed (`PROVABLE IN RUN: no` stands) |
| 12 | (risk) first portal-caused writes wait for § 17 backups | F-02 done, restore drill 5.14 closed 2026-11-14 (`context/archive/2026-11-15-item-chat/change.md`); § 17 backups enabled 2026-11-14 (maintainer record, outside the repo); S-04…S-07 already write in `root/data` | Corrected: the backup precondition is met; the plan's "enable after § 17 steps 1–10" ordering is satisfied in fact, no longer a parking reason |
| 13 | Shared server resources | Unchanged; the wrapper is the only engine starter | Holds |

### Migration expected?

**Decided by the plan (2026-11-14), re-checked 2026-11-17: no migration in any track.** `ai-digest.db` stays at 8,
`runs.db` at 1, `portal.db` at its current length; manual history lives in the root-owned spool's state files. The
options weighed at `/10x-new` time, kept for the record:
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
engine runs on the server, which this run is forbidden to do (the portal itself is live since 2026-11-14).

PROVABLE IN RUN: no — the trigger and the mutual exclusion live in new root systemd units and a new wrapper mode on the server; the run can prove them only in dry-run/container tests, never end-to-end, because installing/enabling units and triggering engine runs on the server is the maintainer's step (runbook §§ 15–16); re-checked 2026-11-17: the portal is live, the manual units are not.

### Design kit binding (profile § 6, re-bound 2026-11-17)

Since the 2026-11-14 binding, profile § 6 moved the **visual** source to the owner's board of 2026-11-14 and
`context/archive/2026-11-14-portal-theme-refresh/theme-values.md`; `designs/` stays the source for screens and copy it
has, never for visual values.

Bound (read-only sources; `designs/` never committed):
- **Visual values:** the board's „Przegląd” screen (both themes) and the accepted screenshots in
  `context/archive/2026-11-14-portal-theme-refresh/screenshots/` with `reviews/visual-review.md` (7-state matrix);
  tokens only from `src/app/globals.css` (`:root, .light` / `.dark`, `@theme inline`); no literal colour and **no
  bracketed arbitrary value** in views (`scripts/ui-literals.test.ts`), so the kit's „mono 13 px” becomes an existing
  text token or a new token, never `text-[13px]`.
- **Copy and interaction contract:** `designs/docs/SCREENS.md` § „Dashboard `/`” (buttons „Pobierz teraz” and
  „Zbuduj digest teraz” as distinct actions; manual build never silently sends; idle → queued → running → success /
  partial success / failed; conflicting actions disabled while active; an existing run shown instead of a duplicate;
  refresh reconnects by run id; no progress percentages; log disclosure „Dziennik przebiegu” open after a manual start,
  max-height 256 px, mono, copyable; secrets redacted server-side; announce state transitions only; failures keep
  „Zobacz dziennik”).
- **Sketch (board lacks this section):** `Dashboard` in `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx`
  (section `dashboard`): `Button variant="outline"` „Pobierz teraz”, `Button` „Zbuduj digest teraz”, `<details open>`
  „Dziennik przebiegu” with a bounded `<pre>`, running text „W toku”.
- **Components:** `src/components/ui/button.tsx`; `src/components/reading-desk/primitives.tsx` `Card` (with `title`),
  `EmptyState`, `LoadingState`; `AppShell` unchanged (the section lives on `/`, no nav entry); S-02's `RunSummary`
  (`src/app/dashboard/run-summary.tsx`, which already owns the page's one `role="status"` region) for the last result.

DESIGN-GAPs (no kit view or copy; `DESIGN-GAP` comment in code, minimal neutral wording, never invented beyond it):
1. **Refusal reasons** (the precedence rule): copy for "a scheduled run is in progress" and "a scheduled run starts
   soon" — the kit has no conflict state at all.
2. **Queued / waiting for the server** copy (request written, wrapper not yet started) and **state not available**
   (manual mechanism not installed on the server: no state file ever appears).
3. **Partial / failed** wording for a manual run (the kit shows only „Zakończono”), and the log's truncation marker.
4. **„podgląd” for build** (claim #7): replaced by „Budowanie zapisuje digest bieżącego tygodnia. Wysyłka wymaga
   osobnej akcji.” (owner accepted 2026-11-14, plan Progress 4.11 / 5.8 (f)).
5. **Scheduled run in progress** on the dashboard (S-02 follow-up #3: no `started` row; the kit's „W toku” applies to
   manual runs only).
6. **Section heading** „Ręczny przebieg” and, added in P4, the four short answers when the portal itself refuses a start
   (`busy` „Poprzednie żądanie jeszcze trwa.”, `scheduled` „Trwa przebieg z harmonogramu.”, `io` „Nie udało się zapisać
   żądania.”, `not_installed` as in 2): `manual-copy.ts` `REQUEST_REFUSAL_COPY`.

### Follow-ups whose `Trigger:` names S-08 / manual-run-with-log

Archives dated 2026-11-07…11 use **M-1** slice IDs; their `Trigger: S-08` meant M-1's S-08 (`failed-item-retries`,
archived 2026-11-11) and are all marked closed by it.

| Follow-up | Trigger | Take |
|---|---|---|
| run-and-source-status #3: no `started` row, a run in progress is invisible until it ends | S-08 | **In, cheaper now**: manual runs via their state file; scheduled runs via the existing `root/data/run-active` marker (`write_marker`, read by `runActiveMarker`) — the plan's own `state/scheduled` marker is no longer needed (drift D1) |
| run-and-source-status #8: `cmd_runs` 30-line window over all modes | next change to `cmd_runs`, or S-08's run log | **Already fixed in substance** by `portal-audit-fixes` (OB-50: per-mode tails over 14 days), but the follow-up line is not marked closed. S-08 adds `manual:<n>` to the spec list and `manual_request` to the portal allowlist, then marks #8 `Closed by portal-audit-fixes (per-mode tails); manual tail added by manual-run-with-log` |
| chat-share-obs-fixes OB-119 (`run_active=stale` not in `ad-ops runs`) and portal-audit-fixes F4 (`docker:` head) | next edit of `cmd_runs` | **In if cheap** (conditional, as their own rows say): S-08 edits `cmd_runs`, so add `run_active=` to the portal allowlist; `docker:` already passes |
| video-verdict-summary #4, video-transcripts #1 / #10 / #12, observability-fixes #5 / #23, markdown-weekly-digest #3 / #4 | (M-1) S-08 | **Out**: M-1 IDs, closed by `failed-item-retries`; markdown-weekly-digest #4's remaining half is the `[human]` row 4.13, not this slice |
| db-offsite-backup #1: `backup=not-enabled` never alarms | S-04 or S-06 planning | **Out**: triggers already passed (S-04, S-06 shipped); backups are live, so the watch reason is gone |

### Risks

- **Portal-caused engine writes vs. § 17 backups — resolved 2026-11-17.** S-08 is no longer the first portal write
  path (S-04…S-07 write `chat.db`, `share.db`, `settings.db`, `usage.db`, `data/sources.yaml`); F-02's restore drill
  (5.14) closed 2026-11-14 and the § 17 backups run since (maintainer record). A manual run still makes the engine write
  `ai-digest.db` at a time the owner chooses — the same operations the timers run daily, backed up nightly. The runbook
  ordering ("enable after § 17 steps 1–10") stays in the plan as text, but is no parking reason.
- **Chat and manual runs share the run-active marker.** If `mode_manual` goes through the wrapper's `lock()` path,
  `write_marker` writes `mode=manual` and chat/share/preview refuse while a manual run holds the lock (desired: chat never
  runs beside an engine run). `STALE_AGE_MS` in `src/core/chat/guards.ts` has no `manual` entry (falls back to 4 h),
  and the E2E `item-chat.spec.ts` writes the same marker in the shared seeded root — both named in drift D1/D7.
- **Root reads a uid-1000 file.** The request file is untrusted input to a root wrapper (same class as F-02
  follow-up #6, path swaps under `backup-staging`): no symlink following, fixed names, strict grammar, size cap.
- **Starving or delaying a scheduled run** (precedence): bounded by refuse-when-busy plus a no-start window before
  scheduled starts and the existing step timeouts.
- **Log content**: engine output is the owner's own data but must never carry a secret; bounded size, written only by
  the wrapper.
- **Shared server resources**: one manual run at a time, under the same lock as scheduled runs, so no new concurrency.

## Plan drift after main merge

Read `plan.md` (reviewed 2026-11-14 against `f78356f`) against the code at `5f16481`. Each row names the plan place
(phase / section and symbol), what no longer holds, and the fix. **Verdict: `minor`** — the five phases, their drivers
(tdd, impl, tdd, impl, e2e), the root/portal contract (request names, state grammar, log bounds, masking, exit and mail
rules) and the no-migration decision all still hold; every drift is a substitution or a re-cited fact inside an existing
phase, which `/10x-plan-review` can fix in place.

| # | Plan place | Plan assumes | Repo now | Fix | Class |
|---|---|---|---|---|---|
| D1 | Critical Implementation Details › „Scheduled marker”; P1 tests (marker bullet) and contract; P3 `readManualStatus` `scheduled`, marker stale map; P3 pickup `writeMarker`/`clearMarker`; P4 `RunSummary` „Trwa: …”, `actionsDisabled` „fresh marker”; P5 marker test; decision 9 | A new `manual/state/scheduled` marker written by the four scheduled modes after `lock`, removed in `finish`/`die`/`cleanup`, with its own stale map from the `.service` files | `deploy/systemd/ai-digest-run.sh` `lock` already calls `write_marker` → `$APP_DIR/root/data/run-active` (`mode=<m> started=<epoch>`, best effort, `MARKER_WRITTEN`, removed in `cleanup`); the portal reads it with `src/core/chat/guards.ts` `runActiveMarker` (stale map `STALE_AGE_MS`). A second marker would be a second copy of one rule | Drop `state/scheduled` everywhere; the portal uses `runActiveMarker` (move it, or re-export it, to a module the dashboard can import without pulling chat stores, e.g. `src/core/status/run-active.ts`, and keep guards importing it). `mode_manual` takes its non-waiting lock through the same path so `run-active` reads `mode=manual` while it runs (chat refuses meanwhile, as AGENTS.md requires); add `manual` to `STALE_AGE_MS` (≈ `TimeoutStartSec` 25 min + margin). P1 marker tests become „`manual` writes and clears `run-active`”; the „existing outputs byte-identical without `manual/`” case stays | minor |
| D2 | P1 `lock` „non-waiting form”; Critical Implementation Details order (`flock -n` after the window checks) | `lock` = open fd 9 + `flock -w` | `lock` now also sweeps `.run-env.*`/`.run-out.*`/`.stamp.*` leftovers and writes the marker; `die "lock busy"` sets `LOCK_BUSY` (used by `record_run`) | The non-waiting variant must keep the sweep and `write_marker`, and must turn „busy” into `refused reason=scheduled-run-active` (exit 0), not `die`. Note `QUIET_WINDOWS` (guards.ts) as the portal-side mirror of the timers: optional pre-disable of the buttons, the root window stays the authority (no second copy of the 20/10-min values in the portal) | minor |
| D3 | P2 § 4 `cmd_runs` contract; decision 10; follow-up #8 close line | „the run regex adds `manual`, `record=` lines are dropped, the count stays 30” | `cmd_runs` reads the journal once over 14 days and tails **per mode** (`for spec in daily:20 check:14 friday:6 backup:8 alert:6`); the portal allowlist is a `sed -nE` list of fixed heads | Add `manual:<n>` (e.g. 10) to the spec list; keep `record=` lines (per-mode tails already bound them); add `manual_request` and `run_active=` (OB-119, conditional row) to the portal allowlist; `ad-ops.test.ts` `describe("runs")` cases follow the new shape. Follow-up #8 is closed by `portal-audit-fixes` in substance | minor |
| D4 | P4 Automated „`git grep -n '"use client"' -- src/app` lists only the login leaves and `manual-run.tsx`”; Current State „Client components exist only as login leaf forms. No `/api/` route other than health” | Few client leaves, one API family | 23 client files under `src/app` + `src/components`; API routes `items/[id]/chat`, `items/[id]/share`, `settings/preview`, `health` | Replace the criterion with „the new client leaf imports no `src/core`” plus an import test in the style of `src/app/usage-imports.test.ts` / `landing-imports.test.ts`; rewrite the Current State bullet | minor |
| D5 | P4 § 2 `<pre className="… text-[13px]">`; kit binding | Kit's „mono 13 px” as a literal class | `scripts/ui-literals.test.ts` forbids bracketed arbitrary values in views; profile § 6 moved visual values to the board + `theme-values.md` | Use an existing text token (`text-small` / `font-mono`) or add a token in `globals.css`; screenshot against the board's „Przegląd” in both themes (P4 `[visual]` row: add `localStorage` theme pair) | minor |
| D6 | P4 § 2 „`role="status"` line announcing transitions” | The section owns its own live region | `RunSummary` is the page's one `role="status"` region (comment in `run-summary.tsx`, `Card … role="status"`) | Decide in plan-review: a second polite region scoped to the manual section (the kit asks to announce transitions) and update the `RunSummary` comment, or route manual transitions through one region; record the choice | minor |
| D7 | P4 § 3 seed contract; P5 project placement (`chromium`, serial) and Known risk „shared E2E spool under `fullyParallel`” | Isolation by „no other spec asserts on the manual section” | `playwright.config.ts` now chains state-mutating specs as their own projects (`chromium` → `share` → `settings` → `usage`); `tests/e2e/item-chat.spec.ts` writes `data/run-active` in the shared seeded root, which (after D1) disables the manual buttons | Put `manual-run.spec.ts` in its own project after `usage` (or after `chromium`), never beside `item-chat.spec.ts`; the anon spec stays in `anon`. Editing `projects` is allowed (contract: only the app `webServer` entry belongs to `/10x-e2e-setup`) | minor |
| D8 | P4 § 2 client polling on 401 (`location.assign("/login")`) | Hand-rolled redirect | `src/lib/login-redirect.ts` is the shared client-safe 401 helper (`/login?next=<path>`) used by the stream hooks; `src/lib/warsaw-clock.ts` for client-side Warsaw time | Reuse both in `manual-run.tsx` | minor |
| D9 | Baselines and citations: P1 „baseline 79 files / 1738 tests”, P4 „e2e baseline 20”, CI lines from `73ffa33…` logs, P4 scope `git diff --name-only f78356f..HEAD` | 2026-11-14 numbers | Contract baseline after S-07: 132 files / 2710 tests, e2e 60; `f78356f..HEAD` now spans 255 merged commits | Measure on the branch, write baseline + delta; scope check becomes `git diff --name-only 5f16481..HEAD` (or `$(git merge-base main HEAD)..HEAD`); re-cite CI lines from a current `scripts/ci-local.sh --log <sha>` | minor |
| D10 | Known risks / decision 7 / Open Risks „first portal-caused writes … after § 17” | § 17 backups pending; portal `missing` | Restore drill 5.14 closed 2026-11-14; backups and the public portal live since 2026-11-14 (maintainer record) | Keep the § 18 ordering sentence, drop it as a parking reason; Migration Notes and Known risks reworded | minor |
| D11 | AGENTS.md conventions (P4 seam sweep) | AGENTS.md entries for the new paths | AGENTS.md now documents each portal surface with its journal words, readiness lines and `ad-ops` words | Seam sweep adds the `portal: manual_request …` journal word, the `cmd_runs` manual tail, and states whether `/api/health/ready` gains an informational `manual=installed|absent` line (optional; never part of `ready=`) | minor |
| D12 | P2 § 3 portal mounts; `scripts/image-smoke.sh` `portal_flags` | `PORTAL_FLAGS` from 2026-11-14 | `PORTAL_FLAGS` gained tmpfs `/home/node`, `/app/portal/.next/cache`, `--memory 1g --cpus 1`, `CLAUDE_*` env; image smoke has more portal checks (chat CLI start) | Mount additions still apply unchanged; tests compare the full arrays, so add `-e AI_DIGEST_MANUAL_DIR=/srv/manual` to both | minor |

Still true (checked, no drift): wrapper modes and `mode_alert` allowlist (still lacks `ai-digest-manual.service`, F2
fix still needed); ten units in `deploy/systemd/`, `units.test.ts` `UNITS`, `install-ops.sh` `UNITS` and the separate
`install-ops.test.sh` `UNITS` string (F8 still needed); `step` deletes `OUT_FILE` at its end (`STEP_EXTRA_ENV` added,
harmless); `src/core/db/read-only.ts` header still says the previous image never opens `runs.db`; `src/proxy.ts`
answers 401 for `/api/*` without a session; `requireSession` in Server Actions; `Dashboard` in `src/app/page.tsx` is a
request-time server pass behind `connection()` + `requireSession` (fits `readManualStatus`); `AppShell` nav unchanged
(no new route); backup file sets untouched (the spool lives outside `root/`); `usage-metering` adds no row for
`fetch`/`build-digest` (no Claude call); no `manual` code exists yet anywhere in `src`, `deploy`, `scripts`, `tests`.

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
9. **Refresh, not re-create (2026-11-17).** `/10x-new` would overwrite the folder; change.md was edited in place, status
   `plan_reviewed` kept, `updated:` bumped. Would change: nothing.
10. **Drift verdict `minor` → next `/10x-plan-review`, not `/10x-plan`.** Chosen: the twelve drifts (D1–D12) are
    substitutions inside the existing five phases; the riskiest (D1, reuse `run-active` instead of a new marker)
    removes work and changes no phase boundary or driver. Rejected: `replan` — the root/portal contract, phase order and
    proofs stand. Would change: plan-review finding that D1 changes the P1 driver or the P3/P4 split (e.g. moving
    `runActiveMarker` needs its own phase), or that the per-mode `cmd_runs` and the E2E project chain need a new phase.
11. **Backup precondition treated as met** (restore drill 5.14 closed in the repo; § 17 backups and public portal from
    the maintainer's 2026-11-14 record, not re-observed). Would change: `ssh ad-ops status`/`runs` showing
    `backup=not-enabled` at ship time (then the § 18 ordering becomes a parking reason again).
12. **Follow-up takes revised:** run-and-source-status #3 in through `run-active`; #8 closed by `portal-audit-fixes`
    with the manual tail added here; OB-119 `run_active=` in (S-08 edits `cmd_runs`); db-offsite-backup #1 out.
    Would change: plan-review keeping the plan's own marker (then #3's scheduled half reverts to the plan's text).
13. **Drift D1–D12 folded into plan.md by `/10x-plan-review` (2026-11-17, `reviews/plan-review-2026-11-17.md`,
    PROCEED).** Chosen: all folded except two halves — a manual run does **not** write `run-active` (chat copy says
    „z harmonogramu”, `fetch`/`build-digest` make no Claude call), and no `QUIET_WINDOWS` pre-disable in the portal.
    Follow-up takes: #3 in; #8, F4 (`docker:` heads), OB-119 and portal-backup-watch #4 handled in P2; filters-prompts-model
    #13 deferred. Would change: the owner wanting chat paused during a manual run (plan decision 9).
