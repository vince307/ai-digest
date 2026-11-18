# Portal login readiness visible to the check and ad-ops, cause of a failure in the log and the mail (audit OB-39, OB-43, OB-45, OB-41, OB-42, OB-44, OB-51, OB-53, OB-40, OB-25, OB-49) — Implementation Plan

## Overview

Points 1–3 of the observability audit `2026-11-13_1603-portal-supervision-owner-login-link` (PR #65 branch): the
owner's login can be dead (bad `portal.env`, unwritable or too-new `portal.db`, SMTP copy rejected) while every signal
is green, every `catch` on the login path swallows the error or drops its code, and a portal kill/stop leaves no cause
in the log or the alert mail. This plan adds a dynamic loopback readiness endpoint (`/api/health/ready`, names and
fixed words only) read by the Friday check (with an SMTP `verify()` of the portal's own copy), by `ad-ops status` and
`prod-verify` (without SMTP); a deduped `portal:` logger that every login-path `catch` uses; error codes for migration
failures; a startup config line; a `health-kill` line before the health command's SIGKILL; the container's exit state
read by an `ExecStopPost` wrapper mode (`--rm` dropped); the unit state in the alert mail; and the portal lines in
`ad-ops runs`. No migration, no UI copy change.

## Current State Analysis

From `research.md` (code identical to the audited `72a0e4b`):

- `src/app/api/health/route.ts` `GET` returns a constant `ok`; with `cacheComponents: true` (`next.config.ts`) it is
  prerendered (`.next/server/app/api/health.body`). `export const dynamic` is refused under `cacheComponents`;
  `await connection()` (`next/server`) makes a GET handler dynamic (proven with webpack only, research (a)).
- `src/proxy.ts` `OPEN_PATHS` is an exact-match set (`/login`, `/login/verify`, `/api/health`); any other `/api/*`
  without a session is 401. `config.matcher` exclusions are unanchored prefixes with an unescaped dot (follow-up
  owner-login-link #7). With a bad `PORTAL_PUBLIC_URL`, `proxy` sets `token = ""` itself and logs nothing (OB-42).
- `src/core/portal/login.ts`: `open` logs `portal: db=unavailable | <name> <code>`; `requestLoginLink` logs
  `login_link db error | <name>` (no code) and `send failed | <redacted message>` (no `code`/`responseCode`/`command`,
  OB-53); `confirmLoginLink` `catch {` → `busy` (OB-41); `hasSession` `catch {` → `false`, early `false` on a bad
  `readSessionConfig` (OB-42); `endSession` empty `catch` (OB-51). `not_configured` never names the variables (OB-43).
- `src/core/portal/config.ts` `readPortalConfig` / `readSessionConfig` already collect `problems` (names only).
- `src/core/db/open.ts` `migrate` throws plain `Error`s ("bad migration file name", "migration gap", "… newer than the
  code") without `code`; a missing dir is a `readdirSync` `ENOENT` (OB-44). `src/core/fatal.ts` `describeError` prints
  `code` among the tags; the only test on the text is `db.test.ts` "throws on a database newer than the code" (`/newer/`).
- `deploy/systemd/ai-digest-run.sh`: `mode_portal` runs `exec docker run --rm --name ai-digest-portal …` with
  `health_js` (kills the server silently, OB-40); `ExecStopPost=-/usr/bin/docker rm -f ai-digest-portal` in
  `ai-digest-portal.service`; with `--rm` the state (`OOMKilled`, `ExitCode`, `Health.Log`) is gone before
  `ExecStopPost` (OB-25, proven). `portal_line` reads is-enabled/is-active/health/image only. `mode_alert` mails the
  failed invocation's journal without the unit's end state (OB-49).
- `deploy/ops/ad-ops-root` `portal_state` prints four portal keys; `cmd_runs` reads tags `ai-digest-run` and
  `ad-backup` only. `scripts/prod-verify.sh` requires `portal_active=active`, tag and `healthy` when `portal=enabled`.
- `portal.env` has seven names and no `MAIL_TO`; `check-mail` uses `readMailConfig` (six incl. `MAIL_TO`), so
  `check-mail --env-file portal.env` exits 2 (change.md correction to OB-45).
- The portal is installed but **not enabled** on the server (runbook § 16 is the maintainer's); every new alarm stays
  silent while `portal=not-enabled`.

## Desired End State

- `GET /api/health/ready` (loopback, open in `proxy`, 404 publicly through Caddy's existing `/api/health*` rule)
  answers `text/plain`, `cache-control: no-store`, 200 with first line `ready=yes` or 503 with `ready=no`, then
  `config=…`, `db=…`, `smtp=…` lines built only from variable names and fixed words; `?smtp=1` adds a bounded,
  cached SMTP `verify()` of the portal's transport.
- The real `pnpm build` (Turbopack) marks the route dynamic and two requests with a changed `portal.db` differ.
- Every `catch` on the login path writes `portal: <event> … | <name> <code>`; repeated lines are deduped per 60 s;
  `not_configured` and a bad session config print `portal: config missing or invalid: <NAMES>`; the server prints
  `portal: start config=ok|invalid` once at start (no exit).
- Migration failures carry `code` (`DB_TOO_NEW`, `MIGRATION_GAP`, `MIGRATION_NAME`, `MIGRATIONS_MISSING`); engine exit
  codes unchanged, engine stderr lines gain ` | <CODE>`.
- A health kill writes `portal: health-kill pid=<n> failures=<n>` to the container log; a stopped container leaves
  `portal: stopped exit=<n> oom=<bool> health_streak=<n> result=<word>` in the unit journal before removal; the alert
  mail begins with `run: mode=alert unit=… active=… result=… nrestarts=…`; `mode_portal` prints `portal: start tag=<sha>`.
- The Friday check line gains `ready=<yes|no|unknown> problems=<…>` and fails on anything but `ready=yes` (only for an
  enabled portal); `ad-ops status` prints `portal_ready=` and `portal_problems=`; `ad-ops runs` prints the last 20
  fixed-word `portal:` lines; `prod-verify` exits 1 for an enabled portal whose readiness fault a rollback can change (`unknown`, a migration code,
  `DB_TOO_NEW`, `version_mismatch`, `other`) and 3 (external, no rollback) when the only faults are config names or
  `db=not_configured|busy|SQLITE_*` (missing key = notice, exit 0).
- Verify: the Progress rows below; on the server, the `[human]` rows after the maintainer's reinstall and § 16.

### Key Discoveries:

- `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/connection.md` § "Synchronous database drivers": call `connection()`
  before a better-sqlite3 query, or it completes during prerendering (research (a)).
- `src/core/db/portal-auth.ts` `openPortalDb` refuses during `next build` (`NEXT_PHASE`), so a prerender attempt never
  touches a file — but would freeze a "not ready" body; the build check below is what proves the route dynamic.
- `src/instrumentation.ts` `register`: a throw leaves the server up with 500s; `process.exit(1)` loops the unit into
  `StartLimitBurst=5` with up to 5 mails/h (research (c)) — so log, never exit.
- `/proc/1/fd/2` from the health command reaches `docker logs` under `--init`, uid 1000, `--cap-drop ALL` (research (e),
  proven in `ad-plr-*` containers on this Mac, native arm64).
- `deploy/systemd/ai-digest-run.test.ts` keeps `health_js` of `mode_portal` equal to `scripts/image-smoke.sh` (one pin).
- `src/core/run-notify-failure.ts` keeps up to 50 `run: ` lines of a dropped head: a prepended `run: mode=alert …` line
  survives the trim with no TS change.

## What We're NOT Doing

- Audit points 4–7 (OB-46 arming/timeout, OB-47 § 16 `docker stop` claim unless that paragraph is edited, OB-48 disabled
  portal alarm, OB-50 `cmd_runs` window, OB-52 copy, OB-54 throttle, OB-55 APP_TAG in env, OB-56, OB-57, OB-58–62):
  copied into `follow-ups/review-fixes.md` with their `Trigger:` lines at impl-review/archive (change.md table).
- No journal-count alarm of `result=(failed|not_configured|busy)` over 7 days (audit OB-39's second half): readiness
  checks the state directly (Autonomous decisions D4, `[human]` row 4.12).
- No `check-mail` change and no SMTP check in `mode_daily`; no SMTP verify in `ad-ops status`/`prod-verify`.
- No UI copy change: `confirmLoginLink` keeps reason `busy` for a non-busy db error (only the log line tells the truth;
  the copy split is OB-52, S-02).
- Readiness is never wired to `health_js` (liveness stays `/api/health`).
- No `onRequestError` (OB-23), no `src/app/error.tsx`.
- No migration, no Caddy change (walking-skeleton #10 stays untriggered), no `notify-failure` edit (portal-backup-watch #1
  stays open), no `ad-deploy-root` change, no `scripts/ci-local.sh` job (owner-login-link #5 stays open).
- `ad-ops status` backup keys (db-offsite-backup #4): not taken — `cmd_status` body is not edited (only `portal_state`);
  the follow-up stays open with its trigger (D9).
- Server steps (reinstall, § 16, drills): `[human]` rows only.

## Implementation Approach

Logic first, test-led, in `src/core/portal/` with injected deps (P1); then the thin Next.js surfaces that call it — route,
proxy, instrumentation — proven against the real Turbopack build and the E2E suite (P2); then the wrapper/unit/smoke side,
dry-run tested (P3); then the readers `ad-ops`/`prod-verify`, docs, follow-ups and the seam sweep (P4). Each phase is
green on its own (the build at every commit): P1 adds modules nothing imports yet; P2's route only reads; P3 and P4 change
files that reach the server only through the maintainer's reinstall, and every new reader tolerates the old server side.

## Critical Implementation Details

- **Never values (test-plan risk #7).** Readiness bodies, `portal:` lines, `run:` lines and `ad-ops` keys are assembled
  only from fixed words, integers and names matching `^[A-Z_]+$` / codes matching `^[A-Z][A-Z0-9_]{0,40}$`; anything
  else becomes `other`. The SMTP error *message* never enters readiness; only `code` and a 3-digit `responseCode`.
  Shell readers re-filter what they get from the body (`tr -cd 'A-Za-z0-9_,=./-'`, cut 200), so a bug in the TS side
  cannot leak through `ad-ops`.
- **Route order.** `await connection()` is the first statement of the readiness `GET`, before any env read or db open.
- **Bounded time.** Readiness SMTP: `connectionTimeout`/`greetingTimeout` 10 s, `socketTimeout` 20 s; result cached
  10 min in module state (a concurrent call shares the in-flight promise). Friday reader: `timeout 50` around
  `docker exec` with `AbortSignal.timeout(45000)` → `mode_check` comment budget 510 s + 50 s = 560 s (< 10 min).
  `ad-ops` reader: `timeout 15` / `AbortSignal.timeout(10000)`, no SMTP. `portal-stopped`: one `docker inspect` under `timeout 5`
  and one `docker rm -f` under `timeout 10` (≤ 15 s), always exit 0, fits `TimeoutStopSec=20` (which also bounds each
  `ExecStopPost=` command).
- **`--rm` removal ordering.** `mode_portal` keeps its pre-run `docker rm -f ai-digest-portal`; `ExecStopPost` runs
  `ai-digest-run portal-stopped`, which prints the line and then removes the container. On a restart the pre-run
  `docker rm -f` also clears a stopped container that `portal-stopped` could not remove (dockerd down), so `--name` never
  collides. Removing `--rm` without the new
  `ExecStopPost` would leave a stopped container until the next start (harmless, but the ordering is: both in one commit).

## Phase 1: Login-path lines, migration codes and the readiness core

Driver: tdd
Driver why: no deduped portal logger, no readiness function and no migration codes exist; `log.test.ts`, `readiness.test.ts`, `login.test.ts` and `db.test.ts` can fail first.
Full e2e in phase gate: no

### Overview

Every login-path `catch` writes `<name> <code>` through one deduped logger; migration errors carry codes; a pure
`checkReadiness` builds the readiness lines from injected config/db/transport. Nothing in `src/app` or `src/proxy.ts`
changes yet.

### Changes Required:

#### 1. Deduped portal logger

**File**: `src/core/portal/log.ts` (new), `src/core/portal/log.test.ts` (new)

**Intent**: One place that formats `portal: <event> [key=value …] [| <name> <code>]` and suppresses the same key within
60 s per process; a helper `describeDbError(e)` → `<name> <code>` with the code filtered to the code pattern; a helper
`logConfigProblems(problems, deps)` → `portal: config missing or invalid: <NAMES>` (deduped, names sorted, joined by `,`).

**Contract**: `portalLog(event: string, opts?: { detail?: string; error?: unknown; dedupKey?: string }, deps?: { now?, logError? })`;
module-level `Map<string, number>` with a test reset export; 60 000 ms window; never throws.

#### 2. Login catches

**File**: `src/core/portal/login.ts`, `src/core/portal/login.test.ts`

**Intent**: Bind every `catch`: `requestLoginLink` db error → `login_link db error | <name> <code>`; send failure →
`login_link send failed code=<code|none> response=<nnn|none> command=<WORD|none> | <redacted name: message cut 200>`
(fields before ` |`); `not_configured` → also the config-problems line; `confirmLoginLink` → `login_confirm db error |
<name> <code>`, result `busy` (UI unchanged) but the `result=` line says `busy` only when `isBusy`, else `unavailable`;
`hasSession` → `session_check db error | …` and on a bad session config `logConfigProblems` (deduped); `endSession` →
`logout db error | …`. `open`'s `db=unavailable` line goes through the dedup.

**Contract**: `LinkResult`, `ConfirmResult` types unchanged; the `result=` vocabulary of `login_confirm` gains `unavailable`
(log only). Every existing `login.test.ts` case keeps its return value.

#### 3. Migration codes

**File**: `src/core/db/open.ts`, `src/core/db/db.test.ts`

**Intent**: The three `migrate` errors carry `code` `MIGRATION_NAME`, `MIGRATION_GAP`, `DB_TOO_NEW`; an `ENOENT` of the
migrations dir (in `migrate` and `migrationCount`) is rethrown as `MIGRATIONS_MISSING` with `cause`. `name` stays `Error`,
messages unchanged.

**Contract**: `(err as { code: string }).code`; engine callers and exit codes untouched; `describeError` then prints
`… | DB_TOO_NEW`.

#### 4. Readiness core

**File**: `src/core/portal/readiness.ts` (new), `src/core/portal/readiness.test.ts` (new)

**Intent**: `checkReadiness(env, { smtp: boolean }, deps)` returns `{ ready: boolean; lines: string[] }`: config from
`readPortalConfig` + `readSessionConfig` problems (union, sorted); db via `openPortalDb` → `user_version` vs
`migrationCount(portalMigrationsDir)` → `BEGIN IMMEDIATE; ROLLBACK` → close; smtp only when asked and config ok
(`createTransport` with the timeouts above, `verify()`, `close()`, cached 10 min). Ready iff config ok, db ok, smtp ok or
skipped; `db=busy` is not ready (D1).

**Contract**: lines, in order:
`ready=yes|no` · `config=ok` | `config=invalid problems=<NAME,…>` ·
`db=ok version=<n>/<n>` | `db=<busy|not_configured|version_mismatch|DB_TOO_NEW|MIGRATION_GAP|MIGRATION_NAME|MIGRATIONS_MISSING|SQLITE_…|other>` ·
`smtp=ok` | `smtp=skipped` | `smtp=failed code=<CODE|other> response=<nnn|none>`. Injected `openPortalDb`, `createTransport`,
`now` for tests; export `resetReadinessCache()` for tests.

### Success Criteria:

#### Automated Verification:

- Red first: new cases in `log.test.ts`, `readiness.test.ts`, `login.test.ts` (each catch writes its line with `<name> <code>`; dedup suppresses a repeat inside 60 s and lets it through after) and `db.test.ts` (each code) fail before the change; other files pass
- Never-values test: `readiness.test.ts` and `login.test.ts` set distinctive values (`SMTP_PASS`, `SMTP_USER`, `SMTP_HOST`, `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`, a session token, an SMTP error whose message and response contain the password) across every branch (ok, config invalid with bad values, each db code, busy, smtp failure) and assert no output line or readiness line contains any of them
- Deliberate breaks, each red then restored: drop `code` from the newer-than error (`DB_TOO_NEW` case red); put the SMTP error message into the `smtp=failed` line (never-values test red — meta-check: proves the test searches for the planted values, not for a line shape); set the dedup window to 0 (dedup case red); make `db=busy` ready (busy case red)
- Local gate green (contract § Verification, without the e2e row); Vitest = baseline 62 files + 2 (`log.test.ts`, `readiness.test.ts`), tests baseline 1442 + the new cases (number recorded in handoff §3)

#### Manual Verification:

- [reviewer] `LinkResult`/`ConfirmResult` and every pre-existing `login.test.ts` expectation unchanged; no UI file in the diff
- [reviewer] Engine CLI output changes only by the appended ` | <CODE>` on a migration failure; no exit code in `src/core/run-*.ts` changed

---

## Phase 2: Readiness route, proxy and the startup line

Driver: tdd
Driver why: no `/api/health/ready`, no `src/instrumentation.ts`, the path is 401 in `proxy`; an `instrumentation.test.ts` case and a new anon E2E spec can fail first.
Full e2e in phase gate: yes

### Overview

The route that serves `checkReadiness`, opened exactly in `proxy`, dynamic under the real build; the startup config
line; the proxy's session-config line; follow-up owner-login-link #7.

### Changes Required:

#### 1. Route

**File**: `src/app/api/health/ready/route.ts` (new)

**Intent**: `GET(request)`: `await connection()` first; `smtp` = query `smtp=1` exactly; call `checkReadiness(process.env, …)`;
answer the lines joined by `\n` + `\n`, 200/503. Read `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`
and `03-api-reference/04-functions/connection.md` before writing it (AGENTS.md; `src/instrumentation.ts`:
`03-api-reference/03-file-conventions/instrumentation.md`).

**Contract**: path `/api/health/ready`; headers `content-type: text/plain; charset=utf-8`, `cache-control: no-store`;
no other export (no `dynamic`). `/api/health/route.ts` unchanged.

#### 2. Proxy

**File**: `src/proxy.ts`

**Intent**: Add `"/api/health/ready"` to `OPEN_PATHS` (exact); when `readSessionConfig` fails, call `logConfigProblems`
(deduped) before treating the request as signed out; anchor and escape the `config.matcher` exclusions (follow-up #7).

**Contract**: `OPEN_PATHS` stays a `Set` of exact paths; matcher still excludes `_next/static`, `_next/image`, `icon.svg`,
`reading-desk-mark.svg`, `fonts/` and nothing else (anchored, dots escaped).

#### 3. Startup line

**File**: `src/instrumentation.ts` (new), `src/core/portal/startup.ts` (new), `src/instrumentation.test.ts` or
`src/core/portal/startup.test.ts` (new, one file)

**Intent**: `register()` returns at once unless `process.env.NEXT_RUNTIME === "nodejs"`; then dynamically imports the
core `logStartup(env, deps)`, which prints `portal: start config=ok|invalid` and, when invalid, the config-problems line.
Never throws, never exits.

**Contract**: `export async function register(): Promise<void>`; `logStartup` takes injected `log`/`logError`.

#### 4. E2E and the local smoke

**File**: `tests/e2e/portal-readiness.anon.spec.ts` (new), `tests/e2e/portal-boundary.anon.spec.ts`, `scripts/portal-local.sh`

**Intent**: New anon spec (risk id in titles: `risk-7 portal-readiness: …`): without a session `GET /api/health/ready`
→ 200, first line `ready=yes`, `config=ok`, `db=ok version=1/1`, `smtp=skipped`; `?smtp=1` → `smtp=ok` against the
test sink; neither body contains `e2e-pass`, `e2e-user`, `owner@e2e.invalid` or the base URL. In the boundary spec, the
dot-segment case `next=/.//example.com` as a second step inside the existing external-next test (follow-up #7; no new
`test(...)`, so the suite count grows by the readiness spec's 2 tests only). `portal-local.sh smoke`: after
`/api/health`, `GET /api/health/ready` must be 503 with first line `ready=no`; `PASS:` line printed. The server the smoke
starts runs with `AI_DIGEST_ROOT` (and the portal/mail variables) removed from its environment (`env -u …`), so readiness
answers `db=not_configured` and never opens or migrates a real `portal.db` (profile § 4: no step writes to `data/`); the
reuse branch (a portal already answering on the port) only checks that the first line is `ready=yes` or `ready=no`.

**Contract**: the E2E `webServer` entries of `playwright.config.ts` unchanged (owned by `/10x-e2e-setup`).

### Success Criteria:

#### Automated Verification:

- Red first: the startup test and the new E2E spec fail before the change (`/api/health/ready` → 401 or 404)
- Turbopack build proof (real `pnpm build`, output saved to the scratchpad): the route table prints `ƒ /api/health/ready`; `.next/server/app/api/health/ready.body` does not exist; `.next/prerender-manifest.json` has no `/api/health/ready` key
- Two-request proof (scratch script, not in the repo): `scripts/portal-local.sh serve 3100` with an absolute scratchpad `AI_DIGEST_ROOT` and fake mail/portal variables; request 1 → `db=ok version=1/1`; set `PRAGMA user_version=99` on that temp `portal.db`; request 2 → 503 and `db=DB_TOO_NEW`; server killed, port 3100 free
- Deliberate breaks, each red then restored: remove `await connection()` → rebuild and the build proof or the two-request proof goes red (meta-check: if Turbopack still marks the route `ƒ` without it, record that the route-table check alone proves nothing and the two-request proof is the evidence); remove the path from `OPEN_PATHS` → the readiness E2E test red (401); in the startup core, `throw` on invalid config → startup test red
- `pnpm exec playwright test tests/e2e/portal-readiness.anon.spec.ts` passes; full suite `pnpm exec playwright test` = baseline 5 + 2 passed; ports 3102/3103 free after
- Local gate green including `scripts/portal-local.sh smoke 3100` with the new readiness `PASS:` line; Vitest = Phase 1 count + 1 file

#### Manual Verification:

- [reviewer] `/api/health` route and `health_js` untouched (liveness stays static); readiness path is under Caddy's `@health path /api/health*` (`deploy/caddy/` not in the diff)
- [reviewer] `OPEN_PATHS` is exact; the anchored matcher still serves the kit's static files (E2E seed green)

---

## Phase 3: Wrapper, unit and image smoke — the cause reaches the journal and the mail

Driver: tdd
Driver why: no `health-kill` line, no `portal-stopped` mode, no readiness in `portal_line`, no state line in `mode_alert`; dry-run cases in `ai-digest-run.test.ts` and `units.test.ts` can fail first.
Full e2e in phase gate: no

### Overview

The health command leaves a line before it kills; the container survives its exit until `ExecStopPost` reads why; the
alert mail carries the unit's end state; the Friday check reads readiness with SMTP; `mode_portal` prints a start line.

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/systemd/ai-digest-run.test.ts`, `deploy/systemd/units.test.ts`

**Intent**: Cases: `mode_portal` run line has no `--rm`, prints `portal: start tag=<sha>` before the run; `health_js` (still
equal to the smoke copy) contains the `/proc/1/fd/2` write; `portal-stopped` with a stubbed `docker inspect` answer (ONE call reading
`{{.State.Status}} {{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Health.FailingStreak}}`) prints the fixed line then
`docker rm -f`; a container still `running` (the docker client was killed, not the container) prints `exit=running`, with a failing/absent container prints `exit=unknown oom=unknown health_streak=unknown`
and still exits 0, rejects extra arguments; `portal_line` enabled+active+healthy+current with a stubbed `docker exec` body
`ready=yes…` → exit 0 and `ready=yes problems=none`; body `ready=no` with `config=invalid problems=SMTP_PASS` → exit 1,
`problems=SMTP_PASS`; a body carrying a planted secret-like value and lowercase/space junk → that value absent from the
output; exec failure/timeout → `ready=unknown`, exit 1; not-enabled → unchanged line, no `docker exec` call;
`mode_alert` stdin to `alert_container` starts with `run: mode=alert unit=… active=… result=… nrestarts=…` (stubbed
`systemctl show`, junk values → `other`). `units.test.ts`: `ExecStopPost` = `-/usr/local/sbin/ai-digest-run portal-stopped`.
Follow-up portal-proc-lookup #1: the `lookupfx-` `afterAll` removes only the dirs this suite created.

**Contract**: existing check/daily/friday/backup cases keep their lines and exits.

#### 2. Wrapper

**File**: `deploy/systemd/ai-digest-run.sh` (`mode_portal`, `health_js`, new `mode_portal_stopped`, `portal_line`,
`mode_check` budget comment, `mode_alert`, `usage`, the mode `case`)

**Intent**: As tested above. `health_js`: before `process.kill(…,"SIGKILL")`, `try{fs.writeFileSync("/proc/1/fd/2","portal: health-kill pid="+d+" failures="+n+"\n")}catch{}`
(arming and timeout untouched — OB-46 deferred). `portal_line`: only when active+healthy, `run timeout 50 docker exec
ai-digest-portal node -e '<fetch http://127.0.0.1:3000/api/health/ready?smtp=1, AbortSignal.timeout(45000), print body>'`;
parse `ready=` and assemble `problems=` from the config names, `db=<code>` unless ok, `smtp=<code>` unless ok/skipped;
filter. `mode_alert`: `systemctl show -p ActiveState,Result,NRestarts --value` (each value checked against `^[a-z-]+$` /
`^[0-9]+$`) → the line on stdout and as the first stdin line of `alert_container`.

**Contract**: lines `portal: start tag=<40-hex|none>`, `portal: stopped exit=<n|running|unknown> oom=<true|false|unknown> health_streak=<n|unknown> result=<word|unknown>`,
`run: mode=check portal=enabled active=… health=… image=… ready=<yes|no|unknown> problems=<none|…>`,
`run: mode=alert unit=<unit> active=<word> result=<word> nrestarts=<n>`. `PORTAL_FLAGS` unchanged.

#### 3. Unit

**File**: `deploy/systemd/ai-digest-portal.service`

**Intent**: `ExecStopPost=-/usr/local/sbin/ai-digest-run portal-stopped` (comment: reads why the container stopped, then
removes it; `--rm` is gone so the state survives). Every other key unchanged.

**Contract**: one `ExecStopPost`, `-` prefix kept.

#### 4. Image smoke

**File**: `scripts/image-smoke.sh`

**Intent**: `health_js` = the wrapper's (equality test); `client_js` also fetches `/api/health/ready` → `ok "portal readiness
answers 503 ready=no with names only (config=invalid, db=ok)"` (the smoke container sets only `PORTAL_PUBLIC_URL`);
after the hung-server exit 137, `docker logs` of the smoke container contains `portal: health-kill` →
`ok "portal health kill leaves a health-kill line in the container log"`.

**Contract**: existing `PASS:` texts unchanged; every capture keeps `|| fail "<what>"`.

### Success Criteria:

#### Automated Verification:

- Red first: the new cases in `ai-digest-run.test.ts` and `units.test.ts` fail before the change; every existing case passes
- Green: `node_modules/.bin/vitest run deploy/systemd` passes (sandbox disabled)
- Deliberate breaks, each red then restored: put `--rm` back in the run line (wrapper case red); drop the `/proc/1/fd/2` write from the smoke copy only (equality test red — meta-check: proves the pair stays one, not that the line reaches the log; the native proof below does); remove the `problems` filter (planted-value case red); make `portal-stopped` return 1 on a missing container (its case red)
- Native arm64 proof (sandbox disabled, script in the scratchpad): a throw-away `node:22-bookworm` container with `--init`, uid 1000, `--read-only --cap-drop ALL`, the wrapper's health flags and new `health_js`, and a stand-in `server.js` that answers `/api/health` then SIGSTOPs itself: exits 137 and `docker logs` contains `portal: health-kill pid=`; with the write removed the line is absent; container removed afterwards. (ci-local runs amd64 under Rosetta: it does not prove `/proc`-dependent behaviour; the Deploy build smoke after the merge is the native amd64 proof, row 3.11)
- `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` prints both new `PASS:` lines and `ALL PASSED` (sandbox disabled); an `exec format error` from Rosetta is recorded as infrastructure in handoff §3 and the proof left to rows 3.9 and 3.11
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED` (`systemd-analyze verify` accepts the unit); shellcheck command from `AGENTS.md` exits 0
- Local gate green (contract § Verification, without the e2e row); Vitest = Phase 2 count + 0 files

#### Manual Verification:

- [reviewer] `mode_check` budget comment updated to 560 s and still under `TimeoutStartSec=10min`; a not-enabled portal makes no `docker exec` and its check line is byte-identical
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> image` has `PASS: portal healthy under the server flags`, `PASS: portal health kills a hung server (exit 137)` and `ALL PASSED` (all seen in `scripts/ci-local.sh --log 7209939e2930cdbdbc8393077f2fad3abd982256 image`, the run 72a0e4b reused) and lines matching `^PASS: portal readiness answers 503` and `^PASS: portal health kill leaves a health-kill line`
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has `PASS: systemd units installed and verified` and `ALL PASSED` (both seen in `scripts/ci-local.sh --log 7209939e2930cdbdbc8393077f2fad3abd982256 ops-check`)
- [human] After the merge: the `Deploy` run's `build` job (native amd64, `scripts/image-smoke.sh "$TAG"`) log shows `PASS: portal health kill leaves a health-kill line in the container log` (`gh run view <id> --log`)

---

## Phase 4: ad-ops and prod-verify read readiness; runbook, docs, follow-ups, seam sweep and owner rows

Driver: tdd
Driver why: `ad-ops status` has no `portal_ready=`, `cmd_runs` reads no portal tag and `prod-verify` ignores readiness; `ad-ops.test.ts` and `prod-verify.test.ts` can fail first.
Full e2e in phase gate: no

### Overview

The release verify and the agent's read-only window see readiness and the portal lines; docs, follow-ups and the
maintainer's rows close the change.

### Changes Required:

#### 1. `ad-ops-root`

**File**: `deploy/ops/ad-ops-root` (`portal_state`, `cmd_runs`), `deploy/ops/ad-ops.test.ts`, `deploy/ops/install-ops.test.sh`

**Intent**: `portal_state` adds `portal_ready=<yes|no|unknown>` and `portal_problems=<none|…>` from `run timeout 15 docker exec
ai-digest-portal node -e '<fetch /api/health/ready, AbortSignal.timeout(10000)>'` (no SMTP), `unknown` when no container
or the exec fails, values filtered as in `portal_line`. `cmd_runs` adds `journalctl -t ai-digest-portal --since -14d -o cat`
filtered by `^portal: (start|stopped|health-kill|config|login_link|login_confirm|db=|session_check|logout)`, cut at ` |`,
`tr -cd '[:print:]\n' | cut -c1-300`, `tail -n 20`. Header comments updated. The installer test's status-key loop gains
the two keys.

**Contract**: `cmd_status` body unchanged; new keys after the four portal keys; no caller input reaches `docker exec` or
`journalctl`.

#### 2. `prod-verify`

**File**: `scripts/prod-verify.sh`, `scripts/prod-verify.test.ts`, `scripts/prod-deploy.sh` (header comment only),
`scripts/prod-deploy.test.ts`

**Intent**: When `portal=enabled` (and the existing active/tag/healthy rule passed), additionally read `portal_ready=`; a
missing line is a notice on stderr (old `ad-ops-root` before the reinstall), exit unchanged. `portal_ready=no|unknown`
is classified by who can fix it (plan review F1, D5 revised): split `portal_problems` on `,`; a token matching
`^[A-Z][A-Z0-9_]*$` (a config name), `db=not_configured`, `db=busy` or `db=SQLITE_[A-Z_]+` is **external** (portal.env,
the state dir, the disk: a rollback cannot fix it); every other token (`db=DB_TOO_NEW`, `db=MIGRATION_*`,
`db=version_mismatch`, `db=other`, anything unknown) and `portal_ready=unknown` (a healthy, on-tag container whose
readiness route does not answer) is **image-attributable**. Any image-attributable token → exit 1 (deployment defect,
the run rolls back) with `prod-verify: portal_ready=<v> portal_problems=<p>`; only external tokens → exit 3 (the skill's
"external problem": SHIPPED with a NOTE, no rollback) with one `EXTERNAL: portal_ready=no portal_problems=<p>` line on
stdout before `prod-verify: external …`. `prod-deploy.sh` already passes the verify code through; its header gains `3`
and a test proves the pass-through of 3 for both `wait` and `rollback`.

**Contract**: exit 0 ok, 1 deployment defect, 2 usage, 3 external (new; only for a not-ready enabled portal whose faults
are all external), 4 `ad-ops` unreachable; header comments of both scripts updated; `deploy/README.md` line on
`prod-verify` exit codes (§ 11/§ 13 text) gains 3.

#### 3. Runbook, AGENTS.md, follow-ups

**File**: `deploy/README.md` (§ 16, § 15 reinstall list), `AGENTS.md`, `context/changes/portal-login-readiness/follow-ups/review-fixes.md` (new)

**Intent**: § 16 gains "Gotowość logowania": the endpoint, its lines, who reads it (Friday with SMTP, `ad-ops status`,
`prod-verify`), the new `portal:` lines and where they appear, `ExecStopPost` reading the stop cause; § 15/§ 16 list
`ai-digest-run`, `ai-digest-portal.service`, `ad-ops-root` for the reinstall; § 16 states which readiness faults make
`prod-verify` exit 1 (rollback) and which exit 3 (fix `portal.env`/the state dir by hand), and the `prod-verify` exit list gains 3. If the "Nadzór portalu" paragraph is edited,
correct its `docker stop` mail claim (OB-47) in the same edit. AGENTS.md: the readiness route in `src/app/`, the new
`ad-ops status`/`runs` keys, `prod-verify` rule, `portal-local.sh smoke` readiness check, the wrapper's `portal-stopped`.
Follow-ups file: every deferred finding of change.md's "Deferred findings" table with its `Trigger:` line, plus
db-offsite-backup #4 still open.

#### 4. Seam sweep

**Intent**: Read the whole diff `main...HEAD` once for seams between phases: every `portal:` line produced in P1–P3 is
matched by the `cmd_runs` regex (or deliberately not); the readiness line vocabulary is parsed identically by `portal_line`,
`portal_state` and the E2E spec; no secret-bearing variable is printed anywhere; the dedup does not swallow the startup line.

### Success Criteria:

#### Automated Verification:

- Red first: new `ad-ops.test.ts` cases (`portal_ready=yes|no|unknown`, problems filtered, a planted value in the stubbed body absent from status; `runs` prints stubbed `portal:` lines cut at ` |`, drops a non-matching line and the free text after ` |`) and `prod-verify.test.ts` cases (`yes` → 0; missing key → 0 with a notice; not-enabled → unchanged; `unknown` → 1; `no` with `db=MIGRATION_GAP` → 1; `no` with `db=DB_TOO_NEW` → 1; `no` with only `PORTAL_LOGIN_EMAIL,SMTP_PASS` → 3 and an `EXTERNAL:` line; `no` with `db=SQLITE_CANTOPEN` → 3; `no` with `SMTP_PASS,db=MIGRATION_GAP` → 1) and a `prod-deploy.test.ts` case (verify exit 3 passed through by `wait` and `rollback`) fail before the change
- Deliberate breaks, each red then restored: accept `portal_ready=no` in `prod-verify.sh` (its case red); classify `db=MIGRATION_GAP` as external (the mixed and migration cases red — meta-check: proves the image-attributable side wins, not only that 3 exists); drop the ` |` cut in `cmd_runs` (free-text case red — meta-check: the planted free text is a value-like string, so the case proves the cut, not the regex)
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED`; shellcheck command from `AGENTS.md` exits 0
- Seam sweep done: findings fixed in this phase or written to `follow-ups/review-fixes.md` with a trigger (handoff §3 lists them)
- `scripts/validate-rule-files.sh` passes after the AGENTS.md edit (`.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh`)
- Local gate green (contract § Verification, without the e2e row); Vitest = Phase 3 count + 0 files

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has `PASS: status works; sudo env_reset drops AD_OPS_APP_DIR, AD_OPS_DRY_RUN and AD_OPS_TEST_PATH`, `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected` and `ALL PASSED` (all seen in `scripts/ci-local.sh --log 7209939e2930cdbdbc8393077f2fad3abd982256 ops-check`)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` shows `Test Files` passed with none failed (seen as `Test Files  62 passed (62)` in `scripts/ci-local.sh --log 7209939e2930cdbdbc8393077f2fad3abd982256 gate`); expected 62 + 3
- [human] After the deploy of the merge sha (`scripts/prod-verify.sh <merge sha>` exit 0 first, with the `portal_ready` notice), in the § 15 window: reinstall `deploy/` (`install-ops.sh` ends `done` with `changed:` for `ai-digest-run`, `ai-digest-portal.service`, `ad-ops-root`); `ssh ad-ops status` then shows `portal_ready=` and `portal_problems=`; `ssh ad-ops runs` runs
- [human] After § 16 (portal enabled): `ssh ad-ops status` shows `portal_ready=yes`; rename `PORTAL_LOGIN_EMAIL` in `portal.env` and restart → `portal_ready=no portal_problems=PORTAL_LOGIN_EMAIL` and a `portal: config missing or invalid: PORTAL_LOGIN_EMAIL` line in `ssh ad-ops runs`; restore; the next Friday check line ends `ready=yes problems=none`
- [human] After § 16: drill — SIGSTOP of the portal's node process → one alert mail whose journal has `portal: health-kill`, `portal: stopped exit=137` and a first line `run: mode=alert unit=ai-digest-portal.service … nrestarts=`; `docker stop ai-digest-portal` → `portal: stopped exit=143` in `ssh ad-ops runs`, no mail
- [human] Confirm the decisions taken against the audit's literal text: (D4) no 7-day journal-count alarm, readiness instead; (D2) the portal SMTP copy checked weekly by the Friday check, not daily; (D5, revised by plan review F1) `prod-verify` exits 1 — and so the run rolls back — only for readiness faults the image can cause or fix (`unknown`, migration codes, `DB_TOO_NEW`), and exits 3 (no rollback, SHIPPED with a NOTE) for config/state-dir faults; while `DEPLOY_CMD` embeds verify, a 3 from `prod-deploy.sh wait` makes the ship step report BLOCKED without a rollback; profile § 5 `PROD_VERIFY_CMD` text gains exit 3 at the next `--setup` refresh

---

## Testing Strategy

### Unit Tests:

- `log.test.ts`: format, code filter, dedup window with injected clock, config-problems line.
- `readiness.test.ts`: every line variant, ready rule, SMTP cache and in-flight sharing, timeouts passed to the transport, never-values.
- `login.test.ts`: each catch writes its line; return values unchanged; never-values.
- `db.test.ts`: four codes; message kept.
- Startup test: ok/invalid lines, no throw on a broken env.
- `ai-digest-run.test.ts`, `units.test.ts`, `ad-ops.test.ts`, `prod-verify.test.ts`: dry-run cases above.

### Integration Tests:

- E2E `portal-readiness.anon.spec.ts` (route through `proxy` against the standalone build and the SMTP sink); boundary dot-segment case.
- `portal-local.sh smoke` readiness line; image smoke readiness and health-kill lines; `install-ops.test.sh`.
- Scratch proofs: Turbopack build table/manifest, two-request db change, native arm64 health-kill line.

### Manual Testing Steps:

1. The maintainer's reinstall, § 16 readiness check and drills (`[human]` rows of Phases 3–4).

## Performance Considerations

Readiness opens `portal.db` per call (as every login request does today; owner-login-link #6 stays for S-02). The SMTP
verify runs only with `?smtp=1` (Friday) and is cached 10 min. The dedup map holds a handful of keys.

## Migration Notes

None: no schema change. `ad-ops-root`, the wrapper and the unit reach the server only with the maintainer's reinstall;
until then `prod-verify` prints a notice for the missing `portal_ready=` key and passes as today. After it, verify can
exit 3 (new code, external portal fault, no rollback).

## References

- Research: `context/changes/portal-login-readiness/research.md`; identity and audit-vs-repo table: `change.md`
- Audit: `git show origin/docs/observability-audit-2026-11-13-obsfix-s01:context/audits/observability/2026-11-13_1603-portal-supervision-owner-login-link.md`
- Format examples: `context/archive/2026-11-13-portal-backup-watch/plan.md`, `context/archive/2026-11-13-owner-login-link/plan.md`
- Next docs: `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/connection.md`, `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/instrumentation.md`
- Follow-ups fired: owner-login-link #7, portal-proc-lookup #1, portal-backup-watch #4 (`cmd_runs`)

## Open Risks & Assumptions

- `OnFailure=` merge into a running alert instance is unproven; the state line makes the first mail carry the state either way.
- The server's Docker log driver relays the attached stream (health-kill line) — assumed; the § 16 drill row proves it.
- `MONITOR_*` and `ExecStopPost` env are systemd ≥ 251/232 (docs); the server is 255.
- Turbopack prerender behaviour of `connection()` is unproven until Phase 2's build proof.
- (plan review F6) `portal_ready=unknown` maps to exit 1: a `docker exec` that times out on a loaded but healthy, on-tag
  container would roll back a good release. Accepted: the 15 s/10 s bounds are generous for a loopback read, and a
  readiness route that does not answer in a new image is the likelier cause.
- (plan review F7) Readiness opens `portal.db` through `openDatabase`, so an `ad-ops status` or Friday read on a fresh
  state dir creates the file and applies pending portal migrations, and `BEGIN IMMEDIATE` takes the write lock for an
  instant (up to `busy_timeout` 5 s). The same happens on the owner's first request today; `ad-ops status` is therefore
  not strictly read-only for `portal.db`.
- (plan review F8) Each readiness read is one more `node` process in the 512 MB portal cgroup for a few seconds (the
  health command already starts one every 30 s).

## Autonomous decisions

- **D1 `db=busy` → `ready=no`.** Rejected: a warning word with `ready=yes`. Why: a stuck lock is a dead login; research
  recommendation. Would change: busy answers seen in normal Friday runs (engine writes at that time) — then a re-read.
- **D2 OB-45 via readiness `?smtp=1` from the Friday `portal_line`** (weekly). Rejected: `check-mail --transport-only
  --env-file portal.env` in `mode_daily` (audit's example). Why: checks what the running container loaded through its own
  network path, no new CLI surface, no coupling of the engine's daily stamp to the portal. Against the audit's literal
  example → `[human]` row 4.12. Would change: the owner wanting daily latency.
- **D3 No exit in `register`.** Rejected: `process.exit(1)` (audit's "optionally"). Why: loops into the start limit with
  5 mails/h for a deterministic fault; readiness reports it. Would change: the maintainer preferring fail-fast.
- **D4 No 7-day journal-count alarm** (audit OB-39 second half). Why: readiness checks the live state; counting owner
  outcomes (`throttled`, `invalid`) is noisy and needs a journal parser in the wrapper. Against the audit's literal text →
  `[human]` row 4.12. Would change: a failure readiness cannot see (send fails while `verify()` passes) observed live.
- **D5 (revised by plan review F1) `prod-verify` reads `portal_ready=` for an enabled portal: image-attributable faults
  (`unknown`, migration codes, `DB_TOO_NEW`, `version_mismatch`, `other`) → exit 1; only external faults (config names,
  `db=not_configured|busy|SQLITE_*`) → exit 3; missing key = notice, exit 0.** Rejected: exit 1 for every not-ready
  state (the plan's first version: a `portal.env` or state-dir fault would roll back a good engine and portal release
  and leave the fault, and the old image would read the same `portal.env`); report only (OB-39 names `prod-verify` as a
  reader). Why: the skill already defines verify exit 3 as "external problem → SHIPPED with a NOTE, no rollback" and
  rollback only after exit 1; `DB_TOO_NEW` stays 1 because a rollback is what causes it (audit OB-44) and the second
  verify of `prev_sha` then fails loudly. Cost: `prod-deploy.sh wait` passes 3 through, so the ship step's DEPLOY
  sub-step reports BLOCKED (no rollback) rather than SHIPPED-with-NOTE → `[human]` row 4.12. Would change: the
  maintainer wanting every not-ready portal to roll back, or a fault class seen live in the wrong bucket.
- **D6 SMTP never in `ad-ops status`.** Why: `prod-verify` calls it; a transient SMTP outage must not roll back a release.
- **D7 Drop `--rm` + `ExecStopPost` → `ai-digest-run portal-stopped`.** Rejected: `docker events` watcher, `docker wait`
  instead of `exec`. Why: proven state survival, keeps signal proxying and the 143 behaviour. Would change: the mode not
  fitting `TimeoutStopSec=20`.
- **D8 Migration codes on plain `Error` (name kept).** Why: smallest engine output change. Would change: a reader needing a class.
- **D9 db-offsite-backup #4 (backup keys in `ad-ops status`) not taken.** Why: only `portal_state` is edited, `cmd_status`'s
  body is not, so its trigger does not fire; keeps the slice inside its audit points. Would change: an edit of `cmd_status` in P4.
- **D10 Phases 3 and 4 driven `tdd`, not `impl` (research's proposal).** Why: the logic is absent and dry-run tests can fail
  first, as in portal-backup-watch. Would change: nothing testable left in a phase (then `impl`).
- **D11 `confirmLoginLink` keeps `busy` for the UI on a non-busy db error.** Why: copy change is OB-52 (S-02); the log line
  carries the real code. Would change: S-02 pulled forward.
- **D12 `mode_alert` state from `systemctl show -p ActiveState,Result,NRestarts`** (the audit's own suggestion) rather than
  `MONITOR_SERVICE_RESULT` alone. Why: shows the auto-restart/`failed` state, not only the failed run's result.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Login-path lines, migration codes and the readiness core

#### Automated

- [x] 1.1 Red first: new log, readiness, login and db cases fail before the change — 526ede3
- [x] 1.2 Never-values test over every branch finds none of the planted values — 526ede3
- [x] 1.3 Deliberate breaks red then restored (DB_TOO_NEW code, SMTP message, dedup window, busy ready) — 526ede3
- [x] 1.4 Local gate green; Vitest baseline 62 files + 2 — 526ede3

#### Manual

- [x] 1.5 [reviewer] Result types and existing login expectations unchanged; no UI file in the diff — 5859c43
- [x] 1.6 [reviewer] Engine output changes only by the appended code; no engine exit code changed — 5859c43

### Phase 2: Readiness route, proxy and the startup line

#### Automated

- [x] 2.1 Red first: startup test and readiness E2E spec fail before the change — c195dd8
- [x] 2.2 Turbopack build marks /api/health/ready dynamic; no body file, no prerender-manifest entry — c195dd8
- [x] 2.3 Two-request proof: db=ok then DB_TOO_NEW after the user_version change — c195dd8
- [x] 2.4 Deliberate breaks red then restored (connection(), OPEN_PATHS, startup throw) — c195dd8
- [x] 2.5 Readiness spec passes; full E2E baseline 5 + 2; ports 3102 and 3103 free — c195dd8
- [x] 2.6 Local gate green with the readiness smoke line; Vitest Phase 1 count + 1 file — c195dd8

#### Manual

- [x] 2.7 [reviewer] Liveness route and health_js untouched; readiness under Caddy's /api/health* rule — 5859c43
- [x] 2.8 [reviewer] OPEN_PATHS exact; anchored matcher still serves static files — 5859c43

### Phase 3: Wrapper, unit and image smoke — the cause reaches the journal and the mail

#### Automated

- [x] 3.1 Red first: new wrapper and unit cases fail before the change — ebdd92f
- [x] 3.2 Green: vitest deploy/systemd passes — ebdd92f
- [x] 3.3 Deliberate breaks red then restored (--rm, smoke health_js copy, problems filter, portal-stopped exit) — ebdd92f
- [x] 3.4 Native arm64 proof: exit 137 and a health-kill line in docker logs; absent without the write — ebdd92f
- [x] 3.5 Image built and smoked with both new PASS lines and ALL PASSED — ebdd92f
- [x] 3.6 install-ops container test ALL PASSED; shellcheck exits 0 — ebdd92f
- [x] 3.7 Local gate green; Vitest Phase 2 count + 0 files — ebdd92f

#### Manual

- [x] 3.8 [reviewer] Check budget comment 560 s; not-enabled portal makes no docker exec and its line is unchanged — 5859c43
- [x] 3.9 [reviewer] (CI at ship) image log has portal healthy, kill PASS, the two new PASS lines and ALL PASSED — CI ci-local@7435a4b
- [x] 3.10 [reviewer] (CI at ship) ops-check log has systemd units verified and ALL PASSED — CI ci-local@7435a4b
- [x] 3.11 [human] Deploy build smoke on native amd64 shows the health-kill PASS line — zamknięte 2026-11-13: Deploy run 43466842896 (native amd64) smoke „PASS: portal health kill leaves a health-kill line in the container log”

### Phase 4: ad-ops and prod-verify read readiness; runbook, docs, follow-ups, seam sweep and owner rows

#### Automated

- [x] 4.1 Red first: new ad-ops, prod-verify and prod-deploy cases fail before the change — 062567c
- [x] 4.2 Deliberate breaks red then restored (prod-verify accepts no, migration code as external, cmd_runs cut) — 062567c
- [x] 4.3 install-ops container test ALL PASSED; shellcheck exits 0 — 062567c
- [x] 4.4 Seam sweep done; findings fixed or written to follow-ups with a trigger — 062567c
- [x] 4.5 validate-rule-files passes after the AGENTS.md edit — 062567c
- [x] 4.6 Local gate green; Vitest Phase 3 count + 0 files — 062567c

#### Manual

- [x] 4.7 [reviewer] (CI at ship) ops-check log has status works, ad-ops runs and ALL PASSED — CI ci-local@7435a4b
- [x] 4.8 [reviewer] (CI at ship) gate log shows Test Files passed with none failed — CI ci-local@7435a4b
- [x] 4.9 [human] Reinstall deploy/ after the verified deploy; status shows portal_ready keys and runs runs — zamknięty z dowodem 2026-11-14: reinstalacja deploy/ z main f78356f (install-ops: 16 zmian), status z kluczami portal_ready=/portal_problems=, `ssh ad-ops runs` z liniami run: i pull:
- [x] 4.10 [human] After § 16: portal_ready=yes, a broken portal.env shows names in status and runs, Friday line ready=yes — 2026-11-14: ready=yes and the broken-file names in status and runs proven (runbook § 16); open only for the Friday line on 20.11 — decyzja właściciela 2026-11-18: portal_ready=yes, piątkowy check exit 0
- [x] 4.11 [human] After § 16: drill health kill and docker stop with the expected lines and mails — 2026-11-14: health-kill failures=3, stopped exit=137, one notify-failure mail; docker stop exit=143 without mail; runbook § 16
- [x] 4.12 [human] Confirm the decisions against the audit text: no journal-count alarm, weekly SMTP check, prod-verify exit 1 vs 3 split — decyzja właściciela 2026-11-13: D4 (gotowość zamiast liczenia wpisów dziennika) i D2 (SMTP portalu sprawdzane w piątek) zaakceptowane; podział exit 1/3 zaakceptowany ze wspólnym rollbackiem portalu i silnika; przypadki brzegowe OB-63/OB-64/OB-66 (audyt PR #67) w następnym slice naprawczym
