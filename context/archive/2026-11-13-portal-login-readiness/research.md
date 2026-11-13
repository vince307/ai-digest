---
date: 2026-11-13T16:28:44+01:00
researcher: Claude (autonomous run 2026-11-13-obsfix2, research step)
git_commit: 7e6061aeb7487ef8b21346896226af34e41b5aac
branch: feat/portal-login-readiness
repository: ai-digest
topic: "portal-login-readiness: readiness endpoint, portal SMTP check, login-path error lines, migration codes, portal kill/stop cause in the alert mail"
tags: [research, portal, readiness, observability, nextjs, systemd, docker, ad-ops]
status: complete
last_updated: 2026-11-13
last_updated_by: Claude (autonomous run 2026-11-13-obsfix2)
---

# Research: portal-login-readiness

**Date**: 2026-11-13T16:28:44+01:00
**Researcher**: Claude (autonomous run 2026-11-13-obsfix2)
**Git Commit**: 7e6061a (code identical to the audited `72a0e4b`; the only commit since is the `change.md` docs commit)
**Branch**: feat/portal-login-readiness
**Repository**: ai-digest

Anchors are file + symbol (the step contract forbids line numbers). Experiments ran in temporary dirs and in
`ad-plr-*` containers (all removed); nothing touched `data/` or the server.

## Research Question

From `change.md` (scope = audit 2026-11-13 points 1–3: OB-39, OB-43, OB-45, OB-41, OB-42, OB-44, OB-51, OB-53,
OB-40, OB-25, OB-49, plus the triggered follow-ups): how to make a dead login visible to the Friday check,
`ad-ops status`/`runs` and `prod-verify` without values, and put the cause of a portal kill/stop into the log and mail.
Unknowns (a)–(f) of the step prompt; each gets evidence and a recommendation below.

## Summary

| # | Recommendation |
|---|---|
| (a) | New route `src/app/api/health/ready/route.ts`, `GET` starts with `await connection()` (`next/server`); checks `readPortalConfig` problems (names), opens `portal.db` via `openPortalDb` (migrates) + `user_version` vs portal migration count + a `BEGIN IMMEDIATE`/`ROLLBACK` write probe; SMTP `verify()` only with `?smtp=1`. Plain-text `key=value` lines of fixed words/names, 200 `ready=yes` / 503 `ready=no`. Add the exact path to `src/proxy.ts` `OPEN_PATHS`; Caddy `@health path /api/health*` already 404s it. `health_js` stays on `/api/health` (liveness); readiness is read by `docker exec … node -e fetch(…)` in `portal_line` (Friday, with SMTP) and `ad-ops-root` `portal_state` (new key `portal_ready=`, without SMTP); `prod-verify` fails only on `portal_ready` ≠ `yes` when `portal=enabled` (config/db, never SMTP). |
| (b) | OB-45 through the readiness endpoint `?smtp=1` called by the Friday `portal_line` (weekly; verifies what the running container actually loaded, from its own network namespace), not `check-mail --env-file portal.env` (exits 2 on `MAIL_TO`) and not in `mode_daily` (would couple the engine's daily stamp to the portal). Bound with a short socket timeout and a cached result in the portal (≥ 10 min) so repeated probes never hammer SMTP AUTH. |
| (c) | One small deduped logger in `src/core/portal/` (`portal: <event> … \| <name> <code>`, same key once per 60 s, module-level `Map`); every `catch` in `login.ts` binds the error; `busy` only for `SQLITE_BUSY*`/`SQLITE_LOCKED*`. `src/instrumentation.ts` `register` (guarded `NEXT_RUNTIME === "nodejs"`, dynamic import) logs `portal: start` + `portal: config missing or invalid: <NAMES>` once and **does not exit**: a throw leaves the server up (500 on requests, proven), `process.exit(1)` gives exit 1 → `Restart=on-failure` + `OnFailure=` loop into the start limit (≤ 5 mails/h) for a deterministic config fault — readiness reports it instead. |
| (d) | Add a string `code` (`DB_TOO_NEW`, `MIGRATION_GAP`, `MIGRATION_NAME`, `MIGRATIONS_MISSING`) to the errors thrown by `src/core/db/open.ts` `migrate`/`migrationCount`, keeping `name` `Error` and the messages. Engine exit codes do not change (callers map any open failure to 2); engine stderr lines gain ` \| <CODE>` via `fatal.ts` `describeError`; the only test on the text is `db.test.ts` "throws on a database newer than the code" (`/newer/`, still passes). |
| (e) | `health_js` writes `portal: health-kill pid=<n> failures=<n>` to `/proc/1/fd/2` before `SIGKILL` (proven to reach `docker logs` under `--init`, uid 1000, `--cap-drop ALL`). Drop `--rm` from `mode_portal`'s `docker run` (keep its pre-run `docker rm -f`); `ExecStopPost=-/usr/local/sbin/ai-digest-run portal-stopped` inspects `OOMKilled`, `ExitCode`, `FailingStreak`/last health exit, prints `portal: stopped exit= oom= health_streak=` then `docker rm -f` (proven: state survives without `--rm`, gone with it). `mode_alert` prepends a `run: mode=alert result=<MONITOR_SERVICE_RESULT> nrestarts=<n>` line to the journal piped to `notify-failure` (no TS change). `OnFailure=` fires on every failed run incl. before each auto-restart (proven earlier on systemd 255); merging into a still-running alert instance is **not proven** (assumed merged). |
| (f) | Code: `deploy/ops/ad-ops-root` `cmd_runs` adds `journalctl -t ai-digest-portal` filtered to a strict fixed-word regex (cut at ` \|`), `tail -n 20`; `portal_state` adds `portal_ready=` (+ `portal_problems=` names). Maintainer: re-run `install-ops.sh` after the verified deploy (§ 15/§ 16 step 6) so `ad-ops-root`, `ai-digest-run`, `ai-digest-portal.service` reach the server; `[human]` rows. |

Proposed phases (detail in "Phase shape"): P1 tdd logic (deduped logger, `login.ts` catches, `open.ts` codes, readiness
core) · P2 tdd route + proxy + `instrumentation.ts` (**route, `Full e2e: yes`**) · P3 impl wrapper/units (`health_js`
line, `--rm` drop + `portal-stopped`, `portal_line` readiness, `mode_alert` line, image-smoke) · P4 impl ad-ops/prod-verify +
runbook § 16 + `[human]` rows.

## Detailed Findings

### (a) Readiness endpoint

**Why `/api/health` is static.** `src/app/api/health/route.ts` `GET` returns a constant `Response("ok")`; `next.config.ts`
has `cacheComponents: true`, `output: "standalone"`. Docs `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`
§ Caching › "With Cache Components": a `GET` handler is prerendered unless it "accesses network requests, database
queries, async file system operations, request object properties …, runtime APIs like `cookies()`, `headers()`,
`connection()`, or non-deterministic operations". The local build has `.next/server/app/api/health.body` and a
`prerender-manifest.json` entry (observed in `/10x-new`).

**How to opt out.** `export const dynamic` is not allowed: `03-api-reference/03-file-conventions/02-route-segment-config/index.md`
version history "v16.0.0 `dynamic` … removed when Cache Components is enabled"; a scratch build failed with
`Route segment config "dynamic" is not compatible with nextConfig.cacheComponents`. `04-functions/connection.md` §
"Synchronous database drivers": better-sqlite3 queries "complete during prerendering … call `connection()` before your
query". Experiment (scratch app with the repo's Next 16.4.6, `next build --webpack`, standalone `server.js` on 3109):
static route `○` with `x-nextjs-cache: HIT`, `cache-control: s-maxage=31536000`; `await connection()` route `ƒ`, no cache
headers; `request.headers.get()` also `ƒ`. **Recommend `await connection()` as the first statement.** Assumption: Turbopack
(the repo's real build) behaves the same (the scratch build had to use webpack because Turbopack refused the symlinked
`node_modules`); the plan's gate (`pnpm build` + prerender-manifest check, or a test that the route body changes per
request) confirms it.

Also: `openPortalDb` refuses during `next build` (`NEXT_PHASE === "phase-production-build"`, `src/core/db/portal-auth.ts`
`openPortalDb`), so a prerender attempt would not touch the file; `connection()` still matters so the route is not a cached
"not ready" snapshot.

**Path and access.** `/api/health/ready`:
- Caddy `deploy/caddy/sites/ai-digest-portal.caddy` `@health path /api/health*` → 404 publicly, pinned by
  `deploy/caddy/caddy.test.ts` "answers 404 on /api/health* before the proxy"; no Caddy change → follow-up #10 (`caddy validate`
  in CI) does not fire.
- `src/proxy.ts` `proxy`: `OPEN_PATHS.has(pathname)` is exact; matcher runs for `/api/*`; `/api/health/ready` without a session
  falls into the `/api/` branch → **401** (agent read of `proxy`). Add `"/api/health/ready"` to `OPEN_PATHS` exactly; this
  fires follow-up owner-login-link #7 (matcher anchoring + dot-segment e2e case in `tests/e2e/portal-boundary.anon.spec.ts`).
- The container publishes only `127.0.0.1:3100` (`mode_portal` `-p 127.0.0.1:3100:3000`); readers call from inside the
  container (`docker exec`), as `health_js` does (`http://127.0.0.1:3000`).

**What it checks** (names and fixed words only, test-plan risk #7):
- `config`: `readPortalConfig(process.env)` `problems` (variable names; `readTransportConfig` names + `PORTAL_LOGIN_EMAIL`,
  `PORTAL_PUBLIC_URL`) and `readSessionConfig` (`AI_DIGEST_ROOT`). Output `config=ok` or `config=invalid problems=<NAMES>`.
- `db`: `openPortalDb(process.env)` (runs `openDatabase` → `migrate` on the portal track; this is exactly what a login does, so no
  new side effect), then `user_version` vs the number of files in `portalMigrationsDir` (`migrationCount(portalMigrationsDir)`
  in `src/core/db/open.ts`), then a write probe `BEGIN IMMEDIATE; ROLLBACK` (catches `SQLITE_READONLY`; a full disk only shows
  on a real write — accept). Output `db=ok version=<n>/<n>` or `db=<CODE>` (`SQLITE_*` or the OB-44 codes). `SQLITE_BUSY` →
  `db=busy`; `ready=yes db=busy` would hide a stuck lock, so recommend `ready=no db=busy` (plan's choice, see Open Questions).
- `smtp` (only with `?smtp=1`): `createTransport(cfg.config.transport, { socketTimeout })` + `verify()` + `close`; output
  `smtp=ok` / `smtp=failed code=<code> response=<responseCode>` / `smtp=skipped`. Never `MAIL_TO` (`readTransportConfig`, as
  `readPortalConfig` uses; `portal.env` has seven names, `deploy/README.md` § 16 step 5).
- Format: `text/plain`, one `key=value` per line, first line `ready=yes|no`; HTTP 200 for yes, 503 for no. Values from a closed
  set; problems are names matching `^[A-Z_]+$`.

**Cost of SMTP verify.** One TCP+TLS+AUTH per call (seconds; `run-check-mail.ts` uses `socketTimeout: 30_000`). Readers:
Friday `portal_line` (once a week) — cheap. Not `ad-ops status` (called by every `prod-verify`): a transient SMTP outage
there would fail the release verify and could trigger `PROD_ROLLBACK_CMD`. Cache the last SMTP result in module state for
10 min so a burst of probes costs one AUTH.

**Liveness vs readiness.** `health_js` (`mode_portal` and the identical copy in `scripts/image-smoke.sh`, compared by
`deploy/systemd/ai-digest-run.test.ts`) keeps `/api/health`. If it read readiness, a config fault would kill the server every
~90 s into `StartLimitBurst=5` (`ai-digest-portal.service`). Readiness is reported only.

**Readers.**
- `deploy/systemd/ai-digest-run.sh` `portal_line`: after the existing loop, `run docker exec ai-digest-portal node -e '<fetch
  /api/health/ready?smtp=1, print body, AbortSignal.timeout(45000)>'`, parse `ready=`, print
  `run: mode=check portal=enabled active= health= image= ready=<yes|no|unknown> problems=<…>`, and fail the line on `ready≠yes`.
  The `mode_check` comment budget (510 s under `TimeoutStartSec=10min`) grows by ≤ 45 s → 555 s; keep that sum updated. Still
  silent while `portal=not-enabled` (`portal_line` returns 0 before).
- `deploy/ops/ad-ops-root` `portal_state`: same `docker exec` without `smtp`, timeout ~10 s, prints `portal_ready=yes|no|unknown`
  and `portal_problems=<NAMES or db code>`; values filtered to `[A-Za-z0-9_,=.-]`.
- `scripts/prod-verify.sh`: when `portal=enabled`, also require `portal_ready=yes`; a missing key = notice (old `ad-ops-root`
  before the maintainer reinstall), the same tolerance the script already has for a missing `portal=` line.

### (b) OB-45 — portal SMTP copy

- `src/core/run-check-mail.ts` `runCheckMail` uses `readMailConfig` (six names incl. `MAIL_TO`); `portal.env` has no `MAIL_TO`, so
  `check-mail --env-file portal.env` exits 2 (change.md correction, confirmed by reading `readMailConfig`/`readTransportConfig`
  in `src/core/mail/smtp.ts`).
- Options: (1) readiness `?smtp=1` from `portal_line` (recommended); (2) a `check-mail --transport-only` flag run by the
  wrapper with `--env-file portal.env` (checks the file, not what the running container loaded; needs a TS flag + wrapper
  step); (3) in `mode_daily` (daily latency, but a failure adds an alert reason and withholds `last-daily-ok`, coupling engine
  liveness to the portal — `mode_daily` / `daily_alerts`).
- Option 1 checks the container's actual env and network path with no new CLI surface. Weekly latency is acceptable: the
  owner is the only user and sees the login failure directly; the check closes the "nobody else sees it" gap.

### (c) Login-path error lines and startup validation

Current `catch` sites (`src/core/portal/login.ts`):
- `open`: logs `portal: db=unavailable | <name> <code>` (keeps; gains OB-44 codes automatically). Per request when the db is
  broken → needs the dedup.
- `requestLoginLink`: `login_link db error | <name>` (no code, OB-53); `send failed | <redacted name: message cut 200>` (OB-53:
  add `code=`, `responseCode=`, `command=` fields from the nodemailer error, before the free text).
- `confirmLoginLink`: `catch {` → `busy` (OB-41): bind, log `login_confirm db error | <name> <code>`, `busy` only when `isBusy`,
  else `unavailable`→ map to an existing `ConfirmResult` reason (`busy` is the only non-invalid one today; changing UI copy is
  out of scope — keep reason `busy` for the UI but log the true code).
- `hasSession`: `catch {` → `false` and early `return false` on bad `readSessionConfig` (OB-42): log `session_check db error |
  <name> <code>` deduped.
- `endSession`: empty `catch` (OB-51): log `logout db error | <name> <code>`.
- `src/proxy.ts` `proxy`: with a bad `PORTAL_PUBLIC_URL` it sets `token = ""` itself and never calls `hasSession`; the
  `session config invalid: <NAMES>` line belongs here (deduped) or in a shared helper both call.

Dedup: `proxy` and `hasSession` run on every request (proxy runs in the Node runtime by default, docs `proxy.md` § Runtime), so
a module-level `Map<key, lastMs>` with 60 s window works per process. Same logger used by `requestLoginLink` (`not_configured`
→ `config missing or invalid: <NAMES>`). Test with injected `now`/`logError` (`LoginDeps` already has `log`, `logError`, `now`).

`src/instrumentation.ts` `register` (docs `03-file-conventions/instrumentation.md`: "called once when a new Next.js server
instance is initiated"; code `next/dist/server/next-server.js` `prepareImpl` → `ensureInstrumentationRegistered`, skipped when
`NEXT_PHASE === "phase-production-build"`). Experiment on the standalone `server.js`:
- ok: `✓ Ready`, then the register line; runs eagerly at start, not on the first request;
- throw: `Failed to prepare server Error: An error occurred while loading instrumentation hook: …`, **process stays up**,
  requests answer 500, register is retried per request;
- `process.exit(1)`: exits 1 after ~200 ms (port briefly open before).
Recommendation: never throw, never exit; log `portal: start` and the config line once (`readPortalConfig`/`readSessionConfig`
problems), guarded `if (process.env.NEXT_RUNTIME === "nodejs") await import("./core/portal/…")`. An exit would turn a
deterministic config fault into `Restart=on-failure` + 5 `OnFailure=` mails/h then `failed` — the opposite of the change's
constraint that readiness is reported, not acted on. OB-23's `onRequestError` stays out unless trivially co-located (change.md).

### (d) OB-44 — migration error codes

- `src/core/db/open.ts` `migrate` throws plain `Error` for "bad migration file name", "migration gap", "database version … is
  newer than the code"; a missing dir surfaces as `readdirSync` `ENOENT` (also from `migrationCount`).
- Engine consumers: `run-build-digest.ts`, `run-check-sent.ts`, `run-send.ts`, `run-summarise.ts`, `run-transcripts.ts` catch
  the `deps.openDatabase(...)` failure and print `describeError(err)` then `return 2`; `run-fetch.ts` calls `deps.openDatabase`
  without a local catch (top-level `fatalLine`). Exit codes depend on the catch, not on the error, so they do not change.
- `src/core/fatal.ts` `describeError` puts `top.code` first in the tags: a coded error prints `Error: database version 9 is newer
  than the code (1 migrations) | DB_TOO_NEW`. No wrapper/ops script greps these texts (searched `deploy/`, `scripts/` for
  `newer`, `describeError`, `SqliteError`: no hit beyond comments).
- Tests on the text: only `src/core/db/db.test.ts` "throws on a database newer than the code" (`toThrow(/newer/)`). `backup.ts`
  `SnapshotVerifyError` has its own "newer than the code" message and is not affected.
- Recommendation: a tiny helper `migrationError(code, message, cause?)` setting `code`; keep `name` `Error`; wrap `ENOENT` of the
  migrations dir as `MIGRATIONS_MISSING` with `cause` (describeError then prints `… | MIGRATIONS_MISSING ENOENT`). Portal
  `login.ts` `open` already prints `name code`, so it gets `db=unavailable | Error DB_TOO_NEW` with no further change.
- Follow-up owner-login-link #2 (newer-db tolerance policy) stays out: codes make the case visible, not tolerated.

### (e) Kill/stop cause in the log and mail (OB-40, OB-25, OB-49)

- **health-kill line (proven).** In `ad-plr-*` containers from `ai-digest:local` with the production flags (`--read-only`,
  `--cap-drop ALL`, `no-new-privileges`, `--init`): `/proc/1/exe` → `docker-init`, `/proc/1/fd/2` a pipe owned by `node`
  (Dockerfile `USER node`), health cmd and `docker exec` run as uid 1000; `echo … > /proc/1/fd/2` and
  `node -e 'fs.writeFileSync("/proc/1/fd/2", …)'` both appeared in `docker logs`, once per probe. The unit passes no
  `--log-driver`; `exec docker run` is attached, so the stream reaches the unit's journal (`SyslogIdentifier=ai-digest-portal`).
  Assumed (not proven): the server's daemon log driver relays the same way (an attached client receives the stream for
  `json-file` and `journald`).
  Edit both `health_js` copies (`mode_portal`, `scripts/image-smoke.sh`, kept equal by the wrapper test); the smoke's SIGSTOP
  kill test can assert the line in `docker logs`. Arming/timeout (OB-46) stay deferred: adding a write before the kill does
  not touch the arming logic.
- **Exit state survives only without `--rm` (proven).** `--rm` + exit → `docker inspect` "no such object"; without `--rm`, after
  SIGKILL of PID 1's only child: `oom=false exit=137 status=exited health=unhealthy`, `Health.Log` readable. `Health.Status`
  reads `unhealthy` on any exited container, so use `State.Health.FailingStreak` / last `Health.Log` exit code to tell a
  health kill from an external `docker kill`.
  Recommended: drop `--rm` in `mode_portal` (its pre-run `run docker rm -f ai-digest-portal` already clears leftovers); replace
  `ExecStopPost=-/usr/bin/docker rm -f ai-digest-portal` with `ExecStopPost=-/usr/local/sbin/ai-digest-run portal-stopped`, a
  new wrapper mode that prints one `portal: stopped exit=<n> oom=<bool> health_streak=<n> result=$SERVICE_RESULT` line (fixed
  fields) and then `docker rm -f`. ExecStopPost runs after a failed/killed main process and gets `SERVICE_RESULT`,
  `EXIT_CODE`, `EXIT_STATUS` (systemd.exec, v232+; docs, not measured); its output shares the invocation id, and `OnFailure=`
  is queued after stop-post, so the line lands in the mailed `_SYSTEMD_INVOCATION_ID` journal. Pinned by
  `deploy/systemd/units.test.ts` (the `ExecStopPost` string) — update. Rejected: `docker events` watcher (second long-lived
  process), `docker wait` instead of `exec` (loses SIGTERM proxying and the 143/`RestartForceExitStatus` behaviour).
  The `portal-stopped` mode must stay fast (`TimeoutStopSec=20` covers stop-post too) and never fail the unit (`-` prefix).
- **OB-49.** `OnFailure=` fires on every failed run, also before each auto-restart: proven on systemd 255 in
  `context/archive/2026-11-13-portal-backup-watch/research.md` (exit-125 loop → `failed Result=exit-code NRestarts=3`, 4 marks).
  The end state of an auto-restart loop is `Result=exit-code`; `start-limit-hit` appears when a later start is refused
  (reasoning, not proven). Merging of a new start job into a still-activating `ai-digest-alert@….service` oneshot is **not
  proven**; systemd's job merging suggests the second failure's start is merged (no second mail). Recommendation: put the state
  into the first mail instead — `mode_alert` prepends `run: mode=alert unit=<u> result=<MONITOR_SERVICE_RESULT>
  exit_code=<MONITOR_EXIT_CODE> nrestarts=<systemctl show -p NRestarts --value>` (validated words) to the stdin of
  `alert_container`; `run: ` lines survive `notify-failure`'s head/tail trim (`src/core/run-notify-failure.ts`), so no TS change.
  `MONITOR_SERVICE_RESULT`/`MONITOR_EXIT_CODE` are v251+ (docs); the wrapper already handles a missing `MONITOR_INVOCATION_ID`.
  Follow-up portal-backup-watch #1 (check-alarm intro, OB-33) stays out: no edit of `notify-failure`.

### (f) `ad-ops runs` / `ad-ops status`

- `deploy/ops/ad-ops-root` `cmd_runs` reads `-t ai-digest-run` (`^run: mode=(daily|friday|check|backup|alert) `, last 30) and
  `-t ad-backup` (`^pull: …`, last 10). Its comment promises only fixed-word lines, never raw error text. Add
  `journalctl -t ai-digest-portal --since -14d` filtered by a strict regex over the fixed lines
  (`^portal: (start|stopped|health-kill|config|login_link result=|login_confirm result=|db=unavailable|session_check|logout)`),
  cut at ` |` (drops free text after the separator, e.g. the SMTP message), `tr -cd '[:print:]\n' | cut -c1-300`,
  `tail -n 20`. This closes follow-up portal-backup-watch #4 (OB-20: a `portal: start` line from `register`/`mode_portal` is the
  identity line; `mode_portal` could echo `portal: start tag=<sha>` before `exec`, which also covers the OB-55 `tag=` part).
- `portal_state` gains `portal_ready=`/`portal_problems=` (see (a)). Follow-up db-offsite-backup #4 (backup keys in
  `ad-ops status`): fires since `cmd_status` is edited; cheap read-only keys from the stamps `mode_check` reads — plan decides
  (a few lines).
- `deploy/ops/ad-ops` (the forced-command front) needs no change: the command names do not change.
- Maintainer (human rows): after the verified deploy, re-run `install-ops.sh` per § 15/§ 16 step 6 so `ad-ops-root`,
  `ai-digest-run` and `ai-digest-portal.service` (new `ExecStopPost`) are installed; until then `prod-verify` sees no
  `portal_ready=` key (notice only). The run never installs or enables anything.

## Code References

- `src/app/api/health/route.ts` `GET` — static liveness `ok`; unchanged.
- `src/proxy.ts` `OPEN_PATHS`, `proxy`, `config.matcher` — exact-match open paths; add the readiness path.
- `src/core/portal/login.ts` `open`, `requestLoginLink`, `confirmLoginLink`, `hasSession`, `endSession`, `isBusy` — catch sites.
- `src/core/portal/config.ts` `readPortalConfig`, `readSessionConfig` — `problems` names.
- `src/core/db/open.ts` `migrate`, `migrationCount`, `openDatabase`; `src/core/db/portal-auth.ts` `openPortalDb`, `portalMigrationsDir`.
- `src/core/fatal.ts` `describeError` — code placement in engine lines.
- `src/core/mail/smtp.ts` `readTransportConfig`, `readMailConfig`, `createTransport`, `redactor`; `src/core/run-check-mail.ts` `runCheckMail`.
- `deploy/systemd/ai-digest-run.sh` `mode_portal` (`health_js`, `PORTAL_FLAGS`, `docker run --rm`), `portal_line`, `mode_check`, `mode_daily`, `mode_alert`, `alert_container`.
- `deploy/systemd/ai-digest-portal.service` (`ExecStopPost`, `StartLimitBurst`, `SyslogIdentifier`); `ai-digest-alert@.service`; `ai-digest-check.timer` (Fri 09:15).
- `deploy/ops/ad-ops-root` `portal_state`, `cmd_status`, `cmd_runs`; `scripts/prod-verify.sh` portal rule.
- `scripts/image-smoke.sh` `health_js` copy and portal checks; `deploy/caddy/sites/ai-digest-portal.caddy` `@health`.
- Tests: `deploy/systemd/ai-digest-run.test.ts` (dry-run with stubs; `lookupfx-` `afterAll` cleanup), `units.test.ts`, `deploy/ops/ad-ops.test.ts`, `scripts/prod-verify.test.ts`, `src/core/portal/login.test.ts`, `src/core/db/db.test.ts`.

## Architecture Insights

- Liveness (static, kill-armed) and readiness (dynamic, reported) must stay separate: anything wired to `health_js` becomes a
  restart trigger bounded by `StartLimitBurst=5`.
- All portal lines are `portal: <event> key=value … [| <name> <code>]`; `ad-ops` reads only the part before ` |`.
- Unit-file and `ad-ops-root` changes are code here but live only after the maintainer's reinstall; every new reader must
  tolerate the old server side (missing key → notice).

## Historical Context (from prior changes)

- `context/archive/2026-11-13-portal-backup-watch/research.md` — `OnFailure=` per failed run before each auto-restart on
  systemd 255 (supported, reused here).
- `context/archive/2026-11-13-owner-login-link/follow-ups/review-fixes.md` #7 (proxy matcher, fires), #6 (one handle per
  process, S-02, out), #2 (newer-db policy, out).
- `context/archive/2026-11-13-portal-proc-lookup/follow-ups/review-fixes.md` #1 — `afterAll` in `ai-digest-run.test.ts` removes
  every `lookupfx-*` dir in `tmpdir()`, including those of concurrent Vitest runs; fix with one `mkdtempSync` parent per suite.

## Related Research

- `context/archive/2026-11-13-portal-backup-watch/research.md`; audit report (PR #65 branch) `context/audits/observability/2026-11-13_1603-portal-supervision-owner-login-link.md`.

## Phase shape (for `/10x-plan`)

1. **P1 — login-path lines and migration codes** (`Driver: tdd`; no route/UI): deduped portal logger, every `login.ts` catch,
   `proxy` config line helper, `open.ts` codes, readiness core function in `src/core/portal/` (pure, injected deps:
   config/db/transport → lines). `Full e2e in phase gate: no`.
2. **P2 — readiness route, proxy, startup line** (`Driver: tdd`; **route**): `src/app/api/health/ready/route.ts` (`connection()`),
   `OPEN_PATHS`, `src/instrumentation.ts`, owner-login-link #7 e2e case; build check that the route is not prerendered; portal
   smoke extended in `scripts/portal-local.sh`? (only if cheap). `Full e2e in phase gate: yes`.
3. **P3 — wrapper and units** (`Driver: impl`): `health_js` line (both copies), drop `--rm`, `portal-stopped` mode + unit
   `ExecStopPost`, `mode_portal` start line, `portal_line` readiness with SMTP + `mode_check` budget, `mode_alert` state line,
   `image-smoke.sh` assertions, `lookupfx` cleanup. `Full e2e: no`.
4. **P4 — ad-ops, prod-verify, runbook** (`Driver: impl`): `cmd_runs` portal lines, `portal_state` keys (+ optional backup keys),
   `prod-verify.sh` rule, `deploy/README.md` § 16 (supervision paragraph, readiness, reinstall `[human]` rows), AGENTS.md lines.
   `Full e2e: no`.

## Open Questions

- `db=busy` in readiness: `ready=no` (recommended, a stuck lock is a dead login) or a warning word — plan decides.
- `OnFailure=` merge into a running alert instance on systemd 255: unproven; the `mode_alert` state line makes the first mail
  carry the state either way. A container test with `systemd` as PID 1 could prove it (out of scope here).
- Server docker log driver and Docker version (runbook § 16 row 4.10, maintainer): the health-kill line path assumes an attached
  client relays the stream.
- Turbopack prerender behaviour for `connection()` was proven with webpack only; the plan's P2 gate must check the real build.
