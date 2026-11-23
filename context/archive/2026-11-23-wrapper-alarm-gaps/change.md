---
change_id: wrapper-alarm-gaps
title: Luki alarmów wrappera i silnika — odbiorcy, magazyn ustawień, ścieżka ręczna, kopie
status: archived
archived_at: 2026-11-23T22:06:06Z
created: 2026-11-23
updated: 2026-11-23
archived_at: null
---

## Notes

NON-ROADMAP change `fix:wrapper-alarm-gaps` (run `2026-11-23-audit-fixes-2`, first of three changes, before
`fix:portal-error-alarms` and `fix:landing-gates`), branch `feat/wrapper-alarm-gaps`, cut from `main` at `a3d0cd7`
(merge of PR #112). No roadmap item, so no roadmap lookup and no roadmap status edit.

### Source (verbatim from the run contract header)

Owner request 2026-11-23 „scal #111 i #112, potem kolejny run z poprawkami”; batch review of the open observability
findings per the maintainer's batching rule.

> `fix:wrapper-alarm-gaps` — engine, wrapper and ops alarms: audit 2026-11-18
> (context/audits/observability/2026-11-18_2307-recipients-test-mail-silent-fallback-alarms.md): OB-213 (HIGH, rollback
> to a pre-S-09 image silently narrows recipients to MAIL_TO), OB-214 (list_missed + runbook step), OB-219 (settings=
> alarm on anything but ok|absent, configured-store marker), OB-220 (orphan=yes alarms even when the path unit is
> active), OB-222 (rejected positions, no addresses), OB-225, OB-226, OB-227 (systemctl unknown as its own reason),
> OB-228 (snapshot age on pull_ok), OB-230 (mask stored recipients in failure mail); audit 2026-11-23 evening
> (context/audits/observability/2026-11-23_1923-portal-client-errors-engine-store-faults.md): OB-235 (escalate repeated
> settings-store), OB-238 (fault code reaches ssh ad-ops runs), OB-241 (describeDbError walks cause / AggregateError /
> NonError), OB-243 (runbook § 15 alert=no drift), OB-244 (CLI test-mail falls back to MAIL_TO on a store fault),
> OB-245 (store=no_root)

Audit ids repeat across reports, so every id below carries its report date: **(11-18)** = report
`2026-11-18_2307-…`, **(11-23e)** = report `2026-11-23_1923-…` (evening).

Binding privacy rule of the run: new or widened lines carry fixed words, counts, positions and ` | Name CODE` only
(`src/core/portal/log.ts` `describeDbError`), never an address, a message, a query string or user text.

### Findings checked against the repo now (`feat/wrapper-alarm-gaps` at `a3d0cd7`, 2026-11-23, after PR #109/#110)

| Finding | Repo now | Scope |
|---|---|---|
| OB-213 (11-18, HIGH) rollback to a pre-S-09 image: `send` ignores the stored list, mails `MAIL_TO` only, exit 0 | **partly mitigated, gap holds**: `deploy/systemd/ai-digest-run.sh` `deploy_line` + `check_fail older-image` in `mode_check` now alarm while production runs an older image than the newest deployed (the queued „older image” alarm shipped), but that names the image, not the recipients; `friday_alerts` still says „An old image prints no `recipients=` line, so it stays quiet” and adds no reason | **in scope** (Friday reason `recipients-ignored` when `send` ran and printed no `^send: recipients=` line while a stored list may exist; research decides how the wrapper knows a list is stored without opening `settings.db` — e.g. presence of `root/data/settings.db`, or a marker written by the new image) |
| OB-214 (11-18) store fault: week goes to `MAIL_TO`, gets `sent_at`; the list never gets it; no runbook step | holds: `src/core/run-send.ts` `runSend` prints `send: recipients=env … store=<w> \| Name CODE`, `floor = storeFault ? 1 : 0` gives exit 1 (mail), but `sendOneWeek`'s `sent` line has no `list_missed=` and `deploy/README.md` has no „resend to the list after the store is fixed” step | **in scope** (`list_missed=yes` on the `sent` line; runbook step `send <week>` after the store repair) |
| OB-219 (11-18) `daily_alerts` greps a deny-list `settings=(too_new\|unreadable)`; a new store word stays quiet; `absent` after configuration silently returns to the image prompt | holds: same grep in `daily_alerts`; `src/core/db/settings.ts` `readSettingsState` answers `absent` for a missing file, with nothing recording that a store once existed | **in scope** (alarm on anything but `ok\|absent`; „store was configured” marker so a later `absent` alarms; research picks the marker: wrapper stamp vs engine-side) |
| OB-220 (11-18) `manual_path_line`: with the unit `enabled` the verdict depends on `active` only; an orphan request older than 60 s while active is green | holds: `manual_path_line` `if [[ "$en" == enabled ]]; then [[ "$ac" == active ]]` ignores `orphan` | **in scope** (orphan alarms always, with a longer threshold for the active case because the check holds the run lock; research sizes it) |
| OB-222 (11-18) `recipients-rejected` does not say which list position was refused | holds: `sendOneWeek` counts `info.rejected.length` only (` rejected=<n>`) | **in scope** (`rejected_idx=<positions>` computed from the list order, no addresses; the wrapper regex `sent( .*)? rejected=[1-9][0-9]*$` must still match — research proves the field order) |
| OB-225 (11-18) `BUSY_RETRIES` = 2 each costing `busy_timeout` 5 s; no line says a retry happened | holds: `src/core/settings/effective.ts` `BUSY_RETRIES = 2`, loop silent; `summarise:` header has no retry count | **in scope** (small: `settings_retry=<n>` on the header only when > 0, plus the real ~15 s budget in the comment; header field order must keep the `settings=` grep and `settingsFaultTail` last — research) |
| OB-226 (11-18) `daily_alerts` returns at `rc >= 2` before the `settings=` grep, so summarise exit 2/124 after its header loses `settings-store` | holds: `if ((rc >= 2)); then add_reason "$name-exit$rc"; return 0; fi` precedes the grep | **in scope** (grep before the return) |
| OB-227 (11-18) `systemctl` itself failing: `manual_path_line` reads `unknown` and stays quiet without an orphan; daily `pull-stamp` treats the backup timer as not enabled | holds: `manual_path_line` maps empty output to `unknown`, then the not-enabled branch; `mode_daily` and `mode_check` test `is-enabled … == enabled` only | **in scope** (`unknown` as its own reason, e.g. `systemctl-unknown`; daily advisory or alert is a plan decision) |
| OB-228 (11-18) Pi acks the server's newest snapshot even when the server backup stalled, so `pull_ok` stays fresh | holds: `deploy/home/ai-digest-pull.sh` acks `target="${latest:-${newest:-}}"`; `mode_daily` checks only `pull-stamp`; `backup-stamp` (48 h) is checked only by `mode_check` | **in scope, server side** (daily reads `last-backup-ok` age next to `pull_ok`, or the newest snapshot age; preferred over a Pi script change, which needs a copy to the device — research decides) |
| OB-230 (11-18) failure mail masks only env values, not the stored recipient list | holds: `src/core/run-notify-failure.ts` masks `config.*` and `SECRET_ENV` only; no leak found (every `send:` line is already address-free) | **in scope, low** (second line of defence: mask `effectiveRecipients` list; research checks the alert container can read `settings.db` read-only and that a store fault there never blocks the mail) |
| OB-235 (11-23e) repeated advisory `settings-store` mails every morning, never escalates | holds: `mode_check` escalates `pull_ok` at 72 h only; no repeat count for `settings-store`; same as follow-up „OB-221 escalation half” of `2026-11-23-engine-store-faults` | **in scope** (check alarm when `settings-store` repeats: a first-warning stamp written by the daily run, or N of the last 7 daily records in `runs.db`; research picks the cheaper reader) |
| OB-238 (11-23e) the ` \| Name CODE` tails of `summarise: … settings=` and `send: recipients=env … store=` never reach `ssh ad-ops runs` | holds: `deploy/ops/ad-ops-root` `cmd_runs` passes only `^run: mode=` lines of tag `ai-digest-run` | **in scope** (the wrapper copies the code onto its own `run:` line, e.g. `store_fault=SQLITE_NOTADB`, or `cmd_runs` passes those two heads cut to `Name CODE`; research picks one) |
| OB-241 (11-23e) `describeDbError` descends one `cause` level, ignores `AggregateError`, names a non-Error throw `Error` | holds: `src/core/portal/log.ts` `describeDbError` → `describeOne(cause)` once | **in scope** (bounded cause walk to the first coded error, `errors[0]` for `AggregateError`, word `NonError`; shared by portal and engine lines, so tests on both sides) |
| OB-243 (11-23e) runbook § 15 and the `mode_friday` comment describe `alert=no reasons=recipients-store`, which cannot happen (`floor = 1`) | holds: `deploy/README.md` (Adresy digestu paragraph) and the comment above the reasons line in `mode_friday`; `run-send.ts` `floor` | **in scope** (fix the runbook and comment; keep or drop the `alert=no reasons=` branch — plan decides; `FRIDAY_REASONS_LINE_RE` in `run-notify-failure.ts` accepts both) |
| OB-244 (11-23e) CLI `test-mail` refuses with `reason=store` when `settings.db` is unreadable — exactly when `send` falls back to `MAIL_TO` | holds: `src/core/settings/test-mail.ts` `sendTestMail` returns `refused/store` before the `fallback: "env"` path for both sources | **in scope** (for `source: "cli"` fall back to `MAIL_TO` and print `store=<word> \| Name CODE`; the portal keeps refusing) |
| OB-245 (11-23e) missing root reads as `store=unreadable` without a tail | holds: `src/core/settings/recipients.ts` `effectiveRecipients` `settingsDbPath(env) === null` → `fallback(env, "unreadable")` | **in scope** (own word `no_root`; every reader of `store=` — `friday_alerts` grep, `FRIDAY_SENTENCE`, `test_mail` — learns it) |

Count: **16 in scope, 0 already fixed, 0 dropped.** OB-213 (11-18) is partly mitigated by the older-image check alarm
that shipped after the audit (`deploy_line`), recorded above; its recipients half stays. Not named by the contract and
already fixed since the audit: OB-229 (11-18, `cmd_runs` `daily:20` → now `daily:30`) — noted only.

### OB-230 (11-18) deferred by the plan (2026-11-23)

The run orchestrator forbids a read-write engine-root mount for the alert unit/container and any privilege widening for
this LOW second-line-of-defence finding. No clean read-only route exists: a `:ro` mount cannot open the WAL store
through `openDatabase`; SQLite `immutable=1` ignores un-checkpointed `-wal` pages (a just-saved list would be missed);
the wrapper never knows an address to pass. Every `send:` line is already address-free (the audit found no leak).
Count after the plan: **15 in scope, 1 deferred.**

Trigger: a read-only engine mount given to the alert container for another reason, or any engine line that can carry
recipient text.

### Migration

**None expected** for the engine track (`src/core/db/migrations/`) or any separate track. Markers (OB-219 configured
store, OB-235 first-warning) are expected as wrapper files under `/opt/ai-digest/` (like `last-record-failed`), not
schema; if research instead puts a marker into `settings.db` or `runs.db`, that is a forward-only migration on a
separate track and must be tolerated by the previous image (profile § 4) — the plan states it.

### `deploy/` changes and reinstall

**Yes.** `deploy/systemd/ai-digest-run.sh` (`friday_alerts` OB-213, `daily_alerts` OB-219/OB-226, `manual_path_line`
OB-220/OB-227, `mode_daily` OB-227/OB-228, `mode_check` OB-235, `run:` code copy OB-238, comment OB-243),
`deploy/ops/ad-ops-root` (`cmd_runs` OB-238 if that route is chosen; `cmd_status` if new keys), shared fixtures and
`deploy/**/*.test.ts`, runbook `deploy/README.md` §§ 15, 17, 18 (OB-214 step, OB-243 drift). `deploy/home/ai-digest-pull.sh`
only if research rejects the server-side OB-228 route (then the Pi copy is a manual step in the same sitting).
Per the standing owner rule Claude reinstalls `deploy/` after the verified deploy (runbook § 15), **never in the Friday
05:00–09:15 Warsaw window**. Engine-side files (`run-send.ts`, `run-notify-failure.ts`, `test-mail.ts`,
`recipients.ts`, `effective.ts`, `run-summarise.ts`, `log.ts`) ship in the image; per the run's binding lesson, any new
import from `src/lib/` or `deploy/` fixtures into `src/core` needs the Dockerfile copies in the same phase and
impl-review builds the image and runs `scripts/image-smoke.sh`.

### New user-facing Polish sentences (DESIGN-GAP proposals → `[human]` rows in the plan)

Mail text is user-facing (CLAUDE.md); the runbook is not. Already-accepted copy (PR #112) stays unchanged. Proposals:

1. `FRIDAY_SENTENCE["recipients-ignored"]` (OB-213): „send nie wypisał listy odbiorców (obraz sprzed listy adresów?) — digest mógł pójść tylko na MAIL_TO; sprawdź `deploy=` w kontroli i wyślij `send <tydzień>` po powrocie na bieżący obraz.”
2. Addition to the `recipients-store` handling (OB-214), if the plan puts it in the mail rather than only the runbook: „Po naprawie magazynu wyślij tydzień do listy: `pnpm run send <tydzień>` (runbook § 15).”
3. Check-mail wording for the repeated `settings-store` (OB-235): a sentence or an `INTRO["ai-digest-check.service"]` addition: „…albo magazyn ustawień zgłasza błąd od kilku dni”.
4. A sentence for the new `systemctl-unknown` reason (OB-227) if it becomes a daily advisory/alert token: „systemctl nie odpowiedział o stanie timera lub jednostki path — stan kopii i ręcznego przebiegu nieznany.”
5. A sentence for a backup-staleness daily token (OB-228), if the plan adds one: „Serwer nie zrobił nowej kopii od ponad 30 h (linia `backup_ok=`); runbook § 17.”
6. Wording of `settings-store` for a non-`too_new|unreadable` word or a lost configured store (OB-219), if the existing `ADVISORY_SENTENCE` no longer fits.

### Open follow-ups whose trigger names this change or a wrapper/alarm batch (scan of `context/archive/*/follow-ups/review-fixes.md`)

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-23-engine-store-faults` „OB-221 escalation half” (repeated `settings-store`) | next change touching `mode_daily`/`mode_check` stamps | **fires, in scope** = OB-235 (11-23e); closed by this change |
| `2026-11-23-engine-store-faults` „`alert=no reasons=recipients-store` mails nothing” | a decision to escalate Friday advisory reasons | **fires via OB-243**: the state is unreachable (`floor = 1`); the plan closes it with the runbook/comment fix (or removes the branch) |
| `2026-11-23-engine-store-faults` „`run-settings.ts` `show` prints no fault tail” | next change touching `run-settings.ts` | not fired (no edit planned); research folds it in only if OB-219/OB-225 edits that file |
| `2026-11-23-engine-store-faults` „BUSY `guardStore` not mapped to `settings_save=busy`” | next change touching `operations.ts` `guardStore` | not fired (no edit planned) |
| `2026-11-11-automatic-friday-run` 12 (late Friday lock) | a Friday whose 06:00 run started after 07:15 | not fired (condition) |
| `2026-11-11-automatic-friday-run` 13 (d) per-step env files | carried; next wrapper change | **candidate, deferred**: narrowing secrets per step is not an alarm gap; recorded, not in scope unless research finds it trivially rides on a touched `step` call |
| `2026-11-13-portal-login-readiness` OB-48, OB-50, OB-46 | next portal-supervision fix slice | not this change (portal supervision belongs to `fix:portal-error-alarms`); OB-50 already met (`cmd_runs` per-mode tails) |
| `2026-11-13-portal-login-readiness` impl-review F2 | a rollback below that merge with `portal=enabled` | not fired (condition) |
| `2026-11-16-chat-share-obs-fixes` row with trigger „edit of `ai-digest-run.sh` `portal_ready`” | edit of `portal_ready` | not fired (no `portal_ready` edit planned) |
| `2026-11-17-audit-fixes-ob158` db-offsite-backup #4 | periodic audit batch | already met (closed by engine-store-faults) |
| audit 2026-11-18 § 7 carry-overs (OB-177, OB-185, OB-172, OB-184, OB-190, OB-192, OB-193, OB-196, OB-197, OB-163, OB-205, OB-209, OB-146) | periodic review | not named by this run's contract: stay deferred; research folds one in only if it is the same edit |

### Target (refined by research and plan)

1. **Recipients (OB-213, OB-214, OB-222, OB-230, OB-244, OB-245).** Rollback reason, `list_missed=`, positions,
   masking, CLI test-mail fallback, `no_root`.
2. **Settings store (OB-219, OB-225, OB-226, OB-235, OB-238, OB-241).** Allow-list grep, configured marker, retry
   count, grep before the rc return, repeat escalation, code on a `run:` line, deeper `describeDbError`.
3. **Ops units and backups (OB-220, OB-227, OB-228, OB-243).** Orphan while active, `systemctl` unknown, backup
   staleness in daily, runbook drift.

### Suggested phase cut (coarse, for `/10x-plan`)

1. Core (`log.ts` OB-241, `recipients.ts` OB-245, `test-mail.ts` OB-244, `run-send.ts` OB-214/OB-222, `effective.ts` +
   `run-summarise.ts` OB-225, `run-notify-failure.ts` OB-230 + sentences) — `tdd`.
2. Wrapper and ops (`ai-digest-run.sh` OB-213/OB-219/OB-220/OB-226/OB-227/OB-228/OB-235/OB-238, `ad-ops-root`,
   fixtures, runbook OB-243/OB-214, AGENTS.md) — `tdd`/`impl`. No UI, no E2E (`Full e2e in phase gate: no`).

## Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Next step after `/10x-new` | `/10x-research wrapper-alarm-gaps` | `/10x-plan` (skill default), `/10x-frame` | step prompt fixes research next; several findings need a mechanism choice (marker location, how the wrapper knows a list is stored, cause walk depth) proven against the wrapper greps first | none: fixed by the run |
| 2 | Roadmap lookup | skipped | searching `roadmap.md` | non-roadmap audit fix; step prompt says skip | the owner turning it into a roadmap slice |
| 3 | OB-213 (11-18) status | in scope (recipients half) | „already fixed” by the older-image alarm | `deploy_line` alarms on the image, not on the narrowed recipient set; a Friday after a rollback mails nothing about recipients | research showing the Friday run itself refuses or alarms on an older image |
| 4 | OB-228 (11-18) route | server side (daily reads backup freshness) | Pi script change | a Pi change needs a manual copy to the device in the same sitting (runbook § 17); the server already has `last-backup-ok` | research showing the server-side signal cannot tell a stalled backup from a normal night |
| 5 | Markers (OB-219, OB-235) | wrapper files under `/opt/ai-digest/`, no migration | a new table/column in `settings.db` or `runs.db` | wrapper stamps already exist (`last-record-failed`), and a schema change must be tolerated by the previous image | research finding that `runs.db` already holds the daily reasons readable by `record-run`'s store cheaply (then OB-235 may read it, still no migration) |
| 6 | Follow-up 13(d) of `2026-11-11-automatic-friday-run` (per-step env files) | deferred | in scope | not an alarm gap and widens the wrapper change | research finding it rides on an edited `step` line at no extra risk |
| 7 | Mail sentences | proposed as DESIGN-GAP `[human]` rows (list above) | writing them as final | run contract: any new user-facing sentence needs owner acceptance | owner pre-accepting a wording |
