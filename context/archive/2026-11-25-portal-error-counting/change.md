---
change_id: portal-error-counting
title: Złapane błędy portalu docierają do alarmu — liczniki awarii, restartów i stłumień; pula czatu przy awarii zapisu
status: archived
created: 2026-11-25
updated: 2026-11-25
archived_at: 2026-11-25T19:13:29Z
---

## Notes

NON-ROADMAP change `fix:portal-error-counting` (run `2026-11-24-audit-fixes-3`, second of two changes, after
`fix:daily-guardian` #120 and the interjected `prod-reinstall-path` #121), branch `feat/portal-error-counting`, cut from
`main` at `02bd102`. No roadmap item, so no roadmap lookup and no roadmap status edit.

### Source

- Audit `context/audits/observability/2026-11-24_0510-scheduled-alarms-portal-errors-landing-deploy-checks.md` (cited
  „(11-24)”): **theme B** = its § 6 item 2 plus OB-260 and OB-262 — OB-257, OB-259, OB-260, OB-261, OB-262.
- Audit `context/audits/observability/2026-11-18_1759-settings-usage-manual-run-landing.md` (cited „(11-18)”): OB-178,
  OB-177, OB-187. Ids repeat across reports, so every id carries its report date.
- Carried from `fix:daily-guardian` (`context/archive/2026-11-24-daily-guardian/follow-ups/review-fixes.md`, section
  „Carried to `fix:portal-error-counting`”): OB-258 (11-24) counting half (`db error` lines, caller class);
  `portal-error-alarms` impl-review F4/F5 (`client_error=refused` never counted, `caller=unknown`); OB-113 (2026-11-16)
  deploy half (OOM read).
- Owner decision 2026-11-24 „A + B” (theme A = `daily-guardian`, shipped; theme B here).

Binding run rules carried here: privacy (log lines carry fixed words, counts and ` | Name CODE` only — never an address,
message, query string or user text); owner-accepted policy 2026-11-24 — `portal-errors` stays a daily **advisory** reason,
thresholds **3 / 5 / 3 / 1** for the existing counters (`portal_errors=`, `client_owner=`, `skew=`, `capped=`), **anon
`client_error` never counted**; `settings-store`, `pull-stamp`, `settings-lost`, `systemctl-unknown`, `backup-stamp` stay
advisory; bounds 72 h / 1800 s / 30 h unchanged; **every new counter or reason is a proposal: its threshold and class
become a `[human]` row**; every new alert-mail sentence is a DESIGN-GAP proposal (`[human]` row); phase gates never build
the image, so a phase that changes what `src/core` imports updates the `Dockerfile` copies in the same phase, and
impl-review builds the image and runs `scripts/image-smoke.sh`. `context/foundation/lessons.md` does not exist (nothing to
apply).

### Findings checked against the repo now (`feat/portal-error-counting` at `02bd102`, 2026-11-25)

Since the 11-24 audit (`d80fa8f`) `daily-guardian` (#120) and `prod-reinstall-path` (#121) landed: the check runs daily
(so `portal_ready` and readiness `db=` are read every morning), timer lines are `run: mode=<m> timer=`, `portal_errors_line`
gained only the `unknown` streak stamp and the shared empty-systemctl helper. No counter, `portalLog`, `client-error`,
`request-error`, `instrumentation`, `readiness` or `usage` code changed. Every claim below was re-read by symbol.

| Finding | Audit-time claim | Repo now | Correction |
|---|---|---|---|
| OB-257 (11-24, HIGH) | `portal_errors_line` counts only `request_error`/`client_error`; caught faults (`chat_turn=error`, `*_db=error`, `db=unavailable`, `share_send=failed`, `test_mail=failed`, `manual_request result=io`) never reach a count | **holds.** `deploy/systemd/ai-digest-run.sh` `portal_errors_line` greps five EREs, all `request_error`/`client_error` (mirrored in `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`); `src/app/api/items/[id]/chat/route.ts` `.catch` still logs `chat_turn=error reason=error` and emits an SSE `error` frame (no `request_error`, no `client_error`). Caught-fault sites: `chat/route.ts`, `chat-props.ts`, `share-props.ts`, `share/actions.ts`, `settings/actions.ts`, `settings-props.ts`, `core/chat/{guards,share,turn}.ts`, `core/settings/preview.ts`, `core/share/operations.ts`, `core/manual/status.ts`, `core/usage/record.ts`, `core/portal/login.ts`, `core/status/{items,sources}.ts` | **still open** — new `portal_faults=` class (allow-listed fault words), new seam rows |
| OB-258 (11-24, HIGH) counting half | `session_check`/`login_link`/`login_confirm`/`logout db error` counted nowhere; a broken `portal.db` turns the owner into `caller=anon` | **readiness half fixed** by `daily-guardian` (daily `portal_ready`, `db=` → `portal` reason). **Counting half holds:** `portal_errors_line` has no `db error` ERE; `src/app/api/client-error/route.ts` `POST` sets `caller` from `hasSession` (`src/core/portal/login.ts`, `catch` → `session_check db error`, `false`) | **partly fixed** — count the `db error` heads (inside `portal_faults=`) and a cookie-presence caller class |
| OB-259 (11-24) | restarts, OOM and `health-kill` are in the journal but not in any count; `Restart=on-failure` reaches `OnFailure=` only after the start limit | **holds.** `mode_portal_stopped` prints `portal: stopped exit= oom= health_streak= result=` under `SyslogIdentifier=ai-digest-portal` (so inside the journal `portal_errors_line` already reads); `health_js` writes `portal: health-kill`; neither is grepped. `ai-digest-portal.service`: `Restart=on-failure`, `StartLimitBurst=5`/`StartLimitIntervalSec=3600`, `OnFailure=`, `RestartForceExitStatus=143` | **still open** — `restarts=`/`oom=` counts (exit not 0/143); systemd `OnFailure` timing is an unverified server fact (audit § 7) for research |
| OB-260 (11-24) | no process-level `unhandledRejection`/`uncaughtException` handlers | **holds.** `src/instrumentation.ts` `register()` only calls `logStartup`; `onRequestError` only per request | **still open** |
| OB-261 (11-24) | dedup prints `suppressed=` only on a repeat after the window; `dropped=` only at the next window roll; wrapper sums neither | **holds.** `src/core/portal/log.ts` `portalLog` (key = whole line, `suppressed` map flushed only when the same key prints again); `src/core/portal/client-error.ts` `rollWindow` (`client_error=dropped` only on the next call after the window); `portal_errors_line` uses `grep -c` | **still open** |
| OB-262 (11-24) | `request_error` has no caller class; scanner noise on public routes could raise `portal-errors` every morning | **holds.** `src/core/portal/request-error.ts` `logRequestError` prints `route= path= digest= tag=`, no caller; `PORTAL_ERROR_EREs.requestError` counts every line. Unverified (audit § 7): whether a malformed Server Action from a scanner reaches `onRequestError` | **still open** — research needs the probe before choosing owner-only vs a separate threshold |
| OB-178 (11-18, HIGH) | a write-only `usage.db` fault (ROFS/EACCES/SQLITE_FULL) is swallowed per call while reads work, so the pool never closes; readiness says `usage_db=ok` | **holds.** `src/core/usage/record.ts` `bindUsage` catches the `recordCall` fault, logs `usage_db=error` once per binding, nothing else; `src/core/chat/guards.ts` pool gate reads `sumTokensSince`/`sumThreadTokens` (fails closed only on a READ fault, `StoreFault`); `src/core/portal/readiness.ts` `optionalStoreLines` opens read-only | **still open** — a consecutive write-fault counter that closes the pool, and/or a readiness problem word |
| OB-177 (11-18, HIGH) | readiness has no `settings_db=` line; `usage_db=` informational only; verify and the check stay green on a broken optional store | **holds.** `readiness.ts` `optionalStoreLines` lists `chat_db`, `share_db`, `usage_db` only; none feeds `ready=`. Since `daily-guardian` the readiness body is read every morning, but its optional lines are not classified by `portal_ready` (`ai-digest-run.sh`, `ad-ops-root`) or `scripts/prod-verify.sh` `chat_class` | **still open** (the daily read route now exists; the line and its classification do not) |
| OB-187 (11-18, LOW) | `usage_db=ok version=<v>/<v>` repeats the file version | **holds.** `optionalStoreLines` real-file branch returns `` `${name}=ok version=${version}/${version}` `` (all three stores; the injected-probe branch already prints `<v>/<target>`) | **still open** — `<v>/<track length>` like `engineLines` |
| `portal-error-alarms` F4/F5 (2026-11-24 impl-review) | `client_error=refused` never counted; 413/415 logged `caller=anon`; `bad_body` refusals not windowed | **partly fixed:** `refuseClientError` (413/415) now charges the caller's window. **Holds:** 413/415/unparseable are `caller=anon` (before the session read), `acceptClientError` logs `client_error=refused … cause=bad_body` before `rollWindow` (dedup-bounded only), and no ERE counts `client_error=refused` | **partly fixed** — counted owner `refused`, cookie-presence `caller=`, `bad_body` windowed |
| OB-113 (2026-11-16) deploy half — OOM read | only the adapter's `cause` word; no cgroup/OOM read | **partly fixed** earlier: `mode_portal_stopped` reads `.State.OOMKilled` → `oom=true|false|unknown` on every stop. Nothing counts it (= OB-259) | **partly fixed** — folds into OB-259 (`oom=` count); the in-container SDK child OOM (`cause=exited_137`) stays a journal word |

Count: **8 still open** (OB-257, OB-259, OB-260, OB-261, OB-262 (11-24); OB-178, OB-177, OB-187 (11-18)), **3 partly
fixed** (OB-258 (11-24) counting half, `portal-error-alarms` F4/F5, OB-113 (2026-11-16) deploy half), **0 dropped**.

### UI

**No UI expected.** Every finding is a journal line, a wrapper count, a readiness line or a guard decision. If research
finds a visible state (e.g. the chat pane's refusal copy for a pool closed by write faults, OB-178), the copy source is
profile § 6 (`designs/signal/DESIGN.md`, `dist/`, existing `chat/availability-copy.ts`); a new sentence is a
**DESIGN-GAP** proposal and a `[human]` row, never invented as accepted copy.

### Migration

**None expected** (profile § 4). OB-178's write-fault counter lives in process memory or the readiness probe, not a schema;
OB-177/OB-187 read `user_version` and the shipped track length. If research picks a persisted counter, it belongs in an
existing optional store only with a forward-only migration the previous image tolerates — flagged, not planned.

### `deploy/` changes and reinstall

**Yes.** `deploy/systemd/ai-digest-run.sh` (`portal_errors_line`: new counts and EREs; `portal_ready` if readiness gains
`settings_db=` or a usage problem word), `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs` (+ seam rows in
`src/core/portal/journal-seam.test.ts`), probably `deploy/ops/ad-ops-root` (`portal_state`/`cmd_status` keys for new
readiness lines; `cmd_runs` filters if new `portal:` words appear) and `deploy/systemd/ai-digest-portal.service` (comment,
OB-259), `scripts/prod-verify.sh` (`chat_class` for `settings_db=`/usage words, OB-177), `deploy/readiness-fixtures.ts`,
`deploy/README.md` §§ 15–16. Since 2026-11-25 `DEPLOY_CMD` reinstalls `deploy/` itself (`prod-reinstall-local.sh`; refuses in
the Friday 05:00–09:15 window and 15 min before 03:30/05:00/09:15).

### Engine image

**Affected.** `src/instrumentation.ts`, `src/core/portal/{log,client-error,request-error,readiness}.ts`,
`src/core/usage/record.ts`, `src/core/chat/guards.ts`, possibly `src/core/run-notify-failure.ts` (`ADVISORY_REASONS` if a
new daily reason appears; must equal the wrapper's `only_advisory_reasons`). If `src/core` starts importing a `deploy/`
fixture or a new `src/lib` module, the `Dockerfile` copies follow in that phase (binding lesson); impl-review builds the
image and runs `scripts/image-smoke.sh`.

### New counters / reasons / sentences (proposals → `[human]` rows in the plan)

- `portal_faults=<n>` on the daily `portal_errors=` line (OB-257 + OB-258 counting half): threshold and whether it joins
  `portal-errors` (advisory) or gets its own reason.
- `restarts=<n> oom=<n>` (OB-259 + OB-113): threshold (audit suggests 1) and class.
- `suppressed=`/`dropped=` totals (OB-261): whether they add to the existing counts (thresholds unchanged) or stand alone.
- owner `refused=<n>` (F4/F5) and the cookie-presence `caller=unknown` word.
- `request_error` caller class (OB-262): owner-only count vs a separate anon threshold — after the probe.
- readiness `settings_db=` and a usage write-fault word (OB-177/OB-178): informational vs a `ready=` / verify problem.
- Any new advisory reason needs a mail sentence in `run-notify-failure.ts` → DESIGN-GAP proposal.

### Follow-ups whose `Trigger:` names this change or an edit it will make

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-24-daily-guardian` „OB-258 counting half” | `fix:portal-error-counting` opening / next edit of `portal_errors_line` or `acceptClientError` | **fires → in scope** (rows above) |
| `2026-11-24-daily-guardian` „`portal-error-alarms` F4/F5” | same | **fires → in scope** |
| `2026-11-24-daily-guardian` „OOM read (OB-113 deploy half)” | first `oom=true`/`cause=exited_137`, or `fix:portal-error-counting` | **fires → in scope as part of OB-259** |
| `2026-11-23-portal-error-alarms` F4/F5 (original entry) | next edit of `refuseClientError`/`portal_errors_line` | **fires → same as above** (one item) |
| `2026-11-23-portal-error-alarms` open policy „owner `kind=stream\|poll reason=network` in the owner count” | a month of `portal_errors=` lines | **not fired** (no month of data yet); thresholds stay; note for research only |
| `2026-11-23-portal-error-alarms` F9 (`.dockerignore` `**/node_modules`) | next edit of `Dockerfile`/`.dockerignore` | **conditional:** fires only if a phase edits the `Dockerfile` copies (binding lesson) → then in scope, one line |
| `2026-11-13-portal-login-readiness` „two readiness parsers kept in step by hand” | any change to the readiness body format | **conditional → likely fires** with OB-177 (`settings_db=` line): both `portal_ready` parsers and `prod-verify.sh` move together, shared `deploy/readiness-fixtures.ts` rows |
| `2026-11-13-portal-login-readiness` F3 „`portalLog` dedup map never evicts” | S-02 or RSS growth | **already met** (`log.ts` `SEEN_MAX = 256`, oldest evicted); OB-261 edits `portalLog` — close it in this change's follow-ups |
| `2026-11-23-portal-client-errors` #5 „unreadable usage store reports its state, not an error name” | `withUsageRead` gaining the fault | **conditional:** fires only if OB-178 changes `withUsageRead`; then in scope |
| `2026-11-16-chat-share-obs-fixes` OB-116 escalation | first `chat_turn=error reason=auth`, or an edit of `readiness.ts` `chatLine` | **not fired** unless research edits `chatLine` (OB-177 edits `optionalStoreLines`) |
| `2026-11-16-chat-share-obs-fixes` „`turn.ts`/`share.ts` duplicate execute/log” | next edit of either `execute` | **conditional:** not fired if counting stays wrapper-side |
| `2026-11-16-chat-share-obs-fixes` „`share/actions.ts` labels a `readItem` failure `share_db=error`” | first `share_db=error`, or next edit of `share/actions.ts` | **conditional:** relevant to OB-257 (the word would be counted as a share fault); in scope only if `share/actions.ts` is edited |
| `2026-11-17-usage-metering` #4 / #7 (optional-db migration) | `usage-migrations/0002` | **not fired** (no migration expected) |

## Autonomous decisions

- **All eight findings and three carried follow-ups in scope; none dropped.** Each holds by symbol at `02bd102`;
  `daily-guardian` fixed only OB-258's readiness half and the `unknown` path of `portal_errors_line`. Rejected: dropping
  OB-187 (LOW) — it sits in the same `optionalStoreLines` edit as OB-177, so it costs one line. Would change: research
  measuring the slice above ~5 phases → split OB-177/OB-178/OB-187 (the usage/settings readiness half) into a follow-up
  change and keep the counting half (OB-257/258/259/260/261/262, F4/F5, OB-113) here.
- **One new count class rather than widening `portal_errors=`.** Caught faults (`portal_faults=`) have different noise and
  owner-visibility than unhandled `request_error`; folding them into the accepted `portal_errors=` threshold 3 would change
  an owner-accepted counter. Proposed: separate count, same advisory reason `portal-errors`, threshold a `[human]` row.
  Rejected: a new reason token (one more `ADVISORY_REASONS` entry and mail sentence). Would change: the owner wanting a
  distinct subject word for store faults.
- **Caller class from cookie presence only** (OB-258, F4/F5, OB-262): `owner` = a session cookie is present, without
  opening `portal.db`; a forged cookie is cheap, so presence classifies noise only, never access. Anon stays uncounted.
  Rejected: `caller=unknown` as a third word (keeps the ambiguity the alarm needs resolved). Would change: research
  showing scanners send cookies, or the `hasSession` result being needed for a privacy reason.
- **OB-262 waits for a probe before choosing.** Audit § 7 left unverified whether a malformed Server Action reaches
  `onRequestError`; research runs it locally (standalone build, fabricated `Next-Action` header). If it does not, OB-262
  reduces to the caller word only.
- **OB-259 counts from the journal, not systemd state.** `portal: stopped` and `portal: health-kill` are already under the
  `ai-digest-portal` tag that `portal_errors_line` reads; counting exit ∉ {0, 143} and `oom=true` adds no new read.
  Whether `OnFailure=` fires per restart is a server fact research reads from the unit docs/`systemd` version, not by
  experimenting on production.
- **OB-260 writes through `portalLog`** as `portal: request_error route=process …` (audit's direction) so the existing
  `requestError` ERE counts it without a new word. Would change: research finding Next already logs these with a tag the
  counter could read.
- **No migration, no UI expected; `deploy/` and the image change.** Recorded above; a migration or a visible copy appearing
  in research stops for a re-scope note here.
- **Next step `/10x-research`** (not `/10x-plan`, the skill's default): the `onRequestError` probe, the systemd restart
  semantics, the `portalLog` flush mechanics and the readiness parser seams must be measured in code before planning.
