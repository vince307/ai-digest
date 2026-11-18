# Batched observability audit fixes and the owner's alerting decisions — Implementation Plan

## Overview

Non-roadmap fix slice `audit-fixes-batch` (run `2026-11-11-audit-fixes-s09`, slice 1 of 2). It closes what is still
open in code from the observability audits merged as PR #35, #40 and #43 and from the archived follow-ups whose
`Trigger:` names the batched audit-fix slice (scope cut and per-finding state in `change.md` rows 1–38, D1–D7), and
it implements the three binding owner decisions (PR #44):

- **#14** each daily run checks SMTP readiness (connect + auth, no mail) and fails loudly;
- **#15** the Friday check also alarms when the last successful daily run is older than about 2 days or a schedule
  timer is not enabled/active;
- **#16** a daily run whose worst code is 1 from single-item failures sends no failure mail; mail only for code 2/3
  or a stopped batch; Friday and check keep alerting on any non-zero code.

The schedule is live on the server. Engine changes reach it with the deploy (the wrapper reads `APP_TAG` per run);
wrapper and unit changes reach it only when the maintainer re-runs `install-ops.sh` (`[human]` row 6.9). Code and
comments English; mail and digest text Polish.

## Current State Analysis

From `research.md` and `change.md` (anchors are file + symbol, re-checked at `0eca3c0`):

- **Daily alerting**: `deploy/systemd/ai-digest-run.sh` `step` folds every exit into `WORST` (rc > 2 → 2);
  `mode_daily` → `finish "$WORST"`; `ai-digest-daily.service` `OnFailure=ai-digest-alert@%n.service` mails on any
  non-zero. A stopped batch and one failed item are both exit 1 (`runTranscripts` `bad ? 1 : 0`; `runSummarise`
  `failed > 0 || stopped ? 1 : 0`, auth stop `ok === 0 ? 2 : 1`; `runFetch` 1 for one or all failed channels). Only
  the output tells them apart: every stop prints a line starting `stopped: ` (stdout), and `runFetch` prints
  `` `${ok}/${total} channels ok, …` `` (a `0/<n>` with `n > 0` is "every channel failed"). Both line forms are in
  the deployed image (`dd81c5a`, `90c51f6`).
- **SMTP readiness**: the only `verify()` caller is `src/core/run-send.ts` `runSend` → `ensureVerified`;
  `src/core/mail/smtp.ts` `readMailConfig` (names only), `createTransport` (30 s timeouts, no logger), `redactor`;
  `src/core/fatal.ts` `describeError`. `src/core/cli.ts` `main` exits 2 on an unknown command.
- **Check**: `mode_check` = `weekday_gate` (Mon–Thu → `missed`, exit 1) → `resolve_tag` → two `timer_line` calls
  (print only) → `step check-sent` → `finish`. No lock. `src/core/run-check-sent.ts` `runCheckSent` reads the
  current week's `digests` row only and takes no argument. `ai-digest-check.service` `TimeoutStartSec=10min`.
- **Alert mail**: `mode_alert` pipes the invocation journal through `tail -n 500`; `src/core/run-notify-failure.ts`
  `runNotifyFailure` keeps the last `MAX_LINES` (500), so a long journal loses the `run: … start` header (OB-5);
  the check subject `AI Digest — alarm: digest tygodnia nie wyszedł` and `INTRO["ai-digest-check.service"]` are fixed
  for every status (OB-4); redaction masks env values only, no `scrubUserinfo` (#13c). The else-branch says
  `no MONITOR_INVOCATION_ID (systemd < 251)` even for a manual start (#17). `alert_container` repeats `step`'s
  hardened flag set with no test pinning the copy (#13a).
- **`ad-ops runs`**: `deploy/ops/ad-ops-root` `cmd_runs` reads the whole `ai-digest-run` journal before `tail -n 30`
  (#13b).
- **Engine catch hygiene**: `runTranscripts` treats an unrecorded failure as a pass (`hadPass = true;
  settle(pending.pass())`, EF-1); `settle` (`store.countAttempt`) and the `aged` `settle([video.id])` run outside the
  per-video `try` (EF-5); the per-video `catch` prints ` record=failed` without the cause (RT-3) and, after
  `attempt()` already stored a row, still adds the video to `pending` (env #8). `runSummarise` has no per-video
  `try` (`for (const video of waiting)`): `store.save`, `recordFailure`, `settle` and the `aged` `recordFailure`
  throw to `cli.ts` → exit 2, no summary line (RT-2, EF-5). Open-db catches print `scrubUserinfo(err.message)`
  (DG-3; `runTranscripts`, `runSummarise`, `runSend`, `runBuildDigest` open-db and outer catch, `runCheckSent`).
  `runBuildDigest` prints `already sent; nothing added` also for an uncertain week (DG-4).
- **Send**: `sendOneWeek` discards the `sendMail` result (SE-2); a `markSent` failure after delivery prints the
  lost-connection `failureLine(…, "kept")` (SE-3); a failed `restoreSendStarted` is swallowed (`catch { cleared =
  false; }`, SE-4); `cannot compose the mail` → `{ code: 2, stop: false }` also for an older week in the automatic
  loop, so a lost older file reads as a configuration error every Friday (SE-7); `DigestStore.unsentOlder`
  returns an unread `sendStartedAt` (env #7).
- No migration needed (research § Schema). No `context/foundation/lessons.md` (nothing to apply). E2E off, no UI.
- Baseline (contract): `Baseline on main at 0eca3c0: lint OK; typecheck OK; unit OK 45 passed (= test files; 959
  tests per S-07 archive); build OK`. This plan adds 1 test file (46 at the end).

## Desired End State

- **Daily** (`ai-digest-run daily`): first step `check-mail` (new engine command: `readMailConfig` +
  `transport.verify()`, never a message), then `fetch`, `transcripts`, `summarise` as today. The wrapper captures
  each step's output and decides **alert** iff: any step exit ≥ 2 (incl. timeouts), the wrapper's own 3, `check-mail`
  non-zero, a `^stopped: ` line from `transcripts` or `summarise`, or a `^0/[1-9][0-9]* channels ok` line from
  `fetch`. It prints `run: mode=daily alert=yes reasons=<r1,r2…>` or `run: mode=daily alert=no`, then
  `run: mode=daily exit=<n>`: alert → `max(worst, 2)`; no alert → the honest worst (0 or 1) and the root-only stamp
  `/opt/ai-digest/last-daily-ok` (epoch seconds) is rewritten. `ai-digest-daily.service` gets
  `SuccessExitStatus=1`, so exit 1 (items only) starts no `OnFailure=` mail; friday and check units are unchanged
  in that respect (any non-zero mails).
- **Check** (`ai-digest-run check`): `ai-digest-check.service` is ordered `After=ai-digest-daily.service
  ai-digest-friday.service`, and the wrapper takes the run lock (wait 300 s). It alarms (exit ≥ 1) when
  `ai-digest-daily.timer` or `ai-digest-friday.timer` is not `enabled` + `active`, when the stamp is missing,
  malformed or older than 48 h (`run: mode=check daily_ok=missing|invalid|<hours>h stale`), or when `check-sent`
  says not sent. Friday–Sunday it asks about the current week (as today); Monday–Thursday (a catch-up) it runs
  `check-sent --previous` and alarms with `missed` only when the previous week was not sent; when it was, it prints
  `run: mode=check late: previous week sent` and adds no alarm.
- **Alert mail**: check subject `AI Digest — alarm kontroli (exit <status>)` with a neutral intro naming the three
  causes; the journal part keeps every `^run: ` line from the cut head (≤ 50) before the last 500 lines; the
  journal text is passed through `scrubUserinfo` as well as the env-value redactor; `mode_alert` reads up to 5000
  journal lines; the manual-start line no longer blames systemd < 251. `alert_container` and `step` share one
  hardened flag array.
- **`ad-ops runs`** reads `journalctl -t ai-digest-run --since -14d`.
- **Engine**: no per-video database error ends a `transcripts`/`summarise` batch with exit 2 or without its summary
  line; an unrecorded failure is neither a pass nor pending; open-db/build errors print `describeError`;
  `build-digest` names an uncertain week; `send` prints `message_id=` and a redacted `response=` on success, a
  distinct "sent but not recorded" line, a marker-restore failure line, and an older week that cannot be composed
  is `skipped` with exit 1 while the current week is still tried.
- `AGENTS.md` and `deploy/README.md` § 15 describe all of it; the deferred findings have follow-ups with `Trigger:`.
- Verify: local gate green (46 files); installer container test (`systemd-analyze verify`) and image smoke green;
  after the maintainer's reinstall, the first daily run with the new wrapper and the first Friday check are observed
  (`[human]`).

### Key Discoveries:

- A distinct engine exit code for a stop would make a stop **silent** with the new wrapper and the old image (the
  old image still exits 1); reading the existing `stopped:` / `channels ok` lines is correct in both install orders
  (research Q3, option A rejected).
- The stamp lives in `$APP_DIR`, outside the container mount (`$APP_DIR/root` → `/srv/ai-digest`), so no image
  version reads or writes it (research Q2).
- `Persistent=true` catch-ups start daily, friday and check together after a boot; an `After=` ordering on the check
  unit queues it behind the other two, the run lock is the backstop.
- An "unknown command" from an old image exits 2 → alert: any new wrapper reliance on the engine fails loud.

## What We're NOT Doing

- Deferred with a follow-up `Trigger:` (Phase 6): DG-1 (held items without age), DG-2 (invalid stored summary never
  retried), SE-5 (send history; needs migration 0007), PL-3 (`APP_SHA` in the image), EF-3 (partial-outage
  accounting), EF-4 (429 thrown as exception; would fire env follow-ups #1/#2 via `agent.ts`), friday-run #12 (07:30
  elapse merged into a late 06:00 run), #13d (per-step secrets files), an "abandon an older week" command (rest of
  SE-7).
- No migration, no change to `ATTEMPT_LIMIT`, rule R, `STUCK_AFTER_MS`, `summarise/agent.ts`, `summaries.ts`, the
  `stopped:` texts, the digest or digest-mail wording, the explicit `send <week>` path, timer times, the Friday
  `missed` behaviour of `mode_friday`.
- No off-server check (owner, follow-up #7), no separate engine uid (owner, #6).
- No server action by the run: no install, enable, start or stop of a unit, no engine run on the server, no write to
  `data/`.

## Implementation Approach

Six coarse phases, each green on its own. Engine first (Phases 1–3, test-first in the existing Vitest suites with
temporary SQLite and the in-process `smtp-server`), so the image that the merge deploys already has `check-mail`,
`check-sent --previous` and the new alert mail before any wrapper calls them. Then the wrapper and units (Phases 4–5,
test-first through `deploy/systemd/ai-digest-run.test.ts` with stub `docker`/`flock`/`journalctl`/`systemctl`/`date`,
proven by `systemd-analyze verify` in the installer container test). Phase 6 is docs, follow-ups, seam sweep and the
owner rows. The wrapper stays the policy layer (alert decision, liveness, stamp); the engine only reports facts.

## Critical Implementation Details

- **Install-order safety (contract, run-specific rules).** Old wrapper + new image (the deploy lands at merge,
  before the reinstall): the old wrapper never calls `check-mail` or `check-sent --previous`; every changed engine
  exit stays 0/1/2 with the same meaning to it (SE-7 goes 2 → 1, still alerting on Friday). New wrapper + old image:
  `check-mail` / `check-sent --previous` → `Unknown command` / usage exit 2 → alert, and no stamp is written →
  check alarms: loud, never silent. A Phase 4 test pins "step exits 2 with `Unknown command` → alert=yes".
- **Output capture.** Each engine step runs as `run timeout … docker run … 2>&1 | tee "$OUT_FILE"`; the step's rc is
  docker's own status taken from `PIPESTATUS[0]` (captured in the same statement, e.g. `set +e; …; ps=("${PIPESTATUS[@]}");
  set -e`), never the pipeline's `pipefail` status: with `pipefail` a failing `tee` (disk full) behind a docker exit 0
  would read as rc 1 = "items only". A non-zero `tee` status is a wrapper failure: `die "capture failed"` (exit 3).
  `OUT_FILE` is `mktemp "$APP_DIR/.run-out.XXXXXX"` with `umask 077`, removed after classification and in `cleanup`,
  and swept under the lock like `.run-env.*`. The classifier reads only that file with fixed `grep -qE` patterns;
  nothing from it is evaluated or printed again.
- **No wrapper failure may exit 1 (review F1).** `SuccessExitStatus=1` makes exit 1 a systemd success, and `set -e`
  exits with the failing command's status (a `mktemp`, `printf >`, `mv` or `exec 9>` failure usually exits 1). The
  wrapper therefore sets `FINISHED=1` in `finish`/`die`/`usage` and the `EXIT` trap (`cleanup`) maps any other
  non-zero exit to 3 (`run: mode=<m> wrapper error (exit <n>)`, then `exit 3`); every new file operation of the
  daily path (`OUT_FILE`, stamp temp, `mv`) is followed by `|| die "<what> failed"`. Test: a stub `mktemp` exiting 1
  in the daily run gives exit 3, not 1.
- **Database write failures alert (review F2).** A ` record=failed` (transcripts, summarise) or ` count=failed` line
  (Phase 1) means the database did not take a write: an environment fault, not an item. The classifier adds reason
  `db-write` for a line matching `(record|count)=failed` from `transcripts` or `summarise`, so a 1–2-video batch on
  a broken database still mails. The old image prints ` record=failed` with the same meaning (transcripts), so the
  rule is correct in both install orders. Phase 3 pins the two line forms in the contract tests.
- **Stamp.** Written only by `mode_daily`, under the lock, only on `alert=no`: `printf '%s\n' "$(date +%s)"` to a
  `mktemp` in `$APP_DIR`, then `mv -f` to `last-daily-ok` (root, 600). `mode_check` accepts it only as a regular,
  non-symlink, root-owned (invoking user in dry-run) file of one line `^[0-9]{1,12}$`; age = `date +%s` − value;
  > 172800 s or negative → stale.
- **Previous week (`check-sent --previous`).** Derive it from the current ISO week (Europe/Warsaw), not from
  `now − 168 h`: right after the March DST change (Monday 00:30 CEST) `now − 168 h` lands two weeks back. Test that
  instant.
- **Notify header keep (OB-5).** When the input exceeds `MAX_LINES`, keep up to 50 `^run: ` lines from the dropped
  head, then `(pominięto <n> wcześniejszych linii dziennika)`, then the last `MAX_LINES` lines; redaction and the
  per-line cut apply to all of them.

## Phase 1: Engine catch hygiene (transcripts, summarise, build-digest, open-db)

Driver: tdd
Driver why: per-video catches, the EF-1 branch and the DG-3/DG-4 lines are absent; runner tests with temporary SQLite and a store wrapper that throws on demand can fail first.
Full e2e in phase gate: no

### Overview

EF-1, EF-5 (incl. the `aged` paths), RT-2, RT-3, DG-3, DG-4, env-unsent #8. A database error on one video ends that
video, not the batch; the summary line always prints; exit codes keep their documented meaning (per-video trouble =
1, open-db = 2).

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/run-transcripts.test.ts`, `src/core/run-summarise.test.ts`, `src/core/run-build-digest.test.ts`, `src/core/run-send.test.ts`, `src/core/run-check-sent.test.ts`

**Intent**: Pin the new behaviour before the code: (a) transcripts: a failure whose `recordAttempt` throws
(`record=failed`) followed by a pass counts nothing for earlier pending videos (EF-1); the `record=failed` line names
the cause (RT-3); a throwing `countAttempt` during `settle` (normal and `aged`) prints a per-video line and the batch
continues to its summary line, exit 1 (EF-5); an exception after `attempt()` stored an `ok` row does not raise
`uncounted=` (env #8). (b) summarise: a throwing `save` or `recordFailure` (normal, `aged`, inside `settle`) for one
video prints that video's line, the next video is still summarised, the summary line prints, exit 1; three such
throws in a row stop the batch with the existing streak line (RT-2, EF-5). (c) An open-db failure prints a
`describeError`-shaped line (error name/code present) in transcripts, summarise, send, build-digest, check-sent;
a build failure in `runBuildDigest`'s outer catch likewise (DG-3). (d) `build-digest` in a week with
`send_started_at` set and `sent_at` empty prints the uncertain line, not `already sent` (DG-4).

**Contract**: Throwing store methods are injected the way existing tests fake failures (wrap the real store from a
temporary database); no test opens `data/`.

#### 2. Runners

**File**: `src/core/run-transcripts.ts` (`runTranscripts`), `src/core/run-summarise.ts` (`runSummarise`, `summariseOne` callers), `src/core/run-build-digest.ts` (`runBuildDigest`), `src/core/run-send.ts` and `src/core/run-check-sent.ts` (open-db catch only)

**Intent**: Transcripts: an `unrecorded` failure goes to neither `pending` nor the pass branch (no `hadPass`, no
`settle`); the `catch` line becomes ` record=failed | <describeError, sanitized>`; when `state.recorded` is already
true the caught video is not added to `pending`; `settle` guards each id (`video=<id> count=failed | <cause>`, the
loop goes on). Summarise: one per-video `try` around the whole body (summarise, line, `aged` `recordFailure`,
`pending.add`); the `catch` prints `video=<id> failed class=environment record=failed | <describeError>` and counts as a
failure for `failed` and the streak; `settle` guards each entry the same way. Open-db and build catches use
`describeError(err)` (it already scrubs userinfo). `runBuildDigest`'s `built === null` branch prints
`build-digest: week=<label> send started at <ts> not confirmed; nothing added (run send to check)` when the row is
uncertain, `already sent; nothing added` only when `sent_at` is set.

**Contract**: Exit codes unchanged in meaning: transcripts `bad ? 1 : 0`, summarise `failed > 0 || stopped ? 1 : 0`
(auth stop unchanged), open-db 2, build 0/1/2. The `stopped:` line texts and the summary line formats are unchanged
(the wrapper reads them from Phase 4 on).

#### 3. Agent docs

**File**: `AGENTS.md` (`transcripts`, `summarise`, `build-digest` entries)

**Intent**: Name the `record=failed | <cause>` / `count=failed` lines, "a database error on one video is that video's
failure (exit 1), the batch goes on", and the uncertain-week `build-digest` line.

### Success Criteria:

#### Automated Verification:

- Red first: the new cases in the five test files fail before the runner edits, all other files pass
- Green: `node_modules/.bin/vitest run src/core/run-transcripts.test.ts src/core/run-summarise.test.ts src/core/run-build-digest.test.ts src/core/run-send.test.ts src/core/run-check-sent.test.ts` passes (sandbox disabled)
- Deliberate breaks, each red then restored, with a meta-check in handoff §3: (1) put `unrecorded` back into the pass branch; (2) remove the summarise per-video `try`; (3) remove the `settle` guard; (4) DG-4 back to `already sent` for an uncertain row
- `AGENTS.md` transcripts/summarise/build-digest entries name the new lines (`grep -n 'record=failed' AGENTS.md`)
- Local gate green: lint, typecheck, Vitest (baseline 45 files + 0, tests + delta), build

#### Manual Verification:

- [reviewer] No migration; `ATTEMPT_LIMIT`, rule R, `STUCK_AFTER_MS` and the `stopped:` texts unchanged; open-db still exit 2; single-id paths unchanged; no test opens `data/`

---

## Phase 2: Send path (SE-7, SE-2, SE-3, SE-4, env #7)

Driver: tdd
Driver why: none of the new send lines or the older-week skip exists; `run-send.test.ts` with the in-process `smtp-server` and temporary SQLite can fail first.
Full e2e in phase gate: no

### Overview

`send` tells the truth in every line the Friday alert mail carries.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/run-send.test.ts`, `src/core/db/digests.test.ts` (if the `unsentOlder` type test lives there)

**Intent**: (a) Automatic run, older unsent week whose file is missing or lacks its summary line → line
`send: week=<older> skipped: cannot compose the mail: <cause>`, exit 1 (not 2), no marker, and the current week is
still sent (SE-7); explicit `send <week>` with a missing file stays exit 2; the current week's own compose failure
stays exit 2. (b) Success line `send: week=<w> sent message_id=<id> response="<text>"` with the SMTP server's reply,
the secret values masked (SE-2). (c) `markSent` throwing after the server accepted → `send: week=<w> sent but not
recorded marker=kept | <cause>`, exit 1, later weeks not tried; the next automatic run reports `uncertain` and never
re-sends (SE-3). (d) A certainly-undelivered failure whose `restoreSendStarted` throws → the failure line ends
`marker=kept` and a second line `send: week=<w> marker restore failed | <cause>` (SE-4).

**Contract**: Tests use the in-process `smtp-server` only (AGENTS.md: never a real SMTP host).

#### 2. Send

**File**: `src/core/run-send.ts` (`runSend`, `sendOneWeek`, `failureLine`), `src/core/db/digests.ts` (`unsentOlder`)

**Intent**: `sendOneWeek` learns whether the week is an older week of the automatic loop and returns `{ code: 1,
stop: false }` with the `skipped:` line for its compose failure. Keep the `sendMail` result: `messageId` and
`response` (printable characters only, ≤ 200, through `redact`). A `markSent` failure has its own line. The restore
`catch` keeps the error and prints it. `unsentOlder` returns weeks only (`{ week }`); the loop keeps re-reading the
row through `store.digest` + `refuse` (env #7, narrow the type rather than add a second source of truth).

**Contract**: Exit codes: automatic worst of the weeks (2 > 1 > 0); an older-week compose failure is 1 and not
`stop`; `send: week=<label> sent` stays the line prefix (the docs and tests match on it).

#### 3. Agent docs

**File**: `AGENTS.md` (`send` entry)

**Intent**: Replace "an older week that cannot be composed is skipped" under exit 2 with the exit-1 `skipped:` line;
add `message_id=`/`response=`, `sent but not recorded`, `marker restore failed`.

### Success Criteria:

#### Automated Verification:

- Red first: the new send cases fail, other files pass
- Green: `node_modules/.bin/vitest run src/core/run-send.test.ts src/core/db` passes (sandbox disabled)
- Deliberate breaks, each red then restored, meta-check in handoff §3: (1) older-week compose failure back to `{ code: 2 }`; (2) older-week compose failure with `stop: true` (current week not sent); (3) `markSent` failure printed through the lost-connection `failureLine`; (4) `response=` without `redact`
- `AGENTS.md` `send` entry: `grep -n 'skipped: cannot compose' AGENTS.md` matches and no exit-2 text for an older week remains
- Local gate green (baseline 45 files + 0, tests + delta)

#### Manual Verification:

- [reviewer] Explicit `send <week>` path unchanged; no migration; `response=` redacted; no real SMTP host in tests; marker semantics (`cleared|kept|none`) unchanged

---

## Phase 3: Engine — `check-mail`, `check-sent --previous`, alert mail and the output-line contract

Driver: tdd
Driver why: `check-mail`, `--previous`, the header-keeping mail and the contract tests do not exist; runner tests with the in-process `smtp-server` and temporary SQLite can fail first.
Full e2e in phase gate: no

### Overview

The engine half of #14, #15 (#11) and the alert-mail fixes OB-4, OB-5, #13c, plus tests that pin the lines the
wrapper will read (#16).

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/run-check-mail.test.ts` (new), `src/core/run-check-sent.test.ts`, `src/core/run-notify-failure.test.ts`, `src/core/run-fetch.test.ts`, `src/core/run-transcripts.test.ts`, `src/core/run-summarise.test.ts`

**Intent**: (a) `check-mail` against the in-process server: ok → `check-mail: ok host=***` style line without any
secret, exit 0, the server sees no `MAIL`/`DATA` command; refused AUTH → `check-mail: failed | <cause>` exit 1;
unreachable port → exit 1; missing variable → `check-mail: mail configuration missing or invalid: SMTP_HOST` exit 2;
any argument → usage exit 2; no secret value in any output line. (b) `check-sent --previous` prints the previous ISO
week's state in the same `check: week=<label> …` format and exit codes; at Monday 00:30 Europe/Warsaw right after
the March DST change it names the previous week, not two weeks back; any other argument → usage exit 2. (c)
`notify-failure`: check subject `AI Digest — alarm kontroli (exit <status>)`, intro names "digest nie wyszedł,
codzienny run bez sukcesu od ponad 2 dni, timer wyłączony"; with 600 input lines whose first three are `run: …`, the
mail keeps those three, then the `pominięto` line, then the last 500; a `http://user:pass@host` in the journal is
scrubbed even when not an env value (#13c); daily/friday subjects unchanged. (d) Contract tests: `runFetch` with every
channel failing prints a line matching `^0/[1-9][0-9]* channels ok`; with one of two failing it does not; every stop
path of `runTranscripts` and `runSummarise` prints a line matching `^stopped: ` on stdout and no non-stop path does;
a database write failure in `runTranscripts` / `runSummarise` (Phase 1 lines) prints a line matching
`(record|count)=failed` and no item-only failure does (review F2).

**Contract**: The contract tests name the wrapper as the reader (comment: `deploy/systemd/ai-digest-run.sh`
classifier).

#### 2. Commands

**File**: `src/core/run-check-mail.ts` (new), `src/core/cli.ts` (`main`), `src/core/run-check-sent.ts` (`runCheckSent`), `src/core/digest/week.ts` (only if a previous-week helper is needed), `src/core/run-notify-failure.ts` (`runNotifyFailure`, `INTRO`)

**Intent**: `runCheckMail(deps, args)`: `readMailConfig` → `createTransport(config).verify()` → `transport.close()`
if it exists; lines through `redactor(config)` / `describeError`; exit 0/1/2 as in the tests. `cli.ts` adds
`check-mail` to the allow-list and the usage text, lazy-imported like `send` (no database, no root). `runCheckSent`
accepts exactly `--previous`. `runNotifyFailure`: new check subject/intro, header keep, `scrubUserinfo` over the
redacted journal and subject.

**Contract**: `check-mail` exit 0 verified, 1 could not verify (network, TLS, AUTH), 2 usage or configuration;
never sends. `check-sent [--previous]` exit codes unchanged. `notify-failure` arguments unchanged.

#### 3. Image smoke

**File**: `scripts/image-smoke.sh`

**Intent**: Add a fail-closed case next to the `notify-failure` one: `check-mail` without SMTP configuration exits 2
and names `SMTP_HOST`, printed as `PASS: check-mail fails closed without SMTP configuration (exit 2, names SMTP_HOST)`.

#### 4. Agent docs

**File**: `AGENTS.md` (Commands: new `pnpm run check-mail` entry; `check-sent` `--previous`; `notify-failure` subject and header keep; Project Structure: `run-check-mail.ts`)

### Success Criteria:

#### Automated Verification:

- Red first: `run-check-mail.test.ts` fails (module absent) and the new check-sent/notify-failure/contract cases fail; the contract cases for existing lines may pass at once (they pin today's behaviour) — say which in handoff §3
- Green: the six test files pass (sandbox disabled)
- Deliberate breaks, each red then restored, meta-check in handoff §3: (1) `check-mail` sends a message instead of `verify()`; (2) `SMTP_PASS` printed unredacted in the failure line; (3) previous week as `now − 168 h` (the DST case goes red); (4) notify drops the head `run:` lines; (5) rename the summarise streak line's `stopped:` prefix (contract test goes red)
- `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` ends `ALL PASSED` with the new `PASS: check-mail fails closed …` line (sandbox disabled)
- `AGENTS.md` documents `check-mail` and `check-sent --previous` (`grep -n 'check-mail' AGENTS.md`)
- Local gate green (baseline 45 files + 1 = 46, tests + delta)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> image` has a line matching `^PASS: check-mail fails closed` and a final `ALL PASSED` — format seen as `PASS: notify-failure fails closed without SMTP configuration (exit 2, names SMTP_HOST)` and `ALL PASSED` in `scripts/ci-local.sh --log 0eca3c019c47e1b00f8d598b9a314074319fc589 image`
- [reviewer] `check-mail` never calls `sendMail`; lazy import keeps nodemailer out of other commands; no secret value in any line; `check-sent` without argument unchanged

---

## Phase 4: Daily wrapper — SMTP step, alert policy, stamp, alert mail path (#14, #16, OB-5, #17, #13a)

Driver: tdd
Driver why: the classifier, stamp, `check-mail` step and shared flag array are absent; `ai-digest-run.test.ts` with stub binaries and `units.test.ts` can fail first.
Full e2e in phase gate: no

### Overview

The wrapper half of #14 and #16 and the daily unit's `SuccessExitStatus=1` (decision B1).

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/systemd/ai-digest-run.test.ts`, `deploy/systemd/units.test.ts`

**Intent**: With the stub `docker` printing scripted output and exiting scripted codes per step: (a) `check-mail` is
the first daily step, gets `secrets.env`, no proxy; extend the "secrets.env goes only to …" test with `check-mail`.
(b) Classifier table: all exit 0 → `alert=no`, exit 0, stamp written; transcripts exit 1 without `stopped:` →
`alert=no`, `run: mode=daily exit=1`, stamp written; transcripts or summarise exit 1 with a `stopped: ` line →
`alert=yes reasons=transcripts-stopped` (resp. `summarise-stopped`), exit 2, stamp untouched; fetch `0/3 channels ok`
→ `fetch-all-failed`; fetch `1/3 channels ok` exit 1 → no alert; `check-mail` exit 1 → `check-mail`, exit 2; any step
exit 2 or a timeout 124 → alert; invalid proxy file (wrapper 3) → alert, exit 3; `check-mail` answering
`Unknown command` exit 2 (old image) → alert; transcripts or summarise exit 1 with a `record=failed` or `count=failed`
line → `alert=yes reasons=db-write`, exit 2 (review F2); a stub `mktemp` failing → exit 3, never 1, and a failing
`tee` behind a docker exit 0 → exit 3 (review F1). (c) Stamp file: root-only mode, one epoch line, replaced atomically, no
`.run-out.*` or temp file left after the run; leftovers from a killed run are swept under the lock. (d) `mode_alert`
reads `journalctl … | tail -n 5000`; the no-invocation-id line says `not started by OnFailure= or systemd < 251`.
(e) #13a: the docker argv of `alert_container` and of `step` share the same hardened flag set (assert from the DRY
lines). (f) `units.test.ts`: `ai-digest-daily.service` has `SuccessExitStatus=1`; friday, check and alert units have
none.

**Contract**: The test harness stays `AI_DIGEST_RUN_DRY_RUN=1`, `AI_DIGEST_RUN_APP_DIR`, `AI_DIGEST_RUN_TEST_PATH`.

#### 2. Wrapper

**File**: `deploy/systemd/ai-digest-run.sh` (`step`, new classifier function, `mode_daily`, `lock`, `cleanup`, `mode_alert`, `alert_container`, header comment)

**Intent**: `step` captures output to `OUT_FILE` (Critical Implementation Details) and keeps `LAST_RC`; a
`daily_alerts` helper appends reasons from rc and the captured lines per step name; `mode_daily` runs
`step check-mail yes no 120 check-mail` first, then the three existing steps, prints the `alert=` line, writes the
stamp only on `alert=no`, and finishes with the alert-adjusted exit. One `HARDEN` array holds the flags `step` and
`alert_container` share. `lock` also sweeps `.run-out.*`. Header comment: modes, exits, the alert rule, the stamp,
`SECRETS:` list including `check-mail`.

**Contract**: Lines `run: mode=daily step=<s> exit=<n> seconds=<t>` unchanged; new
`run: mode=daily alert=yes reasons=<comma list>` / `run: mode=daily alert=no`; final `run: mode=daily exit=<n>` with
`n = max(worst, 2)` on alert (3 stays 3), else worst (0/1). Reason tokens: `check-mail`, `fetch-all-failed`,
`transcripts-stopped`, `summarise-stopped`, `db-write`, `<step>-exit<rc>`, `transcripts-skipped`. No wrapper failure
exits 1 (`EXIT` trap → 3, review F1). Friday mode unchanged except the capture.

#### 3. Daily unit

**File**: `deploy/systemd/ai-digest-daily.service`

**Intent**: `SuccessExitStatus=1` in `[Service]`, so exit 1 (items only) is a success for systemd and starts no
`OnFailure=`.

### Success Criteria:

#### Automated Verification:

- Red first: the new wrapper and unit cases fail, other files pass
- Green: `node_modules/.bin/vitest run deploy/systemd` passes (sandbox disabled)
- `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/ad-deploy deploy/ops/ad-deploy-root | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` exits 0 (sandbox disabled)
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED` with `PASS: systemd units installed and verified` (sandbox disabled)
- Deliberate breaks, each red then restored, meta-check in handoff §3: (1) classifier ignores `stopped:`; (2) stamp written on `alert=yes`; (3) `SuccessExitStatus=1` removed (units test) and set to `1 2` (verify stays green — say so: only `units.test.ts` guards the value); (4) `check-mail` exit 1 not alerting; (5) drop one flag from `alert_container`; (6) `EXIT` trap no longer maps a wrapper failure to 3 (the failing-`mktemp` case exits 1); (7) classifier ignores `record=failed`
- Local gate green (baseline 45 files + 1, tests + delta)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has a line matching `^::: shellcheck \([0-9]+ files\)`, `PASS: systemd units installed and verified` and a final `ALL PASSED` — format seen as `::: shellcheck (15 files)`, `PASS: systemd units installed and verified`, `ALL PASSED` in `scripts/ci-local.sh --log 0eca3c019c47e1b00f8d598b9a314074319fc589 ops-check`
- [reviewer] Both install orders fail loud, never silent (old image → `check-mail` exit 2 → alert, no stamp); the captured output is never evaluated or re-printed; no secret reaches an argument or a line; friday and check alert on any non-zero as before

---

## Phase 5: Check liveness and lock (#15, OB-2, #11, #13b)

Driver: tdd
Driver why: the stamp read, the timer predicate, the check lock, the Mon–Thu previous-week path and the bounded `cmd_runs` are absent; `ai-digest-run.test.ts`, `units.test.ts` and `deploy/ops/ad-ops.test.ts` with stubs can fail first.
Full e2e in phase gate: no

### Overview

The check alarms on collection outages and timer state, waits for a running daily/friday, and stops false `missed`
alarms after downtime.

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/systemd/ai-digest-run.test.ts`, `deploy/systemd/units.test.ts`, `deploy/ops/ad-ops.test.ts`

**Intent**: With stub `date` (weekday and epoch), `systemctl` and `docker`: (a) Friday, stamp 27 h old, timers
enabled/active, `check-sent` sent → exit 0 and `run: mode=check daily_ok=27h`; stamp 49 h → `daily_ok=49h stale`,
exit ≥ 1; stamp missing, symlink, foreign owner or `abc` → `missing`/`invalid`, exit ≥ 1; daily or friday timer
`disabled` or `inactive` → exit ≥ 1 with the existing `run: timer=` line. (b) Monday: `check-sent --previous` exit 0
→ `run: mode=check late: previous week sent`, no `missed`, exit 0 if liveness is fine; exit 1 → `missed` line, exit
1. (c) The check takes the run lock (stub `flock` sees the lock file; busy → `lock busy` exit 3). (d)
`units.test.ts`: `ai-digest-check.service` has `After=` naming both `ai-digest-daily.service` and
`ai-digest-friday.service` and no `Wants=`/`Requires=` on them. (e) `ad-ops.test.ts`: `cmd_runs` calls `journalctl`
with `--since -14d`.

#### 2. Wrapper, unit, ad-ops

**File**: `deploy/systemd/ai-digest-run.sh` (`mode_check`, `timer_line`, new stamp reader, `weekday_gate` use), `deploy/systemd/ai-digest-check.service`, `deploy/ops/ad-ops-root` (`cmd_runs`)

**Intent**: `mode_check`: `resolve_tag`, `lock 300`, header, `timer_line` returns non-zero unless `enabled` +
`active` (line format unchanged), stamp line, then by weekday `step check-sent` (Fri–Sun) or `step check-sent-previous
no no 120 check-sent --previous` (Mon–Thu, `late`/`missed` lines); exit = worst of the step and 1 for any liveness
failure. `mode_friday` keeps its own `weekday_gate`. Unit: `After=ai-digest-daily.service ai-digest-friday.service`
added to the existing `After=` line. `cmd_runs`: `journalctl -t ai-digest-run --since -14d -o cat --no-pager`.

**Contract**: Check exit 0 all fine; 1 not sent / missed / stale or missing stamp / timer not enabled+active; 2 a step
error; 3 wrapper could not run. `TimeoutStartSec=10min` unchanged (a queued job's wait behind `After=` is not
counted): worst case lock 300 s + `check-sent` 120 s + `--kill-after=30` + `docker image inspect`/`rm` and two
`systemctl` calls ≈ 460 s < 600 s (review F3). Any later raise of the lock wait or the step timeout must keep this sum
under `TimeoutStartSec`.

### Success Criteria:

#### Automated Verification:

- Red first: the new check, unit and ad-ops cases fail, other files pass
- Green: `node_modules/.bin/vitest run deploy` passes (sandbox disabled)
- Shellcheck command (as in Phase 4) exits 0 (sandbox disabled)
- Installer container test ends `ALL PASSED` with `PASS: systemd units installed and verified` (sandbox disabled)
- Deliberate breaks, each red then restored, meta-check in handoff §3: (1) threshold 49 h → a 49 h stamp passes; (2) `timer_line` back to print-only; (3) Monday with the previous week sent still prints `missed`; (4) no `lock` in `mode_check`; (5) `After=` removed from the check unit
- Local gate green (baseline 45 files + 1, tests + delta)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` has `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected` and a final `ALL PASSED` — format seen as those exact lines in `scripts/ci-local.sh --log 0eca3c019c47e1b00f8d598b9a314074319fc589 ops-check`
- [reviewer] `mode_friday` Mon–Thu `missed` unchanged; check still alerts on any non-zero; `ad-ops runs` still only reads; the stamp is never written by `mode_check` or `ad-ops-root`

---

## Phase 6: Runbook, agent docs, follow-ups, seam sweep and owner rows

Driver: impl
Driver why: runbook prose, follow-up files and a read-only sweep of Phases 1–5 change no behaviour a failing test could lead; stale text found is fixed in place.
Full e2e in phase gate: no

### Overview

Documentation and bookkeeping, plus the maintainer's reinstall and observation rows.

### Changes Required:

#### 1. Runbook

**File**: `deploy/README.md` § 15

**Intent**: Table row for daily gains `check-mail`; check row gains liveness (stamp 48 h, timers) and the Mon–Thu
previous-week rule. Rules: the daily alert policy (alert reasons; exit 1 items-only is no mail because of
`SuccessExitStatus=1`; `run: mode=daily alert=` line), the stamp `/opt/ai-digest/last-daily-ok`, the new check
subject. A "Reinstall after a change in `deploy/`" block with the exact commands and the window of row 6.9.

#### 2. Agent docs

**File**: `AGENTS.md` (Project Structure `deploy/` entry: wrapper alert policy and stamp)

#### 3. Follow-ups bookkeeping

**File**: `context/changes/audit-fixes-batch/follow-ups/review-fixes.md` (new), `context/archive/2026-11-11-automatic-friday-run/follow-ups/review-fixes.md`, `context/archive/2026-11-11-env-failures-and-unsent-week/follow-ups/review-fixes.md`

**Intent**: New file with one item each and a `Trigger:` line for DG-1, DG-2, SE-5, PL-3, EF-3, EF-4, friday-run #12
(carried), #13d, the "abandon an older week" command (rest of SE-7), and an S-09 item: "the wrapper's classifier reads
`^0/[1-9][0-9]* channels ok` from `fetch`; a change of the fetch summary (blogs) must keep it meaning every source
failed or update `ai-digest-run.sh`" (`Trigger: S-09 blog-post-summaries`). Archived files get a `Closed by
audit-fixes-batch (<phase>)` line under friday-run #8, #11, #13 (a–c), #14–#17 and env-unsent #7, #8.

#### 4. Seam sweep (all phases)

**Intent**: Read the diff of Phases 1–5 for duplicated helpers (a second redaction or `describeError` variant, two
stamp/age parsers, a copied flag set), stale comments (wrapper header, `run-notify-failure.ts` `INTRO`, `AGENTS.md`
exit-code text for `send`, `check-sent`, the deploy entry, `deploy/README.md` § 15 "Każdy kod różny od 0
uruchamia…"), and fix them in place.

### Success Criteria:

#### Automated Verification:

- Seam sweep done: findings and fixes listed in handoff §3; `grep -n 'systemd < 251)' deploy/systemd/ai-digest-run.sh` finds only the new wording
- Follow-ups: the new file has a `Trigger:` line per item (`grep -c '^ *Trigger:' context/changes/audit-fixes-batch/follow-ups/review-fixes.md` ≥ 10); archived files carry the Closed lines
- `deploy/README.md` § 15 has the reinstall block and the alert policy (`grep -n 'last-daily-ok\|SuccessExitStatus' deploy/README.md`)
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` PASS
- Deliberate break: a bogus path `src/core/run-nothing.ts` added to `AGENTS.md` makes `validate-rule-files.sh` FAIL; restored
- Scope: `git diff --name-only 0eca3c0..HEAD` lists only files named in this plan (plus `context/changes/audit-fixes-batch/`)
- Local gate green (baseline 45 files + 1 = 46, all deltas)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` has a line matching `Test Files .*46 passed` and none matching `Test Files .*failed` — format seen as `Test Files  45 passed (45)` in `scripts/ci-local.sh --log 0eca3c019c47e1b00f8d598b9a314074319fc589 gate`
- [human] Reinstall `deploy/` on the server — only after the ship step's `scripts/prod-verify.sh <merge sha>` exit 0 (deploy first, then reinstall), Saturday–Wednesday, after 09:00 and never Friday 05:00–09:15, with no unit running (`systemctl is-active ai-digest-daily.service ai-digest-friday.service ai-digest-check.service` prints `inactive` three times). Mac, fresh `main`: `git checkout main && git pull`, `rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/`; server as root: `bash /root/ai-digest-deploy/ops/install-ops.sh` (`changed:` for `/usr/local/sbin/ai-digest-run`, `ai-digest-daily.service`, `ai-digest-check.service`, `systemctl daemon-reload`, then `done`), `systemctl show ai-digest-daily.service -p SuccessExitStatus` (lists 1), `systemctl list-timers 'ai-digest-*'` (timers still enabled; no enable step), Mac `ssh ad-ops status` (`app_tag=<merge sha>`)
- [human] First daily run with the new wrapper (next 05:00, or `systemctl start ai-digest-daily.service` after the reinstall): `journalctl -u ai-digest-daily.service --since today --no-pager` shows `step=check-mail exit=0` first, a `run: mode=daily alert=` line and the final exit; `ls -l /opt/ai-digest/last-daily-ok` (root, 600, today) after `alert=no`; `ssh ad-ops runs` shows the same lines; a failure mail arrived only if `alert=yes`
- [human] First Friday check with the new wrapper: `journalctl -u ai-digest-check.service --since today --no-pager` shows both `run: timer=` lines `enabled=enabled active=active`, `daily_ok=<h>h` under 48, `check: week=<label> sent at …` and no alarm mail
- [human] Confirm the Monday–Thursday check rule: a catch-up check whose previous week was sent prints `late: previous week sent` and sends no alarm (decision A5, read against the owner's 5.15 "missed-Friday policy unchanged"; `mode_friday` still alarms `missed`), or ask to keep alarming

---

## Testing Strategy

### Unit Tests:

- Runner tests with temporary SQLite and store wrappers that throw on demand (Phase 1), the in-process `smtp-server`
  (Phases 2–3), the DST-boundary instant for `--previous`, contract tests for `stopped:` / `channels ok` lines.

### Integration Tests:

- Wrapper tests spawn `ai-digest-run.sh` through bash with stub binaries (dry-run): classifier table, stamp, check
  liveness, lock, old-image `Unknown command` case. Installer container test runs `systemd-analyze verify` on the
  changed units. Image smoke runs `check-mail` fail-closed in the built image.

### Manual Testing Steps:

1. After the reinstall, the first daily journal (row 6.10).
2. The first Friday check (row 6.11).

## Performance Considerations

`check-mail` adds one SMTP connect + AUTH per day (≤ 120 s timeout, normally < 2 s). The output capture writes each
step's output once to a temporary root-only file. `cmd_runs` reads at most 14 days of the wrapper journal.

## Migration Notes

No database migration. Server transition: the merge deploys the image first (engine features ready, old wrapper
unaffected); the reinstall (row 6.9) brings the wrapper and units. Until the first daily run after the reinstall
there is no stamp: a reinstall Saturday–Wednesday leaves at least two daily runs before the Friday check. Rollback of
the wrapper: re-run `install-ops.sh` from the previous `main` `deploy/` (the stamp file is then ignored and can stay).

## References

- Research: `context/changes/audit-fixes-batch/research.md`; scope and finding states: `change.md`
- Audits: `context/audits/observability/2026-11-11_1440-weekly-digest-failed-item-retries-digest-email.md`,
  `2026-11-11_1908-env-outage-retries-unsent-week-send.md`, `2026-11-11_2203-scheduled-daily-run-friday-send-check.md`
- Follow-ups: `context/archive/2026-11-11-automatic-friday-run/follow-ups/review-fixes.md` #8, #11–#17;
  `context/archive/2026-11-11-env-failures-and-unsent-week/follow-ups/review-fixes.md` #7, #8
- Format example: `context/archive/2026-11-11-automatic-friday-run/plan.md`
- Runbook: `deploy/README.md` § 15; PRD FR-012/FR-013 (`context/foundation/prd.md`)

## Known risks

- **`After=` on a queued job**: relies on systemd ordering two independently queued jobs (it does for jobs present in
  the queue together). If it does not hold, the check can run before a caught-up friday run; the lock (300 s) then
  makes it wait for a short run or fail loud (`lock busy`, exit 3) — a false but loud alarm, never a silent one.
- **Output coupling**: the classifier depends on two engine line shapes; pinned by Phase 3 contract tests and the S-09
  follow-up. A renamed line would make a stop look like items-only (silent) — the contract tests are the guard.
- **Quiet-day outage (review F4, owner decision #16)**: one or two videos `blocked` (IP block) or summarise
  environment failures (529) on a day with fewer than three waiting videos end exit 1 without `stopped:` → no daily
  mail. Accepted by #16 ("mail only for code 2/3 or a stopped batch"); the videos stay waiting, a busier day stops the
  batch (mail), the 7-day `STUCK_AFTER_MS` bound exhausts them into the digest's „Bez transkryptu”, and the stamp is
  still written (the run itself worked). Would change: the owner wanting any `blocked` to mail.
- **`check-mail` timeout (review F5)**: `createTransport` timeouts (connect 30 s + greeting 30 s + socket 60 s) can
  approach the 120 s step timeout; a 124 still alerts (`check-mail`), so it is loud, only the cause line is less
  precise. Phase 3 may pass `socketTimeout: 30_000` to `createTransport` for `check-mail`.
- **SMTP down**: the alert mail fails too; "loud" is then the failed unit plus `run: mode=daily alert=yes
  reasons=check-mail` in `ssh ad-ops runs` (OB-1 caveat, owner accepted the same-VPS check).

## Autonomous decisions

- **A1 — #16 mechanism B1 (`SuccessExitStatus=1` on the daily unit, wrapper raises an alert to ≥ 2), not B2 (wrapper
  maps items-only to 0).** Why: the journal and `systemctl` keep the honest `exit=1`, the stamp keys on the wrapper's
  alert decision, and unit + wrapper ship in one installer run so they never mismatch. Rejected B2: `exit=0` hides
  item failures from a quick look and needs a second "worst step" field. Would change: a systemd on the server that
  rejects `SuccessExitStatus` for `Type=oneshot` (verify in the installer test says otherwise) or the owner wanting
  `exit=0` for items-only.
- **A2 — `check-mail` first in `mode_daily`.** Why: fails fast, its line sits next to the header in the mail and
  `ad-ops runs`; later steps still run. Rejected last: no benefit, the alert rule is identical. Would change: none.
- **A3 — OB-4 neutral check subject `AI Digest — alarm kontroli (exit <status>)` with the cause in the `run:` /
  `check:` lines.** Rejected distinct wrapper exit codes per cause (a new contract between wrapper and mail for a
  low finding). Would change: the owner wanting the cause in the subject.
- **A4 — #11 ordering via `After=` + `lock 300`, `TimeoutStartSec` unchanged.** Rejected a 5 h lock wait with a 5 h 30
  min timeout (lock order is not FIFO, so check could still win against a caught-up friday run). Would change: the
  Known risk above observed on the server.
- **A5 — Mon–Thu check asks about the previous week (`check-sent --previous`) and alarms `missed` only when it was not
  sent.** This narrows the Mon–Thu "alarm only" policy the owner kept at 5.15 for the check (not for `mode_friday`),
  following follow-up #11's fix idea; `[human]` row 6.12 asks for confirmation. Rejected: `check-sent` before the gate
  with the current week (wrong week on Monday, the false alarm stays). Would change: the owner answering 6.12 "keep
  alarming" → drop the `--previous` path, keep only the lock/`After=`.
- **A6 — OB-5 fix split: engine keeps the head `run:` lines, wrapper reads up to 5000 lines.** Safe in both install
  orders (each side alone is no worse than today). Rejected wrapper-only prepending (bash text processing of the
  journal in the root wrapper). Would change: none.
- **A7 — SE-7 older-week compose failure → exit 1 `skipped:`, current week still tried; "abandon a week" deferred.**
  Why: removes the false "configuration" meaning without a schema or a new command. Would change: the owner wanting
  the week dropped automatically.
- **A8 — env #7: narrow `unsentOlder` to weeks.** Rejected using its `sendStartedAt` (a second source next to the
  re-read under `refuse`). Would change: none.
- **A9 — #13a: one shared flag array plus a test; `scripts/image-smoke.sh` keeps its own copy.** Why: the smoke runs
  outside the wrapper. Would change: a later drift between the smoke and the wrapper.
- **A10 — PRD FR-012 literal ("błąd runu wysyła e-mail") is narrowed for the daily run by owner decision #16 (PR
  #44); no PRD edit (skills own `context/foundation/`).** Not a decision against the owner, so no extra `[human]`
  row. Would change: the owner asking `/10x-prd` to restate FR-012.
- **A11 — Six phases, drivers tdd ×5 / impl ×1.** Research proposed impl for the wrapper phases; tests with stub
  binaries can lead them (the S-07 wrapper phase was tdd the same way). Would change: a phase agent finding the
  behaviour already present → `Driver: tdd → impl (<evidence>)`.
- **A12 — Complexity HIGH, 0 questions asked (autonomous run, research + owner decisions settle the design).**

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Engine catch hygiene (transcripts, summarise, build-digest, open-db)

#### Automated

- [x] 1.1 Red first: new catch, line and DG-3/DG-4 cases fail, other files pass — 864da68
- [x] 1.2 Green: the five runner test files pass — 864da68
- [x] 1.3 Deliberate breaks (unrecorded as pass, no summarise per-video try, no settle guard, DG-4 as already sent) go red and are restored — 864da68
- [x] 1.4 AGENTS.md transcripts/summarise/build-digest entries name the new lines — 864da68
- [x] 1.5 Local gate green (baseline + delta) — 864da68

#### Manual

- [x] 1.6 [reviewer] No migration; ATTEMPT_LIMIT, rule R, STUCK_AFTER_MS, stopped: texts unchanged; open-db exit 2; no test opens data/ — 258892f (impl-review)

### Phase 2: Send path (SE-7, SE-2, SE-3, SE-4, env #7)

#### Automated

- [x] 2.1 Red first: new send cases fail, other files pass — 7021ed4
- [x] 2.2 Green: run-send and db tests pass — 7021ed4
- [x] 2.3 Deliberate breaks (older compose exit 2, older compose stops the run, markSent as lost connection, response unredacted) go red and are restored — 7021ed4
- [x] 2.4 AGENTS.md send entry: skipped line exit 1, no exit-2 text for an older week — 7021ed4
- [x] 2.5 Local gate green (baseline + delta) — 7021ed4

#### Manual

- [x] 2.6 [reviewer] Explicit send path and marker semantics unchanged; response redacted; no real SMTP host; no migration — 258892f (impl-review)

### Phase 3: Engine — `check-mail`, `check-sent --previous`, alert mail and the output-line contract

#### Automated

- [x] 3.1 Red first: check-mail module absent, new check-sent/notify-failure cases fail; contract cases reported — 93eec53
- [x] 3.2 Green: the six test files pass — 93eec53
- [x] 3.3 Deliberate breaks (check-mail sends, SMTP_PASS unredacted, previous week as now-168h, head run: lines dropped, stopped: prefix renamed) go red and are restored — 93eec53
- [x] 3.4 Image build and image-smoke ALL PASSED with the check-mail fail-closed line — 93eec53
- [x] 3.5 AGENTS.md documents check-mail and check-sent --previous — 93eec53
- [x] 3.6 Local gate green (baseline + 1 file + delta) — 93eec53

#### Manual

- [x] 3.7 [reviewer] (CI at ship) image log has ^PASS: check-mail fails closed and ALL PASSED — CI ci-local@277659f
- [x] 3.8 [reviewer] check-mail never calls sendMail; lazy import; no secret value in any line; check-sent without argument unchanged — 258892f (impl-review)

### Phase 4: Daily wrapper — SMTP step, alert policy, stamp, alert mail path (#14, #16, OB-5, #17, #13a)

#### Automated

- [x] 4.1 Red first: new wrapper and unit cases fail, other files pass — f35d9e9
- [x] 4.2 Green: deploy/systemd tests pass — f35d9e9
- [x] 4.3 shellcheck on the CI file set exits 0 — f35d9e9
- [x] 4.4 Installer container test ALL PASSED with the systemd units verified line — f35d9e9
- [x] 4.5 Deliberate breaks (stopped: ignored, stamp on alert, SuccessExitStatus removed, check-mail exit 1 silent, alert flag drift, wrapper failure exits 1, record=failed ignored) go red and are restored — f35d9e9
- [x] 4.6 Local gate green (baseline + 1 file + delta) — f35d9e9

#### Manual

- [x] 4.7 [reviewer] (CI at ship) ops-check log has the shellcheck line, the systemd units verified PASS line and ALL PASSED — CI ci-local@277659f
- [x] 4.8 [reviewer] Both install orders fail loud; captured output never evaluated or re-printed; no secret in argv or lines; friday/check alert on any non-zero — 258892f (impl-review)

### Phase 5: Check liveness and lock (#15, OB-2, #11, #13b)

#### Automated

- [x] 5.1 Red first: new check, unit and ad-ops cases fail, other files pass — f7b70df
- [x] 5.2 Green: deploy tests pass — f7b70df
- [x] 5.3 shellcheck on the CI file set exits 0 — f7b70df
- [x] 5.4 Installer container test ALL PASSED with the systemd units verified line — f7b70df
- [x] 5.5 Deliberate breaks (49 h threshold, print-only timer_line, Monday missed despite sent, no lock, no After=) go red and are restored — f7b70df
- [x] 5.6 Local gate green (baseline + 1 file + delta) — f7b70df

#### Manual

- [x] 5.7 [reviewer] (CI at ship) ops-check log has the ad-ops runs PASS line and ALL PASSED — CI ci-local@277659f
- [x] 5.8 [reviewer] mode_friday missed unchanged; check alerts on any non-zero; ad-ops runs only reads; stamp written only by mode_daily — 258892f (impl-review)

### Phase 6: Runbook, agent docs, follow-ups, seam sweep and owner rows

#### Automated

- [x] 6.1 Seam sweep: duplicated helpers and stale comments fixed, listed in handoff — 7678ad3
- [x] 6.2 Follow-ups: new review-fixes.md with Trigger lines, Closed lines in archived files — 7678ad3
- [x] 6.3 deploy/README.md § 15 has the reinstall block and the alert policy — 7678ad3
- [x] 6.4 validate-rule-files.sh PASS — 7678ad3
- [x] 6.5 Deliberate break (bogus AGENTS.md path) fails validate-rule-files and is restored — 7678ad3
- [x] 6.6 Scope: diff lists only the planned files — 7678ad3
- [x] 6.7 Local gate green (baseline + 1 file + all deltas) — 7678ad3

#### Manual

- [x] 6.8 [reviewer] (CI at ship) gate log Test Files 46 passed, none failed — CI ci-local@277659f
- [x] 6.9 [human] Reinstall deploy/ after prod-verify exit 0, Saturday–Wednesday outside Friday 05:00–09:15 with no unit running; installer changed lines, SuccessExitStatus shown, timers still enabled — decyzja właściciela 2026-11-12: zamknięte z dowodem: reinstall-deploy.sh 2026-11-12 ok (installer 5 zmian, `SuccessExitStatus=1`, timery enabled); daily z nowym wrapperem przeszedł tego samego dnia
- [x] 6.10 [human] First daily run with the new wrapper observed: check-mail first, alert= line, stamp written, mail only on alert=yes — potwierdzone 2026-11-12 (run ręczny 09:52 UTC, image 0a3a16f): `check-mail: ok` jako pierwszy krok, `alert=no`, exit 0, stamp `last-daily-ok` 09:53:19 UTC, brak maila o błędzie
- [x] 6.11 [human] First Friday check with the new wrapper: timers enabled/active, daily_ok under 48 h, week sent, no alarm — decyzja właściciela 2026-11-18: piątkowe przebiegi zalogowały `run: mode=friday exit=0` i `mode=check exit=0`
- [x] 6.12 [human] Confirm the Monday–Thursday check rule (previous week sent → no alarm) against the 5.15 policy, or keep alarming — decyzja właściciela 2026-11-12: zaległa kontrola pon–czw alarmuje tylko, gdy poprzedni tydzień nie wyszedł (zastępuje 5.15 w tej części)
