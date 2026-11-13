---
change_id: portal-login-readiness
title: Gotowość logowania portalu widoczna dla kontroli i ad-ops, przyczyna błędu w logu i mailu
status: archived
created: 2026-11-13
updated: 2026-11-13
archived_at: 2026-11-13T16:42:49Z
---

## Notes

**Non-roadmap fix slice** (no roadmap row, no roadmap status edit). Run `2026-11-13-obsfix2`, branch
`feat/portal-login-readiness`, cut from `main` at `72a0e4b`.

Source (verbatim): "audit 2026-11-13 (PR #65, report 2026-11-13_1603-portal-supervision-owner-login-link): recommended order points 1–3 — OB-39 (critical), OB-43, OB-45, OB-41, OB-42, OB-44, OB-51, OB-53, OB-40, OB-25, OB-49; points 4–7 (OB-46, OB-47, OB-48, OB-50, OB-52, OB-54–57 and lows) deferred".

The report is not on this branch: `git show origin/docs/observability-audit-2026-11-13-obsfix-s01:context/audits/observability/2026-11-13_1603-portal-supervision-owner-login-link.md`
(PR #65, unmerged). OB-25 comes from the previous report `2026-11-12_2342-portal-db-backup.md` (same PR branch).
Maintainer chose this fix slice before S-02 (2026-11-13). Production runs `72a0e4b`; the portal unit is installed
but **not enabled** (runbook `deploy/README.md` § 16 is the maintainer's), so this fix lands before the portal goes live.

**Outcome:** a dead login (bad `portal.env`, unwritable/too-new `portal.db`, SMTP copy rejected) turns the Friday
check, `ad-ops status`/`runs` and `prod-verify` non-green or at least visible, by variable NAMES and fixed words
only; every `catch` on the login path writes `<name> <code>`; a portal kill/OOM/start-limit mail says why.

**No design-kit views.** No user-visible copy is planned to change (the copy changes of OB-52/OB-54 are deferred). If
the plan changes any login copy anyway, the source is `designs/docs/SCREENS.md` (profile § 6), DESIGN-GAP otherwise.

**No migration expected** (profile § 4). The readiness check reads `user_version` of `portal.db` (track
`src/core/db/portal-migrations/`, 0001 only) and opens it through the existing store; OB-44 adds error codes to
`src/core/db/open.ts` `migrate` (code, not schema). The engine database is not touched. A migration would appear
only if the plan stored readiness/alarm state in SQLite, which it must justify.

### Audit claims (at `72a0e4b`) vs repo now (checked 2026-11-13 on `feat/portal-login-readiness` at `72a0e4b`)

HEAD equals the audited commit, so no file changed since; each claim was still re-read in the code.

| Finding | Claim | Repo now | Correction |
|---|---|---|---|
| OB-39 | `/api/health` is a prerendered static file (`cacheComponents`) | True: `src/app/api/health/route.ts` `GET` returns a constant `ok`, no dynamic API; `next.config.ts` `cacheComponents: true`; the build has `.next/server/app/api/health.body` and a `/api/health` entry in `prerender-manifest.json` | None. A readiness route must opt out of prerendering (research: the Next 16 docs under `node_modules/next/dist/docs/01-app/` for route handlers with `cacheComponents`) |
| OB-39 | `health_js`, `portal_line`, `prod-verify` see only that file, `is-active` and the image tag | True: `ai-digest-run.sh` `health_js` fetches `/api/health`; `portal_line` reads `is-enabled`, `is-active`, `.State.Health.Status`, `.Config.Image`; `scripts/prod-verify.sh` reads `portal_active=`, `portal_tag=`, `portal_health=` from `ssh ad-ops status` | Detail: `prod-verify.sh` never contacts the portal; it can only read readiness through a new `ad-ops status` key (`ad-ops-root` `portal_state`/`cmd_status`), so the fix touches `ad-ops-root` twice (status and runs) |
| OB-39 | `cmd_runs` does not read tag `ai-digest-portal` | True: `deploy/ops/ad-ops-root` `cmd_runs` reads `-t ai-digest-run` (`^run: mode=(daily\|friday\|check\|backup\|alert) `, `tail -n 30`) and `-t ad-backup` (`^pull: `, `tail -n 10`) only; `ai-digest-portal.service` has `SyslogIdentifier=ai-digest-portal` | None |
| OB-39 | Readiness endpoint must stay loopback-only, covered by Caddy's `/api/health*` 404 | Caddy `deploy/caddy/sites/ai-digest-portal.caddy` `@health path /api/health*` → `respond 404` covers any `/api/health…` path | **New constraint:** `src/proxy.ts` `OPEN_PATHS` is an exact-match set (`/login`, `/login/verify`, `/api/health`); a new `/api/health/<x>` path gets **401 from `proxy`** without a session unless it is added there. So the fix edits `src/proxy.ts` (fires owner-login-link FU #7). The readiness route must not become `health_js`'s target: a config fault would then kill-loop the container into the start limit instead of reporting |
| OB-43 | `readPortalConfig`/`readSessionConfig` collect `problems`, nobody prints them; `requestLoginLink` logs `result=not_configured` only; no `src/instrumentation.ts`; `mode_portal` checks only that `portal.env` exists | True for all four (`src/instrumentation.ts`, `src/app/error.tsx`, `src/app/global-error.tsx` absent; `mode_portal` `[[ -f "$APP_DIR/portal.env" ]]`) | None |
| OB-45 | `portal.env` carries its own `SMTP_*`/`MAIL_FROM` (§ 16 step 5); `mode_daily` `check-mail` reads `secrets.env` | True (`deploy/README.md` § 16 "5. Plik `portal.env`…"; `mode_daily` `step check-mail yes …`) | **Correction to the fix direction:** `check-mail` uses `readMailConfig` (six names incl. `MAIL_TO`), and `portal.env` has no `MAIL_TO` (seven names: `SMTP_HOST/PORT/USER/PASS`, `MAIL_FROM`, `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`). `check-mail --env-file portal.env` would exit 2 naming `MAIL_TO`. Needs a transport-only verify (`readTransportConfig`, as `readPortalConfig` uses) — a flag/mode or the readiness path |
| OB-41 | `confirmLoginLink` `catch {` → `busy`, no line | True | None |
| OB-42 | `hasSession` `catch {` → `false`; early `return false` on a bad `readSessionConfig`; `proxy` | True | Precision: with a bad `PORTAL_PUBLIC_URL`, `proxy` itself sets `token = ""` from its own `readSessionConfig` and never calls `hasSession`; the silent logout line belongs in `proxy` (or a shared deduped logger), not only in `hasSession`. `hasSession` runs per request: the line needs the dedup the audit asks for |
| OB-44 | `migrate` throws plain `Error` ("newer than the code", "migration gap", "bad migration file name") without `code`; `open` logs only `name`+`code` | True (`src/core/db/open.ts` `migrate`; `openDatabase` rethrows; `login.ts` `open`); a missing migrations dir is a `readdirSync` `ENOENT` (`Error ENOENT`) | None. Shared by the engine track: codes must not change engine CLI output beyond adding a code (check `fatal.ts`/`describeError` users in research) |
| OB-51 | `endSession` empty `catch` with a comment; early return when the db does not open | True | None |
| OB-53 | `login_link db error \| <name>` without `code`; `send failed` without `code`/`responseCode`/`command`, cut at 200 | True (`requestLoginLink`) | None |
| OB-40 | `health_js` kills with `process.kill(…,"SIGKILL")` silently; `--rm`; `ExecStopPost=-docker rm -f`; `mode_alert` | True | None for the kill line (target `/proc/1/fd/2` as the audit says; research must confirm it reaches the container log under `--init`) |
| OB-25 | `ExecStopPost` should log `docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}'` before `rm` | `mode_portal` runs `exec docker run --rm --name ai-digest-portal …`: `--rm` removes the container when it exits, i.e. before `ExecStopPost` runs, and `exec` leaves no wrapper code after the exit | **Correction:** the audit's fix direction is unreachable while `--rm` stays. Research must pick: drop `--rm` (keep `ExecStopPost` and the pre-start `docker rm -f` as the removers), or read the state another way (`docker events`, `docker wait` instead of `exec`). The same `--rm` reasoning applies to OB-40's `State.Health.Log` |
| OB-49 | `StartLimitBurst=5`/`StartLimitIntervalSec=3600`; `ai-digest-alert@.service` oneshot `TimeoutStartSec=10min`; merged `OnFailure=` requests unmeasured | True (unit files as quoted) | None; the merge behaviour stays unproven (research from systemd docs, `systemd-analyze verify` cannot show it) |

### Follow-ups touching this fix

Searched every `context/archive/*/follow-ups/review-fixes.md` for triggers naming this change, a portal-observability
fix, a file this fix will edit, or a finding of points 1–3.

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-13-portal-backup-watch` #4 "No `run: mode=portal` line (OB-20)" | next edit of `cmd_runs` in `deploy/ops/ad-ops-root` | **In.** OB-39 edits `cmd_runs` (fires). Take the `cmd_runs` read of the `ai-digest-portal` tag; a one-line identity/start line in `mode_portal` is cheap and co-located (OB-55's `tag=` part stays deferred unless it is that same line) |
| `2026-11-13-owner-login-link` #7 proxy matcher anchoring + dot-segment e2e case | next change to `src/proxy.ts` or `tests/e2e/portal-boundary.anon.spec.ts` | **In.** The readiness path needs `OPEN_PATHS` (and OB-42 likely logs there): the trigger fires |
| `2026-11-13-portal-proc-lookup` #1 fixture cleanup removes every `lookupfx-*` dir | next edit of `deploy/systemd/ai-digest-run.test.ts` | **In** (fires with OB-40/OB-45 wrapper tests; a few lines) |
| `2026-11-12-db-offsite-backup` #4 `ad-ops status` backup keys | next change to `cmd_status` in `deploy/ops/ad-ops-root` | **In if** the plan exposes readiness through `ad-ops status` (expected, see OB-39 correction): read-only keys from stamps the check already reads. Otherwise stays open |
| `2026-11-13-portal-backup-watch` #1 check-alarm intro digest-oriented (OB-33) | first portal/backup alarm mail, or next edit of `notify-failure` | **In if** OB-49 is done by editing `src/core/run-notify-failure.ts` (subject/intro); out if OB-49 stays in `mode_alert` shell only |
| `2026-11-12-portal-walking-skeleton` #10 `caddy validate` in CI | next change under `deploy/caddy/` | **Out unless** the readiness path leaves `/api/health*` (then Caddy changes and the trigger fires). Plan should keep it under `/api/health*` |
| `2026-11-13-owner-login-link` #6 one portal.db handle per process (per-request open and per-request `db=unavailable` line) | S-02 | **Out** (trigger S-02). Constraint carried: readiness and new log lines must not multiply per-request lines; OB-42's dedup partly mitigates |
| `2026-11-13-owner-login-link` #2 newer-database tolerance policy | first engine migration after the portal is live | **Out** (not fired); OB-44's `DB_TOO_NEW` code makes the case visible, it does not set the policy |
| `2026-11-12-portal-walking-skeleton` #3 `deploy.yml` "Verify portal" line | a deploy whose portal failure was seen only by verify | Out (not fired) |
| `2026-11-12-portal-walking-skeleton` #4 Friday check does not alarm on a disabled portal | the portal enabled for 2 weeks | Out (not fired) = OB-48, deferred below |
| `2026-11-12-portal-walking-skeleton` #6 `portal_restart` skips a `failed` portal | portal enabled / verify failed on `portal_active=failed` | Out (not fired; `ad-deploy-root`) |
| `2026-11-13-portal-backup-watch` #3 Docker version not readable | dockerd incident / docker-ce upgrade | Out (not fired; = OB-61) |
| `2026-11-13-owner-login-link` #5 Playwright not a `ci-local` job | next change to `scripts/ci-local.sh` | Out (fix does not touch `ci-local.sh`) |

Previous-audit ids subsumed: OB-24 (→ OB-39), OB-25 (in), OB-20 (via portal-backup-watch #4). OB-23 (no
`error.tsx`/`instrumentation.ts` `onRequestError`) is touched only if OB-43's startup validation adds
`src/instrumentation.ts` `register`; `onRequestError` stays out unless trivially co-located.

### Deferred findings (points 4–7) and the slice they ride on

To be copied into `follow-ups/review-fixes.md` with these `Trigger:` lines at impl-review/archive.

| Finding | Ride on (Trigger) |
|---|---|
| OB-48 disabled portal not an alarm (`portal_line` `return 0`), with portal-walking-skeleton #4 | next portal-supervision fix slice, or the portal enabled for 2 weeks |
| OB-47 runbook § 16 "Nadzór portalu" promises a mail on `docker stop` | the maintainer's § 16 drill (row 4.11), or the next edit of that § 16 paragraph (see decisions) |
| OB-50 `cmd_runs` 30-line window loses the Friday check; timer lines not under `^run: mode=` | next portal-supervision fix slice (this slice edits `cmd_runs` only additively) |
| OB-46 health not armed before the first success; 4 s abort vs 5 s `--health-timeout` | next portal-supervision fix slice (this slice edits `health_js` for OB-40 only) |
| OB-52 `unavailable` vs `busy` copy | S-02 (next portal slice; copy from `designs/docs/SCREENS.md`) |
| OB-54 throttle counts failed sends | S-02 |
| OB-55 `APP_TAG` in the portal env, `portal: start tag=` line | S-02, unless this slice's `mode_portal` start line already carries it |
| OB-56 no client context / Caddy access log | S-02 or the next change under `deploy/caddy/` |
| OB-57 `uncaughtException` only logged | S-02 (the journal scan of OB-39 may cover the pattern if the plan adds one) |
| OB-58 SMTP total timeout; OB-59 latent proxy ENOENT 404; OB-60 portal log driver; OB-61 Docker version; OB-62 `ad-backup` `get` start line | next edit of the named file (`smtp.ts`, `proxy.ts`, `mode_portal`, `ad-backup`) |

### Hard constraints that bind the plan

- Readiness output, `ad-ops` keys and log lines carry only variable NAMES and fixed words, never values, tokens or
  links (test-plan risk #7). Secrets stay out of argv and output.
- Any readiness path is loopback-only and under Caddy's `/api/health*` 404; it is added to `src/proxy.ts`
  `OPEN_PATHS` exactly, not as a prefix.
- The liveness kill (`health_js`) stays on liveness; readiness is reported, not acted on by killing.
- `deploy/` changes reach the server only when the maintainer re-runs `install-ops.sh` after the verified deploy
  (§ 15–17): the plan adds `[human]` rows. The run never installs, enables or starts units; server access only via
  `ssh ad-ops <allowlisted>` and `scripts/prod-*.sh`.
- Every new alarm stays silent while the portal is `not-enabled` (it is, on the server).
- Proof is static plus local: Vitest (`src/core/portal/login.test.ts`, `config.test.ts`, `src/core/db/db.test.ts`/`portal-auth.test.ts`,
  `deploy/systemd/ai-digest-run.test.ts`, `units.test.ts`, `deploy/ops/ad-ops.test.ts`, `scripts/prod-verify.test.ts`), the container test `install-ops.test.sh`
  (`systemd-analyze verify`), shellcheck, the portal smoke and the E2E suite for any `proxy.ts` change.

## Autonomous decisions

- **Next step `/10x-research`, not `/10x-plan` or `/10x-frame`.** Chosen: research. Rejected: plan (skill default),
  frame. Why: the step prompt fixes it, and three open technical questions need sources first: how a route handler
  opts out of prerendering under `cacheComponents` in Next 16; what replaces `--rm` so `OOMKilled`/`ExitCode`/health
  log survive to `ExecStopPost` (OB-25/OB-40); whether `OnFailure=` requests merge on a running oneshot alert
  instance (OB-49). Frame is not needed: the audit separates symptom from fix direction. Would change: an
  orchestrator prompt naming another step.
- **Scope = the eleven findings of points 1–3 plus four triggered follow-ups** (portal-backup-watch #4,
  owner-login-link #7, portal-proc-lookup #1, and db-offsite-backup #4 / portal-backup-watch #1 conditionally).
  Rejected: findings only. Why: their triggers fire on files this fix must edit; leaving them would re-defer them on
  the very edit they wait for. Would change: research showing the readiness path needs no `proxy.ts`/`cmd_status`
  edit, or a follow-up growing beyond a few lines (then it stays open with its trigger).
- **Points 4–7 stay deferred, including OB-46 and OB-47 although `health_js` and § 16 are edited.** Chosen:
  defer as the source says. Rejected: pull them in as co-located. Why: the source text defers them explicitly and
  the maintainer chose the slice boundary. Would change: research finding the OB-40 edit of `health_js` cannot be
  made without touching the arming logic, or the plan rewriting the § 16 "Nadzór portalu" paragraph anyway (then
  the false `docker stop` mail claim is corrected in the same edit and recorded as a scope note).
- **OB-45 via a transport-only SMTP verify of the portal copy, not `check-mail --env-file portal.env`.** Why:
  `portal.env` has no `MAIL_TO`, so the existing command exits 2 (correction above). The exact vehicle (readiness
  endpoint `verify()` vs a wrapper step) is the plan's choice. Would change: the maintainer adding `MAIL_TO` to
  `portal.env` (runbook change), making the plain `check-mail` usable.
- **No migration.** Why: readiness reads `user_version` and opens the existing store; error codes are code. Would
  change: a plan storing alarm/readiness state in `portal.db`.
- **No design-kit work.** Why: no copy change planned. Would change: the plan taking OB-52/OB-54 copy.
