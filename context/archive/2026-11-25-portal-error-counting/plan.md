# portal-error-counting Implementation Plan

## Overview

Second change of run `2026-11-24-audit-fixes-3` (owner decision 2026-11-24 „A + B”, theme B), non-roadmap, change
`fix:portal-error-counting`, branch `feat/portal-error-counting` from `main` at `02bd102`. Audit ids carry their report
date: **(11-24)** = `context/audits/observability/2026-11-24_0510-scheduled-alarms-portal-errors-landing-deploy-checks.md`,
**(11-18)** = `context/audits/observability/2026-11-18_1759-settings-usage-manual-run-landing.md`.

Closes OB-257, OB-259, OB-260, OB-261, OB-262 (11-24), the counting half of OB-258 (11-24), OB-178, OB-177, OB-187
(11-18), `portal-error-alarms` impl-review F4/F5 and the OOM read of OB-113 (2026-11-16). The theme: every caught portal
fault, restart and swallowed repeat ends up in the one daily `run: mode=daily portal_errors=` line under the one advisory
reason `portal-errors`; a `usage.db` that cannot be written closes the chat pool; readiness names `settings_db=` and the
usage write state, and every readiness parser classifies them.

Binding rules applied: privacy (lines carry fixed words, counts and ` | Name CODE` only — never an address, message,
query string, cookie value or user text); the owner-accepted policy 2026-11-24 (`portal-errors` advisory, thresholds
3 / 5 / 3 / 1 for `portal_errors=`, `client_owner=`, `skew=`, `capped=`, anon `client_error` never counted; the other
advisory reasons and bounds 72 h / 1800 s / 30 h unchanged); every new counter, threshold, reason class and every new or
changed mail or user-facing sentence is a `[human]` row; the image lesson (a phase that changes what `src/core` imports
from `src/lib` or `deploy/` updates the `Dockerfile` copies in that phase; impl-review builds the image and runs
`scripts/image-smoke.sh`). `context/foundation/lessons.md` does not exist (checked), so only the contract's binding
lesson applies; it is named in every phase that touches `src/core`.

## Current State Analysis

From `research.md` (commit `01bd73d`), re-read by symbol at `01bd73d`:

- `deploy/systemd/ai-digest-run.sh` `portal_errors_line` greps five EREs (mirrored in `deploy/engine-line-fixtures.ts`
  `PORTAL_ERROR_EREs`, seam rows in `src/core/portal/journal-seam.test.ts`) with `grep -c`; thresholds
  `PORTAL_REQUEST_ERRORS_MAX=3`, `PORTAL_CLIENT_OWNER_MAX=5`, `PORTAL_SKEW_MAX=3`, `PORTAL_CAPPED_MAX=1`; one reason
  `portal-errors`. Caught faults (`chat_turn=error`, `*_db=error`, `db=unavailable`, `<op> db error`,
  `share_send=failed`, `test_mail=failed`, `manual_request … result=io`, …) are never counted (OB-257, OB-258).
- `src/core/portal/log.ts` `portalLog`: 60 s dedup per whole line, `SEEN_MAX = 256` (eviction drops the pending count),
  `suppressed=<n>` printed only when the same line prints again after the window. `src/core/portal/client-error.ts`
  `rollWindow` prints `client_error=dropped` only on the next call after the 10-min window (OB-261).
- `src/app/api/client-error/route.ts` `POST`: 415/413/unparseable are logged `caller=anon` before any session read;
  otherwise `hasSession` (opens `portal.db`; on a fault logs `session_check db error` and returns false → `anon`).
  `acceptClientError` logs `client_error=refused … cause=bad_body` outside `rollWindow` (F4/F5, OB-258).
- `src/instrumentation.ts` `register()` only calls `logStartup`; `onRequestError` ignores its `request` argument;
  `src/core/portal/request-error.ts` `logRequestError` prints `route= path= digest= tag=`, no caller (OB-262), and
  `ROUTE_TYPES` has no `process` (OB-260). Next 16.4.6 already registers its own `uncaughtException` /
  `unhandledRejection` listeners (free text, no `portal:` word), so the process survives but nothing counts.
- OB-262 premise narrowed (research § 1): an unknown/fabricated `Next-Action` id never reaches `onRequestError`; only a
  valid public action id with a garbage or oversize body does (`route=action` or `route=render`). Narrow, anonymous noise.
- OB-259 premise **contradicted** (research § 2): on systemd 255 `OnFailure=` fires on every failed portal run (recorded
  measurement 2026-11-13 and production trial 2026-11-14, runbook § 16). Silent are the exit-143 restarts. Per restart
  the journal tag `ai-digest-portal` already carries `portal: stopped exit= oom= health_streak= result=`,
  optional `portal: health-kill`, and `portal: start tag=<sha> manual=<w>`.
- `src/core/usage/record.ts` `bindUsage` swallows a `recordCall` fault (logs `usage_db=error` once per binding); the pool
  gate in `src/core/chat/guards.ts` (`restRefusal`, `threadPoolRefusal`) fails closed only on a READ fault
  (`StoreFault`), so a write-only fault keeps the pool open for good (OB-178).
  `src/core/chat/usage-capture.test.ts` pins the fail-open.
- `src/core/portal/readiness.ts` `optionalStoreLines` prints `chat_db`, `share_db`, `usage_db` (no `settings_db`,
  OB-177) and `version=<v>/<v>` in the real-file branch (OB-187). Parsers: `ai-digest-run.sh` `portal_ready` (+
  `mode_check` alarms `chat-db`/`share-db`), `deploy/ops/ad-ops-root` `portal_state`, `scripts/prod-verify.sh`
  (`keys=(…)` all required — a missing key skips every chat check; `chat_class`). Shared fixtures
  `deploy/readiness-fixtures.ts`.

## Desired End State

- The daily line reads `run: mode=daily portal_errors=<n> client_owner=<n> skew=<n> capped=<n> thumb=<n> faults=<n>
  anon_errors=<n> refused=<n> restarts=<n> oom=<n> starts=<n> dropped=<n>` (the first five fields unchanged in place);
  each counted class includes the repeats the dedup swallowed; any proposed threshold reached adds the existing advisory
  `portal-errors` (no new reason, no new mail sentence).
- `portalLog` never loses a pending repeat count: expired and evicted keys flush as `… repeats=<n>` lines, and a process
  exit flushes the rest; the client-error limiter flushes `dropped=` at exit.
- `request_error` lines carry `caller=owner|anon` (session-cookie presence, no store opened); process-level
  `uncaughtException`/`unhandledRejection` become `portal: request_error route=process path=uncaught|rejection …`.
- `/api/client-error` classes every line, refusals included, by cookie presence; a broken `portal.db` no longer turns the
  owner into `anon`; `bad_body` refusals are windowed.
- Three consecutive `usage.db` write faults close the chat/share/preview pool (`unavailable`, existing copy) with a
  15-minute half-open retry; readiness prints `usage_db=write_fault` while closed.
- Readiness prints `settings_db=` and `version=<v>/<track length>`; the check alarms `settings-db`/`usage-db`;
  `ssh ad-ops status` shows `portal_settings_db=`/`portal_usage_db=`; `prod-verify.sh` reads them optionally.

### Key Discoveries:

- New fields appended at the END of the daily line keep every existing consumer (runbook, `ad-ops` 330-char cut, tests)
  valid; the mail sentence `ADVISORY_SENTENCE["portal-errors"]` names only the line prefix (`run-notify-failure.ts`).
- A `request_error` line without `caller=` (older image, or `route=process`) must keep counting in `portal_errors=`;
  hence `portal_errors=` = all `request_error` lines minus `caller=anon` ones (research § 1).
- Process-wide state shared by route handlers and Server Actions lives on `globalThis[Symbol.for(…)]`
  (`src/core/chat/active-turn.ts` pattern) — the usage write-fault breaker must too.
- `prod-verify.sh` `keys` is all-or-nothing; the two new keys need their own optional read (an un-reinstalled
  `ad-ops-root` must not disable the chat checks).

## What We're NOT Doing

- OB-248 (second alarm channel) — out by the run contract. No new advisory reason, no new `ADVISORY_SENTENCE`, no change
  to `INTRO`/`ADVISORY_INTRO`/`FRIDAY_SENTENCE` or any accepted sentence.
- No change to the four accepted thresholds (3 / 5 / 3 / 1) or to anon `client_error` (never counted).
- No unit change for OB-259: `ai-digest-portal.service` and its comment are right (research § 2); no attempt to separate
  planned from external exit-143 stops (`starts=` is informational instead).
- No migration on any track (the breaker is process memory); `withUsageRead` unchanged (follow-up
  `portal-client-errors` #5 does not fire).
- No change to Next's own free-text `console.warn` of an unrecognised action id (side observation, follow-up only).
- No new UI and no new copy: the write-fault refusal reuses `availability-copy.ts` `stateBlock("unavailable")` and the
  share/preview `unavailable` copy as they are.
- `turn.ts`/`share.ts` `execute` duplication (follow-up `chat-share-obs-fixes`) not touched: counting stays wrapper-side.

## Implementation Approach

Six phases: two portal-side logging phases (totals and caller words), one wrapper counting phase that consumes them, one
pool-gate phase, one readiness-through-every-parser phase, and one docs + seam-sweep phase. Phases 1–5 are test-led
(`tdd`): each behaviour is absent and a unit/harness row can fail first. No phase is `e2e`: the only user-visible
effect (the `unavailable` refusal under a write fault) reuses an existing, E2E-covered state and an E2E write fault
cannot be staged without writing into the engine root; the full suite runs in the phase gates that touch routes, in
impl-review and in CI. No phase adds a `src/core` import of `deploy/` or a new `src/lib` module, so the `Dockerfile`
stays (an import-guard row per `src/core` phase).

## Critical Implementation Details

- **Caller by cookie presence (one helper)**: new `src/core/portal/caller.ts` `callerFromCookieHeader(header: string |
  undefined | string[]): "owner" | "anon"` — `owner` when the `Cookie` header carries a non-empty value under either
  `sessionCookieName(true)` or `sessionCookieName(false)` (`src/core/portal/config.ts`); never reads the value further,
  never opens a store, never throws. Used by `src/instrumentation.ts` (`request.headers.cookie`) and by
  `src/app/api/client-error/route.ts` (raw `cookie` request header), so both lines class a caller the same way.
- **`portalLog` flush words**: a line printed because the key repeats after the window keeps today's
  ` suppressed=<n>` (meaning: this occurrence plus n swallowed ones). A flush of a pending count with no new occurrence
  prints the same line with ` repeats=<n>` in the same position (before ` | tail`): on each `portalLog` call (a
  `dedup: false` call included), keys in `suppressed` whose window expired are flushed first and dropped from `seen` —
  **except the key of the current call**, which keeps today's path (a repeat after the window prints itself with
  ` suppressed=<n>`; plan-review F2); an evicted key with a pending count is flushed instead of dropped; exported
  `flushPortalLog()` flushes everything (exit). No timer anywhere (`setInterval` rejected: fake time in tests and two
  module graphs).
- **Process-wide log and limiter state (plan-review F1)**: Next bundles `src/instrumentation.ts`, route handlers and
  Server Actions as separate module graphs of one process (`src/core/chat/active-turn.ts` comment), so today's
  module-level `seen`/`suppressed` maps (`log.ts`) and `windows` (`client-error.ts`) are one copy per graph. The exit
  listener installed by `register()` would flush only the instrumentation graph's copy, and the route graphs' pending
  `repeats=`/`dropped=` counts would be lost at every stop. Phase 1 moves both onto `globalThis` slots
  (`Symbol.for("ai-digest.portal.log")`, `Symbol.for("ai-digest.portal.client-error")`, the `active-turn.ts` pattern);
  `resetPortalLog`/`resetClientErrorLimits` clear the shared slot. Side effect, intended: the dedup really is „per
  process” as `portalLog`'s doc already claims.
- **Wrapper arithmetic**: per class, count = (matching lines without ` repeats=`) + Σ` suppressed=<n>` + Σ` repeats=<n>`
  over matching lines; implemented with `grep -E` + `grep -oE ' (suppressed|repeats)=[0-9]+'` and a bash sum, no awk
  dependency beyond what the wrapper already uses. The `thumb`/`skew` subtraction from `client_owner` uses the same sums.
- **Process listeners**: installed once in `register()` (guard `globalThis[Symbol.for("ai-digest.process-handlers")]`):
  `uncaughtException` → `path=uncaught`, `unhandledRejection` → `path=rejection`, both through a new
  `logProcessError(kind, error)` in `request-error.ts` (`route=process`, `digest=none`, `tag=`, ` | Name CODE`), never
  throwing, never exiting, never re-raising (Next's own listener keeps the process alive). `process.on("exit")` calls
  `flushPortalLog()` and `flushClientErrorDrops()` (synchronous `console.error`).
- **Usage write-fault breaker**: new `src/core/usage/write-faults.ts` on `globalThis[Symbol.for("ai-digest.usage.write-faults")]`
  `{ count, lastFaultAt }`; `bindUsage` calls `noteUsageWriteFault(now)` on every caught write fault and
  `noteUsageWriteOk()` on every successful write. `usageWriteClosed(now)`: `count >= 3` and `now - lastFaultAt < 15 min`.
  After the 15 min the gate opens (half-open): the next call's write either resets the count or re-closes for 15 min.
  `restRefusal` checks it right after the `pool_day` read and throws `StoreFault("usage", new UsageWriteClosed())`, so
  every caller's existing `unavailable` path and `faultWord` (`usage_db=error`) apply unchanged.
- **Readiness store words**: `optionalStoreLines` adds `settings_db` (read-only opener, `settingsDbPath`,
  `settingsMigrationsDir`; never `readSettingsState`) and prints `version=<v>/<migrationCount(dir)>`; `usage_db` prints
  `usage_db=write_fault` while `usageWriteState().count >= 3` (closed or half-open) instead of `ok …`. `ready=` unchanged.
- **Parser classes**: `ai-digest-run.sh` `portal_ready` captures `settings_db=`/`usage_db=` first words like
  `chat_db=`; the check line appends ` settings_db=<w> usage_db=<w>` at its end; `mode_check` adds `settings-db` /
  `usage-db` on any word but `ok|absent|unknown|DB_TOO_OLD` (`write_fault` included). `ad-ops-root` prints
  `portal_settings_db=`/`portal_usage_db=` after `portal_share_db=`. `prod-verify.sh` reads the two keys outside the
  `keys` array (missing → notice); classes: `ok|absent|DB_TOO_OLD` quiet, `DB_TOO_NEW` notice, `write_fault` and the
  listed file-system words external (exit 3), any other word image (exit 1).

## Phase 1: Log and limiter totals, cookie caller on the client-error route (OB-261, F4/F5, OB-258 caller half)

Driver: tdd
Driver why: the `repeats=` flush, the exit flush exports, `callerFromCookieHeader` and the windowed `bad_body` are absent and `log.test.ts` / `client-error` tests can fail first.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (`src/core/portal/{log,client-error,caller}.ts`; binding image lesson: no new `src/lib`
or `deploy/` import); **`deploy/` affected: no**. Touches the route `/api/client-error` (exercised by E2E
`support/reports.ts` and the client-error specs), hence the full E2E in the gate.

### Changes Required:

#### 1. `portalLog` never loses a count

**File**: `src/core/portal/log.ts` (+ its test)

**Intent**: Every swallowed repeat eventually reaches the journal as a number the wrapper can add.

**Contract**: as in Critical Implementation Details (`repeats=<n>`, expired-key sweep on each call, eviction flush,
`export function flushPortalLog(deps?: LogDeps): void`); `dedup: false` lines unchanged (they still trigger the sweep);
the current call's key is never swept; `seen`/`suppressed` live on the `globalThis` slot (Critical Implementation
Details, F1); never throws.

#### 2. Limiter drops flushed at exit; `bad_body` windowed

**File**: `src/core/portal/client-error.ts` (+ test)

**Intent**: `dropped=` survives a quiet process end; a flood of malformed bodies is capped like reports (F4/F5).

**Contract**: `export function flushClientErrorDrops(deps?)` prints `client_error=dropped caller=<c> dropped=<n>` for
each window with a pending count and zeroes it; `acceptClientError` moves the `bad_body` refusal after `rollWindow`
and counts it in the caller's window (over the cap: `dropped += 1`, no line) like `refuseClientError`; `windows` live
on the `globalThis` slot (F1).

#### 3. One caller rule

**File**: new `src/core/portal/caller.ts` (+ test); `src/app/api/client-error/route.ts` `POST`

**Intent**: The owner stays `owner` when `portal.db` is broken; refusals carry the real class (OB-258, F5).

**Contract**: helper as in Critical Implementation Details. The route computes `caller` from the raw `cookie` header
before the content-type check and passes it to `refuseClientError` and `acceptClientError` on every path; `hasSession`
is no longer called by this route (its import goes).

### Success Criteria:

#### Automated Verification:

- `log.test.ts` rows red first: a key repeated 3× inside the window, then any other line after the window → one `… repeats=2` line before the new line, key gone from `seenSize()`; eviction of a key with a pending count → its `repeats=` line; `flushPortalLog()` prints every pending count once and a second call prints nothing; a repeat after the window still prints `suppressed=<n>` (unchanged: the current key is not swept); two module instances (`vi.resetModules()` + a second dynamic import of `log.ts`) share pending counts, and `flushPortalLog()` of one prints the other's `repeats=`
- `client-error` tests red first: `flushClientErrorDrops()` prints `client_error=dropped caller=owner dropped=<n>` once; 25 anon `bad_body` bodies in one window → 20 refusal lines (cap), the rest dropped; a drop counted through one module instance is flushed by a second instance (globalThis slot)
- `caller.test.ts`: both cookie names → `owner`; empty value, other cookie, missing/array header → `anon`; route test (or a pure helper test): a 415 with the session cookie logs `caller=owner`; `grep -n hasSession src/app/api/client-error/route.ts` empty
- Deliberate breaks, each red then restored: (a) eviction drops the count again → eviction row red; (b) `bad_body` back before `rollWindow` → cap row red; (c) helper reads only the secure name → plain-name row red. Meta-check: (a) fills 257 distinct keys with real `portalLog` calls, so it proves the eviction path, not the sweep
- Import guard: `grep -rhoE "from ['\"](\.\./)+deploy/[^'\"]+" src | sed -E 's#.*deploy/##' | sort -u` prints exactly `engine-line-fixtures` and `manual-fixtures`; `git diff --stat main -- Dockerfile .dockerignore` empty
- Gate: lint, typecheck, Vitest = baseline 202 files / 3751 tests + delta (sandbox disabled), build, smoke 3100, full E2E = baseline 113 passed

#### Manual Verification:

- [human] Owner accepts the caller rule „owner = a session cookie is present” for `client_error` lines and refusals (no `portal.db` read; a forged cookie is counted as owner and gets the owner cap 60, worst case one advisory mail a day)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Process listeners and the request caller word (OB-260, OB-262)

Driver: tdd
Driver why: `logProcessError`, `route=process`, the `caller=` word and the once-only listener install are absent and `request-error` / instrumentation tests can fail first.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (`src/instrumentation.ts`, `src/core/portal/request-error.ts`; binding image lesson: no
new `src/lib`/`deploy/` import); **`deploy/` affected: no**. `src/instrumentation.ts` sits under every route, hence the
full E2E.

### Changes Required:

#### 1. `caller=` on `request_error`

**File**: `src/core/portal/request-error.ts` `logRequestError`; `src/instrumentation.ts` `onRequestError` (+ tests)

**Intent**: Scanner noise on public routes is separable from the owner's errors (OB-262).

**Contract**: `logRequestError(error, context, deps?, caller?)`; the line becomes `portal: request_error route=<t>
path=<p> digest=<d> tag=<t> caller=<owner|anon>` (caller appended after `tag=`); `onRequestError` passes
`callerFromCookieHeader(request.headers?.cookie)` (typed defensively, `request` stays `unknown` at the boundary).

#### 2. Process-level errors

**File**: `src/core/portal/request-error.ts` new `logProcessError`; `src/instrumentation.ts` `register()` (+ tests)

**Intent**: An unhandled rejection or uncaught exception outside a request leaves a counted line (OB-260); pending
dedup and limiter counts reach the journal at exit (OB-261 second half).

**Contract**: as in Critical Implementation Details; `ROUTE_TYPES` gains `process`; the line has no `caller=` (counted
with the owner class by the wrapper). Install guard on a `globalThis` symbol; a second `register()` adds no listener.

### Success Criteria:

#### Automated Verification:

- `request-error` tests red first: with/without the session cookie → `caller=owner|anon` at the end of the line; `logProcessError("rejection", new TypeError())` → `portal: request_error route=process path=rejection digest=none tag=<w> | TypeError`; a non-Error reason → `| NonError`; never throws on a throwing getter
- Instrumentation test (module imported with `NEXT_RUNTIME=nodejs`, `process.on` spied): `register()` twice installs exactly one `uncaughtException`, one `unhandledRejection` and one `exit` listener; the `exit` listener calls both flushes; listeners never call `process.exit`
- Privacy row: no line of either function contains the error message, the cookie value or a URL (asserted with a message and cookie containing a marker string)
- Deliberate breaks: (a) drop the install guard → the „twice” row red; (b) read `request.headers.cookie` value into the line → privacy row red. Meta-check: (a) spies `process.on` on the real module, so it proves the guard, not a mock of it. Import guard and `Dockerfile` unchanged (as Phase 1); gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100, full E2E = baseline 113 passed

#### Manual Verification:

- [human] Owner accepts the new contents of the accepted counter `portal_errors=` (threshold 3 unchanged): owner and `route=process` `request_error` lines (and older lines without `caller=`) count; anon `request_error` lines move to the new `anon_errors=` (Phase 3)

**Implementation Note**: phase commit only on the local gate. Rollback: an older wrapper counts every `request_error`
line as today (prefix unchanged).

---

## Phase 3: Daily counting in the wrapper (OB-257, OB-258 counting half, OB-259, OB-261, OB-113 deploy half)

Driver: tdd
Driver why: the new fields, EREs and sums are absent and the wrapper harness and `journal-seam.test.ts` run the real script and the real EREs red first.
Full e2e in phase gate: no

### Overview

**Engine image affected: no** (`deploy/engine-line-fixtures.ts` is already copied by the `Dockerfile`; its new keys
change no import); **`deploy/` affected: yes** (`ai-digest-run.sh`, `engine-line-fixtures.ts`).

### Changes Required:

#### 1. New EREs (one source)

**File**: `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`; `src/core/portal/journal-seam.test.ts`

**Intent**: Every new count is spelled once and proven against real lines of the portal.

**Contract**: new keys, spelled as the wrapper greps them:
`requestAnon` `^portal: request_error .*caller=anon( |$)`;
`fault` `^portal: (chat_turn=error|(chat|share|settings|usage|engine)_db=error|db=unavailable|(login_link|login_confirm|session_check|logout) db error|share_send=failed|test_mail=failed|settings_save=failed|(share_generate|settings_preview)=failed reason=error|manual_request kind=[a-z_-]+ result=io)( |$)`;
`refusedOwner` `^portal: client_error=refused .*caller=owner( |$)`;
`restart` `^portal: stopped exit=[0-9]+ ` (the wrapper excludes `exit=(0|130|143)`);
`oom` `^portal: stopped .*oom=true( |$)`; `start` `^portal: start tag=`;
`droppedOwner` `^portal: client_error=dropped caller=owner dropped=[0-9]+`.
`chat_turn=error` is counted from both writers: the route's own catch (`reason=error | <Name CODE>`) and every turn
`src/core/chat/turn.ts` `logTurn` finishes with status `error` (`reason=auth`, `reason=error cause=timeout|deadline`,
`reason=<Error name>`), all genuine failures of an owner turn (plan-review F4); `chat_turn=paused|stopped|interrupted|
refused` stay out. Seam rows: a real line of every allow-listed call site matches `fault` (generated by calling the real logger with a
capturing `logError`, as the existing rows do); state words stay out (`engine_db=busy`, `engine_db=unavailable
code=DB_TOO_OLD`, `settings_db=recipients|dangling_active`, `share_send=partial|uncertain|cap|refused|busy`,
`chat_turn=paused|stopped|interrupted`, `share_generate=failed reason=<other>`); a line with `suppressed=`/`repeats=`
still matches its class.

#### 2. `portal_errors_line`

**File**: `deploy/systemd/ai-digest-run.sh` `portal_errors_line`, its header comment, new `PORTAL_*_MAX` globals
(+ `deploy/systemd/ai-digest-run.test.ts`)

**Intent**: Caught faults, owner refusals, anon request errors, restarts and OOM kills reach the daily count with their
swallowed repeats.

**Contract**: line as in Desired End State; `portal_errors` = request_error total − `requestAnon`; arithmetic as in
Critical Implementation Details; `restarts` = `restart` lines with exit ∉ {0,130,143}; `dropped` = Σ owner
`dropped=`. New thresholds (proposals): `PORTAL_FAULTS_MAX=3`, `PORTAL_ANON_ERRORS_MAX=5`, `PORTAL_REFUSED_MAX=3`,
`PORTAL_RESTARTS_MAX=1`, `PORTAL_OOM_MAX=1`; `starts` and `dropped` informational. Any reached → `add_reason
portal-errors` (existing advisory reason). `unknown` path unchanged.

### Success Criteria:

#### Automated Verification:

- `journal-seam.test.ts` rows red first: every allow-listed fault line matches `fault`, every state word does not; `requestAnon`, `refusedOwner`, `oom`, `start`, `droppedOwner` match their real lines; `restart` matches `exit=137` and the wrapper row excludes 0/130/143
- Harness rows red first: a journal with 2 `chat_turn=error` lines, one carrying `suppressed=2` → `faults=4` and `portal-errors`; a `repeats=3` request_error line alone → `portal_errors=3`; 4 anon request_error lines → `portal_errors=0 … anon_errors=4`, no reason; `stopped exit=137 oom=true` → `restarts=1 oom=1`, `portal-errors`; `stopped exit=143` → `restarts=0`; two `portal: start tag=` → `starts=2`, no reason; owner `client_error=dropped … dropped=7` → `dropped=7`, no reason; the existing rows (3 / 5 / 3 / 1, thumb, `unknown`, stamp) stay green with the five leading fields byte-identical
- Deliberate breaks: (a) drop the `repeats=` sum → the `repeats=3` row red; (b) `restarts` counts exit 143 → the 143 row red; (c) `fault` ERE without `( |$)` → the `share_generate=failed reason=model` exclusion row red. Meta-check: (a) the harness runs the real script on a stub journal, so it proves the bash arithmetic, not the TS fixture
- `bash -n deploy/systemd/ai-digest-run.sh`; gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [human] Owner accepts `faults=` (caught-fault allow-list, incl. every finished `chat_turn=error` such as `reason=auth`) with threshold 3, advisory under `portal-errors`
- [human] Owner accepts `anon_errors=` (anon `request_error`) with threshold 5, advisory under `portal-errors` (anon `client_error` stays uncounted)
- [human] Owner accepts `refused=` (owner `client_error=refused`) with threshold 3, advisory under `portal-errors`
- [human] Owner accepts `restarts=` (portal stops with exit ∉ {0,130,143}) and `oom=` with threshold 1 each, advisory under `portal-errors` (each failed run already mails through `OnFailure=`; the daily count survives a lost alert mail)
- [human] Owner accepts `starts=` and `dropped=` as informational fields (no threshold; owner capping already alarms through `capped=` at 1)
- [human] Owner accepts that swallowed repeats (`suppressed=`/`repeats=`) now add into every counted class, the four accepted counters included (thresholds 3 / 5 / 3 / 1 unchanged, counts can only grow)

**Implementation Note**: phase commit only on the local gate. Reaches the server through `DEPLOY_CMD`'s reinstall.

---

## Phase 4: Usage write faults close the pool (OB-178)

Driver: tdd
Driver why: the breaker module and the guard check are absent and `usage-capture.test.ts` pins today's fail-open, so it flips red first.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (`src/core/usage/{record,write-faults}.ts`, `src/core/chat/guards.ts`; binding image
lesson: no new `src/lib`/`deploy/` import); **`deploy/` affected: no**. Changes the refusals of the chat, share and
preview routes, hence the full E2E.

### Changes Required:

#### 1. The breaker

**File**: new `src/core/usage/write-faults.ts` (+ test); `src/core/usage/record.ts` `bindUsage`

**Intent**: A `usage.db` that cannot be written stops unmetered spending instead of failing open.

**Contract**: as in Critical Implementation Details (`noteUsageWriteFault(now)`, `noteUsageWriteOk()`,
`usageWriteClosed(now)`, `usageWriteState()` for readiness, `resetUsageWriteFaults()` for tests; N = 3, 15 min).
`bindUsage` keeps logging `usage_db=error` once per binding.

#### 2. The gate

**File**: `src/core/chat/guards.ts` `restRefusal` (+ `guards.test.ts`, `usage-capture.test.ts`)

**Intent**: Chat, share generation and preview refuse while the breaker is closed, through the existing fault path.

**Contract**: after the `pool_day` read, `if (usageWriteClosed(now)) throw new StoreFault("usage", new
UsageWriteClosed())` (`UsageWriteClosed` an `Error` subclass with `name = "UsageWriteClosed"`, no message text in any
line); callers unchanged — they log `faultWord` (`usage_db=error | UsageWriteClosed`) and refuse `unavailable`.

### Success Criteria:

#### Automated Verification:

- `write-faults.test.ts` rows red first: 2 faults → open; 3 → closed; 3 faults then a success → open; closed at t, open at t + 15 min (half-open), a fault then → closed again until t' + 15 min; state shared across two dynamic imports of the module (`globalThis` key)
- `usage-capture.test.ts` flipped: „a usage.db that cannot be written” now ends, after the third faulting call, with the next turn refused `unavailable` and a `usage_db=error | UsageWriteClosed` line; `guards.test.ts`: `chatAvailability` and `runAvailability` throw `StoreFault("usage")` while closed, `ok` otherwise
- Deliberate breaks: (a) `noteUsageWriteOk()` not called → the reset row red; (b) the half-open time check removed → the 15 min row red. Meta-check: (a) runs the real `bindUsage` with a `record` that fails twice then succeeds, so it proves the wiring, not only the module
- Import guard and `Dockerfile` unchanged (as Phase 1); gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100, full E2E = baseline 113 passed

#### Manual Verification:

- [reviewer] `bindUsage`'s doc comment and the `usage-capture.test.ts` row names describe the breaker, not the old fail-open
- [human] Owner accepts the breaker numbers: 3 consecutive write faults close the pool; it half-opens 15 min after the last fault (one call may then run unmetered before it re-closes)
- [human] Owner accepts that a write-fault refusal reuses the existing `unavailable` copy (chat: „Rozmowa niedostępna: nie można odczytać zapisanych rozmów.”, DESIGN-GAP 10) instead of a new sentence; a dedicated sentence would be a new DESIGN-GAP

**Implementation Note**: phase commit only on the local gate.

---

## Phase 5: Readiness store lines through every parser (OB-177, OB-187, OB-178 readiness)

Driver: tdd
Driver why: `settings_db=`, the `<v>/<track>` version, `usage_db=write_fault`, the two new status keys and their verify classes are absent and readiness, wrapper, ops and verify tests can fail first.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (`src/core/portal/readiness.ts`; binding image lesson: imports `src/core/db/settings.ts`
and `src/core/usage/write-faults.ts`, both in `src/core`, no `Dockerfile` change); **`deploy/` affected: yes**
(`ai-digest-run.sh`, `ops/ad-ops-root`, `readiness-fixtures.ts`), plus `scripts/prod-verify.sh`. Touches the route
`/api/health/ready`, hence the full E2E. Follow-up `portal-login-readiness` „two readiness parsers” fires: the shared
fixtures move with every parser here.

### Changes Required:

#### 1. Readiness lines

**File**: `src/core/portal/readiness.ts` `optionalStoreLines`, `ReadinessDeps` (+ `readiness.test.ts`)

**Intent**: Readiness names the settings store and the usage write state; versions name the shipped track length.

**Contract**: as in Critical Implementation Details; order `chat_db, share_db, usage_db, settings_db`; `ready=` and
every other line byte-identical; injectable `probeSettingsDb` and a usage-state dep like the existing probes.

#### 2. Wrapper and check

**File**: `deploy/systemd/ai-digest-run.sh` `portal_ready`, the `PORTAL_*` globals and their resets, the check line,
`mode_check`, header comment (+ `ai-digest-run.test.ts`)

**Contract**: as in Critical Implementation Details (`settings-db`, `usage-db` check reasons; check line appended
` settings_db=<w> usage_db=<w>`; an older image without the lines → `unknown`, no reason).

#### 3. `ad-ops status` and verify

**File**: `deploy/ops/ad-ops-root` `portal_state`, `portal_ready` (+ `deploy/ops/ad-ops.test.ts`);
`scripts/prod-verify.sh` (+ `prod-verify.test.ts`); `deploy/readiness-fixtures.ts`

**Contract**: `portal_settings_db=`, `portal_usage_db=` after `portal_share_db=` (same word rule, `unknown` with no
container or unknown readiness); verify reads them optionally and classifies as in Critical Implementation Details;
fixtures gain the two lines and rows for `write_fault` and a missing key.

### Success Criteria:

#### Automated Verification:

- `readiness.test.ts` rows red first: real temp `settings.db` → `settings_db=ok version=<v>/<track>`; absent → `settings_db=absent`; `usage_db=ok version=<v>/<track>` (OB-187, no `<v>/<v>` left: `grep -n 'version}/\${version' src/core/portal/readiness.ts` empty); breaker count 3 → `usage_db=write_fault`; `ready=` unchanged in all
- Harness rows red first: readiness with `settings_db=SQLITE_CORRUPT` → check line ends `settings_db=SQLITE_CORRUPT usage_db=ok` and `settings-db`; `usage_db=write_fault` → `usage-db`; lines absent → `unknown`, no reason
- `ad-ops.test.ts`: the two keys printed from a readiness body; `unknown` without a container; `prod-verify.test.ts`: `portal_usage_db=write_fault` → `EXTERNAL:` exit 3; `portal_settings_db=DB_TOO_NEW` → notice exit 0; `portal_settings_db=weird` → exit 1; both keys missing → notice and the five chat keys still checked
- Deliberate breaks: (a) put the new keys into `keys=(…)` → the „both keys missing” row red; (b) `mode_check` without the `usage-db` case → the `write_fault` row red. Meta-check: (a) proves the optional read, because the row's status carries all five chat keys and an image-fault chat word that must still exit 1. Import guard and `Dockerfile` unchanged (as Phase 1); `bash -n` of wrapper, `ad-ops-root`, `prod-verify.sh`; gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100, full E2E = baseline 113 passed

#### Manual Verification:

- [reviewer] `deploy/readiness-fixtures.ts` rows are the ones every parser test (wrapper, `ad-ops`, verify) reads, so the „two readiness parsers” follow-up closes
- [human] Owner accepts the check reason `settings-db` (alarm, like `chat-db`) on any `settings_db=` word but `ok|absent|unknown|DB_TOO_OLD`
- [human] Owner accepts the check reason `usage-db` (alarm) incl. `write_fault`, and that `prod-verify.sh` treats `portal_usage_db=write_fault` as external (exit 3, no rollback)

**Implementation Note**: phase commit only on the local gate. `ad-ops-root` and the wrapper ship in one reinstall.

---

## Phase 6: Runbook, guides, follow-ups and the seam sweep

Driver: impl
Driver why: documentation, follow-up bookkeeping and a sweep over earlier phases — nothing a failing test can lead.
Full e2e in phase gate: no

### Overview

**Engine image affected: no**; **`deploy/` affected: yes** (`README.md` only).

### Changes Required:

#### 1. Runbook and `AGENTS.md`

**File**: `deploy/README.md` §§ 15–16, `AGENTS.md` (client errors, readiness keys, `ssh ad-ops status` keys,
`portal_errors_line` description), the `portal_errors_line` header comment

**Intent**: The docs describe the twelve fields, their thresholds and classes, `repeats=`, `caller=` on
`request_error`, `route=process`, the breaker, `settings_db=`, `usage_db=write_fault`, the two status keys and the
check reasons `settings-db`/`usage-db`; § 16's OB-259 note says `OnFailure=` mails per failed run and exit-143 restarts
are visible only as `starts=`.

#### 2. Follow-ups

**File**: `context/changes/portal-error-counting/follow-ups/review-fixes.md` (new), `change.md`

**Contract**: closed with evidence: `portal-error-alarms` F4/F5, `daily-guardian` „OB-258 counting half” and „OOM read”,
`portal-login-readiness` F3 (met by `SEEN_MAX` + eviction flush) and „two readiness parsers” (shared fixtures);
new, each with `Trigger:`: Next's `handleUnrecognizedAction` `console.warn` with the raw action id (trigger: a Next
upgrade or a journal filter change), the unproven merge of `OnFailure=` triggers into one running `ai-digest-alert@`
(trigger: two portal failures within one alert run). Recorded as **not fired** (plan-review F7), each with its reason:
`daily-guardian` impl-review F4 (`timer_line` empty `is-active`; this change does not edit `timer_line`),
`portal-error-alarms` „owner `kind=stream|poll reason=network` in the owner count” (no month of data),
`engine-store-faults` OB-221 escalation (Phase 5 adds `mode_check` reasons, no stamp), `portal-error-alarms` F9
(`Dockerfile`/`.dockerignore` not edited), `portal-client-errors` #5 (`withUsageRead` unchanged).

#### 3. Seam sweep

**Intent**: Nothing duplicated or stale after Phases 1–5.

**Contract**: one caller helper (no second cookie parse in `src/`), one ERE source (`PORTAL_ERROR_EREs` vs wrapper
greps), no stale comment (`portal_errors_line` header, `bindUsage` doc „changes nothing else”, `route.ts` „logged as
anon” comments, `instrumentation.ts` header, `readiness.ts` `optionalStoreLines`), runbook and `AGENTS.md` match.

### Success Criteria:

#### Automated Verification:

- `grep -rn 'logged as anon\|changes nothing else' src` and `grep -rnE 'cookie' src --include='*.ts' | grep -v test | grep -c 'split\|parse'` show no second cookie parser outside `caller.ts` and `src/app/session.ts`
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED`; shellcheck over the shell scripts clean (sandbox disabled; AGENTS.md commands)
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] Seam sweep: duplicated helpers, stale comments, runbook §§ 15–16 and `AGENTS.md` drift; no address, host or tailnet name in the diff; no message, cookie or URL in any new line
- [reviewer] impl-review builds the engine image (`docker build --platform linux/amd64 -t ai-digest:local .`) and runs `scripts/image-smoke.sh ai-digest:local` (Phases 1, 2, 4, 5 change `src/core`): every PASS line incl. `PASS: portal bundle carries the client error reporter`; `Dockerfile` unchanged and `scripts/dockerfile-copies.test.ts` green
- [reviewer] (CI at ship) ci-local `ops-check` job on the PR head: the seen lines `PASS: systemd units installed and verified` and `ALL PASSED` (`scripts/ci-local.sh --log <40-hex sha> ops-check`)
- [reviewer] (after deploy) `ssh ad-ops runs` shows a `run: mode=daily portal_errors=… faults=… starts=…` line after the next daily run; `ssh ad-ops status` shows `portal_settings_db=` and `portal_usage_db=` (after `DEPLOY_CMD`'s reinstall)

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- `log.test.ts`, `client-error` tests, `caller.test.ts`, `request-error` and instrumentation tests (Phases 1–2).
- `journal-seam.test.ts` (real lines vs `PORTAL_ERROR_EREs`), wrapper harness `ai-digest-run.test.ts` (Phase 3, 5).
- `write-faults.test.ts`, `guards.test.ts`, `usage-capture.test.ts` (Phase 4).
- `readiness.test.ts`, `ad-ops.test.ts`, `prod-verify.test.ts`, `deploy/readiness-fixtures.ts` rows (Phase 5).

### Integration Tests:

- Full Playwright suite in Phases 1, 2, 4, 5 gates (client-error route, instrumentation, guard refusals, readiness
  route); `install-ops.test.sh` (Phase 6, CI `ops-check`); `scripts/image-smoke.sh` at impl-review and CI `image`.

### Manual Testing Steps:

1. After the deploy: next morning `ssh ad-ops runs` shows the extended daily line.
2. `ssh ad-ops status` shows the two new readiness keys.

## Performance Considerations

`portalLog` sweeps only the `suppressed` map (≤ 256 keys) per call; the wrapper adds a few `grep` passes over the
same 24 h journal capture (no new read, inside the existing 20 s bound); readiness adds one read-only open of
`settings.db`.

## Migration Notes

No database migration. Rollback of the image: older lines lack `caller=`/`repeats=` and are counted as today; an older
image has no `settings_db=` line → `unknown`, no reason. Rollback of `deploy/`: the older wrapper ignores the new words.

## References

- Research: `context/changes/portal-error-counting/research.md`; identity and finding table: `change.md`
- Audits: (11-24) and (11-18) as in Overview
- Format and precedent: `context/archive/2026-11-24-daily-guardian/plan.md`, `context/archive/2026-11-23-portal-error-alarms/`
- Code: `src/core/portal/{log,client-error,request-error,readiness,config}.ts`, `src/instrumentation.ts`,
  `src/app/api/client-error/route.ts`, `src/core/usage/record.ts`, `src/core/chat/guards.ts`,
  `src/core/chat/active-turn.ts`, `deploy/systemd/ai-digest-run.sh` (`portal_errors_line`, `portal_ready`, `mode_check`),
  `deploy/engine-line-fixtures.ts`, `deploy/ops/ad-ops-root`, `scripts/prod-verify.sh`, `deploy/readiness-fixtures.ts`

## Open Risks & Assumptions

- `process.on("exit")` runs on the container's SIGTERM path (Next's server exits through `process.exit`); if it does not,
  pending counts are lost only at a stop — acceptable, the sweep flushes them on the next call while running.
- Cookie-presence classing lets anyone with a cookie named like the session cookie be counted as owner (Phase 1 row).
- The `fault` allow-list is a snapshot: a new fault word added later is uncounted until its ERE is extended; the seam
  rows make the list explicit.
- The breaker is per process: a portal restart opens it (one more unmetered call before it re-closes).
- Unproven (carried): several `OnFailure=` triggers during one running `ai-digest-alert@` instance may merge into one mail.

## Known risks

- **`usage_db=write_fault` outlives the fault (plan-review F3).** Readiness prints it while the consecutive count is
  ≥ 3, and only a successful write (a chat, share or preview call after the 15-min half-open) or a portal restart
  resets the count. After a night-time fault that has since been fixed, the daily check alarms `usage-db` every morning
  until the owner uses the chat once. Accepted as the honest state (the store has not been proven writable since);
  the owner decides with row 5.7. Would change: owner asking for `write_fault` only while the gate is closed (< 15 min),
  which the 09:15 check would then rarely see.
- **A stop whose `docker inspect` failed is not a restart (plan-review F5).** `mode_portal_stopped` prints
  `exit=unknown` (or `exit=running`) then; the `restart` ERE needs digits, so such a stop counts only in `starts=` on
  the next start. Acceptable: `OnFailure=` still mails a failed run.

## Autonomous decisions

- **Six phases, not research's five**: the readiness phase already spans three parsers, verify and fixtures; docs,
  follow-ups and the sweep would push it past one agent. Rejected: docs per phase (larger context every phase).
  Would change: plan-review judging Phase 6 too thin → fold it into Phase 5.
- **No split of OB-177/178/187** (research recommendation). Would change: the breaker needing a persisted counter.
- **One reason `portal-errors`, new fields on the same line** (change.md decision, research § 3): no new mail sentence.
  Would change: the owner wanting a distinct subject word for store faults.
- **`portal_errors=` = all `request_error` minus `caller=anon`** (owner, process and older lines count). Rejected:
  owner-only by a positive `caller=owner` match (older lines and process lines would vanish). `[human]` row 2.5.
- **Anon `request_error` counted as `anon_errors=` with threshold 5** (research: a broken `/login` render must not
  vanish), against dropping it. Would change: scanner noise seen in the journal → informational. `[human]` row 3.6.
- **`repeats=` as a separate flush word** instead of reusing `suppressed=`: one word, one meaning (an occurrence vs a
  pure count), so the wrapper sum is exact. Would change: nothing short of a dedup redesign.
- **`dropped=` informational**: the owner cap already alarms through `capped=` at 1. `[human]` row 3.9.
- **Caller from cookie presence, `hasSession` removed from the client-error route** (change.md decision). Would change:
  evidence that scanners send a session-named cookie. `[human]` row 1.7.
- **OB-259 counted from journal lines** (`restarts=` exit ∉ {0,130,143}, `oom=`, `starts=`); the audit's premise about
  `OnFailure=` is contradicted by measurement, so the unit is not changed. `[human]` rows 3.7, 3.8.
- **Breaker N = 3, half-open after 15 min, in process memory** (research left probe vs time-box open): a time-box needs
  no probe write and no new code path in readiness. Rejected: a readiness write probe (writes from a health route).
  Would change: owner numbers (row 4.6) or a persisted counter need → follow-up.
- **Write-fault refusal reuses `unavailable`** (no new copy; the run contract forbids invented copy). `[human]` row 4.7.
- **`usage_db=write_fault` external in verify** (a disk/permission fault, not the image), **`settings-db`/`usage-db`
  check alarms like `chat-db`**. `[human]` rows 5.6, 5.7.
- **No `e2e` phase**: the only visible effect reuses an E2E-covered refusal state, and staging a write fault in E2E
  would need a read-only `usage.db` in the seeded root — cost without a new risk covered. Would change: a new copy for
  the write fault (then an E2E row for it).
- **Roadmap**: no item has this change id (non-roadmap change); no roadmap edit.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Log and limiter totals, cookie caller on the client-error route (OB-261, F4/F5, OB-258 caller half)

#### Automated

- [x] 1.1 log.test.ts: repeats= flush on expiry and eviction, flushPortalLog once, suppressed= unchanged, state shared on globalThis — d8c01d9
- [x] 1.2 client-error tests: flushClientErrorDrops line; bad_body windowed and capped; windows shared on globalThis — d8c01d9
- [x] 1.3 caller.test.ts and route: cookie presence gives owner, refusals carry it, no hasSession in the route — d8c01d9
- [x] 1.4 Deliberate breaks (eviction, bad_body order, cookie name) red then restored, meta-check recorded — d8c01d9
- [x] 1.5 Import guard: no new src import of deploy/; Dockerfile and .dockerignore unchanged — d8c01d9
- [x] 1.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E — d8c01d9

#### Manual

- [x] 1.7 [human] Owner accepts the caller rule owner = session cookie present (forged cookie counted as owner) — decyzja właściciela 2026-11-25: reguła ciasteczka akceptowana (obcy rzadko, skutek to najwyżej doradczy mail); podział portal_errors=/anon_errors= przyjęty (H-032)

### Phase 2: Process listeners and the request caller word (OB-260, OB-262)

#### Automated

- [x] 2.1 request-error tests: caller= word, logProcessError line, NonError, never throws — fd4bd8f
- [x] 2.2 Instrumentation test: listeners installed once, exit listener flushes, no process.exit — fd4bd8f
- [x] 2.3 Privacy row: no message, cookie value or URL in any line — fd4bd8f
- [x] 2.4 Deliberate breaks (install guard, cookie value) red then restored, meta-check; import guard; gate incl. full E2E — fd4bd8f

#### Manual

- [x] 2.5 [human] Owner accepts the new contents of portal_errors= (owner, process and caller-less request_error; anon moves to anon_errors=) — decyzja właściciela 2026-11-25: reguła ciasteczka akceptowana (obcy rzadko, skutek to najwyżej doradczy mail); podział portal_errors=/anon_errors= przyjęty (H-033)

### Phase 3: Daily counting in the wrapper (OB-257, OB-258 counting half, OB-259, OB-261, OB-113 deploy half)

#### Automated

- [x] 3.1 journal-seam.test.ts: fault allow-list and new EREs against real lines; state words excluded — 2ab3488
- [x] 3.2 Harness rows: faults, repeats/suppressed sums, anon_errors, restarts, oom, starts, dropped; old rows and five leading fields unchanged — 2ab3488
- [x] 3.3 Deliberate breaks (repeats sum, exit 143, ERE anchor) red then restored, meta-check recorded — 2ab3488
- [x] 3.4 bash -n wrapper; gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 2ab3488

#### Manual

- [x] 3.5 [human] Owner accepts faults= allow-list with threshold 3, advisory portal-errors — decyzja właściciela 2026-11-25: progi i pola przyjęte (1–2 doradcze maile tygodniowo to granica) (H-034)
- [x] 3.6 [human] Owner accepts anon_errors= (anon request_error) threshold 5, advisory portal-errors — decyzja właściciela 2026-11-25: progi i pola przyjęte (1–2 doradcze maile tygodniowo to granica) (H-035)
- [x] 3.7 [human] Owner accepts refused= (owner client_error=refused) threshold 3, advisory portal-errors — decyzja właściciela 2026-11-25: progi i pola przyjęte (1–2 doradcze maile tygodniowo to granica) (H-036)
- [x] 3.8 [human] Owner accepts restarts= and oom= threshold 1 each, advisory portal-errors — decyzja właściciela 2026-11-25: progi i pola przyjęte (1–2 doradcze maile tygodniowo to granica) (H-037)
- [x] 3.9 [human] Owner accepts starts= and dropped= as informational fields (no threshold) — decyzja właściciela 2026-11-25: progi i pola przyjęte (1–2 doradcze maile tygodniowo to granica) (H-038)
- [x] 3.10 [human] Owner accepts that suppressed=/repeats= add into every counted class, the four accepted counters included — decyzja właściciela 2026-11-25: progi i pola przyjęte (1–2 doradcze maile tygodniowo to granica) (H-039)

### Phase 4: Usage write faults close the pool (OB-178)

#### Automated

- [x] 4.1 write-faults.test.ts: 3 faults close, success resets, 15 min half-open, globalThis shared — 98d4880
- [x] 4.2 usage-capture.test.ts flipped and guards.test.ts: refusal unavailable with usage_db=error | UsageWriteClosed — 98d4880
- [x] 4.3 Deliberate breaks (no reset, no half-open) red then restored, meta-check recorded — 98d4880
- [x] 4.4 Import guard; gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E — 98d4880

#### Manual

- [x] 4.5 [reviewer] bindUsage doc comment and usage-capture test names describe the breaker, not fail-open — impl-review (record.ts doc and usage-capture row names checked)
- [x] 4.6 [human] Owner accepts the breaker numbers (3 consecutive write faults, half-open after 15 min) — decyzja właściciela 2026-11-25: bezpiecznik 3 błędy / 15 min i wspólny komunikat przyjęte (czat bez licznika gorszy niż przerwa) (H-040)
- [x] 4.7 [human] Owner accepts reuse of the existing unavailable copy for a write fault (no new sentence) — decyzja właściciela 2026-11-25: bezpiecznik 3 błędy / 15 min i wspólny komunikat przyjęte (czat bez licznika gorszy niż przerwa) (H-041)

### Phase 5: Readiness store lines through every parser (OB-177, OB-187, OB-178 readiness)

#### Automated

- [x] 5.1 readiness.test.ts: settings_db= line, version=<v>/<track>, usage_db=write_fault; ready= unchanged — 8ab1726
- [x] 5.2 Harness rows: check line settings_db= usage_db=, reasons settings-db and usage-db, older image unknown — 8ab1726
- [x] 5.3 ad-ops.test.ts keys and prod-verify.test.ts classes (write_fault exit 3, DB_TOO_NEW notice, missing keys notice) — 8ab1726
- [x] 5.4 Deliberate breaks (keys array, usage-db case) red then restored, meta-check; import guard; bash -n; gate incl. full E2E — 8ab1726

#### Manual

- [x] 5.5 [reviewer] deploy/readiness-fixtures.ts rows are the ones every parser test reads (two-parsers follow-up closed) — impl-review (wrapper and ad-ops tests loop READINESS_FIXTURES; verify parses status keys with its own class rows, F8)
- [x] 5.6 [human] Owner accepts the check reason settings-db (alarm) on any word but ok, absent, unknown, DB_TOO_OLD — decyzja właściciela 2026-11-25: alarmy settings-db/usage-db na rano przyjęte, write_fault = exit 3 bez wycofania (H-042)
- [x] 5.7 [human] Owner accepts the check reason usage-db (alarm) incl. write_fault, and write_fault external (exit 3) in prod-verify — decyzja właściciela 2026-11-25: alarmy settings-db/usage-db na rano przyjęte, write_fault = exit 3 bez wycofania (H-043)

### Phase 6: Runbook, guides, follow-ups and the seam sweep

#### Automated

- [x] 6.1 No stale comments and no second cookie parser in src — 7d4ef9f
- [x] 6.2 install-ops.test.sh container run ends ALL PASSED; shellcheck clean — 7d4ef9f
- [x] 6.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 7d4ef9f

#### Manual

- [x] 6.4 [reviewer] Seam sweep: duplicated helpers, stale comments, runbook and AGENTS.md drift; no address, host, message, cookie or URL — f90344a (README write_fault sentence, AGENTS.md keys and reasons, two headers fixed)
- [x] 6.5 [reviewer] impl-review builds the engine image and runs scripts/image-smoke.sh; Dockerfile unchanged — f90344a (smoke red on settings_db=absent, fixed; ALL PASSED, 49 PASS)
- [x] 6.6 [reviewer] (CI at ship) ci-local ops-check: PASS: systemd units installed and verified, ALL PASSED — CI ci-local@f1e154b
- [ ] 6.7 [reviewer] (after deploy) ssh ad-ops runs shows the extended daily line; ssh ad-ops status shows portal_settings_db= and portal_usage_db=
