---
date: 2026-11-25T17:45:44Z
researcher: Claude (autonomous run 2026-11-24-audit-fixes-3, research step)
git_commit: 89601c0146cdcd04c72530f65395c5f9c1eb9899
branch: feat/portal-error-counting
repository: ai-digest
topic: "portal-error-counting: caught portal errors, restarts, suppressed/dropped totals, process handlers, scanner noise, usage write faults and readiness store lines"
tags: [research, portal, observability, ai-digest-run.sh, readiness, usage, instrumentation, next-server-actions, systemd]
status: complete
last_updated: 2026-11-25
last_updated_by: Claude (autonomous run, research step)
---

# Research: portal-error-counting

**Date**: 2026-11-25T17:45:44Z
**Researcher**: Claude (autonomous run 2026-11-24-audit-fixes-3)
**Git Commit**: `89601c0` (branch cut from `main` at `02bd102`)
**Branch**: `feat/portal-error-counting`
**Repository**: ai-digest

Anchors are file + symbol (run contract: no line numbers). "Observed" = read in the code or in a recorded measurement;
"inference" = reasoned from the code, not run. No runtime probe, build or test was run in this step.

## Research Question

From `change.md` (findings table, § Autonomous decisions, handoff § 5): for the 8 open and 3 partly fixed items
(OB-257, OB-258 counting half, OB-259, OB-260, OB-261, OB-262 (11-24); OB-178, OB-177, OB-187 (11-18); `portal-error-alarms`
F4/F5; OB-113 (2026-11-16) deploy half), settle:

1. **OB-262 runtime unknown** — does a scanner's malformed Server Action reach `src/instrumentation.ts` `onRequestError`?
2. **OB-259 runtime unknown** — does systemd fire `OnFailure=` on each portal restart, and what does the journal show per restart?
3. How `portalLog` / the client-error limiter can surface `suppressed=` / `dropped=` without a timer leak (OB-261).
4. The readiness parser seams for a `settings_db=` line and a usage write-fault word (OB-177/187).
5. Where a write-fault counter lives so `src/core/chat/guards.ts` closes the pool (OB-178), and whether existing copy covers it.
6. Phase shape (5–6 coarse phases) and whether OB-177/178/187 must split out.

## Summary

- **OB-262: an unknown or fabricated `Next-Action` id never reaches `onRequestError`** (Next 16.4.6,
  `next/dist/server/app-render/action-handler.js` `handleAction` → `getActionModIdOrError` throws → caught →
  `handleUnrecognizedAction`: `console.warn`, header `x-nextjs-action-not-found: 1`, status 400 (wrong id length) or 409,
  no throw, no instrumentation call). This holds logged-out on the open `/login` and `/login/verify`, and signed-in. A
  logged-out POST to any gated page never reaches Next at all: `src/proxy.ts` answers a 307 to `/login?next=…` (401 for
  `/api/*`). **What does reach the hook:** a *valid* action id (the login actions' ids are in the public client bundle)
  with a garbage body (`decodeReply` throws) or a body over the `serverActions` body limit → the fetch-action catch sets 500
  and rejects into the Flight payload → `createReactServerErrorHandler` → `onInstrumentationRequestError` → the repo's
  hook as `route=action path=/login`, `renderSource: 'react-server-components-payload'` (path observed, React's `onError`
  trigger inferred). A multipart POST without the header (MPA) that fails is re-thrown and reported as `route=render`.
  So scanner noise is possible but narrow; the hook's `request` argument carries the headers (cookie included), which the
  repo ignores today — a cookie-presence caller class can be taken there.
- **OB-259: `OnFailure=` fires on every failed portal run, also before each auto-restart, on the server's systemd 255.**
  The audit's claim ("enters `failed` only after the start limit") is **contradicted** by two recorded measurements:
  `context/archive/2026-11-13-portal-backup-watch/research.md` (exit-125 loop on systemd 255: `NRestarts=3`, one
  `OnFailure` mark per failed run) and the production trial of 2026-11-14 in `deploy/README.md` § 16 (hang → `portal:
  health-kill`, `portal: stopped exit=137 … result=exit-code`, restart and exactly one `notify-failure: sent
  unit=ai-digest-portal.service`). Still unproven: whether several failures during one still-running
  `ai-digest-alert@` instance merge into one mail. **Silent restarts are the exit-143 ones**: an external `docker stop` or
  kill restarts by `RestartForceExitStatus=143` with `result=success` and no mail — and a planned stop (deploy
  `try-restart`, `systemctl stop`) prints the *same* `exit=143 … result=success`, so the stop line alone cannot separate
  them. Per restart the journal (tag `ai-digest-portal`, which `portal_errors_line` already reads) gets: optional
  `portal: health-kill pid= failures=`, `portal: stopped exit=<n|running|unknown> oom=<true|false|unknown>
  health_streak=<n|unknown> result=<word>` (`mode_portal_stopped`), then `portal: start tag=<sha> manual=<w>`
  (`mode_portal`) and the in-container `portal: start config=<ok|invalid> build=<w>` (`src/core/portal/startup.ts`
  `logStartup`).
- **OB-261:** both totals can be made complete without a timer: a lazy sweep inside `portalLog` (emit `suppressed=` for
  expired keys with a pending count on the next call) plus a `process.on("exit")` flush installed by the same
  `register()` that OB-260 extends; the wrapper then sums `suppressed=`/`dropped=` values instead of `grep -c` lines.
- **OB-260:** Next already registers process listeners (`router-server.js`: `process.on('uncaughtException', …)` →
  `_log.error('uncaughtException: ', err)`; `process-error-handlers.js` `registerUnhandledRejectionListener` →
  `_log.error('unhandledRejection:', reason)`), so the process does not die, but the lines are free text with no `portal:`
  word and no count. Adding our listeners in `register()` that write `portal: request_error route=process …` through
  `portalLog` is compatible; Next's `unhandled-rejection.external.js` patches `process.on` so a userland rejection
  listener is called through its filter (aborted prerender rejections are dropped first).
- **OB-178:** the counter belongs in process memory under `globalThis[Symbol.for(…)]` (the `src/core/chat/active-turn.ts`
  pattern: route handlers and Server Actions are separate module graphs). `bindUsage` counts consecutive write faults and
  resets on success; `restRefusal`/`threadPoolRefusal` throw `StoreFault("usage", …)` at N, which every caller already
  maps to the `unavailable` refusal with the existing copy — **no new UI sentence**.
- **OB-177/187:** `optionalStoreLines` gains `settings_db=` through the read-only opener (never `readSettingsState`, which
  opens read-write and migrates) and prints `<v>/<migrationCount(dir)>`. All three readiness parsers ignore unknown lines
  today; a new key must not join `prod-verify.sh`'s required `keys=` array (a missing key there skips every chat check).
- **Phases:** 5 coarse phases fit the whole scope; **recommendation: do not split** OB-177/178/187 out (they form two
  self-contained phases with their own tests). Split condition recorded in § Phase shape.

## Detailed Findings

### 1. OB-262 — Server Actions and `onRequestError` (Next 16.4.6, `node_modules/next/package.json`)

- **Proxy first** (observed, `src/proxy.ts`, matcher excludes `_next/static`, `_next/image`, `icon.svg`, `fonts/`):
  logged-out requests pass only for `/login`, `/login/verify`, `/api/health*`, GET|HEAD `/` (landing rewrite) and POST
  `/api/client-error`; other `/api/*` → 401; other pages → 307 `redirectTo` `/login?next=…`. A logged-out `Next-Action`
  POST to a gated page never reaches `handleAction`. Inference: a redirect-following client re-POSTs to `/login` (case A).
- **Request metadata** (observed, `action-handler.js` `getServerActionRequestMetadata`): `isFetchAction` = POST with a
  `next-action` header. A urlencoded body + `Next-Action` returns `{type:'not-found'}` → 404 render, no error object, no hook.
- **Cases** (observed unless marked):

| Case | What Next does | Hook fires? |
|---|---|---|
| A. logged-out, unknown/malformed id, POST `/login` or `/login/verify` | `getActionModIdOrError` throws `getActionNotFoundError` / `getInvalidServerReferenceIdError`; caller → `handleUnrecognizedAction` (`console.warn(err)`, header, status from `getUnrecognizedActionStatusCode`: 400 wrong length via `mightBeServerReferenceId`, else 409) | **no** |
| B. logged-out, any id, gated page | proxy 307 / 401 | **no** |
| C. valid id, garbage body (fetch action) | `decodeReply` throws → outer `catch (err)` → `res.statusCode = 500`, `Promise.reject(err)` into `generateFlight` → `generateDynamicFlightRenderResult` `createReactServerErrorHandler(…, onFlightDataRenderError)` → `onInstrumentationRequestError(err, createRequestErrorContext(ctx,'react-server-components-payload'))` → `base-server.js` `instrumentationOnRequestError` | **yes** (inference for React `onError` on the rejected promise): `routeType:'action'`, `routePath` = page (e.g. `/login`) |
| C'. MPA multipart without header, failing body | `fakeRequest.formData()` throws, re-thrown; `app-page-runtime.js` outer catch → `routeModule.onRequestError(req, err, {routeType:'render', …})` | **yes** (inference), as `route=render`, no `renderSource` |
| D. body over the action body limit (default 1 MB) | `ApiError(413, …)` thrown inside the try → fetch action 500 (code's own TODO) | **yes**, `route=action` (MPA: `route=render`). An oversize body with an unknown id is still case A (id checked first) |
| E. signed-in, unknown id | proxy passes; same as A | **no** |

- **Filtered before the hook** (observed, `create-error-handler.js` `getDigestForWellKnownError`): abort errors,
  `isBailoutToCSRError`, `isNextRouterError` (redirect/notFound), `isDynamicServerError`, prerender-interrupted and
  instant-validation errors. Other errors get a hash digest (`stringHash(message+stack)`, never `NEXT_`), so
  `src/core/portal/request-error.ts` `logRequestError` (its only filter: digest starting `NEXT_`) logs them.
- **Hook context** (observed, `app-render.js` `createErrorContext`): `routerKind`, `routePath`, `routeType`,
  `renderSource`, `revalidateReason`; the repo reads `routeType`/`routePath` only. The second argument `request` (`path`,
  `method`, `headers`) is ignored by `src/instrumentation.ts` `onRequestError` (typed `_request: unknown`).
- **Side observation (privacy, not in scope to fix):** case A's `console.warn` prints Next's own message with the
  (escaped, truncated) action id to the journal. It is not a `portal:` line; `deploy/ops/ad-ops-root` `cmd_runs` keeps
  only `portal:` lines and ` ⨯ <ErrorName>`, so it never reaches `ssh ad-ops runs`.
- **Conclusion for OB-262:** the scanner path that raises `request_error` is narrow (valid public action id + bad/oversize
  body, cases C/C'/D) and anonymous by nature. A caller word from **cookie presence in `request.headers.cookie`** (session
  cookie name from `src/core/portal/config.ts`) separates it: count `caller=owner` `request_error` lines toward the
  owner-accepted threshold 3; anon `request_error` lines become their own count (threshold = `[human]` row). Caveat: an
  owner whose cookie expired hits `/login` as anon — that is the login page's own error and still visible as the anon count.

### 2. OB-259 — systemd restarts and the journal

- **Unit** (observed, `deploy/systemd/ai-digest-portal.service`): `Restart=on-failure`, `RestartSec=5`,
  `SuccessExitStatus=130 143`, `RestartForceExitStatus=143`, `OnFailure=ai-digest-alert@%n.service`,
  `StartLimitIntervalSec=3600`/`StartLimitBurst=5`, `ExecStopPost=-/usr/local/sbin/ai-digest-run portal-stopped`,
  `SyslogIdentifier=ai-digest-portal`. The unit's own comment ("A recurring hang mails at most 5 times an hour") already
  assumes one mail per failed run.
- **`OnFailure=` per failed run — supported by measurement** (historical, scored individually):
  - `context/archive/2026-11-13-portal-backup-watch/research.md` ("`OnFailure=` fires on every failed run, also before each
    auto-restart, on systemd 255 (empirical: 3 auto-restarts …)"): **supported** — the source records a measured loop.
  - `context/archive/2026-11-13-portal-login-readiness/research.md` OB-49 reuses it: **supported**; its note "merge into a
    running alert instance … not proven": **still open**.
  - `deploy/README.md` § 16 trial 2026-11-14 (image `f78356f`): `docker stop` → `exit=143 … result=success`, restart within
    120 s (`NRestarts=1`), no alert; hang → `health-kill pid=7 failures=3`, `stopped exit=137 … health_streak=3
    result=exit-code`, restart, exactly one `notify-failure: sent unit=ai-digest-portal.service`: **supported** (production).
  - Audit 11-24 OB-259 "enters `failed` (and mails) only after the start limit": **contradicted** by the three above.
- **What stays silent** (observed + inference): every exit-143 stop. External (`docker stop`, kill, `PartOf=docker.service`
  restarts) and planned (`systemctl stop`/`restart`, the deploy `try-restart`) both print `portal: stopped exit=143 …
  result=success`. Distinguishing them from the journal alone is not possible with today's words; a planned stop is
  usually followed by a deploy line elsewhere (`deploy-history`), not in this tag.
- **Journal per restart** (observed): `mode_portal_stopped` prints `portal: stopped exit= oom= health_streak= result=`
  (validated words, `SERVICE_RESULT` from systemd); `health_js` writes `portal: health-kill`; `mode_portal` prints `portal:
  start tag=<sha> manual=<mounted|absent>`; the server prints `portal: start config=… build=…`. All under the tag
  `portal_errors_line` reads (`journalctl -t ai-digest-portal --since -24h`).
- **Value of a daily count** (inference): failures already mail per run, so `restarts=` adds (a) a daily summary that
  survives merged/lost alert mails and an SMTP outage (OB-248 out of scope), (b) `oom=true` as a word (OB-113 deploy half),
  (c) unplanned exit-143 restarts only approximately. Proposed words: `restarts=<count of stopped lines with exit ∉
  {0,130,143}>`, `oom=<count of oom=true>`, informational `starts=<count of ^portal: start tag=>` (a day with many starts
  and no deploy is visible). Threshold/class: `[human]` rows (audit suggests 1). The unit comment needs no correction —
  it is right; the audit's text is what was wrong.

### 3. OB-257 / OB-258 counting half — caught-fault words

- **Counter today** (observed, `deploy/systemd/ai-digest-run.sh` `portal_errors_line`, mirrored by
  `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`): five EREs (`requestError`, `clientOwner`, `skew`, `thumb`,
  `capped`), `grep -c` per ERE, thresholds `PORTAL_REQUEST_ERRORS_MAX=3`, `PORTAL_CLIENT_OWNER_MAX=5`,
  `PORTAL_SKEW_MAX=3`, `PORTAL_CAPPED_MAX=1`, one advisory reason `portal-errors`.
- **Fault words in the code today** (observed, every `portalLog(` call site under `src/` outside tests): `chat_turn=error`
  (`src/app/api/items/[id]/chat/route.ts` catch, and `src/core/chat/turn.ts` `logTurn` with `MessageStatus` `error`),
  `share_generate=failed reason=error`, `settings_preview=failed reason=error` (the two route catches), `chat_db=error`,
  `share_db=error`, `settings_db=error`, `usage_db=error`, `engine_db=error`, `db=unavailable`, `login_link db error`,
  `login_confirm db error`, `session_check db error`, `logout db error`, `share_send=failed`, `test_mail=failed`,
  `manual_request kind=- result=io`. Not faults (kept out of the allow-list): `engine_db=busy`, `engine_db=unavailable
  code=DB_TOO_OLD|BUILD_PHASE` (state words), `run_active=stale`, `sources=<word>`, `settings_db=recipients|dangling_active`,
  `share_send=partial|uncertain|cap|refused|busy`, `chat_turn=paused|stopped|interrupted`.
- **Mail copy** (observed, `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE["portal-errors"]`): names the line `run:
  mode=daily portal_errors=` generically, so new fields on that line under the same reason need **no new sentence**.
  `ADVISORY_REASONS` and the wrapper's `only_advisory_reasons` stay unchanged if no new token is added.
- **Caller class** (observed, `src/app/api/client-error/route.ts` `POST`): 415/413/unparseable are logged `anon` before the
  session read; otherwise `hasSession(process.env, cookie.value)`, which on a broken `portal.db` logs `session_check db
  error` and returns false → `anon`. Cookie presence (`readSessionCookie()` non-null, non-empty) can be read before the
  body checks at no store cost. `acceptClientError` logs `client_error=refused … cause=bad_body` before `rollWindow`
  (dedup only, not windowed).

### 4. OB-261 — `suppressed=` and `dropped=`

- **Today** (observed, `src/core/portal/log.ts` `portalLog`): key = whole line, 60 s window, `SEEN_MAX = 256` (oldest
  evicted together with its `suppressed` count — a second loss path); the count prints only when the same key prints
  again after the window. `src/core/portal/client-error.ts` `rollWindow` prints `client_error=dropped caller= dropped=`
  only on the next call after the 10-minute window. The wrapper counts lines, so swallowed repeats are invisible.
- **Timer-free completion** (inference, design for the plan): (a) in `portalLog`, before handling the current line,
  sweep `seen` for keys whose window expired and have a pending `suppressed` count and emit their `… suppressed=<n>`
  line (bounded by `SEEN_MAX`; can be throttled to once per window); also flush on eviction instead of dropping the count;
  (b) a `flushPending()` export from `log.ts` and a client-error `flushDropped()` called from a `process.on("exit")`
  listener installed in `src/instrumentation.ts` `register()` (synchronous `console.error` at exit); (c) wrapper sums the
  `suppressed=<n>` values per counted class and `dropped=<n>` for `caller=owner`. `setInterval(...).unref()` was rejected:
  test-fake time and a module-level timer in two module graphs (see `active-turn.ts` comment) make it leak-prone.
- Follow-up `portal-login-readiness` F3 ("dedup map never evicts") is already met by `SEEN_MAX` → close it in this change.

### 5. OB-260 — process-level handlers

- Observed above (Summary). `src/instrumentation.ts` `register()` guards `NEXT_RUNTIME === "nodejs"` and dynamically
  imports `./core/portal/startup`; the same place can install `uncaughtException`/`unhandledRejection` listeners that call
  `logRequestError`-like code with `route=process` (requires `request-error.ts` `ROUTE_TYPES` to accept `process`) and the
  OB-261 exit flush. Install once (guard on a `globalThis` symbol, as Next does with `next.unhandledRejectionListener`).
  Inference: Next's own listener keeps the process alive, so ours only logs; it must never throw or exit.

### 6. OB-178 — usage write faults and the pool gate

- Observed: `src/core/usage/record.ts` `bindUsage` catches a `recordCall` fault, logs `usage_db=error` once per binding
  (`let logged`), nothing else. `src/core/db/usage.ts` `recordCall` writes on the read-write handle (created when absent);
  `sumTokensSince`/`sumThreadTokens` read and throw on a fault; `withUsageRead` is the separate read-only handle (unchanged
  → follow-up `portal-client-errors` #5 does **not** fire). `src/core/chat/guards.ts` `restRefusal` (`pool_day` after
  `budget`) and `threadPoolRefusal` wrap reads in `fault("usage", …)` → `StoreFault`; callers (`turn.ts`, `share.ts`,
  `settings/preview.ts`) log `faultWord(e, …)` and refuse with `unavailable`.
- Design (inference): a `globalThis[Symbol.for("ai-digest.usage.write-faults")]` counter in `record.ts` (or a sibling
  module), incremented on every write fault (not only the first per binding), reset on a successful write; the guards
  throw `StoreFault("usage", …)` when it reaches N (N = `[human]` row; suggest 3). Readiness can read the same counter for
  a word. Recovery: the next successful write resets it — but with the pool closed no call writes; the plan must choose
  a probe (e.g. a write test in readiness, or a time-boxed close) — open choice, recorded below.
- Copy: `src/app/items/[id]/chat/availability-copy.ts` `stateBlock` `"unavailable"` („Rozmowa niedostępna: nie można
  odczytać zapisanych rozmów.”, DESIGN-GAP 10) is what read faults already show; reuse = no new sentence. Slightly
  inaccurate for a write fault — accept, or a DESIGN-GAP `[human]` row.
- Tests pinning today's fail-open: `src/core/chat/usage-capture.test.ts` ("a usage.db that cannot be written …") must flip.

### 7. OB-177 / OB-187 — readiness store lines and parsers

- Observed, `src/core/portal/readiness.ts`: `checkReadiness` `ready = configOk && db.ok && smtp.ok`; order `ready, config,
  db, smtp, …engineLines, …optionalStoreLines, chatLine, sourcesChannelsLine`. `engineLines` prints
  `version=${version}/${target}` from `probeReadOnly`; `optionalStoreLines` real-file branch prints
  `` `${name}=ok version=${version}/${version}` `` (OB-187; cosmetic: `openReadOnly` already refuses a mismatch). Fix:
  `migrationCount(dir)` (`src/core/db/open.ts`) or `probeReadOnly`'s `target`.
- `settings_db=`: `line("settings_db", settingsDbPath, settingsMigrationsDir, deps.probeSettingsDb)` with the existing
  `dbWord` set; never `readSettingsState` (read-write, migrates).
- Parsers (observed): `ai-digest-run.sh` `portal_ready` (`case` over `ready=`, `config=invalid problems=`, `db=`,
  `engine_db=|runs_db=`, `chat_db=|share_db=`, `chat=`, `smtp=`; others ignored; `mode_check` alarms `chat-db`/`share-db`
  on words other than `ok|absent|unknown|DB_TOO_OLD`); `deploy/ops/ad-ops-root` `portal_ready`/`portal_state` (captures
  `chat_db`/`share_db` only); `scripts/prod-verify.sh` (`keys=(portal_chat … portal_share_db)` all required, else the
  notice path skips every chat check; `chat_class` store branch: `ok|absent|DB_TOO_OLD` quiet, `DB_TOO_NEW` notice,
  listed external words exit 3, any other word exit 1 → rollback). Shared fixtures `deploy/readiness-fixtures.ts`
  (`ChatWords`, `NO_CHAT`, and a fixture pinning "usage_db line … informational: no parser word, no alarm").
- Consequence: a new key (`portal_settings_db`, `portal_usage_db`) must be read **optionally** by `prod-verify.sh` (missing
  = notice) so an un-reinstalled `ad-ops-root` does not disable the chat checks; a new usage word (e.g. `write_fault`) must
  be classified explicitly or it means rollback. Follow-up `portal-login-readiness` "two readiness parsers" **fires**.
- Files moving together: `readiness.ts` (+test), `ai-digest-run.sh` (`portal_ready`, globals, check line, `mode_check`,
  header comment), `ad-ops-root` (`portal_ready`, `portal_state`), `prod-verify.sh` (+test `chat()` helper),
  `readiness-fixtures.ts`, `deploy/ops/ad-ops.test.ts`, `deploy/systemd/ai-digest-run.test.ts`, `deploy/README.md` § 16,
  `AGENTS.md` (key lists). Note: audit 11-18 says "alarm piątkowy"; the store alarms live in the daily `mode_check`.

## Phase shape (proposal for `/10x-plan`)

Five coarse phases; each ends with a green local gate. Driver in brackets.

1. **Log and limiter totals** [tdd] — OB-261 (`portalLog` lazy sweep + eviction flush, `flushPending`), client-error
   `flushDropped`, `bad_body` refusals windowed (F4/F5), cookie-presence caller in `src/app/api/client-error/route.ts`
   (F4/F5, OB-258). Touches a **route** (`/api/client-error`); no rendered UI. Full e2e in gate: yes (the client-error
   route is exercised by E2E specs and `support/reports.ts`).
2. **Process and request caller words** [tdd] — OB-260 (`register()` listeners, `route=process`, exit flush of phase 1),
   OB-262 (`caller=owner|anon` on `request_error` from `request.headers` cookie presence; optional `src=payload` from
   `renderSource`). Touches `src/instrumentation.ts` (all routes); no rendered UI. Full e2e: yes.
3. **Daily counting in the wrapper** [tdd] — OB-257 `portal_faults=` (allow-list above), OB-258 `db error` heads, owner
   `refused=`, OB-259 `restarts=`/`oom=`/`starts=`, sums of `suppressed=`/`dropped=`, anon `request_error` count; EREs in
   `PORTAL_ERROR_EREs` + `src/core/portal/journal-seam.test.ts` rows; `ai-digest-run.test.ts`; runbook §§ 15–16. Same
   advisory reason `portal-errors`, no new mail sentence. No UI/route. Full e2e: no.
4. **Usage write faults close the pool** [tdd] — OB-178 (`globalThis` counter, guards, recovery rule; flips
   `usage-capture.test.ts`). Touches chat/share/preview **routes' behaviour** (refusal `unavailable`, existing copy). Full
   e2e: yes.
5. **Readiness store lines through every parser** [tdd] — OB-177 `settings_db=`, OB-187 `version=<v>/<t>`, the OB-178
   readiness word; `portal_ready` ×2, `prod-verify.sh` optional keys + `chat_class`, fixtures, tests, runbook § 16,
   `AGENTS.md`. Touches `/api/health/ready` (**route**); no rendered UI. Full e2e: no (smoke covers readiness).

Image: phases 1, 2, 4, 5 change `src/core`; if any phase makes `src/core` import a new `src/lib` or `deploy/` module the
`Dockerfile` copies follow in that phase (binding lesson) and follow-up `portal-error-alarms` F9 (`.dockerignore`) fires.
`deploy/` changes in phases 3 and 5 are reinstalled by `DEPLOY_CMD` (`prod-reinstall-local.sh`).

**Split recommendation: keep OB-177/178/187 in this change.** They occupy phases 4–5 with self-contained tests and do
not lengthen phases 1–3; the total is 5 phases, inside the 5–6 target. Reversal: if `/10x-plan` or plan-review sizes
phase 5's three-parser edit (plus fixtures and verify) as more than one phase, or the OB-178 recovery rule needs a
schema/persisted counter, move phases 4–5 (OB-177, OB-178, OB-187) to a follow-up change `usage-settings-readiness`
and ship phases 1–3 here.

## Code References

- `src/instrumentation.ts` `register`, `onRequestError` — no process listeners; `request` ignored.
- `src/core/portal/request-error.ts` `logRequestError`, `ROUTE_TYPES`, `ROUTE_PATH` — only `NEXT_` digest filter.
- `src/core/portal/log.ts` `portalLog`, `seen`, `suppressed`, `SEEN_MAX`, `describeDbError`.
- `src/core/portal/client-error.ts` `rollWindow`, `refuseClientError`, `acceptClientError`, `CAPS`, `WINDOW_MS`.
- `src/app/api/client-error/route.ts` `POST` — `anon` before session read; `hasSession`.
- `src/core/portal/login.ts` `hasSession` — `session_check db error`, returns false.
- `src/core/portal/startup.ts` `logStartup` — `portal: start config= build=`.
- `deploy/systemd/ai-digest-run.sh` `portal_errors_line`, `mode_portal`, `mode_portal_stopped`, `portal_ready`,
  `mode_check`, `only_advisory_reasons`, `PORTAL_*_MAX`.
- `deploy/systemd/ai-digest-portal.service` — restart/OnFailure/StartLimit settings.
- `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`; `src/core/portal/journal-seam.test.ts`.
- `src/core/run-notify-failure.ts` `ADVISORY_REASONS`, `ADVISORY_SENTENCE`.
- `src/core/usage/record.ts` `bindUsage`; `src/core/db/usage.ts` `recordCall`, `sumTokensSince`, `sumThreadTokens`,
  `withUsageRead`; `src/core/chat/guards.ts` `restRefusal`, `threadPoolRefusal`, `fault`, `faultWord`, `StoreFault`;
  `src/core/chat/active-turn.ts` (globalThis pattern).
- `src/core/portal/readiness.ts` `checkReadiness`, `engineLines`, `optionalStoreLines`, `chatLine`; `src/core/db/open.ts`
  `migrationCount`; `src/core/db/settings.ts` `settingsDbPath`, `settingsMigrationsDir`.
- `deploy/ops/ad-ops-root` `portal_ready`, `portal_state`, `cmd_runs`; `scripts/prod-verify.sh` `keys`, `chat_class`;
  `deploy/readiness-fixtures.ts` `ChatWords`, `NO_CHAT`.
- Next 16.4.6: `dist/server/app-render/action-handler.js` `handleAction`, `getActionModIdOrError`,
  `handleUnrecognizedAction`, `getUnrecognizedActionStatusCode`; `dist/server/app-render/app-render.js`
  `generateDynamicFlightRenderResult`, `createErrorContext`; `create-error-handler.js` `getDigestForWellKnownError`;
  `dist/server/lib/router-server.js` (`process.on('uncaughtException', logError)`);
  `dist/server/node-environment-extensions/process-error-handlers.js` `registerUnhandledRejectionListener`;
  `unhandled-rejection.external.js` `filteringUnhandledRejectionHandler`.

## Architecture Insights

- Every portal fault is already a fixed-word `portal:` line under one journal tag; the gap is counting, not logging.
  Extending the one daily line under the one advisory reason keeps the mail copy and `ADVISORY_REASONS` unchanged.
- Process-wide state shared by route handlers and Server Actions must live on `globalThis` with `Symbol.for` keys
  (`active-turn.ts`; Next does the same for its rejection listener).
- Readiness has three hand-kept parsers plus a verify classifier; unknown lines are ignored everywhere, unknown words in
  a *read* key mean rollback in `prod-verify.sh` — new keys must be optional there.

## Historical Context (from prior changes)

- `context/archive/2026-11-13-portal-backup-watch/research.md` — measured `OnFailure=` per failed run on systemd 255
  (supported; reused for OB-259).
- `context/archive/2026-11-13-portal-login-readiness/research.md` — OB-49, `ExecStopPost` stop line, `health-kill`
  design; merge of alerts into a running instance unproven (still open).
- `deploy/README.md` § 16 — production trial 2026-11-14 (supported).
- `context/archive/2026-11-24-daily-guardian/follow-ups/review-fixes.md` — carried OB-258 counting half, F4/F5, OOM read.
- `context/archive/2026-11-23-portal-error-alarms/` — owner policy: advisory `portal-errors`, thresholds 3/5/3/1, anon
  never counted (unchanged here).

## Related Research

- `context/archive/2026-11-13-portal-login-readiness/research.md`, `context/archive/2026-11-13-portal-backup-watch/research.md`.

## Open Questions

`[human]` rows for the plan (none decided by research): thresholds and class for `portal_faults=`, `restarts=`/`oom=`
(audit: 1), anon `request_error` count, owner `refused=`; whether `suppressed=`/`dropped=` add into existing counts
(thresholds unchanged) or stand alone; N for the usage write-fault close and its recovery rule (probe vs time-box);
whether the `unavailable` copy is acceptable for a write fault (else DESIGN-GAP). Unproven fact carried: merge of
several `OnFailure=` triggers into one running `ai-digest-alert@` instance (no production experiment).
