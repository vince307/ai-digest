---
date: 2026-11-11T23:49:02+01:00
researcher: Claude (autonomous run 2026-11-11-audit-fixes-s09, /10x-research step)
git_commit: e37e266e173e751c1c00726c5b6d80495803cb98
branch: feat/audit-fixes-batch
repository: ai-digest
topic: "audit-fixes-batch: SMTP readiness in the daily run (#14), daily liveness in the Friday check (#15), item failure vs stopped batch in the wrapper (#16), and the phase shape"
tags: [research, codebase, deploy-systemd, ai-digest-run, run-send, mail, run-transcripts, run-summarise, run-fetch, run-check-sent, run-notify-failure, ad-ops-root]
status: complete
last_updated: 2026-11-11
last_updated_by: Claude (autonomous run 2026-11-11-audit-fixes-s09)
---

# Research: audit-fixes-batch — owner decisions #14–#16 on the live schedule, and the phase shape

**Date**: 2026-11-11T23:49:02+01:00
**Researcher**: Claude (autonomous run, `/10x-research` step)
**Git Commit**: `e37e266` (= `main` `0eca3c0` + the change-identity commit)
**Branch**: `feat/audit-fixes-batch`
**Repository**: ai-digest

Anchors are file + symbol (step rule: no line numbers). The findings table, its state checks and the scope cut are
in `change.md` (rows 1–38, D1–D7) and are not repeated; this document answers the open unknowns of handoff § 5.

## Research Question

From `change.md` (D4, Deploy surface) and the step prompt:

1. How does the daily run prove SMTP readiness without sending (owner #14 / OB-1): which mechanism, which step,
   which exit code and output line?
2. How does the Friday check learn "the last successful daily run" (owner #15 / OB-2) — wrapper journal, a stamp
   file, or SQLite — such that both live-server orders stay safe (new image + old wrapper, old image + new wrapper)?
3. How does the wrapper tell a code-1 "single item" failure from a stopped batch (owner #16 / OB-3): engine
   output lines or a distinct exit code?
4. Is a migration needed? Which coarse phases (5–6), with which driver, and which touch rendered UI or routes?

## Summary

1. **SMTP readiness (#14)** — add an engine command `check-mail` (lazy-imported in `src/core/cli.ts` `main`, like
   `send`): `readMailConfig` → `createTransport(config).verify()` (nodemailer: connect, TLS/STARTTLS, AUTH, QUIT;
   no message). The only existing caller of `verify()` is `run-send.ts` `runSend` → `ensureVerified`, so it is the
   proven pattern. Lines/exit: `check-mail: ok` exit 0; `check-mail: failed | <describeError, redacted>` exit 1
   (unreachable, TLS, refused AUTH); `check-mail: mail configuration missing or invalid: <NAMES>` exit 2. Wrapper:
   a new `step check-mail yes no 120 check-mail` in `deploy/systemd/ai-digest-run.sh` `mode_daily`, and the
   wrapper's alert policy (Q3) treats **any non-zero exit of this step as alerting** (so exit 1 is loud even
   though item exit 1 is not). The `run: mode=daily step=check-mail exit=N` line comes for free from `step` and is
   what `ssh ad-ops runs` shows. Caveat (OB-1): when SMTP itself is down the alert mail fails too; "loud" then
   means the unit is `failed` (visible in `ad-ops status`/`runs`), not a mail.
2. **Last successful daily run (#15)** — recommend a **root-owned stamp file written by the wrapper**,
   `$APP_DIR/last-daily-ok` (one line, epoch seconds), written at the end of `mode_daily` (under the lock,
   `mktemp` + `mv`) only when the run's alert decision is "no alert"; `mode_check` reads and validates it and
   alarms when it is missing, malformed or older than 48 h, and when `ai-digest-daily.timer` (and the Friday timer)
   is not `enabled`/`active`. No SQLite, no migration. The stamp is wrapper-only, so the image version is
   irrelevant: old wrapper + new image never reads or writes it; new wrapper + old image writes and reads it.
   The one transition edge — reinstall on a Friday between 05:00 and 09:15 Europe/Warsaw gives a missing stamp at
   the check → a false but loud alarm — is closed by the `[human]` reinstall row ("reinstall Saturday–Thursday").
   Journal reading was rejected as the primary source because persistence of the server's journal is not
   recorded anywhere in the repo (Open Questions).
3. **Single item vs stopped batch (#16)** — recommend the **wrapper reading the engine's existing output lines**,
   not a new exit code. Every stop the engine has already prints a line starting `stopped: ` (`runTranscripts`
   streak; `runSummarise` auth, usage/rate limit, streak), and `runFetch` prints `<ok>/<total> channels ok, …`,
   where `0/<n>` with `n > 0` is "every channel failed". These lines exist in the image running today
   (`stopped: ${FAILURE_STREAK_LIMIT}` since `dd81c5a` / `90c51f6`), so the new wrapper is correct with the old
   image. A distinct exit code was rejected: with the new wrapper and the old image a stopped batch still exits 1
   and would become silent — the one direction the contract forbids. Alert rule for `mode_daily`: alert iff any
   step exit ≥ 2, the wrapper's own 3, `check-mail` non-zero, a `^stopped: ` line in transcripts/summarise output,
   or a `^0/[1-9][0-9]* channels ok` fetch line. Otherwise (worst 1 from items only) the unit must not fail:
   recommended mechanism `SuccessExitStatus=1` on `ai-digest-daily.service` with the wrapper raising a stop to
   exit 2 (journal keeps the honest `exit=1`); alternative wrapper-only mapping 1 → 0 with an explicit line.
4. **Migration: no.** Phases: six coarse ones (below), drivers `tdd` for engine phases with existing Vitest
   suites, `impl` for wrapper/units/docs; **none touches rendered UI or routes** (phase 1 is CLI only; `src/app/`
   untouched; E2E off).

## Detailed Findings

### Q1 — SMTP readiness without sending (#14, OB-1)

- `src/core/mail/smtp.ts` `createTransport` builds the nodemailer transport (30 s connection/greeting timeouts,
  `requireTLS` off port 465, no `logger`/`debug` so AUTH is never logged); `MailTransport` already declares
  `verify(): Promise<unknown>`.
- `src/core/run-send.ts` `runSend` → `ensureVerified`: verifies once per run before the first send; a failure is
  reported by `failureLine(w, err, "none", redact)` and the week returns `{ code: 1, stop: true }` from
  `sendOneWeek`. So a verify failure is exit 1 in the existing contract; `check-mail` mirrors it (1 = could not
  verify, 2 = configuration/usage).
- `readMailConfig` returns variable NAMES only; `redactor(config)` masks host, user, pass, from, to. `describeError`
  (`src/core/fatal.ts`) is the existing redact-aware formatter (used in `runSend` and `runNotifyFailure`).
- `src/core/cli.ts` `main`: unknown command → `Unknown command: …` on stderr, **exit 2**. Consequence for the
  install orders:
  - old wrapper + new image: nobody calls `check-mail`; behaviour unchanged (safe).
  - new wrapper + old image: the step exits 2 every day → daily alert mail every day until the deploy. Loud,
    never silent — the safe direction; the `[human]` reinstall row orders **merge/deploy first
    (`scripts/prod-verify.sh <sha>` exit 0), then reinstall** so this does not happen in practice.
- `deploy/systemd/ai-digest-run.sh` `step` with `secrets yes` gives the container `--env-file secrets.env`; the
  test `ai-digest-run.test.ts` "secrets.env goes only to fetch, summarise, send and notify-failure" and the wrapper
  header comment (`SECRETS:`) must be extended to `check-mail`.
- Placement: first step of `mode_daily` (fails fast, its `run:` line sits near the header that the mail and
  `ad-ops runs` show; each step runs regardless of earlier exits, so collection is not blocked). The plan may put
  it last; the alert rule is the same.
- Tests: `src/core/run-send.test.ts` and `run-notify-failure.test.ts` already run an in-process `smtp-server`
  (AGENTS.md: never a real host) — the pattern for `run-check-mail.test.ts` (ok, refused AUTH → 1, config missing →
  2 naming the variable, no secret in any line, no `DATA` command seen by the server).

### Q2 — "last successful daily run" for the Friday check (#15, OB-2)

Current state:
- `ai-digest-run.sh` `mode_check`: `weekday_gate` → `resolve_tag` → two `timer_line` calls (print only) →
  `step check-sent` → `finish "$WORST"`. `timer_line` uses `systemctl is-enabled`/`is-active` and only echoes.
- `src/core/run-check-sent.ts` `runCheckSent` reads only the `digests` row of the current week.
- Units: the wrapper runs as root (`EUID` check); `$APP_DIR` = `/opt/ai-digest`; the engine sees only
  `$APP_DIR/root` mounted at `/srv/ai-digest` (`step`). A stamp in `$APP_DIR` (not in `root/`) is outside the
  container's reach.

Options weighed:

| Source | Old wrapper + new image | New wrapper + old image | Other |
|---|---|---|---|
| **Stamp file `$APP_DIR/last-daily-ok` (recommended)** | never read/written (no change) | written by the new `mode_daily`, read by the new `mode_check` — image-independent | missing until the first daily after reinstall → loud false alarm only if the reinstall lands Fri 05:00–09:15; testable in dry-run via `AI_DIGEST_RUN_APP_DIR`; root-only file, no secret |
| Journal (`journalctl -u ai-digest-daily.service --since -48h -o cat` + `^run: mode=daily exit=` lines) | n/a | works, and reads old-format lines too (no transition gap) | depends on journal persistence across reboots, not recorded in the repo; `mode_alert` and `ad-ops-root` `cmd_runs` already use `journalctl`, and the test harness stubs it |
| SQLite `runs` table read by `check-sent` | new image would write runs but old wrapper gives no "decision" | old image lacks the table/command → check fails 2 daily-independent | needs migration 0007 + a new engine command; the "success" decision lives in the wrapper, not the engine — rejected |
| `systemctl show ai-digest-daily.service -p Result,ExecMainExitTimestamp` | n/a | works | only the last invocation: one failed run hides an earlier success → alarm semantics wrong — rejected |

Recommendation details for the plan:
- Write the stamp only when the daily alert decision (Q3) is "no alert" — that is the owner's "successful daily
  run (exit 0, or 1 from single items)" (change.md P5).
- Threshold 48 h ("about 2 days"): with the daily at 05:00 and the check Friday 09:15, a stamp from Thursday's run
  is ~26–28 h old, Wednesday's ≥ ~50 h, so the alarm fires when the Thursday and Friday daily runs both did not
  succeed (inference from the timer `OnCalendar` values in `ai-digest-daily.timer` / `ai-digest-check.timer`).
- `timer_line` becomes a predicate: `enabled` and `active` required for `ai-digest-daily.timer` and
  `ai-digest-friday.timer`; the line format stays (it is what the mail and `runs` show).
- #11 (lock, order): take the run lock in `mode_check` (wait must fit `ai-digest-check.service`
  `TimeoutStartSec=10min`; e.g. `lock 300`, or raise the timeout — a unit change either way ships in the same
  reinstall) and run `check-sent` before `weekday_gate`'s `missed` exit, so a sent week never yields a `missed`
  alarm; Mon–Thu policy stays "alarm only" (owner 5.15).
- OB-4: `run-notify-failure.ts` `runNotifyFailure` uses a fixed check subject ("digest tygodnia nie wyszedł") and
  `INTRO["ai-digest-check.service"]` for every status; with liveness alarms the subject/intro must be neutral or
  depend on what failed. The wrapper only passes `--status` (`MONITOR_EXIT_STATUS`), so either a neutral subject
  ("alarm kontroli") with the reason in the journal lines, or distinct wrapper exit codes per reason — plan's
  choice; the neutral subject needs no new contract.

### Q3 — item failure vs stopped batch (#16, OB-3)

Engine exit codes and lines today (`change.md` row 25 confirmed by reading):
- `src/core/run-fetch.ts` `runFetch`: `failed.length > 0` → 1 (one failed channel and all failed channels alike);
  summary line `` `${total - failed.length}/${total} channels ok, ${failed.length} failed; …` ``; config/fatal → 2.
- `src/core/run-transcripts.ts` `runTranscripts`: `bad ? 1 : 0`; streak stop prints
  `` `stopped: ${FAILURE_STREAK_LIMIT} videos failed in a row (…)` `` and also returns 1.
- `src/core/run-summarise.ts` `runSummarise`: auth stop prints `stopped: authentication failure not_tried=…` and
  returns `ok === 0 ? 2 : 1`; usage/rate limit prints `stopped: usage or rate limit (…) not_tried=…` → 1; streak
  prints `stopped: … summaries failed in a row not_tried=…` → `failed > 0 || stopped ? 1 : 0`.
- `ai-digest-run.sh` `step` folds every rc into `WORST` (rc > 2 → 2); `mode_daily` → `finish "$WORST"`;
  `ai-digest-daily.service` `OnFailure=ai-digest-alert@%n.service` mails on any non-zero.

So "stopped" is exit 1 in three of the four stop paths; only the output line tells it apart.

Options:
- **A — distinct engine exit code for a stop (rejected).** Old wrapper + new image: a new code > 2 folds to 2 →
  alert (safe). New wrapper + old image: the old image still exits 1 for a stop → the new wrapper treats it as
  items-only → **silent stop**. Violates D4's constraint. Also needs a new code that does not collide with the
  wrapper's own 3 and the timeout codes 124/137 the wrapper already handles.
- **B — wrapper reads the step's output (recommended).** Capture each step's combined output to a root-only
  temporary file under `$APP_DIR` (`umask 077`, `mktemp`, removed in `cleanup`, swept under the lock like
  `.run-env.*`) while still writing it to the journal (`… 2>&1 | tee "$tmp"`; with `set -o pipefail` the docker
  rc survives, `tee` failure is the only other source). Then: stop = `grep -qE '^stopped: '` for transcripts and
  summarise, `grep -qE '^0/[1-9][0-9]* channels ok'` for fetch. Both line forms are in today's image, so both
  orders are safe: old wrapper ignores the lines (mails on every 1, today's behaviour); new wrapper + old image
  classifies correctly. The coupling is to documented output (`AGENTS.md` `transcripts`/`summarise`/`fetch`), so
  engine tests should pin the `stopped: ` prefix and the fetch summary shape as a contract.
- How the unit avoids the mail on items-only:
  - **B1 (recommended)**: `SuccessExitStatus=1` on `ai-digest-daily.service`; the wrapper raises a stop /
    `check-mail` failure to exit 2. The journal keeps `run: mode=daily exit=1` (honest), the stamp logic reads
    the wrapper's decision, not the unit result. Unit and wrapper are installed together by `install-ops.sh`, so
    they never mismatch; old wrapper + old unit stay as today.
  - B2: wrapper-only — items-only exits 0 with a line such as `run: mode=daily exit=0 worst_step=1 (item failures
    only, no alert)`; no unit change, but `exit=0` hides that items failed from a quick `systemctl` look.
- Friday and check keep alerting on any non-zero (owner #16): `mode_friday` / `mode_check` unchanged in this
  respect; only `ai-digest-daily.service` gets `SuccessExitStatus` (B1).
- OB-5 (mail tail loses the header): `mode_alert` pipes `tail -n 500` and `runNotifyFailure` keeps the last
  `MAX_LINES` (500); the fix is to prepend the `^run: ` lines (or keep the first N lines) — wrapper and/or
  `runNotifyFailure`, plan's choice. #17: the `mode_alert` else-branch text `no MONITOR_INVOCATION_ID (systemd <
  251)` → neutral wording. #13c: `runNotifyFailure` redacts env values only; add `scrubUserinfo` (as in
  `run-check-sent.ts`) over the journal text. #13a: pin `alert_container`'s flag set against `step`'s in
  `ai-digest-run.test.ts`.

### Schema / migration

- Migrations `src/core/db/migrations/0001_items.sql` … `0006_send_started.sql`; profile § 4 rules (forward-only,
  one transaction, proof test on a populated table when altering).
- Nothing recommended here writes the database: #14 is a network check, #15 a wrapper stamp, #16 wrapper output
  parsing, SE-2 print-only (change.md D5). **No migration.** A migration would follow only if the plan chose the
  rejected SQLite `runs` table or persisted `message_id` (SE-5, deferred).

### PRD

- `context/foundation/prd.md` FR-012: automatic Friday run, "błąd runu wysyła e-mail", independent check alarms
  when the digest has not gone out by Friday 9:00. FR-013: failed items retried; the digest goes out despite
  errors. Non-Goals: "Brak alertów w czasie rzeczywistym".
- The PRD is **silent** on the daily run's alert granularity, SMTP readiness and daily liveness. Read literally,
  FR-012's "błąd runu wysyła e-mail" could cover any non-zero daily run; owner decision #16 (PR #44) narrows it
  for the daily run, consistent with FR-013 (item failures are normal) and the Non-Goal. Recommendation: the
  owner decisions bind (contract); `/10x-plan` notes the PRD gap, no PRD edit in this slice (skills own
  `context/foundation/`).

## Code References

- `src/core/cli.ts` `main` — command allow-list (unknown → exit 2), lazy imports (`send`, `notify-failure`, `check-sent`).
- `src/core/mail/smtp.ts` `readMailConfig`, `createTransport`, `MailTransport.verify`, `redactor`.
- `src/core/run-send.ts` `runSend` / `ensureVerified`, `sendOneWeek`, `failureLine` — the only `verify()` caller.
- `src/core/run-check-sent.ts` `runCheckSent` — reads only the `digests` row.
- `src/core/run-fetch.ts` `runFetch` — `channels ok` summary line, exit 1 for any failed channel.
- `src/core/run-transcripts.ts` `runTranscripts` — `stopped:` streak line, `bad ? 1 : 0`.
- `src/core/run-summarise.ts` `runSummarise` — three `stopped:` lines, auth `ok === 0 ? 2 : 1`.
- `src/core/run-notify-failure.ts` `runNotifyFailure`, `INTRO`, `MAX_LINES`, `SECRET_ENV`.
- `deploy/systemd/ai-digest-run.sh` `step`, `finish`, `mode_daily`, `mode_check`, `timer_line`, `weekday_gate`, `lock`, `mode_alert`, `alert_container`, `cleanup`.
- `deploy/systemd/ai-digest-daily.service`, `ai-digest-check.service` (`TimeoutStartSec=10min`), `*.timer` `OnCalendar`.
- `deploy/ops/ad-ops-root` `cmd_runs` — `journalctl -t ai-digest-run -o cat` with no `--since`/`-n`, then `tail -n 30` (#13b).
- `deploy/systemd/ai-digest-run.test.ts` — stubbed `docker`, `flock`, `timeout`, `journalctl`, `systemctl`, `date` via `AI_DIGEST_RUN_TEST_PATH`; `units.test.ts`; `deploy/ops/install-ops.test.sh` (`systemd-analyze verify`).

## Architecture Insights

- The wrapper is the policy layer (alerting, liveness, scheduling facts); the engine reports facts (lines, exit
  codes). Keeping #15/#16 in the wrapper and only #14's probe in the engine keeps each install order safe: the
  wrapper never depends on an engine feature for silence, only for loudness.
- Safety rule for the plan: any new wrapper reliance on an engine feature must fail **loud** when the image lacks
  it (unknown command → exit 2 → alert), never quiet.
- Engine output lines become a contract read by the wrapper; pin them with engine tests and name them in
  `AGENTS.md`.

## Historical Context (from prior changes)

- `context/archive/2026-11-11-automatic-friday-run/plan.md` rows 5.14/5.15 and `follow-ups/review-fixes.md`
  #11–#17 — owner decisions #14–#16 (PR #44), Mon–Thu "alarm only", 7-day stuck bound unchanged (cited by
  change.md; supported).
- `context/audits/observability/2026-11-11_2203-scheduled-daily-run-friday-send-check.md` OB-1…OB-5 — state
  re-checked by symbol in change.md and here for OB-1/2/3/5 (all still open at `e37e266`).

## Related Research

Not applicable (no earlier `research.md` on the wrapper's alert policy).

## Proposed phase shape (for `/10x-plan`; it may regroup)

| # | Phase | Findings | Driver | UI/routes |
|---|---|---|---|---|
| 1 | Engine catch hygiene | EF-1, EF-5 (incl. `aged`), RT-2, RT-3, DG-3, DG-4, env #8 | tdd (`run-transcripts.test.ts`, `run-summarise.test.ts`, `run-build-digest.test.ts`) | no |
| 2 | Send path | SE-7, SE-2 print-only, SE-3, SE-4, env #7 | tdd (`run-send.test.ts`, in-process `smtp-server`) | no |
| 3 | `check-mail` engine command + stop-line contract tests | #14 engine half; pin `stopped: ` / `channels ok` lines; #13c `scrubUserinfo` in `notify-failure`; OB-4 subject/intro | tdd | no |
| 4 | Daily wrapper: SMTP step + alert policy + stamp | #14 wrapper half, #16/OB-3 (output capture, B1 `SuccessExitStatus=1`), stamp write, OB-5, #17, #13a | impl (`ai-digest-run.test.ts`, `units.test.ts`, `install-ops.test.sh`) | no |
| 5 | Check liveness | #15/OB-2 (stamp read, timer predicate), #11 (lock, `check-sent` before `missed`), #13b `cmd_runs` bounded | impl | no |
| 6 | Docs + `[human]` reinstall row | `AGENTS.md` (`check-mail`, exit/alert policy), `deploy/README.md` § 15, follow-ups for deferred items | impl | no |

`[human]` reinstall row (phase 6): after merge and `scripts/prod-verify.sh <sha>` exit 0, on a day Saturday–Thursday,
re-run `install-ops.sh` per `deploy/README.md` § 15; verify with `ssh ad-ops runs` after the next daily
(`step=check-mail exit=0`, stamp written). The run never installs, enables or starts units.

## Open Questions

- Server journal persistence (`/var/log/journal` present?) is not recorded in the repo — it only matters if the
  plan picks the journal over the stamp; the stamp recommendation does not depend on it.
- Whether a summarise usage/rate-limit stop should mail daily: owner #16 says "a stopped batch" mails, so it does;
  if that turns noisy, it is a new owner decision (not this slice).
- B1 vs B2 and the OB-4 subject wording are plan-level choices; both satisfy #16.
