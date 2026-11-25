---
date: 2026-11-24T19:36:11+01:00
researcher: Claude (autonomous run 2026-11-24-audit-fixes-3, /10x-research step)
git_commit: 681a993911138a912ef3d647f225f04182fa4c02
branch: feat/daily-guardian
repository: ai-digest
topic: "daily-guardian: who watches the check timer, where readiness and landing run daily, and 'empty = clean' in the wrapper"
tags: [research, deploy, ai-digest-run, ad-ops-root, run-notify-failure, timers, readiness, landing]
status: complete
last_updated: 2026-11-24
last_updated_by: Claude (autonomous run 2026-11-24-audit-fixes-3)
---

# Research: daily-guardian

**Date**: 2026-11-24T19:36:11+01:00 · **Git Commit**: `681a993` · **Branch**: `feat/daily-guardian` · **Repository**: ai-digest

Anchors are file + symbol (run contract: never line numbers). Audit cited as „(11-24)” =
`context/audits/observability/2026-11-24_0510-scheduled-alarms-portal-errors-landing-deploy-checks.md`.

## Research Question

From `change.md` („Facts research must settle”, decisions, fired follow-ups) for the eight in-scope findings (11-24)
OB-247, OB-258 (readiness half), OB-266, OB-249, OB-251, OB-252, OB-256, OB-250:

1. Daily vs Friday-only `ai-digest-check.timer`: what a daily elapse would cost (`mode_check` Mon–Thu branch) and who
   catches a dead *daily* timer.
2. The daily run's time budget for readiness + landing `docker exec` (and the check's budget, if they go there).
3. A server-side replacement for `scripts/prod-verify.sh` `ships_landing` (git is not on the server).
4. How the landing JS stays one copy across `deploy/ops/ad-ops-root` and the wrapper.
5. How a check `reasons=` line reaches `src/core/run-notify-failure.ts`.
6. Schema impact (none expected), UI impact (none expected), new mail sentences (DESIGN-GAP), phase shape.

## Summary

- **Recommended route (R1): make `ai-digest-check.timer` daily (`OnCalendar=*-*-* 09:15 Europe/Warsaw`) and let the
  daily run watch the check and Friday timers.** With a daily check, readiness (`portal_line` → `portal_ready`) is
  already read every day by existing code (closes the OB-258 readiness half with no new parser), the landing word is
  added to `portal_line` as one more check reason (OB-266), a dead daily timer is caught within ≤ 24 h by the check's
  existing `timer_line ai-digest-daily.timer` and within ≤ 48 h + 1 check by `daily_ok` (OB-247), and every check reason
  is a plain alarm (exit 1), so the `last-daily-ok` / advisory-class conflict that `change.md` worried about does not
  arise for readiness and landing. The daily run gains only cheap `systemctl` reads for `ai-digest-check.timer` and
  `ai-digest-friday.timer` (the watcher's watcher). Both timers dead at once stays uncaught on the server (Pi side,
  OB-248, out of scope) — runbook § 15 already records that the check's own timer is unwatched as a known weakness.
- **Alternative (R2, the `change.md` default):** keep the check weekly and add readiness + landing to `mode_daily` as
  advisory reasons. Fits the daily budget too, but duplicates `portal_line`'s wait loop in the daily mode, needs a new
  advisory class decision per reason, and still leaves a dead daily timer silent until Friday. Kept as the fallback if
  the owner rejects daily check mails (`[human]` row).
- **Budgets:** daily worst case ≈ 10 160 s of 10 800 s (`TimeoutStartSec=3h`), ≈ 640 s headroom — R2's +125 s fits.
  Check worst case is documented as 580 s of 600 s; adding the landing `docker exec` (timeout 15) makes 595 s, so R1
  must raise `ai-digest-check.service` `TimeoutStartSec` to `11min` (and the pin in `units.test.ts`) and re-state the sum.
- **`ships_landing` on the server:** read the image's own prerendered landing inside the container —
  `/app/portal/.next/server/app/landing.html` contains the landing needle exactly when the image ships the Signal
  landing header (verified on the local build at `681a993`). One extra branch in the landing JS returns a new word
  (e.g. `predates`) that never alarms. Plus: only when `img=current` and `ready` is not `unknown` (landing-gates F10).
- **One landing JS copy:** byte-equality seam test (the wrapper's `landing_js` literal must equal `ad-ops-root`'s,
  extracted like `ad-ops.test.ts` `landingJs()` already does), plus `scripts/landing-needle.test.ts` gains the wrapper
  as a reader. A TS fixture module is not needed for a single literal.
- **Reasons into the mail (OB-249):** `mode_alert` already pipes the failed invocation's journal into `notify-failure`;
  a new `run: mode=check alert=<yes|no>[ reasons=<list>]` line before `finish` is read by a `CHECK_REASONS_LINE_RE` +
  `lastTokens` exactly like `FRIDAY_REASONS_LINE_RE`.
- **Schema: none** (stamps are files in `/opt/ai-digest`; no `src/core/db/**` change). **UI/routes: none** →
  `Full e2e in phase gate: no` for every phase. **Engine image: affected** (`src/core/run-notify-failure.ts` only; no new
  `src/core` import of `deploy/` or `src/lib`, so no `Dockerfile` copy change expected).

## Detailed Findings

### 1. Timers and who watches whom (OB-247)

- `deploy/systemd/ai-digest-check.timer`: one `OnCalendar=Fri *-*-* 09:15 Europe/Warsaw`, `Persistent=true`. Daily
  timer `05:00`, Friday `06:00` + `07:30`, backup `03:30` (all four `.timer` files read).
- `deploy/systemd/ai-digest-run.sh` `mode_check`: `timer_line ai-digest-daily.timer || check_fail daily-timer`,
  same for `friday`, `backup` only when enabled; never `ai-digest-check.timer` (inspected function, whole body).
- `mode_daily`: the only `systemctl` read is `is-enabled ai-digest-backup.timer` (whole body inspected).
- `deploy/README.md` § 15 (bullet „Niezależna kontrola (`check`) działa na tym samym VPS…”): „jej własny timer nie
  jest nikim monitorowany. To świadomie słabsze niż literalny FR-012” — an accepted weakness, follow-up in
  `context/archive/2026-11-11-automatic-friday-run/follow-ups/review-fixes.md`. This change narrows it (R1: mutual watch).
- Cost of a daily check elapse (R1), measured in code:
  - `mode_check` weekday branch: Fri–Sun `step check-sent`, Mon–Thu `step check-sent-previous … --previous` then a
    `late:` (rc 0) or `missed:` (rc 1) line. With a daily elapse every Mon–Thu run would print `late: … after the Friday
    slot` though nothing was late. Rework = reword the rc 0 line to a neutral fixed word (proposal:
    `run: mode=check previous=sent`) and keep `missed:`; the decision logic is unchanged (Sat/Sun ask the current
    week, Mon–Thu the previous one). Consumers of the `late:` text: `deploy/systemd/ai-digest-run.test.ts` and
    `deploy/README.md` § 15 only (grep over `deploy src scripts`); no TS parser.
  - `weekday_gate` is used by `mode_friday` only (grep: one call site), so it is unaffected.
  - Chat: the check writes the `run-active` marker under `lock` (`write_marker`), so chat is refused while it runs
    (≤ 10–11 min) every day instead of Fridays. `src/core/chat/guards.ts` `QUIET_WINDOWS` has the 09:05–09:30 window
    with `friday: true` and its comment says „Mirrors `deploy/systemd/*.timer`”; no test binds it to the timer (grep
    for `QUIET_WINDOWS` in `*.test.ts` under `src deploy`: none). The marker already protects the check; recommendation:
    leave `QUIET_WINDOWS` unchanged (no portal behaviour change) and fix only the comment.
  - Manual run: `mode_manual` refuses when any of `daily friday check backup` timers elapses within the window
    (`MANUAL_WINDOW_FETCH=1200`, `MANUAL_WINDOW_BUILD=600`) — a daily 09:15 elapse makes 08:55–09:15 a daily refusal
    window (`schedule-soon`), today Friday-only. Visible in the portal as the existing refusal copy; no copy change.
  - Mail volume: an unfixed check alarm (e.g. `older-image`, `portal`) mails every morning instead of every Friday.
    Owner-facing → `[human]` row.
  - `src/core/status/schedule.ts` `SCHEDULE` mirrors only daily + Friday (`dailyAt`, `fridayAt`); unaffected.
  - Runbook § 15 table row `ai-digest-check.timer | piątek 09:15` and § 15 enable/`list-timers` notes change; § 17
    line „piątkowa kontrola … liczy kopię” wording.
- Who catches what under R1: daily timer disabled/inactive → check `daily-timer` next 09:15; daily timer enabled but not
  firing → check `daily-stamp` once `last-daily-ok` > 48 h; check timer dead → daily `guardian-timer` (new); Friday timer
  dead → both daily (new) and check (existing `friday-timer`); daily *and* check both dead → nothing on the server (OB-248).

### 2. Time budgets

- Daily (`ai-digest-daily.service` `TimeoutStartSec=3h` = 10 800 s): `lock 1800` + steps `check-mail 120`,
  `fetch 900`, `transcripts 3600`, `summarise 3600` (= 8 220 s) + `step`'s `timeout --kill-after=30` × 4 (120 s) +
  `record_run` 20 s (its own comment) ≈ 10 160 s → ≈ 640 s headroom (inferred from the timeouts in `mode_daily`,
  `step`, `record_run`; the daily mode has no written sum like the check's). R1 adds two `timer_line` pairs
  (`systemctl`, sub-second). R2 would add `portal_line`'s wait (12 × 5 s = 60 s) + readiness `timeout 50` (or 15 without
  `?smtp=1`) + landing `timeout 15` ≤ 125 s → fits either way. `portal_errors_line` already spends ≤ 20 s.
- Check (`ai-digest-check.service` `TimeoutStartSec=10min`): `mode_check` comment states 300 + 120 + 30 + 60 + 50 + 20 =
  580 s with 20 s left for inspect/`systemctl`. Adding the landing exec (15 s) → 595 s, 5 s margin: too thin.
  Recommendation: `TimeoutStartSec=11min` (660 s) in the unit and in `deploy/systemd/units.test.ts` (pins `10min`),
  comment re-summed to 595 s. Alternative: drop readiness to `?smtp=1` only on Fridays with a 15 s timeout on other days
  (−35 s) — more branching, not recommended.
- The check waits ≤ 300 s for the lock (`lock 300`); daily worst case ends 08:00 (05:00 + 3 h) and Friday 06:00/07:30 with
  `TimeoutStartSec=2h` can run to 09:30, an existing Friday-only overlap unchanged by R1. On other days a manual run
  (`ai-digest-manual.service` `TimeoutStartSec=25min` = 1 500 s) is refused by `mode_manual` within 1 200 s of the
  check's next elapse (`MANUAL_WINDOW_FETCH`), so one that started earlier can hold the lock at most 1 500 − 1 200 = 300 s
  past 09:15 — exactly the check's `lock 300` wait (inferred from the two bounds, not measured; the plan should keep
  `MANUAL_WINDOW_FETCH ≥ 25 min − 300 s` as an invariant or note the edge). A `lock busy` check `die`s with exit 3 (alert).

### 3. Readiness daily (OB-258 readiness half)

- `portal_line` already: waits on `activating`/`starting`, compares the image with `$IMAGE:$TAG`, calls `portal_ready`
  (`?smtp=1`, `timeout 50`) only when `active`+`healthy`+`current`, and returns non-zero unless `ready == yes` →
  `check_fail portal`; it also sets `PORTAL_ENGINE_DB`… which give `engine-db`, `runs-db`, `chat-db`, `share-db`,
  `chat-config`. Under R1 none of this changes; only the timer frequency does.
- `?smtp=1` daily is one SMTP verify per day from the portal container besides the daily `check-mail` step: harmless,
  and it keeps one readiness vocabulary (the `smtp=` rows of `deploy/readiness-fixtures.ts` stay wrapper-only).
- Under R2 the daily run would need the same `portal_line` (it prints `mode=check` literally — it would need `$MODE`)
  and a class per reason; that is the extra cost R1 avoids.
- The `db error` line count and cookie-presence caller class stay with `fix:portal-error-counting` (change.md decision;
  unchanged by this research).

### 4. Landing daily and the server-side guard (OB-266)

- `deploy/ops/ad-ops-root` `portal_landing`: JS literal `landing_js` fetches `/` with `redirect:"manual"`, classifies
  `status_<n>` / `shared_cache` / `no_marker` / `ok`; the shell re-validates the word against
  `^(ok|no_marker|shared_cache|unknown|status_[0-9]{3})$`. `portal_state` calls it whenever `tag != none` — even when
  readiness is `unknown` (that is landing-gates F10).
- `scripts/prod-verify.sh` `ships_landing`: `git show <want>:src/app/landing/landing-header.tsx` must contain
  `className="login" href="/login"` and `<want>:src/proxy.ts` `private, no-store`; failing word + ships → exit 1,
  else a notice. Git is not available on the server.
- Server-side equivalent: the standalone build contains `.next/server/app/landing.html`, and at `681a993` it contains
  the needle `<a class="login" href="/login"><span>Zaloguj</span>` (1 match in `.next/server/app/landing.html` and in
  `.next/standalone/.next/server/app/landing.html`); the `Dockerfile` copies `.next/standalone` to `/app/portal`, so the
  path in the container is `/app/portal/.next/server/app/landing.html` (the portal runs with `-w /app/portal`). Adding
  `require("fs").readFileSync(".next/server/app/landing.html","utf8").includes(NEEDLE)` (catch → false) to the JS gives
  „the image ships the Signal landing header”. A failing word on an image without it becomes a non-alarm word
  (proposal `predates`). Not covered: the proxy half (`private, no-store`, landing-gates #115, 2026-11-23); an image
  between 0141de2 (Signal header, 2026-11-22) and #115 would give `shared_cache` and alarm — it could only run after a
  rollback, which `older-image` already alarms, so the residual is accepted (inferred; documented in the plan).
- Guard conditions for the wrapper (adopting F10): call landing only when `ready` is `yes` or `no` and `img=current`;
  reason `portal-landing` for `status_<n>|shared_cache|no_marker`; `unknown` = no reason (the check already alarms
  `portal` whenever readiness is not `yes`).
- `ad-ops-root` `portal_state` must accept the new word in its re-validation regex, or `predates` prints `unknown`
  (harmless but loses information); `prod-verify.sh` treats any unknown word as a notice (`else` branch) — no edit
  required there. Editing `portal_state` fires landing-gates F10 for `ad-ops-root` too: apply the same `ready`-skip.

### 5. One landing JS (shared fixture question)

- `deploy/ops/ad-ops.test.ts` `landingJs()` extracts `local landing_js='…'` from `ad-ops-root` and runs it against stub
  servers (stubs `STUB_LANDING_OUT`/`STUB_LANDING_EXIT`). `scripts/landing-needle.test.ts` pins the needle in
  `scripts/portal-local.sh`, `scripts/image-smoke.sh`, `deploy/ops/ad-ops-root`.
- `deploy/readiness-fixtures.ts` is the model for *parsers* (fixtures both test files loop over). For one JS literal,
  the cheapest drift guard is a seam test asserting the wrapper's `landing_js` equals `ad-ops-root`'s byte for byte,
  plus the wrapper added to `landing-needle.test.ts`'s reader list; the word-validation regexes get one shared row list
  (e.g. a `LANDING_WORDS` export in a `deploy/landing-fixtures.ts`, not imported by `src/core`, so no `Dockerfile` copy).

### 6. Check reasons into the mail (OB-249)

- `mode_check` ends `if [[ -n "$RUN_REASONS" … ]] WORST=1; finish "$WORST"` with no reasons line; `record_run` sends
  `RUN_REASONS` to `runs.db` only. `SYSTEMCTL_UNKNOWN` → `check_fail systemctl-unknown` prints nothing.
- `mode_alert` pipes `journalctl _SYSTEMD_INVOCATION_ID=<id>` of the failed unit into `notify-failure`; `runNotifyFailure`
  keeps up to 50 dropped-head `run: ` lines (`HEAD_LINES`) and parses the daily (`DAILY_ALERT_LINE_RE`) and Friday
  (`FRIDAY_REASONS_LINE_RE`) lines with `lastTokens`. A `CHECK_REASONS_LINE_RE`
  (`^run: mode=check alert=(?:yes|no)(?: reasons=(…))?$`) plus one branch for `ai-digest-check.service` is the same
  shape. `INTRO["ai-digest-check.service"]` says „powody w linii `run: mode=check` poniżej” — true once the line exists.
- Recommended mail shape: intro unchanged + one appended sentence listing the tokens (DESIGN-GAP below); no per-reason
  map (16+ check tokens; a map adds 16 `[human]` sentences for little gain).

### 7. „Empty = clean” (OB-251, OB-252, OB-256) and stamps

- Empty `systemctl is-enabled` handling today: `mode_daily` (backup) and `mode_check` (backup) and `manual_path_line`
  treat empty as `systemctl-unknown`; `portal_line` (empty → `not-enabled` or `after-setup`), `timer_line` (prints
  `enabled=unknown`, then fails as `daily-timer`/`friday-timer`/`backup-timer`), `portal_errors_line` (empty → `return 0`,
  silent) do not. One helper (`unit_enabled <unit>` → word or `unknown`, setting `SYSTEMCTL_UNKNOWN`) used by all six
  readers + the new daily `timer_line` calls; daily maps it to the advisory `systemctl-unknown` once, check to
  `check_fail systemctl-unknown` once (existing tests „two empty answers in one check name systemctl-unknown once”).
  Note: `ad-ops-root` has the same idea as `unit_word` (empty → `unknown`).
- `portal_errors_line` `unknown` (journal read failed or > 20 s): no stamp, no reason. Proposal: stamp
  `portal-errors-unknown-since` written on `unknown` (if absent), removed on a counted night; the check alarms
  `portal-errors-unknown` when it is ≥ 48 h old (two nights), like `settings-store-since`/`settings-store-repeat` (72 h).
  Threshold is a `[human]` row. Only when the portal unit is enabled.
- `deploy_line` `deploy=unknown` → `return 0`. `deploy/ops/install-ops.sh` seeds `deploy-history` from `PREV_TAG`/`APP_TAG`
  and `ad-deploy-root` appends on every deploy, and the check runs only after `resolve_tag` accepted an `APP_TAG`; so
  a missing/unreadable history on a server where the check runs is a fault → reason `deploy-unknown` (class `[human]`).
- `write_stamp`: `mktemp … || return 0`, `mv -f … || rm -f`, no line; the inline `last-daily-ok` writer in `mode_daily`
  already `die`s on failure; `last-record-failed` is written inline in `record_run` with `|| true`. Proposal: on failure
  print `run: mode=$MODE stamp=failed name=<basename>` and add `stamp-failed` (daily: advisory; check/friday: reason).
  Follow-up wrapper-alarm-gaps F4: `mv -fT` for `write_stamp`, the `last-daily-ok` writer and the backup stamp writer
  (`publish_backup`/`mode_backup` — the plan names the exact one).

### 8. `ad-ops` visibility (OB-250)

- `cmd_runs` keeps only `^${TS}run: mode=${m} ` per mode with tails daily 30 / check 14 / friday 12 / backup 8 / alert 6 /
  manual 10; `timer_line` prints `run: timer=…` (no `mode=`) → never shown. Fix at the source: `timer_line` prints
  `run: mode=$MODE timer=…` (consumers of `run: timer=`: `ai-digest-run.test.ts` and `deploy/README.md` §§ 15, 17 only).
- Tail sizing under R1: a daily check emits ~10–14 lines per run, so `check:14` would show one run; proposal check:40 (≈ 3
  runs) and daily:40 (the daily gains a timer line pair and possibly stamp lines). Counting in runs instead of lines
  would need a run delimiter in a sed pipeline — not worth it.
- `cmd_status` prints `backup_timer=`, `backup_ok_age=`, `pull_ok_age=` via `stamp_age`; add `daily_ok_age=`
  (`last-daily-ok`, owner 0), `settings_store_since_age=`, `record_failed_age=` (`last-record-failed`), and the new
  `portal_errors_unknown_since_age=`; `check_timer=`/`friday_timer=` words via `unit_word`. `prod-verify.sh` reads none.
- Follow-up 2026-11-15-portal-audit-fixes F4 (`docker:` head): `cmd_runs` already prints only
  `docker: Error response from daemon` or `docker: other` — met; close it.

### 9. New reasons and their class (all `[human]` rows)

| Reason | Where | Proposed class | Why |
|---|---|---|---|
| `guardian-timer` (check or Friday timer not enabled+active) | daily | advisory | non-advisory withholds `last-daily-ok` → false `daily-stamp` next check; advisory still mails every morning. Audit (11-24) OB-247 suggested non-advisory — deviation recorded |
| `portal-landing` | check (R1) | alarm (check exit 1) | every check reason is an alarm; no stamp interaction |
| `deploy-unknown` | check | alarm | `older-image` protection (OB-213) silently off otherwise |
| `portal-errors-unknown` | check (stamp ≥ 48 h) | alarm | mirrors `settings-store-repeat` |
| `stamp-failed` | daily / check / friday | advisory in daily, alarm elsewhere | daily: same reasoning as `guardian-timer` |
| `systemctl-unknown` (widened readers) | both | unchanged (advisory daily, alarm check) | policy 2026-11-24 |

`only_advisory_reasons` (wrapper) and `ADVISORY_REASONS` (`run-notify-failure.ts`) must gain `guardian-timer` and
`stamp-failed` together (seam test in `ai-digest-run.test.ts` reads the case list).

## DESIGN-GAP proposals (mail only; no portal UI)

Exact Polish text recommended; each a `[human]` row in the plan:

- `ADVISORY_SENTENCE["guardian-timer"]`: „Timer kontroli (`ai-digest-check.timer`) albo piątkowego runu nie jest włączony
  i aktywny (linia `run: mode=daily timer=`) — codzienna kontrola albo wysyłka digestu nie ruszy; runbook § 15.”
- `ADVISORY_SENTENCE["stamp-failed"]`: „Nie udało się zapisać stempla w /opt/ai-digest (linia `stamp=failed`) — pełny
  dysk albo system plików tylko do odczytu; kolejne alarmy mogą milczeć.”
- `ADVISORY_SENTENCE["systemctl-unknown"]` (widened, replaces an accepted sentence): „systemctl nie odpowiedział o stanie
  timera lub jednostki (linia z `unknown`) — stan timerów, portalu, kopii albo ręcznego przebiegu nieznany.”
- Check mail, appended after `INTRO["ai-digest-check.service"]` when the reasons line exists: „Powody: <lista>.”
  (tokens joined by „, ”). Intro text itself unchanged except „wyłączony timer” already covers the check timer.
- Under R1 the check intro is no longer Friday-only in practice; it never said „piątek”, so no change needed.
- R2 only (if chosen): `portal-ready` „Portal nie jest gotowy (linia `run: mode=daily portal=`): baza, konfiguracja albo
  czat — szczegóły w `ssh ad-ops status`, runbook § 16.” and `portal-landing` „Wizytówka pod / nie odpowiada jak trzeba
  (linia `run: mode=daily portal_landing=`); runbook § 16.”

## Proposed phase shape (for `/10x-plan`)

All phases: `Full e2e in phase gate: no` (no rendered UI, no route change). Shell work is test-led through the wrapper
harness (`deploy/systemd/ai-digest-run.test.ts` stubs `systemctl`, `docker`, `journalctl`, `date`, `mktemp`) and the ops
harness (`deploy/ops/ad-ops.test.ts`).

1. **Empty ≠ clean helper + stamp writes** (tdd) — `unit_enabled` helper in all readers (`portal_line`, `timer_line`,
   `portal_errors_line`, backup reads, `manual_path_line`), `write_stamp` failure line + `stamp-failed`, `mv -fT` (F4),
   `timer_line` → `run: mode=$MODE timer=`. OB-251, OB-256, OB-250 (line half).
2. **Daily check timer + daily guardian reads** (tdd) — `ai-digest-check.timer` daily, `TimeoutStartSec=11min`,
   `units.test.ts` pins, Mon–Thu `previous=sent` line, `mode_daily` reads check + Friday timers → `guardian-timer`;
   `QUIET_WINDOWS` comment only. OB-247, OB-258 readiness half (by frequency).
3. **Landing in the check + shared landing JS** (tdd) — `ships` branch in the JS (`landing.html` needle → `predates`),
   wrapper `portal_line` calls it under `ready∈{yes,no}` + `img=current`, reason `portal-landing`, byte-equality seam
   test, `ad-ops-root` regex + F10 skip, `landing-needle.test.ts` reader. OB-266.
4. **Unknown streaks + check reasons line + mail** (tdd) — `portal-errors-unknown-since` stamp and check reason,
   `deploy-unknown`, `run: mode=check alert= reasons=`, `CHECK_REASONS_LINE_RE` + „Powody:” in `run-notify-failure.ts`,
   `ADVISORY_REASONS`/`only_advisory_reasons` + sentences. OB-252, OB-249. (Image-affecting: impl-review builds the image.)
5. **`ad-ops` status/runs + runbook** (impl) — `cmd_status` ages and timer words, `cmd_runs` tails, `deploy/README.md`
   §§ 15–17 (timer table, reasons, reinstall note), AGENTS.md lines, follow-ups file closures. OB-250.

## Code References

- `deploy/systemd/ai-digest-run.sh` — `mode_daily`, `mode_check`, `timer_line`, `stamp_line`, `portal_line`,
  `portal_ready`, `portal_errors_line`, `deploy_line`, `write_stamp`, `settings_alerts`, `only_advisory_reasons`,
  `record_run`, `die`, `finish`, `weekday_gate`, `mode_alert`, `mode_manual` (timer window loop), `write_marker`.
- `deploy/systemd/ai-digest-check.timer`, `ai-digest-check.service` (`TimeoutStartSec=10min`, `After=`),
  `ai-digest-daily.service` (`TimeoutStartSec=3h`), `deploy/systemd/units.test.ts` (timer `OnCalendar` and timeout pins).
- `deploy/ops/ad-ops-root` — `portal_state`, `portal_ready`, `portal_landing` (`landing_js`), `unit_word`, `stamp_age`,
  `cmd_status`, `cmd_runs`.
- `deploy/ops/ad-ops.test.ts` `landingJs()`; `scripts/landing-needle.test.ts` `NEEDLE`; `deploy/readiness-fixtures.ts`.
- `scripts/prod-verify.sh` `ships_landing`, landing rule block.
- `src/core/run-notify-failure.ts` — `INTRO`, `ADVISORY_REASONS`, `ADVISORY_SENTENCE`, `FRIDAY_REASONS_LINE_RE`,
  `lastTokens`, `runNotifyFailure`.
- `src/core/chat/guards.ts` `QUIET_WINDOWS`; `src/core/status/schedule.ts` `SCHEDULE`.
- `deploy/ops/install-ops.sh` (`HISTORY_FILE` seed), `deploy/ops/ad-deploy-root` (deploy-history append).
- `Dockerfile` (`COPY --from=portal-build /app/.next/standalone /app/portal`).

## Architecture Insights

- The wrapper's split is: daily = engine work + advisory hygiene (must keep `last-daily-ok` meaningful), check =
  liveness alarms (exit 1). Putting liveness reads into the check and running it daily preserves that split; putting
  them into daily forces advisory classes onto alarms.
- Every free-text boundary is a fixed-word re-validation in shell (`portal_landing`, `portal_ready`, `unit_word`);
  new words (`predates`, `unknown`, `stamp=failed`) must be added to every validating regex and to `cmd_runs`' grep
  set implicitly (they are `run: mode=` lines, so they already pass).

## Historical Context (from prior changes)

- `context/archive/2026-11-11-automatic-friday-run/follow-ups/review-fixes.md` — off-server check as follow-up (cited by
  runbook § 15); still Pi side.
- `deploy/README.md` § 15 records owner policy: advisory set `settings-store`, `pull-stamp`, `settings-lost`,
  `systemctl-unknown`, `backup-stamp`, `portal-errors` (supported by `only_advisory_reasons` at `681a993`).
- Audit (11-24) § 6 item 1 recommends the daily run as guardian with a non-advisory reason — partially followed: R1 keeps
  the daily run as the watcher of the check timer, but moves readiness/landing frequency through the check.

## Related Research

Not applicable (no earlier `research.md` under `context/changes/` or `context/archive/` covers these symbols; glob
`context/changes/*/research.md` returned none).

## Open Questions (→ `[human]` rows, not research gaps)

- R1 (daily check, daily alarm mails while unfixed) vs R2 (weekly check, daily advisory readiness/landing).
- Class and wording of `guardian-timer`, `stamp-failed`, `deploy-unknown`, `portal-errors-unknown` (+ its 48 h bound),
  `portal-landing`; widened `systemctl-unknown` sentence; „Powody:” line.
- Residual: an image between the Signal header (2026-11-22) and the proxy `private, no-store` (#115, 2026-11-23) after a
  rollback alarms `portal-landing` alongside `older-image` — accept.

## Autonomous decisions

- **Researched locally, no sub-agents.** The scope is one shell wrapper, one ops script, one TS module and their tests;
  sequential reading by symbol was cheaper than fan-out. Would change: a scope spanning the portal app or archives.
- **Recommend R1 over `change.md`'s R2 default.** Chosen because it reuses `portal_line` unchanged, makes readiness and
  landing alarms (no advisory-class conflict with `last-daily-ok`), and catches a dead daily timer in ≤ 48 h instead of
  ≤ 7 days, at the cost of a reworded Mon–Thu line, an 11-min unit timeout and daily (not weekly) alarm mails.
  Rejected R2 as default (duplicated wait loop, `mode=check` literals in `portal_line`, new advisory classes). Would
  change: the owner refusing daily check mails, or the daily check's lock collisions proving frequent in the journal.
- **`QUIET_WINDOWS` left as is** (comment only): the `run-active` marker already pauses chat during the check. Would
  change: an owner wish for a predictable daily chat pause.
- **Server-side `ships_landing` = prerendered `landing.html` needle**, not image age or a git stamp in the image. Would
  change: the landing becoming dynamic (no prerendered HTML) — then a build-time marker file is needed.
