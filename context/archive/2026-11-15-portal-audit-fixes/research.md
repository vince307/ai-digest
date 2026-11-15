---
date: 2026-11-15T21:56:02+0100
researcher: Claude (autonomous run 2026-11-15-obsfix4-s04-s06-s05, research step)
git_commit: 1e5d6e65404372fff13f038a47d64affa24c6a33
branch: feat/portal-audit-fixes
repository: ai-digest
topic: "portal-audit-fixes: how to close the in-scope audit findings and the Friday older-image alarm"
tags: [research, observability, deploy, friday-check, readiness, portal, error-boundary, run-record]
status: complete
last_updated: 2026-11-15
last_updated_by: Claude (autonomous run, research step)
---

# Research: portal-audit-fixes

**Date**: 2026-11-15T21:56:02+0100
**Researcher**: Claude (autonomous run, research step; four read-only workers, decisive claims re-checked by hand)
**Git Commit**: 1e5d6e6
**Branch**: feat/portal-audit-fixes
**Repository**: ai-digest

## Research Question

From `change.md`: how to close the 17 in-scope inventory rows (FU-older-image, OB-85, OB-48/88, OB-33, OB-95, OB-96,
OB-100, OB-97 + item-browse #8, OB-83, OB-23, OB-104, OB-93, OB-94, OB-68, OB-69/20, OB-50, OB-82), resolving the four
open technical unknowns named in `handoff.md` § 5:

1. how the server tells "older than `main`" without GitHub access;
2. `onRequestError` and `error.tsx`/`global-error.tsx` under Next 16 Cache Components;
3. narrowing `withReadPass` without breaking the stores' "never throws" contract;
4. the readiness body change across both parsers, `deploy/readiness-fixtures.ts`, `scripts/image-smoke.sh`,
   `scripts/prod-verify.sh`.

Anchors are file + symbol (the step contract forbids line numbers). Lessons file: none in `context/foundation/`.

## Summary

- **Unknown 1 (older image) — resolved: a deploy history file written by `ad-deploy-root`.** No history exists today:
  `deploy/ops/ad-deploy-root` `write_env` keeps only `APP_TAG` and `PREV_TAG`. `cmd_deploy` cannot tell a rollback from a
  forward deploy, since both arrive as `deploy <sha>` (`deploy.yml` step "Deploy"; `deploy/ops/ad-deploy` passes the
  words through).

  Images carry only `org.opencontainers.image.revision` (`deploy.yml` build step, `image.yml`), with no commit time. A
  rollback reuses the old GHCR image (`deploy.yml` step `existing`), so a new label would be missing on exactly the
  images a rollback runs.

  Recommended: `write_env` appends `<epoch> <sha>` for a sha never seen before, after `smoke` and under the deploy lock.
  The newest first-seen sha is the high-water mark, and `mode_check` alarms while `APP_TAG` ≠ that sha. A missing file
  (before the reinstall) is `unknown`, with no alarm.
- **Unknown 2 (Next 16 errors) — resolved from the installed docs.** Version 16.4.6 provides `onRequestError(error,
  request, context)` with `routeType: 'render'|'route'|'action'|'proxy'` (`node_modules/next/dist/server/instrumentation/types.d.ts`).
  `error.tsx` and `global-error.tsx` must be client components taking `{ error, retry }` (`retry` is stable since 16.3).
  `global-error` renders its own `<html><body>` and gets no `globals.css`.

  A render error streamed inside Suspense keeps HTTP 200 (`02-guides/streaming.md` "The HTTP contract"). So the fix is
  the `onRequestError` log line plus a Polish error UI, not a status code. The copy is a DESIGN-GAP:
  `designs/docs/SCREENS.md` has no error page.
- **Unknown 3 (`withReadPass`) — resolved.** `src/core/db/read-only.ts` `classifyDbError` maps any error without a
  `SAFE_CODE` `code` (other than the "Cannot open database" message) to `UNKNOWN`, and `withReadPass` drops the handle
  for every non-busy failure.

  Narrowing: an uncoded error is logged (name only, through `portalLog`) and rethrown, and the handle is kept. The one
  place that must not rethrow is `itemExists` in `src/proxy.ts`. A throw there would make every signed-in
  `/items/<id>` a proxy error, so it keeps a catch that answers `"unknown"` and logs.

  The rethrow needs the error boundary of unknown 2, so the two belong in the same or consecutive phases.
- **Unknown 4 (readiness) — resolved with a change to P4.** If engine or runs failures made `ready=no`, the parsers
  installed on the server would drop the unknown lines. That gives `problems=unknown`, so `prod-verify` exits 1 and
  rolls back.

  `engine_db=DB_TOO_OLD` is also expected right after any deploy that ships an engine migration: the portal accepts
  exactly its own track length, and the engine migrates on its next run. So the new lines must be **informational**.
  They are `engine_db=ok version=8/8|<code>` and `runs_db=ok version=1/1|missing|<code>`; they never change `ready` or
  the HTTP status. The **new wrapper parser alarms on them on Friday**. `prod-verify` is unaffected (old and new
  checkouts both read only `ready`).
- **PRD:** `context/foundation/prd-v2.md` is silent on alarm policy. § Constraints "Zachowane zachowanie" says "Alerty o
  awariach nie zostały wskazane jako zachowanie chronione — # TODO", and Open Question 1 is "Block: no". The governing
  sources are therefore the owner decisions in the archived plans (rows 2.12, 4.8, 4.12) and test-plan risk #7 (fixed
  words and NAMES only).
- **Two product decisions in `change.md` need correcting:**
  - **P5 (Deploy fails on an unhealthy portal) is unsafe as written.** `scripts/prod-deploy.sh` `wait` runs
    `prod-verify` only when the run's conclusion is `success` and `deploy_job_ok`. Any failed job, including a separate
    one, makes the run `failure`, and `wait` then exits 1 ("did not deploy") without classifying anything. Fix in
    § OB-82 below.
  - **The P4 split moves.** The engine and runs words stay out of `prod-verify` entirely; Friday alone alarms on them.
- **Two inventory rows are worded inaccurately** (the findings still hold):
  - **OB-93:** `die` does call `record_run 3 wrapper`. It records nothing only because `record_run` returns while
    `RUN_STARTED` is empty, and `lock` runs before `RUN_STARTED=` in every mode.
  - **OB-94:** `record_run` prints `run: mode=<m> record=failed record_exit=<n>`. Only the container's own output (the
    cause) goes to `/dev/null`, and `mode_check` never reads the result.

## Detailed Findings

### A. Friday check: older image, `ready=unsupported`, portal after setup, mail intro (FU-older-image, OB-85, OB-48/88, OB-33)

**Facts**

- **`deploy/systemd/ai-digest-run.sh` `portal_line`:**
  - When `systemctl is-enabled ai-digest-portal.service` is not `enabled`, it prints `run: mode=check portal=not-enabled`
    and returns 0.
  - Otherwise it passes only when the portal is `active`, `healthy` and `current`, and `ready` is `yes` **or
    `unsupported`** (its final `[[ … ]]`).
  - `portal_ready` sets `unsupported` for `http=401|404` with no `ready=` line.
  - Closing OB-85 and the `unsupported` half of FU-older-image means removing `unsupported` from that test. Only the
    wrapper changes: `ad-ops-root` `portal_ready` keeps the word.
- **`mode_check` order:**
  1. `resolve_tag`
  2. `lock 300`
  3. start line
  4. two `timer_line`s
  5. `stamp_line last-daily-ok`
  6. the backup block
  7. `portal_line || check_fail portal`
  8. `check-sent` (or `--previous`)

  `check_fail <token>` appends to `RUN_REASONS` and raises the worst exit to at least 1.
- **Backup "after setup" pattern:** `backup=not-enabled after-setup` is printed when the backup timer is not enabled and
  `$APP_DIR/last-backup-ok` or the pull stamp exists. It is the model for OB-48/88.
- **Evidence that the portal was set up:**
  - `$APP_DIR/portal-state/`, created by `mode_portal` with `install -d`; it holds `portal.db`;
  - `$APP_DIR/portal.env`, written by hand, runbook `deploy/README.md` § 16.

  There is no stamp.
- **Conflict for OB-48:** the runbook prescribes `systemctl disable --now ai-digest-portal.service` for decommissioning,
  for separating the portal from an engine rollback, and in the restore procedure (§ 16). An after-setup alarm therefore
  needs a documented quiet path, for example removing `portal.env` when retiring the portal (§ Open Questions).
- **Older image:**
  - `deploy/ops/ad-deploy-root` `cmd_deploy`: lock, pull, revision-label check, `smoke`, `write_env`, `portal_restart`,
    `prune`. `write_env` uses tmp + `mv -f` and sets `APP_TAG`/`PREV_TAG`.
  - The workflow deploys only the tip of `main` on the status path. A dispatch must be the tip or an ancestor with a
    green `ci-local` (`deploy.yml` steps `sha`/`existing`).
  - So "first time this server runs sha X" orders forward deploys, and a rollback re-deploys a sha already in the
    history (`PREV_TAG`).
  - The history misses one case: a dispatch of an ancestor this server never ran. That is rare, and only the maintainer
    does it.
  - Bootstrap: a missing file means `deploy=unknown` (no alarm). The installer or first deploy may seed it from
    `APP_TAG`.
- **Mechanism compared:**
  - History file: no build change, and it covers every existing image.
  - Commit-time label: stateless, but absent on all images built so far, which are exactly the rollback targets.
  - **Recommend the history file**; a label can be added later as a tiebreaker.
- **Mail intro:** `src/core/run-notify-failure.ts` `INTRO["ai-digest-check.service"]` says "Kontrola: digest nie wyszedł,
  codzienny run bez sukcesu od ponad 2 dni, timer wyłączony." It names no portal, backup or image reason.
  `src/core/run-notify-failure.test.ts` asserts the exact string. Its trigger (`portal-backup-watch` #1) fires, because
  this slice adds check reasons.
- **Tests:** `deploy/systemd/ai-digest-run.test.ts`:
  - `describe` "check: portal …", "check: backup disabled after setup" and "check records why…".
  - PATH stubs come from `stub()`: `STUB_PORTAL_ENABLED`, `STUB_PORTAL_ACTIVE`, `STUB_HEALTH`, `STUB_PORTAL_IMAGE` and
    `STUB_READY_BODY`. `docker image inspect` always answers empty.
  - The `unsupported` → exit 0 case loops over `READINESS_FIXTURES` and has to flip for the wrapper only.

  `deploy/ops/ad-deploy.test.ts` runs `write_env` and `portal_restart` under `AD_DEPLOY_DRY_RUN`/`AD_DEPLOY_TEST_PATH`.
- **Compatibility:** `install-ops.sh` installs `ai-digest-run`, `ad-ops-root` and `ad-deploy-root` together, only when
  the maintainer re-runs it. A rollback changes the image, not these scripts, so all the check logic must live in the
  wrapper and `ad-deploy-root` (it does). These are `[human]` rows: reinstall after the verified deploy (runbook
  §§ 15–17).
- **`cmd_status`:** `deploy/ops/ad-ops-root` `cmd_status` prints `app_tag`, `image`, `image_present`, `proxy_file` and
  the six `portal*` keys; it has no `backup_timer=`, `backup_ok_age=` or `pull_ok_age=`. The older-image fact can live
  only in the check line (`deploy=older app_tag=<sha12> newest=<sha12>`), so `cmd_status` need not change. If the plan
  does add a key, the db-offsite-backup #4 follow-up fires and the three backup keys ride along.

### B. Engine reads visible and honest (OB-95, OB-96, OB-100, OB-97 + item-browse #8, OB-104)

- **`src/core/db/read-only.ts`:**
  - `classifyDbError` keeps `e.code` when it matches `SAFE_CODE` `/^[A-Z][A-Z0-9_]{0,40}$/`. That covers `SQLITE_*`, fs
    `E*`, `ERR_*`, and `DB_TOO_NEW`/`DB_TOO_OLD` thrown through `coded(…)` from `versionFailure`.
  - An uncoded error whose message starts with "Cannot open database" becomes `SQLITE_CANTOPEN`; any other uncoded
    error becomes `UNKNOWN`.
  - `withReadPass` runs `fn` in a transaction, catches everything, and `drop(handle)`s every non-busy failure.
- **Callers of `withReadPass`** (the complete set found by grep):
  - `src/core/status/dashboard.ts` `readEngineStatus`;
  - `src/core/status/runs.ts` `readRunStatus`;
  - `src/core/status/items.ts` `openPass`, which serves `readItemList` (`src/app/items/page.tsx`), `readItem`
    (`src/app/items/[id]/page.tsx`) and `itemExists` (`src/proxy.ts` via `itemRouteDecision`).
- **What callers do today:** pages render `EngineState` (`src/components/reading-desk/engine-state.tsx`), and
  `itemExists` answers `"unknown"`.
- **Narrowing:**
  - Add a predicate "classifiable" (a `SAFE_CODE` code, or the CANTOPEN message).
  - Otherwise `portalLog("engine_db=error", { error })` (`describeDbError` prints the name only) and rethrow, without
    `drop`. The transaction has already rolled back, so the handle is sound.
  - `openReadOnly` stays as it is.
  - `itemExists` keeps a catch-all to `"unknown"` plus a log line.
  - `src/core/db/read-only.test.ts` has no `UNKNOWN` or uncoded case, so new tests cover the rethrow and the kept handle.
- **`report` / `lastLogged`:**
  - Both `dashboard.ts` and `items.ts` keep a module-level `lastLogged`, reset only on success. That means one line per
    outage, ever.
  - `src/core/portal/log.ts` `portalLog` already dedups per key over `WINDOW_MS = 60_000`, bounded to 256 keys, and
    never throws (`log.test.ts`).
  - Fix: delete `lastLogged` and rely on `portalLog`.
  - The larger cause of "invisible in `ad-ops runs`" is the `cmd_runs` portal filter, which anchors `db=` right after
    `portal: `. `engine_db=` therefore never matches (§ E).
- **`readRunStatus`:**
  - `!existsSync(path)` gives `none`, with no log. A wrong but set engine root (`src/core/status/engine-root.ts`) also
    gives `none`.
  - Fix (OB-100): log `portal: runs_db=missing`, deduped. The dashboard can keep "Brak zapisanych przebiegów", since a
    fresh install is legitimately empty.
- **Sources (OB-97 + item-browse #8):**
  - `loadSources` throws a coded fs error (`ENOENT`/`EACCES`) or an uncoded `Error("Invalid …")` for yaml or zod
    failures.
  - `dashboard.ts` `readEngineStatus` `catch {}` → `code=sources` can become `sources_<CODE>|sources_invalid`.
  - `items.ts` `yamlSources` `catch { return [] }` should log through `portalLog` before returning `[]`.
  - `dashboard.test.ts` asserts `reason: "sources"` and must change.
- **OB-104:** `src/core/status/format.ts`:
  - `formatWarsaw`, `formatWarsawDay`, `formatWarsawShortDay` and `formatWarsawDate` throw `RangeError: Invalid time
    value` on a bad date (checked by the worker in node). `formatDuration` and `formatWeekLabel` do not.
  - Callers:
    - `src/app/page.tsx` `LastDigestTile` and its next-run line;
    - `src/app/dashboard/source-list.tsx`, `run-summary.tsx` and `queue-sentences.tsx`;
    - `src/components/reading-desk/item-row.tsx` and `src/app/items/[id]/item-detail.tsx`.
  - `items.published_at` is `TEXT NOT NULL`, unvalidated (`migrations/0001_items.sql`, `src/core/db/items.ts`
    `insertItem`).
  - `format.test.ts` has no invalid-date case. Fix: return a fixed fallback word (e.g. „—”) on an invalid date.

### C. Readiness covers the engine (OB-83)

- **Today's body:**
  - Source: `src/core/portal/readiness.ts` `checkReadiness`, served by `src/app/api/health/ready/route.ts` (200 or 503,
    `no-store`, `text/plain`).
  - Lines: `ready=yes|no`, then `config=ok|invalid problems=<NAMES>`, then `db=ok version=v/t|<word>` (portal.db only),
    then `smtp=skipped|ok|failed …`.
- **Parsers:** `deploy/ops/ad-ops-root` `portal_ready` and `deploy/systemd/ai-digest-run.sh` `portal_ready` both `case`
  on `ready=`, `config=invalid problems=` and `db=*` (the wrapper also reads `smtp=*`), and ignore every other line.
  `ready=no` with no names gives `problems=unknown`.
- **`scripts/prod-verify.sh`:**
  - It reads problems only when `portal_ready` ≠ `yes`.
  - Its EXTERNAL allowlist is config names, `db=not_configured|busy`, and sets of `db=SQLITE_*` and `db=E*`.
  - Every other token, `unknown` and any new prefix included, is exit 1 (rollback).
  - It runs from the invoking local checkout.
- **Recommendation:** append two informational lines after `smtp=`: `engine_db=ok version=<v>/<t>|<code>` and
  `runs_db=ok version=<v>/<t>|missing|<code>`.
  - Build them through the `read-only.ts` openers with a trivial pass, so `versionFailure` yields `DB_TOO_NEW`/`DB_TOO_OLD`.
    Probe `runs_db` with `existsSync` first, as `readRunStatus` does.
  - They never change `ready` or the HTTP status. The prefixes do not match the parsers' `db=*` case.
  - Old parsers and every `prod-verify` checkout therefore ignore them, and the route stays rollback-safe in both
    directions.
  - The new wrapper `portal_ready` (or `portal_line`) reads them and alarms on Friday for anything but `ok`
    (`check_fail engine-db`/`runs-db`). This carries P4's "Friday alarm on `DB_TOO_OLD`", which a daily run should
    have migrated.
  - `ad-ops-root` may surface them as `portal_engine_db=`/`portal_runs_db=`. That is a `cmd_status` edit, so the
    backup keys ride along (§ A).
- **What must change with the body (verified consumers):**
  - `deploy/readiness-fixtures.ts`: new rows, shared by `deploy/ops/ad-ops.test.ts` and
    `deploy/systemd/ai-digest-run.test.ts`.
  - `scripts/image-smoke.sh`: its whole-body regex `^ready 503 ready=no config=invalid … smtp=skipped$` breaks on any
    added line. Its engine root has both databases at full version, so the new lines would read `ok`.
  - `tests/e2e/portal-readiness.anon.spec.ts`: an exact `toEqual([...4 lines, ""])` and `split("\n")[3] === "smtp=ok"`,
    so append after `smtp=`. The E2E seed writes both databases.
  - `scripts/portal-local.sh` smoke reads only the first line and needs no change.
  - `scripts/prod-verify.test.ts` `it.each` holds `db=version_mismatch`, a word nothing emits. That fires the
    readiness-classify follow-up "Old test word": replace it with `db=DB_TOO_OLD` (only if the plan edits that list).

### D. Unhandled errors (OB-23)

- **`src/instrumentation.ts`:** it exports only `register` (a nodejs-only dynamic import of `./core/portal/startup`
  `logStartup`).
- **`onRequestError`** (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/instrumentation.md`):
  - It receives `unknown`, which must be narrowed. React may substitute the error, so log `name` plus `digest`, never
    `message`.
  - `context.routeType`/`routePath` are fixed words or patterns safe to log.
  - The doc lists `renderType`, which the installed `RequestErrorContext` lacks: do not use it.
  - The proxy runs on nodejs (`proxy.md` § Runtime).
  - A line such as `portal: request_error route=<routeType> path=<routePath> | <Name> <digest>` follows `portalLog`'s
    grammar. Whether `notFound()`/`redirect()` control-flow throws reach `onRequestError` is undocumented, so a guard on
    the `NEXT_` digests is a test row.
- **`error.tsx`** (`03-file-conventions/error.md`):
  - It needs `"use client"` and takes props `error` and `retry` (`reset` still exists; the doc prefers `retry`).
  - It does not wrap its own segment's `layout`. `src/app/layout.tsx` is minimal (html, body, `ThemeScript`), so
    `src/app/error.tsx` covers `/`, `/items/**` and `/login/**`, and the theme script still runs.
  - Wrapping the error page in `AppShell` would show the nav and „Wyloguj” on `/login` errors. Recommend a shell-free
    `Card`/`EmptyState` page (as in `src/app/not-found.tsx` and `src/app/items/item-not-found.tsx`, both marked
    DESIGN-GAP 7) with a retry button from `src/components/ui/button.tsx`.
  - Whether `AppShell` (a server component that imports the `"use server"` `logout`) can be imported into a client
    boundary was not build-verified. This is another reason to avoid it.
- **`global-error.tsx`:** it renders its own `<html><body>`, gets no `globals.css` and no theme class, and must import
  `globals.css` itself. `scripts/ui-literals.test.ts` scans `src/app/**/*.tsx` recursively, so both files are covered
  automatically.
- **E2E trigger:** today an item with `publishedAt: "not-a-date"` makes `formatWarsawDate` throw, but § B's OB-104 fix
  removes that trigger. No other deterministic render error is reachable through the product. See Open Questions.

### E. Run record and `ad-ops runs` (OB-93, OB-94, OB-68, OB-69/20, OB-50, OB-95 filter)

- **Wrapper flow** (`deploy/systemd/ai-digest-run.sh`):
  - The dispatch sets `trap cleanup EXIT`. Each mode runs `resolve_tag` before `lock` (TAG is always valid there), then
    `lock <wait>` (`flock -w`; on failure `die "lock busy"`), then the start line, then `RUN_STARTED=$(date +%s)`.
  - `record_run`:
    - It records modes daily, friday, check and backup, and returns at once with an empty `RUN_STARTED`.
    - A call from `die` adds the reason token `wrapper` and `--alert yes`.
    - It is bounded to 20 s and prints `record=ok|failed record_exit=<n>`; the container's output goes to `/dev/null`.
  - `cleanup` prints `run: mode=<m> wrapper error (exit <rc>)` with no `record_run`.
- **OB-93 fix:** set `RUN_STARTED` before `lock`, add the reason `lock-busy` (`src/core/run-record-run.ts` `TOKEN`
  `/^(?!sk-)[a-z0-9-]{1,40}$/` accepts it), and call `record_run 3 wrapper` from `cleanup`'s error branch.
  - **Caveat:** `src/core/db/runs.ts` `latestByMode` orders by `started_at DESC`. A lock-busy row starts *after* the
    holder, so the dashboard would show the lock-busy row as the latest run even after the holder finishes. The plan
    must decide whether that is wanted (the holder is still running, so arguably yes, for up to the lock wait) or
    whether `latestByMode` should prefer rows without the `lock-busy` reason.
  - `deploy/systemd/ai-digest-run.test.ts` "no record for … a die before the start line" (case `check` with
    `STUB_FLOCK_EXIT=1`) asserts no record and must flip.
- **OB-94 fix:**
  - Keep the last `record-run: failed | <cause>` line's fixed prefix.
  - The cause is free text (paths and messages), so pass only `record-run`'s own fixed word, or the SQLite code if
    `record-run` prints one; never the raw message (risk #7).
  - Write a root stamp `$APP_DIR/last-record-failed` on failure and remove it on ok. `mode_check` reads it like its
    other stamps (it never calls `journalctl`; `stamp_line` is the pattern) and calls `check_fail record-failed` when the
    stamp is under 7 days old (P3).
  - The check's own record comes after its decision, so it alarms on earlier runs only. Accepted.
- **`deploy/ops/ad-ops-root` `cmd_runs`:**
  - (a) `journalctl -t ai-digest-run --since -14d | grep -E '^run: mode=(daily|friday|check|backup|alert) ' | tail -n 30`
    is one window over all modes (OB-50, run-and-source-status #8). Per-mode tails (`daily` and `check` larger,
    `friday`/`backup`/`alert` smaller) close it.
  - (b) `journalctl -t ai-digest-portal | grep -E '^portal: (start|stopped|health-kill|config|login_link|login_confirm|db=|session_check|logout)' | sed 's/ |.*$//' | tail -n 20`.
    - It is missing `engine_db=`, `runs_db=`, `request_error`, `run: mode=portal…`, `docker:` and Next ` ⨯`.
    - The unit has `SyslogIdentifier=ai-digest-portal`, and `mode_portal` `exec`s `docker run` in the foreground, so all
      of these land under that tag.
  - (c) the `ad-backup` tail.
- **OB-68:** the ` |` cut is deliberate. `src/core/portal/login.ts` `requestLoginLink` passes a redacted but free SMTP
  message as `tail`, which can carry hosts and addresses.
  - Recommend keeping a tail only when it matches the `describeDbError` shape `^[A-Za-z]\w{0,40}( [A-Z][A-Z0-9_]{0,40})?$`,
    and cutting otherwise.
  - The same rule applies to new pass-throughs. `docker:` and ` ⨯` lines are free text, so show only their fixed head
    (`docker: Error response from daemon` cut at `:`; ` ⨯` plus the error name), never a message.
- **Dashboard (OB-93 freshness):**
  - `src/app/dashboard/run-summary.tsx` `RunSummary`/`RunLine` show daily, friday and check (not backup) with
    `formatWarsaw(endedAt)`, the outcome, the tag and the reasons. There is no age rule.
  - `RunRecord.endedAt` (`runs-migrations/0001_runs.sql` `ended_at` ISO UTC) is enough for P3: daily > 26 h,
    friday/check > 8 d, with `now` passed in as `readEngineStatus` does.
  - The stale word or mark copy is a DESIGN-GAP.
  - E2E: `tests/e2e/run-and-source-status.spec.ts` "dashboard-matches-engine" over `tests/e2e/support/engine-seed.ts`
    (it writes `runs.db` through the real `record-run`). A stale row needs a seed with an old `--ended`.

### F. Deploy gate (OB-82)

- **Today:**
  - `.github/workflows/deploy.yml` step `Verify` greps `app_tag=$SHA` and `image_present=yes` from
    `ssh ad-deploy status`.
  - `deploy/ops/ad-deploy-root` `cmd_status` prints no portal key.
  - `portal_restart` prints `portal=not-active` (no restart), or `portal=restarted health=<healthy|starting|unhealthy|none>`
    plus audit `portal_unhealthy`/`portal_restart_failed`, in the "Deploy" step's output. It never fails the deploy.
- **Constraint (decisive):** `scripts/prod-deploy.sh` `wait` treats a completed run as deployed only when its run
  `conclusion == success` **and** `deploy_job_ok` (job named `deploy` = success). Any failed job, a separate one
  included, makes the run `failure`. `wait` then prints "did not deploy" and exits 1 without running `prod-verify`. That
  loses the exit 3 "external" split (for example a `portal.env` fault) and can end in a rollback.
- **Recommendation:**
  1. Make the job fail on `health≠healthy` (GitHub mails the failure, which closes the maintainer-merge gap), either in
     `Verify` (capture the Deploy step's `portal=` line through a step output) or in `Verify` reading a new
     `ad-deploy-root cmd_status` `portal_health=` key.
  2. **Together with** `prod-deploy.sh` `wait`: a run that is `failure` but whose `deploy` job is `success` is treated
     as deployed. Print a note and run `verify`, which classifies (exit 1 image, 3 external).

  `scripts/prod-deploy.test.ts` "exits 1 when the run failed and nothing is pending" needs a sibling case. Rejected:
  failing the `deploy` job itself, because it makes `deploy_job_ok` false and hides a live deploy.

## Code References (file + symbol)

- `deploy/systemd/ai-digest-run.sh`: `portal_line`, `portal_ready`, `mode_check`, `check_fail`, `stamp_line`,
  `record_run`, `die`, `cleanup`, `lock`, `resolve_tag`, `mode_portal`
- `deploy/ops/ad-deploy-root`: `cmd_deploy`, `write_env`, `portal_restart`, `cmd_status`
- `deploy/ops/ad-ops-root`: `cmd_runs`, `cmd_status`, `portal_ready`
- `deploy/readiness-fixtures.ts` `READINESS_FIXTURES`
- `deploy/ops/install-ops.sh`
- `.github/workflows/deploy.yml`: steps `sha`, `existing`, "Deploy", `Verify`
- `scripts/prod-deploy.sh`: `wait`, `deploy_job_ok`, `verify`
- `scripts/prod-verify.sh` (EXTERNAL allowlist)
- `scripts/image-smoke.sh` (readiness body regex)
- `src/core/db/read-only.ts`: `classifyDbError`, `withReadPass`, `openReadOnly`, `versionFailure`
- `src/core/status/dashboard.ts`: `report`, `lastLogged`, `readEngineStatus`
- `src/core/status/items.ts`: `report`, `lastLogged`, `openPass`, `itemExists`, `yamlSources`
- `src/core/status/runs.ts` `readRunStatus`
- `src/core/db/runs.ts` `latestByMode`
- `src/core/status/format.ts`: `formatWarsaw`, `formatWarsawDay`, `formatWarsawShortDay`, `formatWarsawDate`
- `src/core/portal/log.ts`: `portalLog`, `describeDbError`, `WINDOW_MS`
- `src/core/portal/readiness.ts` `checkReadiness`
- `src/app/api/health/ready/route.ts`
- `src/core/run-notify-failure.ts` `INTRO`
- `src/core/run-record-run.ts` `TOKEN`
- `src/instrumentation.ts` `register`
- `src/proxy.ts`
- `src/app/not-found.tsx`
- `src/app/items/item-not-found.tsx` `ItemNotFound`
- `src/app/dashboard/run-summary.tsx`: `RunSummary`, `RunLine`
- `src/components/reading-desk/engine-state.tsx`
- Tests:
  - `deploy/systemd/ai-digest-run.test.ts`
  - `deploy/ops/ad-ops.test.ts` (`describe("runs")`)
  - `deploy/ops/ad-deploy.test.ts`
  - `scripts/prod-deploy.test.ts`
  - `scripts/prod-verify.test.ts`
  - `src/core/db/read-only.test.ts`
  - `src/core/status/dashboard.test.ts`
  - `src/core/status/format.test.ts`
  - `src/core/portal/log.test.ts`
  - `src/core/run-notify-failure.test.ts`
  - `tests/e2e/portal-readiness.anon.spec.ts`
  - `tests/e2e/run-and-source-status.spec.ts`
  - `tests/e2e/support/engine-seed.ts`

## Architecture Insights

- **One logger, one grammar.** `portalLog` (fixed event, optional detail, ` | <Name> <CODE>` tail, 60 s dedup) is the
  pattern for every new portal line (`engine_db=error`, `runs_db=missing`, `request_error`). Hand-rolled dedup
  (`lastLogged`) is the anti-pattern.
- **Server scripts carry the policy; the image carries facts.** Alarm decisions live in `ai-digest-run.sh` and
  `ad-deploy-root`, which a rollback does not change. The image only reports facts: the readiness lines and the log
  lines.
- **Readiness `ready=` is a deploy contract.** Anything that may flip it is read by `prod-verify` from older checkouts
  too. New facts are added as lines the old parsers ignore.
- **Two-sided compatibility:** every server-script change meets old and new images, and the reverse. A missing history
  file or missing line means `unknown`, with no alarm.

## Historical Context (from prior changes)

- `context/archive/2026-11-13-portal-readiness-classify/plan.md` row 2.12 and `follow-ups/review-fixes.md` "Friday alarm
  while production runs an older image": an owner decision reversing D5. A rollback sends no mail. Supported by the
  code: `portal_line` accepts `unsupported`, and `prod-deploy.sh rollback` has no mail path.
- Owner rows 4.8 (`portal-backup-watch`) and 4.12 (`portal-login-readiness`): readiness and portal SMTP are weekly, and
  exit 1 means image while exit 3 means external. This research keeps both. The engine and runs readiness words never
  enter `prod-verify`, so exit classes are unchanged.
- `context/archive/2026-11-13-portal-login-readiness/follow-ups/review-fixes.md`: "Two readiness parsers kept in step by
  hand" is still true (two `case` blocks, one fixture file). db-offsite-backup #4 is still open (no backup keys in
  `cmd_status`).
- `change.md` inventory claims re-scored:
  - OB-93: **partial** (`die` records; the gap is `RUN_STARTED` order plus `cleanup`).
  - OB-94: **partial** (the failure is logged; the cause is lost and nothing alarms).
  - All other rows: **supported**.

## Related Research

- `context/archive/2026-11-13-portal-readiness-classify/research.md` (readiness body, parsers, prod-verify classes)
- `context/archive/2026-11-14-portal-theme-refresh/` (design contract, `not-found` pattern)

## Proposed phase shape for `/10x-plan` (6 coarse phases)

| # | Phase | Rows | Driver | Rendered UI / routes |
|---|---|---|---|---|
| 1 | Engine reads honest: `withReadPass` rethrows uncoded errors (handle kept, `itemExists` guarded), `report` through `portalLog`, `runs_db=missing`, `sources_<CODE>` and the `yamlSources` log, total `formatWarsaw*` | OB-96, OB-95 (portal side), OB-100, OB-97 + #8, OB-104 | tdd | no visual change; route behaviour of `src/proxy.ts` unchanged by design |
| 2 | Unhandled errors: `onRequestError` → `portal: request_error`, `src/app/error.tsx` + `global-error.tsx` (Polish, DESIGN-GAP copy, no `AppShell`) | OB-23 | impl (+ e2e, if a trigger is settled) | **yes**: new error UI, both themes, visual gate |
| 3 | Readiness facts: `engine_db=`/`runs_db=` informational lines; fixtures; image-smoke; readiness E2E; `prod-verify.test.ts` old word | OB-83 | tdd | **yes, route** `/api/health/ready` body (status unchanged) |
| 4 | Friday check: deploy history in `ad-deploy-root` `write_env`, `deploy=older|ok|unknown` alarm, `unsupported` alarm, `portal=not-enabled after-setup`, engine/runs readiness alarm, check mail intro | FU-older-image, OB-85, OB-48/88, OB-33, OB-83 (Friday side) | tdd | no |
| 5 | Run record: `RUN_STARTED` before `lock` + `lock-busy`, `cleanup` records, `record-failed` stamp + check alarm; dashboard stale mark on the run line | OB-93, OB-94 | tdd (+ e2e for the stale mark) | **yes**: `run-summary.tsx` stale mark, DESIGN-GAP copy |
| 6 | `ad-ops runs` + Deploy: per-mode tails, safe ` |` tail rule, new portal pass-throughs (`engine_db=`, `runs_db=`, `request_error`, `run: mode=portal`, `docker:`/` ⨯` heads), Deploy job fails on an unhealthy restart **with** `prod-deploy.sh wait` accepting a `deploy`-job success | OB-50, OB-68, OB-69/20, OB-95 (filter), OB-82 | tdd | no |

Phases 1 → 2 are ordered: the rethrow needs the boundary. They can merge if the plan prefers. Phase 3 precedes 4: the
wrapper parses the new lines. Each phase ends with `[human]` reinstall rows where it touches `deploy/`.

## Open Questions (for `/10x-plan`; recommendations given, none blocking)

1. **Quiet path for a retired portal (OB-48):** the after-setup evidence is `portal.env`, and the runbook § 16
   decommission step gains "remove `portal.env`". Alternative: `portal-state/` (but that holds the disposable
   `portal.db`, which the restore procedure may recreate). Recommend `portal.env`.
2. **Lock-busy rows vs `latestByMode` (OB-93):** show them (recommended; they stop showing once the next normal run
   starts later), or filter them.
3. **E2E trigger for the error page:** once OB-104 is fixed, no product path throws during render. Options:
   - prove `error.tsx` by a deliberate break in the implement phase plus the visual gate, and `onRequestError` by a unit
     test of the exported handler;
   - or a test-only seed variant whose engine database has a schema that makes a pass throw an uncoded error (needs
     evidence that one exists).

   Recommend the first, and record it as an `ARTIFACT GAP`-free decision in the plan.
4. **DESIGN-GAP copy:** the error page title and body, and the stale-run word. Not in `designs/docs/SCREENS.md` (the
   worker checked). The plan writes neutral Polish copy marked `DESIGN-GAP` and notes it in `change.md`.
5. **Unverified:** whether `onRequestError` receives `notFound()`/`redirect()` throws (undocumented; guard on the
   `NEXT_` digests). Also whether a render error before streaming starts returns 500 (the docs are silent).
