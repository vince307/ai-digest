# portal-audit-fixes Implementation Plan

## Overview

Close the 17 in-scope inventory rows of `change.md` (19 audit ids from the observability audits #65, #67 and #73) and
the owner's follow-up "Friday alarm while production runs an older image" (row 2.12 of
`context/archive/2026-11-13-portal-readiness-classify/plan.md`). Production stuck on an older image, a portal switched
off after setup, failing engine reads in the portal, code bugs disguised as "database unavailable", unhandled request
errors, a run history that stopped being written and the cause after ` |` in `ssh ad-ops runs` all become visible to a
responder who has only `ssh ad-ops` and the alarm mail. Every new word is a fixed word, a code or a variable NAME, never
a value, path or message (test-plan risk #7).

## Current State Analysis

Grounded in `research.md` §§ A–F (file + symbol anchors), re-checked for this plan:

- **Friday check** (`deploy/systemd/ai-digest-run.sh` `mode_check`, `portal_line`, `portal_ready`, `check_fail`):
  `portal_line` returns 0 for `portal=not-enabled` and accepts `ready=unsupported`; nothing compares the running `TAG`
  with anything newer. `deploy/ops/ad-deploy-root` `write_env` keeps only `APP_TAG`/`PREV_TAG`, so no deploy history
  exists. The check alarm mail intro (`src/core/run-notify-failure.ts` `INTRO["ai-digest-check.service"]`) names only
  the digest, the daily run and the timers.
- **Engine reads** (`src/core/db/read-only.ts` `classifyDbError`, `withReadPass`): any error without a `SAFE_CODE` code
  becomes `UNKNOWN` and the handle is dropped — a code bug reads as "database unavailable". `dashboard.ts` and `items.ts`
  keep a module-level `lastLogged` (one line per outage, ever). `runs.ts` `readRunStatus` turns a missing `runs.db`
  into `none` silently. `dashboard.ts` `readEngineStatus` `catch {}` → `code=sources`; `items.ts` `yamlSources`
  `catch { return [] }`. `format.ts` `formatWarsaw*` throw `RangeError` on a bad date.
- **Unhandled errors**: no `src/app/**/error.tsx`, no `global-error.tsx`; `src/instrumentation.ts` exports only
  `register`. Next 16.4.6 offers `onRequestError(error, request, context)` and the `{ error, retry }` error props
  (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/{error,instrumentation}.md`).
- **Readiness** (`src/core/portal/readiness.ts` `checkReadiness`): lines `ready=`, `config=`, `db=` (portal.db only),
  `smtp=`. Two parsers (`deploy/ops/ad-ops-root` `portal_ready`, wrapper `portal_ready`) `case` on `ready=`,
  `config=invalid problems=`, `db=*` (`smtp=*` in the wrapper) and ignore other lines; `scripts/prod-verify.sh` rolls back
  (exit 1) on any token outside its EXTERNAL allowlist, `unknown` included.
- **Run record** (wrapper `record_run`, `die`, `cleanup`, `lock`): every mode sets `RUN_STARTED` after `lock`, so a
  `die "lock busy"` records nothing; `cleanup`'s "wrapper error" branch never records; the record container's output
  goes to `/dev/null` and `mode_check` never reads `record=failed`. `src/app/dashboard/run-summary.tsx` `RunLine` has no
  age rule.
- **`ad-ops runs`** (`deploy/ops/ad-ops-root` `cmd_runs`): one 30-line tail over all modes; the portal filter anchors
  `db=` right after `portal: ` (so `engine_db=` never matches) and cuts everything after ` |`.
- **Deploy** (`.github/workflows/deploy.yml` job `deploy`, steps `Deploy`, `Verify`): `Verify` checks only `app_tag` and
  `image_present`; `ad-deploy-root` `portal_restart` prints `portal=restarted health=<x>` and never fails. `scripts/
  prod-deploy.sh` `wait`/rollback treat a run as deployed only when its conclusion is `success` and `deploy_job_ok`.

## Desired End State

- The Friday (and Mon–Thu catch-up) check prints `run: mode=check deploy=current|older|unknown …` and alarms
  (`older-image`) while production runs a sha other than the newest one this server ever deployed, naming both
  (12 hex); `ready=unsupported` is an alarm; `portal=not-enabled after-setup` (with `portal.env` present) is an alarm;
  `run: mode=check engine_db=<w> runs_db=<w>` alarms on anything but `ok` or `unknown`; a `record=failed` within
  7 days is an alarm (`record-failed`). The alarm mail intro names these reasons.
- A code bug in an engine read reaches the error boundary (Polish error page, logged as one `portal: request_error`
  line) instead of rendering "unavailable"; coded DB/FS failures still render `EngineState` and log a deduped
  `portal: engine_db=…` line every 60 s; a missing `runs.db`, a bad `sources.yaml` and a bad date are logged or
  rendered as fixed words.
- `/api/health/ready` carries two informational lines `engine_db=` and `runs_db=` that never change `ready` or the
  HTTP status, so old parsers and every `prod-verify` checkout stay correct.
- Every wrapper run that reached its lock leaves a run record (lock-busy and wrapper-error included); the dashboard
  marks a run line as stale when the record stopped (daily > 30 h, Piątkowy/Kontrola > 8 days).
- `ssh ad-ops runs` shows per-mode tails, the portal's engine/runs/sources/request-error lines, `run: mode=portal`
  lines, the fixed head of `docker:` and ` ⨯` lines, and the cause after ` |` when it has the safe `<Name> <CODE>` shape.
- A `Deploy` run whose portal restart is not `healthy` fails visibly (GitHub mails it) in a separate `portal` job, and
  `scripts/prod-deploy.sh` still recognises the deploy and runs `prod-verify`, keeping the exit 1 / exit 3 split.

Verify: the local gate per phase (contract § Verification), the installer container test and shellcheck/actionlint for
`deploy/`, and the `[human]` rows after the maintainer's reinstall.

### Key Discoveries:

- `scripts/prod-deploy.sh` `wait`: a completed run counts only with `conclusion == success` and `deploy_job_ok`; any
  failing job exits 1 "did not deploy" without `verify` (research § F) — so P5 needs the `wait`/rollback change too.
- `deploy.yml` step `Verify` is inside job `deploy`: failing there makes `deploy_job_ok` false and hides a live deploy, so
  the portal gate is a **separate job** `portal`.
- `src/core/portal/log.ts` `portalLog` already dedups per key over 60 s (256 keys, never throws): it replaces both
  `lastLogged` copies.
- `deploy/readiness-fixtures.ts` `READINESS_FIXTURES` feeds both parsers' tests: one fixture row proves the old parser
  (`ad-ops-root`, unchanged) ignores the new lines.
- `tests/e2e/support/engine-seed.ts` writes `runs.db` through the real `record-run` with times relative to now (daily
  ~2 h, Piątkowy ~1 day, Kontrola ~10 min ago), so no seeded line is stale until Phase 6 ages one.
- `src/core/run-record-run.ts` prints `record-run: failed | ${describeError(err)}` (free text from `src/core/fatal.ts`):
  the wrapper may keep only a trailing well-formed code, never the message.

## What We're NOT Doing

- **Deferred findings** (with reasons in `change.md` inventory): OB-39 rest and OB-45 rest (owner rows 4.8, 4.12:
  readiness and portal SMTP weekly), OB-81 (pre-deploy readiness snapshot), OB-67 and OB-46 (change exit class / kill
  semantics without evidence), OB-49 rest, OB-70–OB-78, OB-84, OB-86–OB-92, OB-98, OB-99, OB-101–OB-103, OB-106–OB-110,
  OB-52 rest, OB-54–OB-62.
- No migration in any track (engine `0008`, `portal-migrations/0001`, `runs-migrations/0001` unchanged); no check state
  in `runs.db`.
- No readiness word in `prod-verify` or in the `Deploy` workflow; `engine_db=`/`runs_db=` never flip `ready=`.
- No `cmd_status` key added in `deploy/ops/ad-ops-root` (so the db-offsite-backup #4 follow-up does not fire); the
  older-image fact lives only in the check line.
- No change to the wrapper `portal_ready` word set for `ready=` (OB-74 stays deferred).
- No GitHub access from the server; no commit-time image label.
- OB-60 (portal log driver in `mode_portal`): its Trigger "next edit of the named file" fires because Phases 3–4 edit
  `deploy/systemd/ai-digest-run.sh`, but `mode_portal` is not touched; switching a public portal's Docker log driver
  changes how its output reaches journald (which `cmd_runs` reads) and needs the maintainer's journald limits — deferred,
  Trigger re-armed as "the next edit of `mode_portal`" (plan-review F6).
- No E2E spec for the error page (no product path throws during render once OB-104 is fixed; see Autonomous decisions).
- The run never installs, enables or starts units, and never touches the server beyond `ssh ad-ops` / `scripts/prod-*.sh`.

## Implementation Approach

Facts ship in the image, policy in the server scripts (research § Architecture Insights): the image adds log lines and
two informational readiness lines; the wrapper and `ad-deploy-root` (unchanged by a rollback) carry every alarm
decision, and a missing fact (old image, missing history file) is `unknown`, never an alarm. Phases go portal code
first (1–2), then server scripts that read those facts (3–5), then one browser-level phase (6). Phase 1 merges the
research's phases 1 and 2 because the `withReadPass` rethrow is only safe once the error boundary exists.

## Critical Implementation Details

- **Ordering in Phase 1:** `itemExists` (called from `src/proxy.ts` through `itemRouteDecision`) must keep a catch-all
  answering `"unknown"` (plus a `portalLog` line) — a rethrow there would turn every signed-in `/items/<id>` into a proxy
  error. Pages may rethrow; the proxy may not.
- **Rollback safety of the history file (Phase 3):** `write_env` appends `<epoch> <sha40>` only for a sha **not already
  in the file**, inside the deploy lock after `smoke`, with tmp + `mv -f` like `deploy.env`. The installer seeds the file
  only when it is absent, from `deploy.env`: first `PREV_TAG`, then `APP_TAG` (each only when a full 40-hex sha, distinct,
  oldest first). The reinstall happens after a verified forward deploy, so `APP_TAG` is the head and `PREV_TAG` the
  rollback target `prod-deploy.sh rollback` would pick; seeding `APP_TAG` alone would let the first rollback after the
  reinstall append `PREV_TAG` as "newest" and silence the alarm in exactly the case it exists for (plan-review F1).
  Seeding inside `write_env` was rejected for the same reason.
- **`mode_check` time budget** (comment above `mode_check`, 600 s `TimeoutStartSec`): new reads are local files and
  string parsing; keep the documented sum unchanged or update the comment with the new numbers.

## Phase 1: Engine reads honest and unhandled errors visible

Driver: tdd
Driver why: no rethrow path, no `onRequestError` handler, no invalid-date fallback and no `sources_<CODE>` word exist; `read-only.test.ts`, `format.test.ts`, `dashboard.test.ts`, `items.test.ts`, `runs.test.ts` and a new `request-error.test.ts` can fail first.
Full e2e in phase gate: yes

Closes OB-96, OB-95 (portal side), OB-100, OB-97 + item-browse follow-up #8, OB-104, OB-23. Lessons: none
(`context/foundation/lessons.md` absent).

### Overview

Coded engine-read failures keep their visible „unavailable” state and log through `portalLog` (60 s window); uncoded
errors (bugs) are logged and rethrown to a new Polish error boundary; every unhandled request error leaves one
`portal: request_error` line; dates never throw.

### Changes Required:

#### 1. `withReadPass` separates coded failures from bugs

**File**: `src/core/db/read-only.ts`, `src/core/db/read-only.test.ts`

**Intent**: An error is "classifiable" when it carries a `SAFE_CODE` code or the "Cannot open database" message; only
those become `{ state: "unavailable", reason }` (busy unchanged) and drop the handle. Any other error is logged
(`portalLog("engine_db=error", { error })`, name only) and rethrown, keeping the handle (the transaction has rolled back).

**Contract**: `withReadPass` return type unchanged; new exported predicate `isClassifiable(e: unknown): boolean`;
`classifyDbError` unchanged for classifiable errors; `openReadOnly` unchanged.

#### 2. Status readers log through `portalLog`, name sources failures, never hide a missing `runs.db`

**File**: `src/core/status/dashboard.ts`, `src/core/status/items.ts`, `src/core/status/runs.ts` and their tests

**Intent**: Delete both `lastLogged` copies and their resets; `report` calls `portalLog` directly (its window repeats a
line after 60 s). `readEngineStatus` maps a `loadSources` failure to `code=sources_<CODE>` (a well-formed fs code) or
`code=sources_invalid` (uncoded yaml/zod error). `yamlSources` logs `portal: sources=<CODE|invalid>` before returning
`[]`. `readRunStatus` logs `portal: runs_db=missing` when the file is absent and still returns `none`. `itemExists`
keeps a catch-all → `"unknown"` with a `portalLog("engine_db=error", { error })` line.

**Contract**: log events `engine_db=<busy|unavailable> code=<CODE>`, `engine_db=error | <Name>`, `sources=<CODE|invalid>`,
`runs_db=missing`; `dashboard.test.ts` `reason: "sources"` assertions move to the new words; `itemExists` signature and
`"unknown"` answer unchanged.

#### 3. Dates never throw

**File**: `src/core/status/format.ts`, `src/core/status/format.test.ts`

**Intent**: `formatWarsaw`, `formatWarsawDay`, `formatWarsawShortDay` and `formatWarsawDate` return the fixed fallback
„—” for an invalid date instead of throwing.

**Contract**: same signatures; invalid input → `"—"`.

#### 4. Request-error line

**File**: `src/core/portal/request-error.ts` (new), `src/core/portal/request-error.test.ts` (new), `src/instrumentation.ts`

**Intent**: `instrumentation.ts` exports `onRequestError`, which (nodejs runtime only, like `register`) delegates to
`logRequestError(error, context, deps?)`. The line is `portal: request_error route=<routeType> path=<routePath> digest=<d|none> | <Name>`;
control-flow throws (`digest` starting `NEXT_`) are skipped; values are validated (routeType in
`render|route|action|proxy` else `other`; routePath `^/[A-Za-z0-9_\[\]/.()@-]{0,100}$` else `other`; digest
`^[A-Za-z0-9]{1,32}$` else `none`); never `message`, never the request URL. Never throws.

**Contract**: `export function logRequestError(error: unknown, context: { routeType?: unknown; routePath?: unknown }, deps?: LogDeps): void`;
uses `portalLog` (dedup per line). Do not use `renderType` (absent from the installed `RequestErrorContext`).

#### 5. Error boundary (UI)

**File**: `src/app/error.tsx` (new), `src/app/global-error.tsx` (new), `change.md` (DESIGN-GAP note)

**Intent**: `"use client"` pages taking `{ error, retry }`: a shell-free `Card` + `EmptyState`-style page like
`src/app/not-found.tsx` (no `AppShell`, so a `/login` error shows no nav), Polish copy, a „Spróbuj ponownie” `Button`
calling `retry`, and a link „Przegląd” to `/`. `global-error.tsx` renders its own `<html lang="pl" className="dark"><body>`
and imports `globals.css`. Copy is a `DESIGN-GAP` (`designs/docs/SCREENS.md` has no error page): title „Coś poszło nie
tak”, body „Portal nie mógł wyświetlić tej strony. Błąd został zapisany w dzienniku serwera.” — comment in both files
plus a `DESIGN-GAP` row in `change.md` Notes. Tokens only (no literal colour, no bracketed value).

**Contract**: Next 16 error file conventions (read `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md`
first); `scripts/ui-literals.test.ts` covers both files without a new exception.

### Success Criteria:

#### Automated Verification:

- Red first, then green: `read-only.test.ts` (an uncoded `TypeError` thrown inside `withReadPass` rethrows, the same handle answers the next pass, one `portal: engine_db=error | TypeError` line; a `SQLITE_BUSY` and an `ENOENT` still classify), `format.test.ts` (`"not-a-date"` → „—” for all four functions), `dashboard.test.ts` (`sources_ENOENT`, `sources_invalid`; the same `engine_db=unavailable` line logged again after 60 s with an injected clock), `items.test.ts` (`yamlSources` logs `sources=invalid`; `itemExists` answers `"unknown"` and logs on an uncoded throw), `runs.test.ts` (`runs_db=missing` logged), `request-error.test.ts` (line shape; `NEXT_REDIRECT`/`NEXT_HTTP_ERROR_FALLBACK;404` digests skipped; a path with a query or a message never printed)
- `grep -n "lastLogged" src/core/status/` finds nothing
- Deliberate breaks, each red then restored: make `withReadPass` classify every error again (the `TypeError` rethrow case red — meta-check: proves the predicate, not only that a log line exists); remove the `itemExists` catch-all (its "unknown" case red — meta-check: this is the proxy-safety guard, so it must go red on its own); drop the `NEXT_` guard (skip case red)
- Gate counts: Vitest = baseline + 1 file (`request-error.test.ts`), tests baseline + the new cases (number in handoff §3); local gate green including `pnpm exec playwright test` (baseline 25 passed, unchanged count); `scripts/portal-local.sh smoke 3100` passes; ports 3100, 3102, 3103 free after

#### Manual Verification:

- [reviewer] `src/proxy.ts` is not in the diff and `itemExists` still answers `"unknown"` on any throw; no log line in the diff prints `message`, a path value or a URL (risk #7)
- [reviewer] `error.tsx`/`global-error.tsx` carry the `DESIGN-GAP` comment, `change.md` has the matching gap row, neither imports `AppShell` or anything from `src/core/**` (client components)
- [visual] Error page screenshots from a temporary, uncommitted throw in `src/app/page.tsx` on the visual port 3101 (`scripts/portal-local.sh serve 3101` after `pnpm build`): states `error.tsx` signed-in on `/`, `error.tsx` on `/login` (no nav), `global-error.tsx` (throw in `src/app/layout.tsx`); each in light and dark, desktop and ~400 px; the throw is reverted and the tree clean after

---

## Phase 2: Readiness reports the engine databases

Driver: tdd
Driver why: `checkReadiness` has no engine or runs line and no fixture row carries one; `readiness.test.ts`, `ad-ops.test.ts` and `ai-digest-run.test.ts` fixture cases can fail first.
Full e2e in phase gate: yes

Closes OB-83 (image side). The Friday side (alarm) is Phase 3.

### Overview

Two informational lines after `smtp=`: `engine_db=ok version=<v>/<t>|<CODE>` and `runs_db=ok version=<v>/<t>|missing|<CODE>`.
They never change `ready=` or the HTTP status; both parsers and every `prod-verify` checkout ignore them.

### Changes Required:

#### 1. Readiness lines

**File**: `src/core/portal/readiness.ts`, `src/core/portal/readiness.test.ts`

**Intent**: Probe `ai-digest.db` and `runs.db` through the `read-only.ts` openers with a trivial pass (so
`versionFailure` yields `DB_TOO_NEW`/`DB_TOO_OLD`), `existsSync` first for `runs.db` (`missing`), any other failure as
its well-formed code or `other`; append both lines after `smtp=`; injectable like the existing `deps`. The probe is
wrapped in its own `try/catch` (Phase 1 makes `withReadPass` rethrow uncoded errors), so an informational line can
never fail the route: an uncoded throw is `other`. An unset engine root (`src/core/status/engine-root.ts` gives none) is
`not_configured` on both lines (plan-review F4).

**Contract**: body order `ready=`, `config=`, `db=`, `smtp=`, `engine_db=`, `runs_db=`; `ready` rule and status code
unchanged; no write to either database (read-only openers only).

#### 2. Fixtures, both parsers' tests, image smoke, readiness E2E

**File**: `deploy/readiness-fixtures.ts`, `deploy/ops/ad-ops.test.ts`, `deploy/systemd/ai-digest-run.test.ts`,
`scripts/image-smoke.sh`, `tests/e2e/portal-readiness.anon.spec.ts`, `scripts/prod-verify.test.ts`

**Intent**: Add fixture rows whose bodies carry the new lines (`ok`, `DB_TOO_OLD`, `missing`); the **compatibility
test** is that `ad-ops-root` `portal_ready` (unchanged, the parser already on the server) yields the same
`portal_ready=`/`portal_problems=` with and without them, and the current wrapper parser likewise (Phase 3 adds its new
reading). `image-smoke.sh` pins the observed words after `smtp=skipped` (both `ok` at the full track length if its
engine root has both databases, else the word it really answers) and keeps the PASS label text unchanged. The readiness
E2E appends the two lines to its exact `toEqual`. In `prod-verify.test.ts` `it.each`, replace the dead word
`db=version_mismatch` with `db=DB_TOO_OLD` (follow-up "Old test word", readiness-classify) and add a case: `portal_ready=yes`
with these lines present upstream → exit 0.

**Contract**: `READINESS_FIXTURES` row shape unchanged; image-smoke label `portal readiness answers 503 ready=no with names only (config=invalid, db=ok)` unchanged.

### Success Criteria:

#### Automated Verification:

- Red first, then green: `readiness.test.ts` (both `ok` lines on a temp root at full version; an injected uncoded throw → `engine_db=other` with `ready=` and status unchanged; no engine root → `not_configured`; `engine_db=DB_TOO_OLD` with a short track; `runs_db=missing`; `ready=yes` and status 200 unchanged while `engine_db=` is not `ok`; temp root file listing identical before and after), fixture cases in `ad-ops.test.ts` and `ai-digest-run.test.ts` (problems unchanged by the new lines)
- Deliberate break: let `engine_db` other than `ok` set `ready=no` → the "ready unchanged" case red (meta-check: proves the informational rule that keeps old `prod-verify` checkouts from rolling back)
- Gate counts: Vitest = baseline files unchanged, tests baseline + new cases; local gate green including `pnpm exec playwright test` (25 passed, `portal-readiness.anon.spec.ts` with the two new lines); smoke 3100 passes
- Image smoke (sandbox disabled, Docker): `docker build --platform linux/amd64 -t ai-digest:local . && scripts/image-smoke.sh ai-digest:local` ends `ALL PASSED`; deliberate break: drop the `runs_db=` line in `checkReadiness`, rebuild → the readiness assertion fails (restore)

#### Manual Verification:

- [reviewer] `deploy/ops/ad-ops-root` and `scripts/prod-verify.sh` are not in the diff (old parser and old checkouts unaffected by construction); the new lines carry only `ok`, `missing`, `version=<n>/<n>` or a code
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> image` has `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)` and `ALL PASSED` (both seen in `scripts/ci-local.sh --log 682c8ce32680b7497a77b9901e5f2c2fc5fcf231 image`)

---

## Phase 3: Friday check alarms: older image, unsupported route, portal after setup, engine readiness, mail intro

Driver: tdd
Driver why: no deploy history, no `deploy=` line, no after-setup portal word and no engine/runs reading exist in the wrapper; `ad-deploy.test.ts`, `ai-digest-run.test.ts`, `install-ops.test.sh` and `run-notify-failure.test.ts` cases can fail first.
Full e2e in phase gate: no

Closes FU-older-image, OB-85, OB-48/88, OB-33 and OB-83 (Friday side).

### Overview

The server learns "newest sha ever deployed here" and the check alarms while production runs anything else; the check
stops accepting `ready=unsupported`, alarms on a portal disabled after setup, and reads the new readiness lines.

### Changes Required:

#### 1. Deploy history

**File**: `deploy/ops/ad-deploy-root` (`write_env`), `deploy/ops/ad-deploy.test.ts`, `deploy/ops/install-ops.sh`, `deploy/ops/install-ops.test.sh`

**Intent**: `write_env` appends `<epoch> <sha40>` to `$APP_DIR/deploy-history` (root-owned 0644, tmp + `mv -f`, inside
the deploy lock) only when the sha is not already listed; the installer seeds it, only when the file is absent, from
`deploy.env` `PREV_TAG` then `APP_TAG` (each only when a full 40-hex sha; `PREV_TAG` skipped when equal to `APP_TAG`;
idempotent: the "second run: no changes" check still passes). See Critical Implementation Details (plan-review F1).

**Contract**: file format: one `^[0-9]{1,12} [0-9a-f]{40}$` line per first-seen sha, oldest first; any other line is
ignored by the reader. A rollback (`PREV_TAG` re-deploy) appends nothing.

#### 2. Wrapper check lines

**File**: `deploy/systemd/ai-digest-run.sh` (`mode_check`, `portal_line`, `portal_ready`), `deploy/systemd/ai-digest-run.test.ts`

**Intent**:
- New `deploy_line` in `mode_check`: newest = last valid history line; `run: mode=check deploy=current app_tag=<12>`,
  `deploy=older app_tag=<12> newest=<12>` (→ `check_fail older-image`) or `deploy=unknown` (file missing, unreadable
  or no valid line; no alarm). Runs even with the portal not enabled (one image for engine and portal).
- `portal_line`: the final test no longer accepts `unsupported`; when the unit is not enabled and `$APP_DIR/portal.env`
  exists (`-e` or `-L`), print `portal=not-enabled after-setup` and `check_fail portal-after-setup`; else
  `portal=not-enabled` (no alarm).
- `portal_ready` also reads `engine_db=*`/`runs_db=*` (first word, `^[A-Za-z_]{1,32}$` else `other`; absent →
  `unknown`); after the portal line, when readiness was read, print `run: mode=check engine_db=<w> runs_db=<w>` and
  `check_fail engine-db` / `check_fail runs-db` for anything but `ok` or `unknown`.

- Follow-up `portal-proc-lookup` #1 (Trigger "the next edit of `deploy/systemd/ai-digest-run.test.ts`" fires here):
  the `afterAll` of describe "the lookup run against fixture /proc trees" removes only the `mkdtempSync` dirs this run
  created (kept in an array), not every `lookupfx-*` entry of `tmpdir()`.

**Contract**: the existing portal line format (ending `ready=<…> problems=<…>`) unchanged; new reason tokens
`older-image`, `portal-after-setup`, `engine-db`, `runs-db` match `src/core/run-record-run.ts` `TOKEN`; the `unsupported`
→ exit 0 test over `READINESS_FIXTURES` flips to exit ≥ 1 for the wrapper only (`ad-ops.test.ts` unchanged).

#### 3. Mail intro and runbook

**File**: `src/core/run-notify-failure.ts` (`INTRO["ai-digest-check.service"]`), `src/core/run-notify-failure.test.ts`, `deploy/README.md` §§ 13, 15, 16

**Intent**: Polish intro naming all check reasons: „Kontrola: digest nie wyszedł, brak udanego codziennego runu od ponad
2 dni, wyłączony timer, kopia zapasowa, portal, baza silnika albo produkcja na starszym obrazie niż ostatnio wdrożony
— powody w linii `run: mode=check` poniżej.” Runbook: the history file (§ 13; § 15: reinstall only after a verified forward deploy, so the seed order holds), the new check words and tokens (§ 15),
and § 16 retirement: „remove `portal.env`” as the quiet path after `systemctl disable --now`.

**Contract**: subject unchanged; the intro is the only text change.

### Success Criteria:

#### Automated Verification:

- Red first, then green: `ad-deploy.test.ts` (first deploy appends; re-deploy of a listed sha appends nothing; a rollback to `PREV_TAG` leaves the newest unchanged, also starting from a history holding only the installer's seed `PREV_TAG`,`APP_TAG`), `ai-digest-run.test.ts` (`deploy=older … newest=` with exit ≥ 1 and reason `older-image`; `deploy=current`; missing and garbage history → `deploy=unknown`, no reason; `ready=unsupported` → exit ≥ 1 reason `portal`; `portal.env` present + not enabled → `after-setup` + reason; absent → no alarm; `engine_db=DB_TOO_OLD` → reason `engine-db`; no engine lines → `unknown`, no reason), `run-notify-failure.test.ts` (new intro)
- Compatibility test: `deploy/ops/ad-ops.test.ts` passes unchanged against every `READINESS_FIXTURES` row (the server's `ad-ops-root` parser) and `scripts/prod-verify.test.ts` passes unchanged
- Deliberate break: make `write_env` append on every deploy → the rollback case red (meta-check: proves a rollback cannot become the newest sha, the whole point of the alarm)
- Shellcheck (sandbox disabled): the `git ls-files … | xargs -0 docker run … koalaman/shellcheck:v0.11.0` command of `AGENTS.md` exits 0
- Installer container test (sandbox disabled): `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED` with a seeded history file asserted (two lines, `PREV_TAG` then `APP_TAG`, from a test `deploy.env` carrying both)
- Gate counts: Vitest files unchanged, tests baseline + new cases; local gate green (E2E skipped: `Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] Every new check word comes from a fixed set or is a validated 12-hex prefix; no raw readiness or history text reaches a line; the `mode_check` time-budget comment still sums to ≤ 600 s
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has `PASS: systemd units installed and verified`, `PASS: second run: no changes` and `ALL PASSED` (all seen in `scripts/ci-local.sh --log 682c8ce32680b7497a77b9901e5f2c2fc5fcf231 ops-check`)
- [human] Decision against the owner's literal "older than the head of `main`": the server compares with the newest sha it ever deployed (no GitHub access on the box); confirm or ask for a GitHub-side check
- [human] After the verified deploy, re-run `install-ops.sh` (runbook § 15) and confirm `/opt/ai-digest/deploy-history` holds `PREV_TAG` then the production sha (reinstall only after a verified forward deploy, never right after a rollback); the next check prints `deploy=current` and, with the portal enabled, `engine_db=ok runs_db=ok`

---

## Phase 4: Run record on every exit path and a stale run mark

Driver: tdd
Driver why: no lock-busy record, no `cleanup` record, no record-failure stamp and no stale rule exist; `ai-digest-run.test.ts` and `runs.test.ts` cases can fail first.
Full e2e in phase gate: yes

Closes OB-93, OB-94.

### Overview

Every run that reached its lock is recorded; a failing record leaves a stamp the check alarms on; the dashboard marks a
run line whose record stopped.

### Changes Required:

#### 1. Wrapper records lock-busy and wrapper errors; record failures alarm

**File**: `deploy/systemd/ai-digest-run.sh` (`mode_daily`, `mode_friday`, `mode_backup`, `mode_check`, `lock`, `cleanup`, `record_run`, `mode_check`), `deploy/systemd/ai-digest-run.test.ts`

**Intent**: Set `RUN_STARTED` before `lock` in all four modes; `lock` failure records with the extra reason `lock-busy`
(through `die`); `cleanup`'s "wrapper error" branch calls `record_run 3 wrapper` (it returns at once if `die` already
recorded). `record_run` captures the container's output instead of discarding it, keeps only a trailing well-formed
code (`^[A-Z][A-Z0-9_]{0,40}$` after the last ` | `) else `other`, prints `run: mode=<m> record=failed record_exit=<n> cause=<word>`,
and writes `$APP_DIR/last-record-failed` (removed on `record=ok`). `mode_check` prints `record=failed-recent` and
`check_fail record-failed` when that stamp is under 7 days old (the `stamp_line` pattern; the check alarms on earlier
runs' failures only).

**Contract**: `record=ok` line and the record bound (20 s) unchanged; new tokens `lock-busy`, `record-failed`; the
"no record for … a die before the start line" test flips to "a lock-busy run is recorded".

#### 2. Stale rule and run line

**File**: `src/core/status/runs.ts`, `src/core/status/runs.test.ts`, `src/app/dashboard/run-summary.tsx`, `src/app/page.tsx` (passes `now` if not already), `change.md` (DESIGN-GAP note)

**Intent**: `RunView` gains `stale: boolean` from a pure rule with `now` injected: daily ended > 30 h ago, friday or
check > 8 days. 30 h = 24 h cadence + `ai-digest-daily.service` `TimeoutStartSec=3h` + the 30 min `lock 1800` wait +
slack: the previous row is measured from its `ended_at`, so a short run followed by a long one must not read as stale
while the long one is still running (plan-review F2; 26 h would mark it stale for up to ~1.5 h every such day). `RunLine` adds one detail line with the existing warning icon: „Brak nowszego przebiegu — zapis
przebiegów mógł się zatrzymać” (DESIGN-GAP comment + `change.md` row). Lock-busy rows are shown as the latest run
(decision below); no `latestByMode` filter.

**Contract**: `export function isStale(mode: string, endedAt: string, now: Date): boolean` in `runs.ts`; an invalid
`endedAt` is stale; no new component, tokens only.

### Success Criteria:

#### Automated Verification:

- Red first, then green: `ai-digest-run.test.ts` (`STUB_FLOCK_EXIT=1` in each mode → a `record-run` call with reasons `…,lock-busy,wrapper`; an injected wrapper error records once; a failing record stub prints `cause=SQLITE_BUSY` for `… | SQLITE_BUSY` and `cause=other` for a message, writes the stamp, and the next check alarms `record-failed`; a later `record=ok` removes the stamp), `runs.test.ts` (`isStale` at 29 h/31 h daily, 7 d/9 d friday and check, invalid date)
- Deliberate break: set `RUN_STARTED` after `lock` again → the lock-busy record case red (meta-check: the test must go red because no record is made, not because of the reason token — assert both)
- Shellcheck and installer container test as in Phase 3 (sandbox disabled), both exit 0 / `ALL PASSED`
- Gate counts: Vitest files unchanged, tests baseline + new cases; local gate green including `pnpm exec playwright test` (25 passed: no seeded line is stale yet); smoke 3100 passes

#### Manual Verification:

- [reviewer] No record line prints container output beyond the validated `cause=` word (risk #7); `cleanup` cannot record twice
- [visual] Dashboard „Ostatnie przebiegi” with a stale Piątkowy line (temp `AI_DIGEST_ROOT` with a `record-run --ended` 9 days ago, visual port 3101) and with no stale line; light and dark, desktop and ~400 px
- [human] After the reinstall, `ssh ad-ops runs` shows `record=ok` lines and, if a timer collides, a recorded `lock-busy` run on the dashboard

---

## Phase 5: `ad-ops runs` and the Deploy portal gate; seam sweep

Driver: tdd
Driver why: no per-mode tails, no safe-tail rule, no new pass-throughs and no `portal` job exist; `ad-ops.test.ts` `describe("runs")` and `scripts/prod-deploy.test.ts` cases can fail first.
Full e2e in phase gate: no

Closes OB-50 (+ run-and-source-status #8), OB-68, OB-69/20 (+ portal-backup-watch #4), OB-95 (filter), OB-82 (+ portal-walking-skeleton #3).

### Overview

`ssh ad-ops runs` shows what the earlier phases log; a Deploy with an unhealthy portal fails visibly without hiding the
deploy from `prod-deploy.sh`.

### Changes Required:

#### 1. `cmd_runs`

**File**: `deploy/ops/ad-ops-root` (`cmd_runs`), `deploy/ops/ad-ops.test.ts`

**Intent**: Per-mode tails over 14 days: daily 20, check 14, friday 6, backup 8, alert 6. Portal filter adds
`engine_db=`, `runs_db=`, `sources=`, `request_error` and `run: mode=portal`; `docker:` lines show only `docker:` plus
the text up to the first `:` after it (fixed head) and Next ` ⨯` lines only ` ⨯ <Name>` (`^[A-Za-z]\w{0,40}`), never a
message. The ` |` tail is kept only when it matches `^[A-Za-z]\w{0,40}( [A-Z][A-Z0-9_]{0,40})?$` (`describeDbError`
shape), else cut as today. Portal tail stays 20 lines.

**Contract**: output still printable-only and cut to 300 characters; no free text passes (risk #7).

#### 2. Deploy `portal` job and `prod-deploy.sh`

**File**: `.github/workflows/deploy.yml`, `scripts/prod-deploy.sh` (`wait` loop and rollback loop), `scripts/prod-deploy.test.ts`

**Intent**: The `Deploy` step tees `ad-deploy` output (keeping the `ssh` exit code: Actions' default `bash -e {0}` has
no `pipefail`, so take `${PIPESTATUS[1]}` or write to a file and `cat` it; plan-review F5) and exports the `portal=` line as a job
output; a new job `portal` (`needs: deploy`, `if: needs.deploy.result == 'success'`) fails with `::error::` when the
line is `portal=restarted health=<x>` with `x ≠ healthy`, passes on `healthy` or `portal=not-active`, and warns when
the line is missing (old server script). `prod-deploy.sh`: a completed run whose conclusion is `failure` but whose
`deploy` job is `success` prints `prod-deploy: run <id> deployed <sha>; a later job failed` and runs `verify` (both
loops). Update the `decide` job comment (it no longer alone defines the conclusion).

**Contract**: `deploy_job_ok` unchanged; exit codes of `prod-deploy.sh` unchanged in meaning (0/1/2/3/4/5).

#### 3. Seam sweep and docs

**File**: `AGENTS.md` (Commands: `ssh ad-ops runs`, check line words, readiness lines), `deploy/README.md` § 13 (the `portal` job), any file touched in Phases 1–5

**Intent**: Remove duplicated helpers or stale comments left by earlier phases (e.g. a second safe-tail regex, comments
that still say "unsupported is never an alarm" or "the record output is never printed", the `decide` job comment), and
make `AGENTS.md`/runbook match the new words.

**Contract**: prose only plus removals; no behaviour change.

### Success Criteria:

#### Automated Verification:

- Red first, then green: `ad-ops.test.ts` `describe("runs")` (a busy `daily` mode does not push `friday`/`backup` lines out; `engine_db=unavailable code=SQLITE_BUSY`, `runs_db=missing`, `sources=invalid`, `request_error …`, `run: mode=portal …` shown; `| TypeError SQLITE_BUSY` kept, `| Error: connect to smtp.example.org` cut; a `docker:` line with a path shows only its head), `prod-deploy.test.ts` (run `failure` + `deploy` job `success` → `verify` called, its exit passed through, in `wait` and rollback; run `failure` + `deploy` job `failure` → exit 1 as today)
- Deliberate break: in `prod-deploy.sh` accept `failure` runs without checking `deploy_job_ok` → the "deploy job failed" case red (meta-check: proves a failed deploy is never verified as live)
- Actionlint, shellcheck and installer test (sandbox disabled): `docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.7 .github/workflows/ci.yml .github/workflows/deploy.yml .github/workflows/image.yml` exits 0; shellcheck command exits 0; `install-ops.test.sh` ends `ALL PASSED`
- Seam sweep: `grep -rn "lastLogged\|version_mismatch" src/ scripts/ deploy/` finds nothing; no comment in `deploy/systemd/ai-digest-run.sh` claims `unsupported` is never an alarm
- Gate counts: Vitest files unchanged, tests baseline + new cases; local gate green (E2E skipped: `Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha>` summary has `ops-check success` (seen as `ops-check success 23` in `scripts/ci-local.sh --log 682c8ce32680b7497a77b9901e5f2c2fc5fcf231`)
- [reviewer] `cmd_runs` passes no free text: every new branch is a fixed word, a validated name/code or a cut head
- [human] On the first Deploy after the merge, the `portal` job is green and `scripts/prod-deploy.sh wait` verifies; after the reinstall `ssh ad-ops runs` shows the per-mode tails and any `engine_db=`/`request_error` lines

---

## Phase 6: E2E — stale run mark on the dashboard

Driver: e2e
Driver why: the stale mark exists only in rendered UI and is built by Phase 4; risk test-plan #1 („strażnik żyje, skoro nie alarmuje”: a stopped run record must not read as fresh), slug `dashboard-matches-engine`; contract E2E=on.
Full e2e in phase gate: yes

### Overview

Age one seeded run so the dashboard must show the stale mark, and prove the fresh lines carry none.

### Changes Required:

#### 1. Seed and spec

**File**: `tests/e2e/support/engine-seed.ts`, `tests/e2e/run-and-source-status.spec.ts`

**Intent**: Seed the Piątkowy run 9 days ago (still exit 0, so „Zakończono” holds); add a test
`dashboard-matches-engine (#1): a stopped run record is marked stale` asserting the Piątkowy line contains „Brak
nowszego przebiegu” and the Dzienny and Kontrola lines do not.

**Contract**: rules in `.claude/skills/10x-e2e/references/e2e-quality-rules.md`; role/name locators like the existing spec.

### Success Criteria:

#### Automated Verification:

- Single spec green: `pnpm exec playwright test tests/e2e/run-and-source-status.spec.ts`
- Deliberate break: make `isStale` return `false` → the new test red (quoted in handoff §3), restored green (meta-check: the existing "Zakończono" assertion stays green, so the red is the mark, not the seed)
- Full suite: `pnpm exec playwright test` = baseline 25 + 1 passed; local gate green; ports 3102, 3103 free after

#### Manual Verification:

- [reviewer] The spec asserts the rendered text in the Piątkowy list item, not page-wide text; the seed change does not alter other specs' expectations

---

## Testing Strategy

### Unit Tests:

- `read-only.ts` predicate and rethrow; status readers' log words; `format.ts` fallback; `request-error.ts` line shape and guards; `readiness.ts` lines; `runs.ts` `isStale`; `run-notify-failure.ts` intro.

### Integration Tests:

- Shell scripts under Vitest with PATH stubs (`ai-digest-run.test.ts`, `ad-ops.test.ts`, `ad-deploy.test.ts`,
  `prod-deploy.test.ts`, `prod-verify.test.ts`), the shared readiness fixtures as the cross-parser contract, the
  installer container test, image smoke.

### Manual Testing Steps:

1. Visual gate on the error page states (Phase 1) and the stale run line (Phase 4).
2. After the merge: the first Deploy's `portal` job, `prod-deploy.sh wait` verify, the maintainer's reinstall, the next check line.

## Performance Considerations

Readiness opens two read-only handles per request (reused per process by `read-only.ts`); `mode_check` adds file reads
only; `cmd_runs` runs one `journalctl` per tag as today, filtered per mode in the shell.

## Migration Notes

No database migration. Server files: `/opt/ai-digest/deploy-history` (new, seeded by the installer),
`/opt/ai-digest/last-record-failed` (new stamp). Both server scripts tolerate their absence (`unknown`, no alarm), so an
old wrapper with a new image and a new wrapper with an old image both work; the scripts reach the server only by the
maintainer's reinstall.

## References

- Research: `context/changes/portal-audit-fixes/research.md`
- Change and inventory: `context/changes/portal-audit-fixes/change.md`
- Format example: `context/archive/2026-11-13-portal-readiness-classify/plan.md`
- Audits: `context/audits/observability/2026-11-13_1603-…`, `2026-11-13_1802-…`, `2026-11-14_0206-…`

## Open Risks & Assumptions

- `onRequestError` may or may not receive `notFound()`/`redirect()` throws (undocumented); the `NEXT_` guard covers both.
- A render error streamed inside Suspense keeps HTTP 200 (Next docs "The HTTP contract"); the fix makes it visible, not a 5xx.
- The history misses a maintainer dispatch of an ancestor this server never ran (rare): it would be appended as "newest"
  and the alarm would stay quiet until the next forward deploy.
- Image smoke's engine root may lack `runs.db`; Phase 2 pins the word it really answers.

## Known risks

- (plan-review F7) `isClassifiable` keys on a well-formed code, so a SQL bug in a reader query (`SQLITE_ERROR` "no such
  column") still renders „unavailable” instead of reaching the error boundary; it is logged with its code
  (`engine_db=unavailable code=SQLITE_ERROR`) and visible in `ad-ops runs` after Phase 5. Narrowing it would hide a real
  schema drift between engine and portal images.
- (plan-review F8) `engine_db=DB_TOO_OLD` is a Friday alarm: a deploy that ships an engine migration and lands on a
  Friday between the 05:00 daily run and the 09:15 check alarms once until the next daily run migrates the database.
- (plan-review F1 residual) The history cannot order a rollback to a sha older than `PREV_TAG` that this server never
  recorded (it would become "newest"), nor a reinstall done while production is rolled back (seed order then wrong).
  The runbook § 15 step says reinstall only after a verified forward deploy.

## Autonomous decisions

- **Phases 1+2 of the research merged; 6 phases total (5 tdd + 1 e2e).** Rejected: 7 thin phases. Why: the rethrow is
  only safe with the boundary, and the contract asks for 5–6 coarse phases. Would change: Phase 1 failing to finish in
  one agent (then split the UI files out).
- **Older image = "newest sha this server ever deployed" via `deploy-history`, seeded by the installer.** Rejected: a
  GitHub read on the server, a commit-time label (absent on every rollback target), seeding in `write_env` (a first
  rollback would become newest). Deviates from the owner's literal "head of `main`" → `[human]` row in Phase 3. Would
  change: owner allowing a server-side GitHub read.
- **Quiet path for a retired portal = remove `portal.env`.** Rejected: `portal-state/` (disposable, recreated by
  restore). Would change: a portal setup that keeps `portal.env` after retirement.
- **Lock-busy rows are shown as the latest run** (no `latestByMode` filter). Why: the holder is still running and the
  daily lock-busy already alarms by mail; the next normal run replaces it. Would change: a dashboard confusion report.
- **No E2E for the error page.** Proof = unit test of `logRequestError`, the deliberate break, and the `[visual]` row
  from a temporary throw. Rejected: a test-only seed whose schema throws an uncoded error (no evidence one exists).
  Would change: a deterministic product path that throws during render.
- **Readiness `engine_db=`/`runs_db=` informational; Friday alarms on them.** Rejected: flipping `ready=` (old
  parsers → `problems=unknown` → `prod-verify` exit 1 rollback; `DB_TOO_OLD` normal after an engine migration
  deploy). This replaces `change.md` P4's "prod-verify notice". Would change: every parser and checkout understanding
  the words and an owner wish for deploy-time engine readiness.
- **OB-82 as a separate `portal` job plus `prod-deploy.sh` accepting a failed run whose `deploy` job succeeded.**
  Rejected: failing inside `Verify` (job `deploy` → `deploy_job_ok` false → live deploy hidden, exit 3 lost). Would
  change: `wait` rewritten to rely on `deploy_job_ok` alone.
- **Thresholds** daily 30 h (plan-review F2 raised change.md P3's 26 h: 3 h daily timeout + 30 min lock wait), weekly 8 d, record failure 7 d (change.md P3). Would change: owner thresholds or a false
  alarm after a normal deploy.
- **DESIGN-GAP copy** chosen here (error page, stale line), neutral Polish. Would change: owner copy.
- **No `cmd_status` key**, so db-offsite-backup #4 stays deferred. Would change: a need for the older-image fact in `ad-ops status`.
- **No roadmap edit** (fix slice without a roadmap row).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Engine reads honest and unhandled errors visible

#### Automated

- [x] 1.1 Red first, then green: read-only, format, dashboard, items, runs and request-error cases — b30d9a8
- [x] 1.2 `grep -n "lastLogged" src/core/status/` finds nothing — b30d9a8
- [x] 1.3 Deliberate breaks: classify-all, itemExists catch-all, NEXT_ guard — each red then restored — b30d9a8
- [x] 1.4 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — b30d9a8

#### Manual

- [x] 1.5 [reviewer] proxy.ts not in diff, itemExists safe; no message/path/URL in any log line — impl-review
- [x] 1.6 [reviewer] DESIGN-GAP comments and change.md row; no AppShell or src/core import in error files — impl-review
- [x] 1.7 [visual] Error page states (/, /login, global-error) light and dark, desktop and ~400 px — visual gate, 3f30b81

### Phase 2: Readiness reports the engine databases

#### Automated

- [x] 2.1 Red first, then green: readiness lines and fixture cases in both parsers' tests — 6b78f9d
- [x] 2.2 Deliberate break: engine_db flips ready → "ready unchanged" case red, restored — 6b78f9d
- [x] 2.3 Gate counts baseline + delta; local gate green incl. full E2E (readiness spec with new lines) and smoke 3100 — 6b78f9d
- [x] 2.4 Image smoke ALL PASSED; break dropping runs_db= line fails it, restored — 6b78f9d

#### Manual

- [x] 2.5 [reviewer] ad-ops-root and prod-verify.sh not in diff; new lines carry fixed words only — impl-review
- [x] 2.6 [reviewer] (CI at ship) image job log has the readiness PASS line and ALL PASSED — CI ci-local@348f19a

### Phase 3: Friday check alarms: older image, unsupported route, portal after setup, engine readiness, mail intro

#### Automated

- [x] 3.1 Red first, then green: ad-deploy history, wrapper check words, notify-failure intro — e1953e2
- [x] 3.2 Compatibility test: ad-ops.test.ts and prod-verify.test.ts pass unchanged over all readiness fixtures — e1953e2
- [x] 3.3 Deliberate break: write_env appends every deploy → rollback case red, restored — e1953e2
- [x] 3.4 Shellcheck exits 0 — e1953e2
- [x] 3.5 Installer container test ALL PASSED with the seeded history asserted — e1953e2
- [x] 3.6 Gate counts baseline + delta; local gate green (E2E skipped) — e1953e2

#### Manual

- [x] 3.7 [reviewer] Fixed words only in new check lines; time-budget comment ≤ 600 s — impl-review
- [x] 3.8 [reviewer] (CI at ship) ops-check log has systemd units verified, second run no changes, ALL PASSED — CI ci-local@348f19a
- [x] 3.9 [human] Confirm "newest sha deployed here" instead of the head of main — decyzja właściciela 2026-11-18: akceptuję: wdrażamy każdy merge, więc najnowszy wdrożony sha = głowa main
- [x] 3.10 [human] Reinstall after the verified deploy; deploy-history holds the prod sha; next check deploy=current — decyzja właściciela 2026-11-18: reinstalacja zrobiona

### Phase 4: Run record on every exit path and a stale run mark

#### Automated

- [x] 4.1 Red first, then green: lock-busy and wrapper-error records, record cause and stamp, isStale — 60c5fee
- [x] 4.2 Deliberate break: RUN_STARTED after lock → lock-busy record case red, restored — 60c5fee
- [x] 4.3 Shellcheck and installer container test green — 60c5fee
- [x] 4.4 Gate counts baseline + delta; local gate green incl. full E2E (25 passed) and smoke 3100 — 60c5fee

#### Manual

- [x] 4.5 [reviewer] Only the validated cause word printed; cleanup cannot record twice — impl-review
- [x] 4.6 [visual] Run summary with and without a stale Piątkowy line, light and dark, desktop and ~400 px — visual gate
- [x] 4.7 [human] After the reinstall, record=ok lines in ad-ops runs and a recorded lock-busy run if one occurs — decyzja właściciela 2026-11-18: linie `record=ok` w `ssh ad-ops runs`

### Phase 5: `ad-ops runs` and the Deploy portal gate; seam sweep

#### Automated

- [x] 5.1 Red first, then green: cmd_runs per-mode tails, pass-throughs, safe tail; prod-deploy failed-run-with-deploy-success — 059986a
- [x] 5.2 Deliberate break: accept failure runs without deploy_job_ok → deploy-job-failed case red, restored — 059986a
- [x] 5.3 Actionlint, shellcheck and installer test green — 059986a
- [x] 5.4 Seam sweep: no lastLogged/version_mismatch, no stale unsupported comment — 059986a
- [x] 5.5 Gate counts baseline + delta; local gate green (E2E skipped) — 059986a

#### Manual

- [x] 5.6 [reviewer] (CI at ship) ci-local summary has ops-check success — CI ci-local@348f19a
- [x] 5.7 [reviewer] cmd_runs passes no free text — impl-review
- [x] 5.8 [human] First Deploy after merge: portal job green, wait verifies; after reinstall ad-ops runs shows new tails and lines — zweryfikowane 2026-11-25: każdy deploy od tamtej pory przechodzi prod-verify (ostatnio d0d4f63), ssh ad-ops runs pokazuje nowe linie (ISO, pull:) (H-015)

### Phase 6: E2E — stale run mark on the dashboard

#### Automated

- [x] 6.1 Single spec green: run-and-source-status.spec.ts — 4908025
- [x] 6.2 Deliberate break: isStale false → new test red, restored — 4908025
- [x] 6.3 Full suite baseline 25 + 1 passed; local gate green; ports free — 4908025

#### Manual

- [x] 6.4 [reviewer] Spec asserts inside the Piątkowy list item; seed change leaves other specs' expectations intact — impl-review
