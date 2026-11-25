---
change_id: daily-guardian
title: Dzienny strażnik — przebieg dzienny pilnuje timerów, gotowości i wizytówki; pusta odpowiedź ≠ czysto
status: archived
created: 2026-11-24
updated: 2026-11-25
archived_at: 2026-11-25T12:34:06Z
---

## Notes

NON-ROADMAP change `fix:daily-guardian` (run `2026-11-24-audit-fixes-3`, first of two changes, before
`fix:portal-error-counting`), branch `feat/daily-guardian`, cut from `main` at `9368768`. No roadmap item, so no roadmap
lookup and no roadmap status edit.

### Source

- Audit report `context/audits/observability/2026-11-24_0510-scheduled-alarms-portal-errors-landing-deploy-checks.md`
  (cited below as „(11-24)”; ids repeat across reports, so always cite them with the date): **theme A** = its § 6 items 1
  and 4 plus OB-250 — OB-247, OB-258 (readiness half), OB-266, OB-249, OB-251, OB-252, OB-256, OB-250.
- Owner decision 2026-11-24 „A + B” (theme A here, theme B = `fix:portal-error-counting` next).
- **Out of scope by the run contract:** OB-248 (11-24) (an alarm channel that does not go through the same SMTP; it needs
  the home Pi side).

Binding run rules carried here: privacy (log lines carry fixed words, counts and ` | Name CODE` only); owner-accepted
policy 2026-11-24 — `settings-store`, `pull-stamp`, `settings-lost`, `systemctl-unknown`, `backup-stamp`, `portal-errors`
stay advisory in the daily run, thresholds 3 / 5 / 3 / 1 and bounds 72 h / 1800 s / 30 h unchanged; **every new reason or
counter is a proposal: its alarm-vs-advisory class and threshold become a `[human]` row**; every new alert-mail sentence
is a DESIGN-GAP proposal (`[human]` row); phase gates never build the image, so a phase that changes what `src/core`
imports updates the `Dockerfile` in the same phase, and impl-review builds the image and runs `scripts/image-smoke.sh`.

### Findings checked against the repo now (`feat/daily-guardian` at `9368768`, 2026-11-24)

Only `ff1e399` (#119: `scripts/ci-local*`, one E2E spec, docs) and `9df2df0` (#118: archived plan rows) landed after the
audit; neither touches the wrapper, `ad-ops-root`, timers, `login.ts` or `prod-verify.sh`. Every claim was re-read by symbol.

| Finding (11-24) | Audit-time claim | Repo now | Scope |
|---|---|---|---|
| OB-247 (HIGH) | nothing watches `ai-digest-check.timer`; a dead daily timer is silent until Friday 09:15 | **holds.** `deploy/systemd/ai-digest-check.timer` has only `OnCalendar=Fri *-*-* 09:15`; `mode_check` calls `timer_line` for `ai-digest-daily.timer`, `ai-digest-friday.timer` and (when enabled) `ai-digest-backup.timer`, never the check timer; `mode_daily` reads no timer except `is-enabled ai-digest-backup.timer`. A daily timer that stops firing leaves no run, no `OnFailure`, no line | **in scope** (daily run checks `ai-digest-check.timer` and `ai-digest-friday.timer`; research decides how a dead *daily* timer gets caught sooner than Friday — see decisions; the home-device freshness check is Pi side, out with OB-248) |
| OB-258 (HIGH) | readiness `db=` read only on Friday; a broken `portal.db` makes the owner `caller=anon`; `session_check`/`login_link`/`login_confirm`/`logout db error` counted nowhere | **holds.** `portal_line`/`portal_ready` run only from `mode_check`; `src/core/portal/login.ts` `hasSession` catches → `session_check db error`, `return false`; `open` logs `db=unavailable`; `src/app/api/client-error/route.ts` sets `caller` from `hasSession`; `portal_errors_line` greps only `request_error`/`client_error` | **readiness half in scope** (the daily run reads `/api/health/ready` — without `?smtp=1`, the daily `check-mail` already covers SMTP — and alarms on `ready=no`); the `db error` line count and the cookie-presence caller class go to `fix:portal-error-counting` (its OB-257 `portal_faults=` class names exactly `db error` and `db=unavailable`) — see decisions |
| OB-266 (HIGH) | `portal_landing=` read only by a manual `prod-verify` | **holds.** Only `scripts/prod-verify.sh` reads `portal_landing=` (from `ssh ad-ops status`, `deploy/ops/ad-ops-root` `portal_landing`); `portal_line` has no landing call; `.github/workflows/deploy.yml` reads none | **in scope** (the daily run computes the same word inside the container; failing word → reason, guarded like `ships_landing` so an image without the landing is not an alarm) |
| OB-249 | `mode_check` prints no `reasons=` line; the check mail intro points at `run: mode=check` lines some reasons lack | **holds.** `mode_check` ends with `finish "$WORST"`, no `run: mode=check alert= reasons=` line (daily and friday have one); `run-notify-failure.ts` `INTRO["ai-digest-check.service"]` says „powody w linii `run: mode=check` poniżej”; `SYSTEMCTL_UNKNOWN` → `check_fail systemctl-unknown` prints nothing | **in scope** (`run: mode=check alert=<yes\|no>[ reasons=<list>]` before `finish`; the check mail names the reasons from that line) |
| OB-251 | empty `systemctl is-enabled` read as clean in `portal_line`, `timer_line`, `portal_errors_line` | **holds.** `portal_line`: empty → `portal=not-enabled` (or `after-setup` alarm, wrong diagnosis); `timer_line`: prints `enabled=unknown` and fails as `daily-timer`/`friday-timer`, not `systemctl-unknown`; `portal_errors_line`: empty → `return 0`, no line, no reason. Only `mode_daily`/`mode_check` backup reads and `manual_path_line` were fixed (OB-227) | **in scope** (one helper: empty answer → `unknown` + `systemctl-unknown`, used by all readers incl. the new ones) |
| OB-252 | `portal_errors=unknown` never escalates; `deploy=unknown` disables `older-image` for good | **holds.** `portal_errors_line` prints `portal_errors=unknown`, no reason, no stamp; `deploy_line` prints `deploy=unknown` and `return 0` | **in scope** (an `unknown`-streak stamp escalated by the check like `settings-store-since`; `deploy=unknown` a reason when production has an `APP_TAG`, i.e. `deploy-history` must exist) |
| OB-256 | failed `write_stamp` leaves no trace | **holds.** `write_stamp`: `mktemp … \|\| return 0`, `mv -f … \|\| rm -f`, no line | **in scope** (`run: mode=<m> stamp=failed name=<basename>`; reason class a `[human]` row) |
| OB-250 | `cmd_runs` drops `run: timer=` lines; tails in lines; `cmd_status` has no stamp ages | **holds.** `cmd_runs` greps only `^${TS}run: mode=${m} ` (tails daily 30 / check 14 / …); `timer_line` prints `run: timer=… ` without `mode=`; `cmd_status` prints `backup_ok_age=`/`pull_ok_age=` only | **in scope** (timer lines become `run: mode=<m> timer=…`; `cmd_status` gains `daily_ok_age=`, `settings_store_since_age=`, `record_failed=` and the new streak stamp age; tail sizing per run is research's call) |

Count: **8 in scope (OB-258 half), 0 already fixed, 0 dropped.** OB-248 (11-24) out by contract.

### Facts research must settle (not decided here)

- `ai-digest-check.timer` fires Fridays only, yet `mode_check` already has a Mon–Thu branch (`check-sent --previous`,
  „late”/„missed” lines for a `Persistent=` catch-up). A daily check elapse would need that branch reworked; the daily run
  watching the check timer does not.
- Time budget: `mode_daily` runs under its own `TimeoutStartSec`; adding `portal_line`-style waits (up to 60 s) plus a
  readiness `docker exec` (up to 50 s) plus a landing `docker exec` (15 s) must fit; `mode_check`'s 600 s sum comment is the
  model.
- The landing JS lives in `deploy/ops/ad-ops-root` `portal_landing`; a second copy in the wrapper needs a shared fixture
  (like `deploy/readiness-fixtures.ts`) so the two cannot drift; `ships_landing` is a git rule in `prod-verify.sh` that the
  server cannot run — the wrapper needs another guard (e.g. readiness `ready=yes` and the landing route present, or
  `portal_landing` only alarming on `status_<n>`/`shared_cache`/`no_marker` when the image is the current deploy).
- `last-daily-ok` is withheld by any non-advisory daily reason; a liveness reason (check timer, readiness, landing) that is
  NOT advisory would make the engine look dead on the next check. This drives the class proposal below.

### Migration

**None expected** (profile § 4). No change to `src/core/db/migrations/` or any separate track; stamps are files in
`/opt/ai-digest`.

### `deploy/` changes and reinstall

**Yes.** `deploy/systemd/ai-digest-run.sh` (`mode_daily`, `mode_check`, `timer_line`, `portal_line`, `portal_errors_line`,
`deploy_line`, `write_stamp`), possibly `deploy/systemd/ai-digest-check.timer`, `deploy/ops/ad-ops-root` (`cmd_runs`,
`cmd_status`), `deploy/README.md` §§ 15–16, the wrapper/ops tests and fixtures. Per the standing owner rule Claude reinstalls
`deploy/` after the verified deploy (runbook § 15), **never in the Friday 05:00–09:15 Warsaw window**. Order risk: a new
`ad-ops-root` and wrapper ship together in one reinstall; `prod-verify.sh` reads nothing new (no edit planned).

### Engine image

**Affected.** `src/core/run-notify-failure.ts` (`ADVISORY_REASONS`, `ADVISORY_SENTENCE`, check intro / reasons line) ships in
the image and runs in the alert container; its list must equal the wrapper's `only_advisory_reasons` case (seam test).
No new `src/core` import of `deploy/` or `src/lib` is planned; if one appears, the `Dockerfile` copy follows in that phase.

### New alert-mail sentences (DESIGN-GAP proposals → `[human]` rows in the plan)

No portal UI change. Proposed (Polish, mail only; final wording is the plan's, each a `[human]` row):

- daily advisory `guardian-timer` (check or Friday timer not enabled/active): „Timer kontroli albo piątkowego runu jest
  wyłączony lub nieaktywny (linia `run: mode=daily timer=`) — tygodniowa kontrola i wysyłka digestu nie ruszą.”
- daily advisory `portal-ready` (readiness `no`/`unknown` for an enabled portal): „Portal nie jest gotowy (linia
  `run: mode=daily portal_ready=`): baza, konfiguracja albo czat — szczegóły w `ssh ad-ops status`, runbook § 16.”
- daily advisory `portal-landing`: „Wizytówka pod / nie odpowiada jak trzeba (linia `run: mode=daily portal_landing=`);
  runbook § 16.”
- daily advisory `stamp-failed`: „Nie udało się zapisać stempla w /opt/ai-digest (linia `stamp=failed`) — pełny dysk albo
  system plików tylko do odczytu.”
- existing `systemctl-unknown` sentence must widen (it names only the backup timer and the manual path unit) — a changed
  accepted sentence, so also a `[human]` row.
- check reasons named in the check mail (OB-249): either the existing intro unchanged plus the new `reasons=` line, or a
  per-reason sentence map like `FRIDAY_SENTENCE`; the latter adds sentences → `[human]` rows. New check reasons
  (`portal-errors-unknown` streak, `deploy-unknown`) need sentences if the map is chosen.

### Follow-ups whose `Trigger:` this change fires

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-23-wrapper-alarm-gaps` F4 (`write_stamp`/`mv -f` onto a symlinked directory) | next change touching a stamp writer in `ai-digest-run.sh` | **fires (OB-256 edits `write_stamp`) → in scope:** `mv -fT` for every stamp writer (`write_stamp`, the inline `last-daily-ok` writer in `mode_daily`, `last-backup-ok`), one test |
| `2026-11-13-portal-login-readiness` OB-50 (`cmd_runs` window loses the Friday check; timer lines not under `^run: mode=`) | next portal-supervision fix slice | **fires → closed by OB-250 (11-24)** (same finding) |
| `2026-11-24-landing-gates` F10 (`portal_landing` runs even when readiness is `unknown`) | next change to `ad-ops-root` `portal_state` | **conditional:** fires only if `portal_state` is edited (OB-250 edits `cmd_status`/`cmd_runs`, not `portal_state`); the wrapper's new landing call adopts the rule from the start (skip it when `ready=unknown`) |
| `2026-11-23-portal-error-alarms` F4/F5 (`client_error=refused` never counted; `caller=unknown` idea) | next edit of `refuseClientError`/`portal_errors_line` | **fires if `portal_errors_line` is edited (OB-251/OB-252 will) → carried to `fix:portal-error-counting`** (it owns the counters and the caller class); this change only touches the systemctl read and the `unknown` path |
| `2026-11-23-engine-store-faults` „`alert=no reasons=recipients-store` mails nothing” | a decision to escalate Friday advisory reasons | **not fired** (no Friday reason class changes) |
| `2026-11-15-portal-audit-fixes` F3 (record container name per mode) | next edit of `record_run` | **not fired** unless research routes the check `reasons=` through `record_run`; then in scope (`ai-digest-run-record-$MODE`) |
| `2026-11-15-portal-audit-fixes` F4 (`docker:` head in `cmd_runs`) | next edit of `cmd_runs` | **fires (OB-250 edits `cmd_runs`) → closed-in-substance check:** `cmd_runs` already keeps only `docker: Error response from daemon` or prints `docker: other` (fixed allowlist, per AGENTS.md); research confirms and the plan closes it |
| `2026-11-16-chat-share-obs-fixes` OOM read (OB-113 deploy half) | first `cause=exited_137`, or an edit of `portal_ready` | **conditional:** fires if `portal_ready` is edited to run daily; take: out of scope (OOM is theme B, OB-259), recorded as carried to `fix:portal-error-counting` |
| `2026-11-13-portal-login-readiness` OB-46 / `2026-11-23-portal-error-alarms` re-deferred OB-46 (hang before first healthy check) | a hang seen in the journal | **not fired** |
| `2026-11-11-audit-fixes-batch` #30 (next change to `step`) and #36 (`HARDEN` flags) | next change to `step` / hardened flags | **not fired** (no `step`/`HARDEN` edit planned); re-checked at impl-review |
| `2026-11-13-portal-proc-lookup` #1 (`ai-digest-run.test.ts` fixture cleanup) | next edit of `ai-digest-run.test.ts` | **fires, already closed in substance** (`afterAll` removes only `made[]`, per its own note) |
| `db-offsite-backup` #4 / `portal-login-readiness` / `portal-readiness-classify` / `audit-fixes-ob158` „backup keys in `cmd_status`” | next `cmd_status` edit | **fires, already met** (`cmd_status` prints `backup_timer=`, `backup_ok_age=`, `pull_ok_age=`; closed by silent-fallback-alarms) — mark closed in this change's follow-ups file |
| `2026-11-13-portal-backup-watch` #1 (check intro digest-oriented) | next edit of `notify-failure` | **fires, already met** (intro names portal/backup/engine db/older image; closed by engine-store-faults); OB-249 refines it |

## Autonomous decisions

- **All eight findings in scope, OB-258 split.** Each holds by symbol at `9368768`. The readiness read moves into the daily
  run here; the `db error` line count and the cookie-presence caller class go to `fix:portal-error-counting`, whose OB-257
  `portal_faults=` class lists `db error` and `db=unavailable` already — one counter change in one place, not two edits of
  `portal_errors_line`'s greps in two PRs. A broken `portal.db` is caught here by readiness `db=` within a day, which closes
  the HIGH's „up to a week” half. Rejected: counting the four `db error` heads here (duplicate seam rows and threshold
  `[human]` rows across two changes). Would change: `fix:portal-error-counting` being dropped or reordered before this
  change → take the count here.
- **The daily run becomes the guardian (audit § 6 item 1), the check timer stays weekly unless research shows a cheap
  daily elapse.** The daily run checks `ai-digest-check.timer` + `ai-digest-friday.timer`, readiness and landing. A dead
  *daily* timer cannot be caught by the daily run itself; the only same-server watcher is the check. Chosen direction for
  research: compare (a) a second `OnCalendar` daily elapse of `ai-digest-check.timer` running only liveness (no
  `check-sent`) on Sat–Thu vs (b) leaving it to Friday + the Pi pull (out with OB-248). Rejected now: a new third timer
  unit (one more unit to install, enable and watch). Would change: research measuring the Mon–Thu branch rework as larger
  than a slice phase → (b) with a follow-up tied to OB-248.
- **New daily liveness reasons proposed ADVISORY** (`guardian-timer`, `portal-ready`, `portal-landing`, `stamp-failed`):
  a non-advisory reason withholds `last-daily-ok`, so a portal or timer fault would also raise a false `daily-stamp`
  („engine dead”) on the check. Advisory still mails „ostrzeżenie” every morning. Class and wording are `[human]` rows.
  Rejected: alarm class (wrong diagnosis on the next check). Would change: the owner wanting a non-advisory class → a
  separate „alert but keep stamp” class in `only_advisory_reasons`.
- **Readiness in the daily run without `?smtp=1`.** The daily `check-mail` step already verifies SMTP; a second SMTP verify
  per day adds nothing. Would change: research finding the readiness verdict differs without the SMTP line in a way the
  parser cannot tolerate.
- **Landing in the daily run reuses `ad-ops-root`'s JS through a shared fixture** and skips the call when `ready=unknown`
  (landing-gates F10 adopted). Rejected: reading `/` from the host through Caddy (domain-free config, public 404s on
  health, host network not guaranteed). Would change: research showing a cheaper single `docker exec` that returns both
  readiness and landing words.
- **`unknown` is never clean** (OB-251/OB-252/OB-256): one helper for systemctl reads; `portal_errors=unknown` and
  `deploy=unknown` leave a stamp or a reason. Thresholds (e.g. two consecutive `unknown` nights) are `[human]` rows.
- **Next step `/10x-research`** (not `/10x-plan`): the check-timer route, the daily time budget, the landing guard on the
  server and the reasons-line route into the mail must be measured in code before planning.
