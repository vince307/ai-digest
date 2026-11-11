---
change_id: audit-fixes-batch
title: Batched observability audit fixes and the owner's alerting decisions
status: archived
created: 2026-11-11
updated: 2026-11-12
archived_at: 2026-11-11T23:58:24Z
---

## Notes

Non-roadmap fix slice (no roadmap row; the roadmap status edit is skipped silently). Run
`2026-11-11-audit-fixes-s09`, slice 1 of 2 (before `S-09 blog-post-summaries`).

### Source (verbatim from the step prompt)

"audits 2026-11-11 PR #35, #40 (EF-1, EF-3, EF-5, SE-7), #43 (OB-1..OB-5 and lower) + automatic-friday-run follow-ups #11-#17 (#14-#16 owner decisions) + every follow-up whose Trigger names the batched audit-fix slice"

Resolved to files:

- PR #35 → `context/audits/observability/2026-11-11_1440-weekly-digest-failed-item-retries-digest-email.md` (DG-*, RT-*, SE-1..SE-5, PL-1, PL-3).
- PR #40 → `context/audits/observability/2026-11-11_1908-env-outage-retries-unsent-week-send.md` (EF-1..EF-5, SE-6..SE-8, PL-1).
- PR #43 → `context/audits/observability/2026-11-11_2203-scheduled-daily-run-friday-send-check.md` (OB-1..OB-5).
- Follow-ups: `context/archive/2026-11-11-automatic-friday-run/follow-ups/review-fixes.md` #8, #11–#17;
  `context/archive/2026-11-11-env-failures-and-unsent-week/follow-ups/review-fixes.md` #9, #10 (both `Trigger: … or
  the batched audit-fix slice`), and #7, #8 there (file triggers this change fires). Found with
  `grep -n -i -E 'Trigger:.*(audit-fix|batched)' context/archive/*/follow-ups/review-fixes.md` (8 hits, all listed).
- Owner decisions that bind (PR #44, `automatic-friday-run/plan.md` rows 5.14, 5.15; run contract § Run-specific rules):
  **#14** each daily run checks SMTP readiness (connect + auth, no mail) and fails loudly; **#15** the Friday check
  also alarms when the last successful daily run is older than about 2 days or the daily timer is not
  enabled/active; **#16** a daily run whose worst code is 1 from single-item failures sends no failure mail — mail
  only for code 2/3 or a stopped batch; Friday and check keep alerting on any non-zero code. 5.15: schedule times,
  missed-Friday policy (Mon–Thu alarm only) and the 7-day stuck bound stay unchanged.
- Out of scope by owner decision: off-server check (follow-up #7), separate engine uid (#6).

### Findings (checked against the repo NOW: `feat/audit-fixes-batch` = `main` at `0eca3c0`)

Audit ids are unique except PL-1 (reported in both #35 and #40; one row). Proposed phase in brackets (P1–P6, see Scope).

| # | Finding | Source | State in the repo now (file + symbol) | Proposed |
|---|---|---|---|---|
| 1 | DG-1 held items without age (medium) | #35 1440 | open: `db/digests.ts` `createDigestStore` `eligible` counts `held` only; `run-build-digest.ts` `runBuildDigest` prints `held:` counts. The stuck-video bound (`STUCK_AFTER_MS`) covers `blocked`/`error` only, not `pending`/`no_summary` | **deferred** — priority cut (medium, no data loss; S-07 alert mail now carries the `held:` line on Friday). Trigger: a Friday digest with `held:` non-zero for the same reason two weeks running, or the next edit of `eligible` |
| 2 | DG-2 invalid stored summary never retried, exit 1 every build (medium) | #35 1440 | open: `eligible` `invalid` branch (no claim); `db/summaries.ts` `waitingForSummary` excludes any existing row | **deferred** — needs a schema change or a manual edit to trigger; but note it now means a Friday alert mail every week (friday alerts on any non-zero). Trigger: an `item=… skipped reason=summary fails schema` line in a Friday alert mail, or the next `summarySchema` change |
| 3 | DG-3 bare `message` on open-db / build catch (low) | #35 1440 | open: `scrubUserinfo(err instanceof Error ? err.message : String(err))` in the open-db `catch` of `runTranscripts`, `runSummarise`, `runSend`, `runBuildDigest` (+ its outer `catch`) | **in** (P1) |
| 4 | DG-4 uncertain week reported as "already sent" by build-digest (low) | #35 1440 | open: `runBuildDigest` `built === null` → `already sent; nothing added` also when only `sendStartedAt` is set | **in** (P1) — one line, same file as DG-3 |
| 5 | RT-1 environment outage spends attempts (high) | #35 1440 | **closed by `env-failures-and-unsent-week`**: `pending-failures.ts` `createPendingFailures` (rule R), `db/transcripts.ts` `recordAttempt` `{ count: false }`, `run-summarise.ts` `summariseOne` `outcome.environment ? 0` | — (rest = EF-3) |
| 6 | RT-2 no per-video catch in `runSummarise` (medium) | #35 1440 | open: `runSummarise` loop `for (const video of waiting)` has no `try`; `store.save`/`recordFailure` throw to `cli.ts` → exit 2, no summary line | **in** (P1, with EF-5) |
| 7 | RT-3 `record=failed` without cause (low) | #35 1440 | open: `runTranscripts` inner `catch { note = " record=failed"; … }` | **in** (P1) |
| 8 | SE-1 unsent older week vanishes at exit 0 (high) | #35 1440 | **closed by `env-failures-and-unsent-week`**: `runSend` loop over `store.unsentOlder(week)` before the current week, `refuse` → `uncertain`, exit 1 | — |
| 9 | SE-2 no `messageId` / server response on success (medium) | #35 1440 | open: `sendOneWeek` `await transport.sendMail(…)` result discarded; line `send: week=… sent` | **in, print only** (P2): `message_id=` and redacted `response=` on the `sent` line. Persisting it needs a migration → deferred with SE-5 |
| 10 | SE-3 `markSent` failure after delivery looks like a lost connection (medium) | #35 1440 | open: `sendOneWeek` `catch` around `store.markSent` → `failureLine(…, "kept")` | **in** (P2) |
| 11 | SE-4 failed marker restore swallowed (low) | #35 1440 | open: `sendOneWeek` `catch { cleared = false; }` around `store.restoreSendStarted` | **in** (P2) |
| 12 | SE-5 no send history / count (low) | #35 1440 | open: `db/digests.ts` `markSent` overwrites `sent_at` | **deferred** — needs migration 0007, low. Trigger: the next migration touching `digests`, or a duplicate-send question the row cannot answer |
| 13 | PL-1 nothing runs on a schedule (high) | #35 1440, #40 1908 | **closed by `automatic-friday-run`**: `deploy/systemd/` three timers, `OnFailure=ai-digest-alert@%n.service`, wrapper `ai-digest-run.sh`; timers enabled 2026-11-11 (`[human]` 5.10) | — |
| 14 | PL-3 no `APP_SHA` in the image (medium) | #35 1440 | partly closed by `automatic-friday-run`: wrapper `mode_daily`/`mode_friday`/`mode_check` print `run: mode=… app_tag=<sha> start` (journal + alert mail); `Dockerfile` still has no `APP_SHA`, a manual `pnpm run` has no identity | **deferred** — the scheduled path has identity. Trigger: the next `Dockerfile` change, or a failure that cannot be pinned to a deploy |
| 15 | EF-1 failed failure-write treated as a pass (medium) | #40 1908 | open: `runTranscripts` `if (failing(status) && !unrecorded) … else { hadPass = true; settle(pending.pass()); }` — `unrecorded` falls into the pass branch | **in** (P1) |
| 16 | EF-2 lone stuck video never exhausts (medium) | #40 1908 | **closed by `automatic-friday-run`** phase 1: `db/attempts.ts` `STUCK_AFTER_MS`, `waitingSince`, `aged` → `counted=age` in both runners (env follow-up #9) | — |
| 17 | EF-3 partial outage still spends attempts (medium) | #40 1908 | open: `settle(pending.pass())` in both runners counts every held env failure after any pass; `exhausted` line has no `env|item` reason | **deferred** — a rule change with the "no endless retries" constraint; needs server evidence (no real daily journal read yet, `[human]` 5.12). Trigger: a daily journal showing `exhausted … status=blocked` while other videos passed, or the owner asking for it |
| 18 | EF-4 429 thrown as an exception classed environment (low) | #40 1908 | open: `summarise/agent.ts` `createAgentSummariser` `attempt` `catch` → `environment: true` | **deferred** — low; an `agent.ts` edit fires env follow-ups #1/#2 (scope creep). Trigger: a daily journal with `stopped: 3 summaries failed in a row` whose reasons name 429/rate limit, or the next edit of `agent.ts` |
| 19 | EF-5 `settle` / summarise loop outside a per-video catch (medium) | #40 1908 (+ #43 widened: `aged` paths) | open: `runTranscripts` `settle` (`store.countAttempt`) and `if (aged) settle([video.id])` outside `try`; `runSummarise` `settle` → `recordFailure`, `aged` `store.recordFailure` outside any `try` | **in** (P1) |
| 20 | SE-6 current week not tried, unsaid (low) | #40 1908 | **closed by `automatic-friday-run`**: `runSend` `send: week=${week} not tried: an older week's send failed` (env follow-up #10) | — |
| 21 | SE-7 older week with a missing file → exit 2 forever (medium) | #40 1908 = friday-run follow-up #8 | open: `sendOneWeek` `cannot compose the mail` → `{ code: 2, stop: false }` also in the auto older-week loop | **in** (P2) |
| 22 | SE-8 `uncertain` alarm on stdout (low) | #40 1908 | **closed by `automatic-friday-run`** (capture model): stdout and stderr go to the unit journal and the alert mail (`mode_alert` `journalctl … -o cat`) | — |
| 23 | OB-1 one SMTP, no readiness check (high) = owner decision #14 | #43 2203 | open: `deploy/systemd/ai-digest-run.sh` `mode_daily` runs fetch/transcripts/summarise only; nothing calls `transport.verify()` outside `send` (`run-send.ts` `ensureVerified`) | **in** (P3) — binding |
| 24 | OB-2 check watches sending, not collection (high) = owner decision #15 | #43 2203 | open: `ai-digest-run.sh` `timer_line` only `echo`es; `mode_check` returns the `check-sent` code; `run-check-sent.ts` `runCheckSent` reads only the `digests` row | **in** (P5) — binding |
| 25 | OB-3 daily exit 1 = alert mail, almost daily (medium) = owner decision #16 | #43 2203 | open: `ai-digest-run.sh` `step` folds every rc into `WORST`, `mode_daily` `finish "$WORST"`; `run-fetch.ts` (`failed.length > 0` → 1), `runTranscripts` (`bad ? 1 : 0`), `runSummarise` (`failed > 0 \|\| stopped ? 1 : 0`) — a stopped batch and a single failure share exit 1 | **in** (P4) — binding |
| 26 | OB-4 check alarm subject for every exit code (low) | #43 2203 | open: `run-notify-failure.ts` `runNotifyFailure` check subject/intro independent of `--status` | **in** (P5, with #11 — same `mode_check`) |
| 27 | OB-5 mail tail loses the `run:` header lines (low) | #43 2203 | open: `mode_alert` `tail -n 500`, `run-notify-failure.ts` keeps the last `MAX_LINES` | **in** (P4) |
| 28 | friday-run #11 check takes no lock; `missed` before the sent fact | follow-up (owner answered 5.15: policy unchanged) | open: `mode_check` calls `weekday_gate` first, no `lock` | **in** (P5) — fixes false alarms only; the Mon–Thu "alarm only" policy stays |
| 29 | friday-run #12 07:30 elapse merged into a late 06:00 run | follow-up | open; trigger (a Friday whose 06:00 run started its steps after 07:15) not fired — no Friday has run yet | **deferred** — trigger unchanged |
| 30 | friday-run #13 hardening hygiene (a) alert flag set unpinned, (b) `cmd_runs` reads the whole journal, (c) no `scrubUserinfo` in `notify-failure`, (d) every step gets all secrets | follow-up (`Trigger: … or the batched audit-fix slice`) | open: (a) `alert_container` vs `step` flags, no test; (b) `deploy/ops/ad-ops-root` `cmd_runs` `journalctl -t ai-digest-run` without `--since`/`-n`; (c) `runNotifyFailure` masks env values only; (d) `step` `--env-file secrets.env` | **in (a)–(c)** (P4, P5); **(d) deferred** — per-step env files change the server's secret layout (maintainer step). Trigger: a new secret added to `secrets.env`, or the next change of the secrets layout |
| 31 | friday-run #14 SMTP readiness | owner decision | = row 23 | **in** (P3) |
| 32 | friday-run #15 check watches collection | owner decision | = row 24 | **in** (P5) |
| 33 | friday-run #16 alert only on real outages | owner decision | = row 25 | **in** (P4) |
| 34 | friday-run #17 misleading `no MONITOR_INVOCATION_ID (systemd < 251)` line | follow-up | open: `mode_alert` else-branch `echo` | **in** (P4) |
| 35 | env-unsent #9 stuck-video age bound | follow-up | **closed by `automatic-friday-run`** phase 1 (`waitingSince`, `STUCK_AFTER_MS`) | — |
| 36 | env-unsent #10 current week "not tried" line | follow-up | **closed by `automatic-friday-run`** phase 1 (= SE-6) | — |
| 37 | env-unsent #7 `unsentOlder().sendStartedAt` unread | follow-up (`Trigger: next edit of … unsentOlder or the older-week loop`) | open: `db/digests.ts` `unsentOlder` returns `sendStartedAt`; `runSend` re-reads with `store.digest` | **in** (P2) — SE-7 edits the older-week path, so the trigger fires |
| 38 | env-unsent #8 `uncounted=` can over-report by one | follow-up (`Trigger: next edit of the runTranscripts batch catch`) | open: `runTranscripts` batch `catch` after `state.recorded` with an `ok` row | **in** (P1) — EF-1/RT-3 edit that `catch` |

Counts. Audit findings (28 rows, PL-1 once = 27 ids): **in scope 15** (DG-3, DG-4, RT-2, RT-3, SE-2 print-only,
SE-3, SE-4, EF-1, EF-5, SE-7, OB-1…OB-5), **deferred 6** (DG-1, DG-2, SE-5, PL-3, EF-3, EF-4), **already closed 6**
(RT-1, SE-1, PL-1, EF-2, SE-6, SE-8). Follow-ups (12): **in 9** (friday-run #8 = SE-7, #11, #13 a–c, #14, #15, #16,
#17; env-unsent #7, #8), **deferred 2** (friday-run #12, #13 d), **closed 2** (env-unsent #9, #10). Owner decisions
#14–#16 are the core and are not cut.

### Scope (coarse phases for the plan; the plan may regroup)

- **P1 engine catch hygiene** — `run-transcripts.ts`, `run-summarise.ts`, `run-build-digest.ts`, open-db catch of
  `run-send.ts`: EF-1, EF-5 (incl. `aged` paths), RT-2, RT-3, DG-3, DG-4, env #8. Summary line always printed, exit 1
  (not 2) when a per-video database error happens after work was done.
- **P2 send** — `run-send.ts` `sendOneWeek`/`runSend`, `db/digests.ts` `unsentOlder`: SE-7 (older week that cannot be
  composed → its own line, exit 1, the current week still tried), SE-2 print-only, SE-3, SE-4, env #7.
- **P3 SMTP readiness (#14, OB-1)** — a new engine command (working name `check-mail`: `readMailConfig` +
  `transport.verify()`, no mail, secrets redacted, exit 0 ok / 1 unreachable or refused / 2 config missing) and a
  daily wrapper step that runs it and makes the daily unit fail loudly; the result is a `run:` line, so
  `ssh ad-ops runs` shows it.
- **P4 alert policy (#16, OB-3, OB-5, #17, #13 a/c)** — the daily unit fails (mail) only on exit ≥ 2 of a step, a
  wrapper code 3, or a stopped batch; single-item exit 1 stays in the journal. The mail opens with the `run:` lines.
  `#17` wording, `#13a` test pinning the alert flag set, `#13c` `scrubUserinfo` over the journal in `notify-failure`.
- **P5 check liveness (#15, OB-2, OB-4, #11, #13b)** — `mode_check` fails when a timer is not enabled/active or the
  last successful daily run (exit 0, or 1 from single items) is older than ~2 days; check subject/intro by status;
  `check-sent` before the weekday gate and under the run lock; `cmd_runs` bounded.
- **P6 docs and bookkeeping** — `AGENTS.md` (new command, exit-code changes), `deploy/README.md` § 15 (reinstall,
  alert policy, check), follow-up closures, `[human]` reinstall row.

UI: none (phase 1 CLI) — no design kit binding (profile § 6). E2E: off.

### Deploy surface (live schedule, contract § Run-specific rules)

Files under `deploy/` this change is expected to touch:

- `deploy/systemd/ai-digest-run.sh` — P3 (SMTP step in `mode_daily`), P4 (`step`/`finish` alert policy, `mode_alert`
  wording #17, `run:` header), P5 (`mode_check`, `timer_line`, lock, last-daily stamp/query).
- `deploy/systemd/ai-digest-check.service` — likely (`TimeoutStartSec` must cover a lock wait, #11).
- `deploy/ops/ad-ops-root` — P5 (`cmd_runs` bounded, #13b; possibly show the last SMTP-readiness line).
- tests: `deploy/systemd/ai-digest-run.test.ts`, `deploy/systemd/units.test.ts`, `deploy/ops/install-ops.test.sh` as
  needed; `deploy/README.md`.

These reach the server only when the maintainer re-runs `install-ops.sh` → the plan carries a `[human]` reinstall row
with the exact commands (`deploy/README.md` § 15). Both orders must be safe: old wrapper + new image (the deploy lands
at merge, before the reinstall) and new wrapper + old image (a reinstall before the deploy). Concretely: the new
engine command must not be required by the old wrapper; the new wrapper must not break when the image lacks it
(research decides: wrapper treats "unknown command" as a loud failure only after the image has it, or the plan
orders "deploy, then reinstall" in the `[human]` row and the wrapper keeps failing loudly — the safe direction).

### Migration

**Not expected.** SE-2 is print-only; SE-5 (send history) is deferred precisely because it needs one; #15's "last
successful daily run" can come from the wrapper side (a stamp file under `/opt/ai-digest`, or the `run: mode=daily
exit=` journal lines) without a table. Would change: research choosing to record daily runs in SQLite (e.g. a
`runs` table read by `check-sent`) or to persist `message_id` → `0007_*.sql` under profile § 4 (forward-only, one
transaction, proof test on a populated table).

## Autonomous decisions

- **D1 — next step `/10x-research`, not `/10x-plan` (skill default) or `/10x-frame`.** Chosen: research (fixed by the
  step prompt). Why: P3–P5 cross the engine/wrapper/systemd boundary and need a source-backed map (exit codes of
  every step, how a "stopped batch" reaches the wrapper, where "last successful daily" can be read on the server).
  Rejected frame: the framing is owner-decided (PR #44). Would change: none in this run.
- **D2 — scope cut: 15 audit findings + 9 follow-ups in, 6 + 2 deferred.** Chosen: every high (OB-1, OB-2 — the
  only open highs) and the three binding owner decisions; mediums that are cheap and sit in files the slice edits
  anyway (EF-1, EF-5, RT-2, SE-2/3, SE-7); lows only when they live in the same function as an in-scope fix (DG-3,
  DG-4, RT-3, SE-4, OB-4, OB-5, #17, #13 a–c, env #7/#8). Deferred mediums: DG-1, DG-2 (build-digest rules, no
  outage tie-in), EF-3 (retry-rule redesign needing server evidence), PL-3 (scheduled path already has
  `app_tag`). Rejected: taking all 21 open audit findings — it exceeds 5–6 coarse phases and EF-3/DG-2 are design
  questions, not catch fixes. Would change: the plan finding P1/P2 smaller than estimated (then DG-1 first), or a
  real Friday mail caused by DG-2.
- **D3 — #11 in scope although its trigger is "a false alarm … or the owner's answer to [human] 5.15".** Chosen: in,
  because the owner answered 5.15 (policy unchanged) and P5 rewrites `mode_check` anyway; the fix keeps the policy
  (Mon–Thu alarm only) and removes only false alarms. Rejected: defer to its symptom trigger (a second edit of the
  same function later). Would change: research showing the lock wait conflicts with the check's 10 min timeout in a
  way that needs a unit change the owner has not seen → then only "check-sent before the gate".
- **D4 — #16 mechanism left to research, constraint fixed here.** The wrapper must tell "single items failed"
  (exit 1, no mail) from "stopped batch" (mail) — today both are exit 1 (`runTranscripts`, `runSummarise`). Options:
  a distinct engine exit code for a stopped batch, or the wrapper reading the step's `stopped:` line. Not decided
  here; constraint: a failure must never become silent in either deploy/reinstall order, and `fetch` with all
  channels failing must still alert. Would change: none — plan-level.
- **D5 — SE-2 print-only, no migration.** Chosen: `message_id`/response on the `sent` line (journal keeps it).
  Rejected: a `message_id` column (migration for a low-traffic, single-recipient tool). Would change: the owner
  wanting the id in the database, then together with SE-5.
- **D6 — env-unsent #1, #2 and #5 not fired**: this slice does not edit `summarise/agent.ts` or `summaries.ts`
  (EF-4 deferred for that reason). Would change: the plan deciding to edit `agent.ts` → then #1/#2 must be
  re-evaluated.
- **D7 — off-server check (#7) and engine uid (#6) out**, by owner decision (contract). Would change: the owner.
