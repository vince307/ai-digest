# Automatic Friday run with daily collection, failure mail and an independent sent check — Implementation Plan

## Overview

Roadmap slice **S-07** (`automatic-friday-run`): the author gets the digest on Friday by 09:00 Europe/Warsaw without
running anything by hand. Owner decisions (agent contract, run-specific rules; `change.md`):

- **Daily** `fetch` → `transcripts` → `summarise`; **Friday** `build-digest` → `send`, delivered by 09:00.
- A run failure sends an e-mail; repeating a run never summarises or sends twice.
- **Independent check**: a separate timer on the same VPS, after the Friday send window, alarms by e-mail when the
  current week was not sent (weaker than FR-012 literally — `[human]` row 5.14).
- Units and scripts live in `deploy/`; the maintainer installs them as root (exact commands in `deploy/README.md`,
  `[human]` rows). The timer reads the deployed image tag at run time. The transcript proxy comes only from the
  root-owned `/opt/ai-digest/transcript-proxy`. The run never triggers a production engine run.

Plus the follow-ups whose `Trigger:` names S-07, chiefly env-failures-and-unsent-week #9 (stuck-video age bound,
before the daily timer runs) and #10 (current week "not tried" line). Code and comments English; mail text Polish.

## Current State Analysis

From `research.md` (anchors are file + symbol):

- **No scheduler exists** (no unit, timer or crontab in the repo). Repeat-safety already lives in the engine:
  `summarise` takes only videos without a summary, automatic `send` of a sent week exits 0 and sends nothing,
  `build-digest` in a sent week adds nothing. S-07 must add no bypass (no `--force`, no `send <week>` from a timer).
- **Server container shape**: only `probe-transcripts` runs through root code (`deploy/ops/ad-ops-root`
  `cmd_probe_transcripts`: `timeout … docker run --rm --name … --pull never --read-only --tmpfs /tmp:… --cap-drop ALL
  --security-opt no-new-privileges --memory 1g --pids-limit 256 [--env-file <proxy>] "$IMAGE:$tag"`). `read_tag`
  (40-hex only, never sources `deploy.env`) and `read_proxy_file` (root-owned, no group/other bits, one line,
  `http://` + tailnet IP or DNS name) are the server's validators. The image runs `USER node` (uid 1000),
  `AI_DIGEST_ROOT=/srv/ai-digest`, so a scheduled container needs no `cd` and no `--user`.
- **Secrets**: `/opt/ai-digest/secrets.env` (`root:root` 600) holds `CLAUDE_CODE_OAUTH_TOKEN`, the six SMTP/mail
  variables and `YOUTUBE_API_KEY`; `docker --env-file` reads it client-side, so the caller must be root.
- **`summarise` under `--read-only`**: the SDK's bundled CLI may write under `$HOME/.claude*`; no `CLAUDE_CONFIG_DIR`
  in the `Dockerfile`. Never exercised read-only with a real call.
- **Exit codes** (research § 4): every step returns 0 / 1 / 2; `send` auto loop `if (r.stop) return worst` returns
  before the current week with no line naming it (#10, audit SE-6); the outer `catch` prints `send: <error>`
  naming no week (#6). `AGENTS.md`'s `send` entry already describes the older-week catch-up (commit `433c1c6`; plan
  review F3 corrected an earlier "stale" claim) — it only lacks the new `not tried` line.
- **Rule R** (`src/core/pending-failures.ts` `createPendingFailures`, used by `runTranscripts` and `runSummarise`):
  environment failures are pending and counted only when another video passes, so a queue holding only stuck
  videos is retried daily without bound (#9). `waitingVideos` (`src/core/db/transcripts.ts`) and
  `waitingForSummary` (`src/core/db/summaries.ts`) return no age; `items.seen_at` is `NOT NULL` (migration 0001);
  the `ok` transcript row's `last_attempt_at` is the time the video started waiting for a summary.
- **Mail**: `readMailConfig`, `createTransport`, `redactor` in `src/core/mail/smtp.ts`; `redactor(config: MailConfig)`
  takes the config (not a value list) and masks only the SMTP fields, not `YOUTUBE_API_KEY` or
  `CLAUDE_CODE_OAUTH_TOKEN`.
- **Failure lines today**: transcripts per-video lines end ` counted=pending` on `blocked`/`error`; there is no
  batch-level `catch` in `runTranscripts` (try/finally), only the per-video `catch` (which may leave the failure
  unrecorded, `record=failed`). Summarise failing lines end ` class=environment` / ` class=item` (nothing for
  auth/limit) and carry no `counted=` suffix.
- **Sent fact**: `createDigestStore(db).digest(week)` → `{week, path, sentAt, sendStartedAt}`; `isoWeek(now)` in
  `src/core/digest/week.ts` gives the Europe/Warsaw label.
- **CI**: `scripts/ci-local.sh` `job_ops_check` shellchecks every `deploy/*.sh` (the `case` `*` matches `/`), runs
  `deploy/ops/install-ops.test.sh` in `ubuntu:24.04` (900 s); `.github/workflows/image.yml` mirrors it with
  `git ls-files 'deploy/*.sh' …`. Research observed `systemd-analyze verify` (systemd 255.4) in that image: exit 1 on a
  bad `OnCalendar` or a missing `ExecStart` binary, an unknown key only warns.
- No `context/foundation/lessons.md` exists (nothing to apply). E2E off, no UI, no DESIGN-GAP.
- Baseline (contract): `Baseline on main at ab831c5: lint OK; typecheck OK; unit OK 41 passed (= test files; 881
  tests per ci-local@03c4ba3 gate log); build OK`. This plan adds 4 test files (45 at the end).

## Desired End State

- `/usr/local/sbin/ai-digest-run` (from `deploy/systemd/ai-digest-run.sh`), started by systemd:
  `ai-digest-daily.timer` (`*-*-* 05:00 Europe/Warsaw`) → `fetch`, `transcripts` (only this step gets the proxy
  env-file), `summarise`, every step runs regardless of an earlier step's exit, exit = worst;
  `ai-digest-friday.timer` (`Fri *-*-* 06:00` and `Fri *-*-* 07:30 Europe/Warsaw`) → `build-digest`, then automatic
  `send` (skipped only after a build exit 2); `ai-digest-check.timer` (`Fri *-*-* 09:15 Europe/Warsaw`) → `check-sent`.
  All `Persistent=true`. Daily and Friday share one `flock`; the image tag is read once per run from `deploy.env`.
- Any non-zero exit of the daily, Friday or check service starts `ai-digest-alert@<unit>.service` (`OnFailure=`),
  which mails that invocation's journal (stdout + stderr) through the new engine command `notify-failure`, with every
  secret value redacted. One failed invocation → one mail.
- `check-sent`: current ISO week (Europe/Warsaw) sent → exit 0; otherwise exit 1 with
  `check: week=<label> not built | built, not sent | uncertain (send started <ts>)` → alarm mail.
- A Friday or check run that starts Monday–Thursday (a `Persistent=true` catch-up after downtime spanning the weekend)
  builds and sends nothing: one `missed` line, exit 1 → failure mail.
- Engine: a failing video waiting ≥ 7 days is counted at once in a batch (#9); `send` names the current week when an
  older week's failure stops the run (#10) and names the week in its outer-catch line (#6).
- `ssh ad-ops runs` (read-only) prints the timers' state and the wrapper's recent `run:` lines.
- Docs: `deploy/README.md` § 15 (install, times, logs, test alert, manual run, disable); `AGENTS.md` entries.
- Verify: local gate green (45 files); the installer container test runs `systemd-analyze verify` on the units;
  after the maintainer installs, the first daily run and the first Friday send are observed (`[human]`).

### Key Discoveries:

- Repeat-safety needs no new code — only the absence of bypasses, asserted on the unit files (Phase 4) and on the
  wrapper's docker argv (Phase 3).
- `OnFailure=` + `$MONITOR_INVOCATION_ID` (systemd ≥ 251) covers step failures, wrapper crashes, lock timeouts and
  `TimeoutStartSec` kills through one mail path.
- With daily cadence and `ATTEMPT_LIMIT` 3, a video still waiting after 7 days has had uncounted failures, so the
  age bound needs no migration.

## What We're NOT Doing

- No migration (research R1; the age is time waiting, not time since the first uncounted failure).
- No metadata refresh (D4; follow-up with trigger "before 2026-12-10"), no separate engine uid (D5), no probe
  hardening (D6), no per-run cap (video-transcripts #10), no dub-pick fix for NULL `audio_language`
  (video-transcripts #9), no dedicated Pi health check (observability #2), no SDK version in `summaries` (#17).
- No audit 2026-11-11_1908 fixes EF-1, EF-5, SE-7 (batched later by owner decision).
- No `ad-ops` command that installs, starts or triggers units or engine runs (D3); `ad-ops runs` only reads.
- No off-server check (owner decision; `[human]` row 5.14).
- No dedupe store for failure mails; no change to `ATTEMPT_LIMIT`, rule R itself, the 48 h `no_captions` rule,
  `build-digest` membership, the explicit `send <week>` path, digest or digest-mail wording.
- No change to observability #6's truncation semantics: `truncated=` stays report-only (the zero-channel half is
  closed by `sources.ts` `schema` `youtube.min(1)`).
- No production engine run, no `ssh root@`, no server file written by the run.

## Implementation Approach

Five coarse phases, each green on its own: two engine phases (test-first: the age bound + send lines, then the two new
commands), the root wrapper (test-first with stub binaries, the `deploy/ops/ad-ops.test.ts` pattern), the systemd
units + installer + `ad-ops runs` + image smoke (impl; proven by `systemd-analyze verify` in the installer container
test), and a closing docs/bookkeeping/seam-sweep phase with the `[human]` rows. Root-side shell owns server facts
(tag, secrets, proxy, lock, weekday); the engine owns data semantics (waiting, sent, exhausted). The wrapper only
aggregates exit codes and never parses engine output.

## Critical Implementation Details

- **Age bound (#9)**: `WaitingVideo` gains `waitingSince` (`items.seen_at`); `SummaryCandidate` gains
  `waitingSince` (the `ok` transcript's `last_attempt_at`). `STUCK_AFTER_MS = 7 * 24 * 3600_000` lives next to
  `ATTEMPT_LIMIT` in `src/core/db/attempts.ts`. In a **batch**, a failure that rule R would hold (transcripts
  `blocked`/`error` incl. the per-video `catch` when its uncounted row was recorded — an unrecorded failure is never
  counted; summarise `environment`) of a video with
  `now - waitingSince >= STUCK_AFTER_MS` is counted at once instead of pending (transcripts: record uncounted, then
  `countAttempt`; summarise: `recordFailure`), so a later `stopped:` cannot drop it. The transcripts failing line ends
  ` counted=age` instead of ` counted=pending`; the summarise failing line gains ` counted=age` after its
  ` class=environment`; the existing `counted`/`exhausted` lines follow. A single-id run is
  unchanged (never counts an environment failure). Auth/limit summarise failures stay uncounted.
- **Wrapper modes and exits**: `ai-digest-run daily|friday|check|alert <unit>`. Exit = worst step exit (0/1/2);
  3 = the wrapper could not run a step (no valid `APP_TAG`, image absent, `secrets.env` missing, lock timeout,
  invalid proxy file for the transcripts step — that step is skipped with a line, the others still run, `missed`
  weekday). Lines: `run: mode=<m> app_tag=<sha> start`, `run: mode=<m> step=<s> exit=<n> seconds=<t>`,
  `run: mode=<m> exit=<n>`. Root only (dry-run excepted), fixed `PATH`, nothing sourced, every argument fixed.
- **Engine container line** (every step; the probe's flags plus data, secrets and a Claude home):
  `timeout --kill-after=30 <step timeout> docker run --rm --name ai-digest-run-<step> --pull never --read-only
  --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --tmpfs /home/node:rw,nosuid,nodev,size=64m,uid=1000,gid=1000
  --cap-drop ALL --security-opt no-new-privileges --memory 2g --pids-limit 512 [--env-file /opt/ai-digest/secrets.env]
  -e CLAUDE_CONFIG_DIR=/home/node/.claude -e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1
  -v /opt/ai-digest/root:/srv/ai-digest [--env-file <proxy env, transcripts only>] ghcr.io/vince307/ai-digest:<tag>
  <step>`. `secrets.env` only for the steps that read a secret — `fetch` (YouTube key), `summarise` (Claude token),
  `send` and `notify-failure` (SMTP); never for `transcripts` (third-party text, proxy), `build-digest`, `check-sent`
  (plan review F6: least privilege). Step timeouts: fetch 900 s, transcripts 3600 s, summarise 3600 s, build-digest
  300 s, send 300 s, check-sent 120 s, notify-failure 120 s (`-i`, no data mount). `docker rm -f` of a leftover name
  before each step.
- **Proxy env-file**: the five lines of `cmd_probe_transcripts`, written with bash builtins under `umask 077` to
  `/opt/ai-digest/.run-env.XXXXXX`, removed by the one EXIT trap. `read_tag` and `read_proxy_file` are copied
  verbatim from `deploy/ops/ad-ops-root` (no sourcing between root scripts); a Vitest case asserts the two function
  bodies are byte-identical. Under the lock, before the first step, leftover `.run-env.*` files of a SIGKILLed run are
  deleted (`find "$APP_DIR" -maxdepth 1 -name '.run-env.*' -type f -delete`, as `cmd_probe_transcripts` does).
- **Lock**: `daily` `flock -w 1800`, `friday` `flock -w 4800` on `/opt/ai-digest/.run.lock` (never deleted); `check`
  and `alert` take no lock. The Friday wait ends 80 min after the start, so the 06:00 attempt gives up by 07:20 —
  before the 07:30 elapse, which systemd would otherwise merge into the still-activating service and lose (plan
  review F2) — and the 07:30 attempt by 08:50. Service `TimeoutStartSec`: daily 3 h, friday 2 h, check 10 min, alert
  10 min.
- **Weekday gate**: `friday` and `check` proceed only when `TZ=Europe/Warsaw date +%u` is 5, 6 or 7 (same ISO week as
  that Friday); otherwise `run: mode=<m> missed: started on weekday <n> after the Friday slot; run build-digest and
  send by hand`, exit 1.
- **Alert**: `ai-digest-alert@.service` (`%i` = failed unit; no `OnFailure=` of its own). The wrapper validates `%i`
  against the three service names, reads `journalctl _SYSTEMD_INVOCATION_ID=$MONITOR_INVOCATION_ID -o cat
  --no-pager` (fallback when the variable is absent: `journalctl -u <unit> --since -6h -n 300 -o cat`, with a line
  saying so), keeps the last 500 lines, and pipes them to `notify-failure --unit <unit> --status
  <MONITOR_EXIT_STATUS|unknown>`. The alert must not share the failed run's cause (plan review F1): when `APP_TAG` is
  none/invalid or its image is absent, `alert` falls back to the newest locally present `ghcr.io/vince307/ai-digest`
  image (`docker image ls --format` on that repository only, tag validated as 40 hex) and prints
  `run: mode=alert fallback image=<tag> (reason)`; only with no local image or no `secrets.env` does it exit 3
  without mail (Known risks).
- **`check` mode** also prints `run: timer=<name> enabled=<…> active=<…>` for the daily and Friday timers before
  `check-sent`, so a disabled schedule is named in the alarm.

## Phase 1: Engine — stuck-video age bound and send lines, test-first

Driver: tdd
Driver why: no age field, no age rule and no "not tried" line exist; store and runner tests with temporary SQLite and fakes can fail first.
Full e2e in phase gate: no

### Overview

#9: a failing video waiting ≥ 7 days is counted in a batch even when rule R would hold it. #10: when an older week's
send stops the automatic run, one line names the current week as not tried. #6: the outer `catch` line names the
week. The stale `AGENTS.md` `send` entry is corrected.

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/db/transcripts.test.ts`, `src/core/db/summaries.test.ts`, `src/core/run-transcripts.test.ts`,
`src/core/run-summarise.test.ts`, `src/core/run-send.test.ts`

**Intent**: Pin the age field, the bound at its edge, and the two send lines.

**Contract**: cases —
- store: `waitingVideos` returns `waitingSince` = `items.seen_at`; `waitingForSummary` returns `waitingSince` = the
  `ok` transcript's `last_attempt_at`;
- transcripts batch (`now` fixed): three `blocked` in a row where the first video was seen 7 days + 1 s ago and the
  others 1 day ago → `stopped:`, the old video's row at attempts +1 (read from the table), the others unchanged,
  its line ends ` counted=age`, `uncounted=2`; seen exactly 7 days ago → counted (`>=`); 7 days − 1 s → pending;
  an old video at attempts 2 → `exhausted` line and `exhausted=1`; a throw caught by the per-video `catch` on an old
  video → counted, unless its row write failed (`record=failed` → nothing counted);
- summarise batch: same shape with `environment` failures and `summary_failures` rows; an old video's `limit` or
  `auth` failure stays uncounted; single id of an old video with an environment failure → no row (unchanged);
- send (local `smtp-server`): W45 certain with RCPT 550 + W46 built → the existing `marker=cleared` line, then
  `send: week=2026-W46 not tried: an older week's send failed` on stderr, exit 1, W46 not sent; an unexpected throw
  (wrapping `deps.openDatabase` store whose `unsentOlder` throws) → `send: week=<current> error: …`, exit 2.

#### 2. Stores and runners

**Files**: `src/core/db/attempts.ts`, `src/core/db/transcripts.ts`, `src/core/db/summaries.ts`,
`src/core/run-transcripts.ts`, `src/core/run-summarise.ts`, `src/core/run-send.ts`

**Intent**: Add `waitingSince` to both queries and `STUCK_AFTER_MS`; in each batch, count an aged failure at once
(see Critical Implementation Details); in `runSend`, print the not-tried line before `return worst` after an older
week's `stop`, and name the week in the outer `catch` line.

**Contract**: `WaitingVideo.waitingSince: string`, `SummaryCandidate.waitingSince: string`; per-video failing line
suffix ` counted=age`; send lines `send: week=<label> not tried: an older week's send failed` and
`send: week=<label> error: <redacted message>`. Exit codes unchanged. Doc comments of `waitingVideos`,
`waitingForSummary`, `runTranscripts`, `runSummarise` and `pending-failures.ts` mention the age bound.

#### 3. Agent docs

**File**: `AGENTS.md` (`pnpm run transcripts`, `pnpm run summarise`, `pnpm run send` entries)

**Intent**: Transcripts/summarise: a failure of a video waiting ≥ 7 days (transcripts: since it was collected;
summarise: since its transcript) is counted even in an outage batch (` counted=age`). Send: the entry already states
the older-week rule; add that the first older-week failure prints the current week's `not tried` line and that the
outer error line names the week.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/db/transcripts.test.ts src/core/db/summaries.test.ts src/core/run-transcripts.test.ts src/core/run-summarise.test.ts src/core/run-send.test.ts` fails on the new cases; every other test file passes
- Green: the same command passes (sandbox disabled)
- Deliberate break + meta-check: (a) skip the age check in `runTranscripts` → the old-video outage case red (meta-check: it reads `attempts` from the table, not the output line); (b) `>` instead of `>=` → the exactly-7-days case red; (c) apply the bound in `runSummarise` to `limit` failures → the limit case red; (d) drop the not-tried line → the RCPT-550 case red. Each restored
- `AGENTS.md`: `rg -n "never sent automatically|unsent older week" AGENTS.md src/core` prints nothing; `rg -n "counted=age" AGENTS.md` prints the transcripts and summarise lines; `rg -n "not tried" AGENTS.md` prints the send line
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline 41 files + 0, + new tests); `pnpm build`

#### Manual Verification:

- [reviewer] No migration file added; `ATTEMPT_LIMIT` and `pending-failures.ts` behaviour unchanged; the single-id paths unchanged; no test opens `data/ai-digest.db`

---

## Phase 2: Engine — `notify-failure` and `check-sent` commands, test-first

Driver: tdd
Driver why: neither command exists; runner tests with the in-process `smtp-server` and temporary SQLite can fail first.
Full e2e in phase gate: no

### Overview

Two lazy-imported CLI commands the wrapper calls: `notify-failure` mails a journal read from stdin; `check-sent` reads
whether the current week was sent.

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/run-notify-failure.test.ts` (new), `src/core/run-check-sent.test.ts` (new); each ends with a
"real entry point under tsx" case like `src/core/run-send.test.ts` (proves the `cli.ts` allowlist and lazy import)

**Intent**: Pin mail content, redaction by value, config failure and the sent states; never a real SMTP host.

**Contract**: cases —
- notify-failure: `--unit ai-digest-daily.service --status 1` with a stdin body → one message received by the local
  `smtp-server`, subject `AI Digest — błąd: ai-digest-daily.service (exit 1)`, text part = a Polish first line
  („Codzienny run (fetch → transcripts → summarise) zakończył się błędem.”) + the body, HTML part with the body
  escaped in `<pre>`; unit `ai-digest-check.service` → subject `AI Digest — alarm: digest tygodnia nie wyszedł`;
  body containing the values of `SMTP_PASS`, `SMTP_USER`, `YOUTUBE_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN` (and
  `ANTHROPIC_API_KEY` if set) → none of the values in the received message or in any output line (assert values, not
  names); empty stdin → mail sent with „(brak wpisów w dzienniku)”; a body over 500 lines → the last 500 kept with a
  first line saying how many were cut; unit outside `^ai-digest-[a-z]+\.service$` or a missing flag → exit 2, nothing
  sent; missing `SMTP_HOST` → exit 2 naming the variable; RCPT 550 → exit 1, `notify-failure: failed …` line;
  success → `notify-failure: sent unit=<unit>`, exit 0;
- check-sent (`now` fixed, Europe/Warsaw): current week sent → `check: week=<label> sent at <ts>`, exit 0; no row →
  `check: week=<label> not built`, exit 1; built, `sent_at` and `send_started_at` null → `built, not sent`, exit 1;
  `send_started_at` set → `uncertain (send started <ts>)`, exit 1; `now` = Sunday 23:30 UTC (Monday in Warsaw) →
  the Monday week label; an argument → usage, exit 2; database cannot open → exit 2; no SMTP variable is read.

#### 2. Commands

**Files**: `src/core/run-notify-failure.ts` (new), `src/core/run-check-sent.ts` (new), `src/core/cli.ts`,
`src/core/mail/smtp.ts` (only if a shared helper is needed)

**Intent**: `notify-failure` reuses `readMailConfig`, `createTransport`, `redactor` (which takes the `MailConfig`) and
composes it with a value-list masker for `YOUTUBE_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_API_KEY` (when set,
non-empty; longest value first) applied to the body,
subject and every output line; reads stdin to its end. `check-sent` opens the database (same root rules as the other
commands) and reads `createDigestStore(db).digest(isoWeek(now).label)`. Both lazy-imported in `cli.ts` like `send`;
the CLI allowlist gains both names.

**Contract**: `notify-failure --unit <ai-digest-*.service> --status <text ≤ 32 printable chars>`; exit 0 sent,
1 send failed, 2 usage/configuration. `check-sent` takes no argument; exit 0 sent, 1 not sent (three states),
2 usage/database. `RunNotifyFailureDeps` / `RunCheckSentDeps` mirror `RunSendDeps` (injectable `env`, `now`,
`transport`, `readStdin`, `out`, `err`).

#### 3. Agent docs

**File**: `AGENTS.md` (Commands: `pnpm run notify-failure …`, `pnpm run check-sent`; Project Structure: the two files)

**Intent**: Say what each command does, its exit codes, that `notify-failure` is called by the scheduled alert unit
(stdin = the failed invocation's journal) and redacts secret values, and that `check-sent` needs no secret.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests added, `node_modules/.bin/vitest run src/core/run-notify-failure.test.ts src/core/run-check-sent.test.ts` fails (modules absent)
- Green: the same command passes, and `pnpm run check-sent` with a temporary `AI_DIGEST_ROOT` (absolute literal path under the scratchpad, guard `[ -n "$AI_DIGEST_ROOT" ]`, fresh empty root) prints `check: week=<current> not built`, exit 1
- Deliberate break + meta-check: (a) drop `YOUTUBE_API_KEY` from the redaction → the value case red (meta-check: it inspects the message the `smtp-server` received, not only stdout); (b) treat `send_started_at` as sent → the uncertain case red; (c) compute the week in UTC → the Sunday-night case red; (d) accept any `--unit` → the bad-unit case red. Each restored
- `AGENTS.md`: `rg -n "notify-failure|check-sent" AGENTS.md` prints both command entries
- Local gate green in contract order (sandbox disabled for Vitest; baseline 41 files + 2, + Phase 1–2 tests); `pnpm build`

#### Manual Verification:

- [reviewer] No real SMTP host in tests; `send`/`build-digest` untouched by this phase; no secret value or name-with-value in any fixture committed outside test files' fake values

---

## Phase 3: Root wrapper `ai-digest-run`, test-first

Driver: tdd
Driver why: the wrapper does not exist; Vitest spawning it through bash with stub `docker`/`flock`/`journalctl`/`date`/`systemctl` (the `deploy/ops/ad-ops.test.ts` pattern) can fail first.
Full e2e in phase gate: no

### Overview

One root bash script with modes `daily | friday | check | alert <unit>`: reads the tag, takes the lock, runs each
engine step in the hardened container, passes the proxy env-file only to `transcripts`, aggregates exit codes,
prints identity lines, gates Friday/check by weekday, and mails the failed invocation's journal in `alert` mode.

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/systemd/ai-digest-run.test.ts` (new)

**Intent**: Pin every mode's docker argv, step order, exit aggregation and refusals with stubs; no Docker, no root.

**Contract**: the wrapper honours `AI_DIGEST_RUN_DRY_RUN=1` (no root check, owner check of the proxy file = invoking
user, as `ad-ops-root`), `AI_DIGEST_RUN_APP_DIR` (app dir) and `AI_DIGEST_RUN_TEST_PATH` (dry-run only, prepended to
the fixed `PATH`); the docker stub logs its argv and exits with a per-step code from the environment. Cases —
- daily: three containers in order `fetch`, `transcripts`, `summarise`, each with the full flag set of Critical
  Implementation Details and the tag from `deploy.env`; fetch exit 1 → transcripts and summarise still run, final exit
  1; summarise exit 2 → exit 2; proxy file `set` → `--env-file <tmp>` only on `transcripts`, the file holds the five
  lines and is gone after the run, the proxy value never appears in output or argv; proxy `none` → no proxy env-file;
  proxy `invalid` → transcripts skipped with a line naming the reason, the other two run, exit 3;
  `--env-file <secrets.env>` on `fetch`, `summarise`, `send`, `notify-failure` only (never on `transcripts`,
  `build-digest`, `check-sent`); a leftover `.run-env.x` file in the app dir is gone after a daily run;
- friday: `build-digest` then `send` with no argument; build exit 1 → send runs; build exit 2 → send skipped, exit 2;
  `date +%u` stub 1 → `missed` line, no docker call, exit 1; stub 6 → runs;
- check: prints the two `run: timer=` lines from the `systemctl` stub, runs `check-sent` with no `secrets.env`
  env-file; exit = its exit; weekday gate as friday;
- alert: `alert ai-digest-daily.service` with `MONITOR_INVOCATION_ID`/`MONITOR_EXIT_STATUS` set → `journalctl` stub
  called with `_SYSTEMD_INVOCATION_ID=<id>`, docker `-i … notify-failure --unit ai-digest-daily.service --status 1`
  receives the journal on stdin (tail 500); without `MONITOR_INVOCATION_ID` → the fallback `journalctl -u` call and a
  line saying so; `alert evil.service` or no unit → exit 2, no docker call; `APP_TAG` invalid or its image absent
  with another 40-hex image of the repository present (`docker image ls` stub) → `fallback image=` line and
  `notify-failure` runs on that image; no local image → exit 3, no mail container;
- refusals before docker: `deploy.env` missing or a non-40-hex `APP_TAG` → exit 3; `secrets.env` missing → exit 3;
  `flock` stub failing → `run: mode=daily lock busy` exit 3; image absent (`docker image inspect` stub) → exit 3;
- repeat-safety: across all modes no docker argv contains `--force`, a week label, or `send` with an argument;
- identity: `run: mode=daily app_tag=<sha> start`, one `step=… exit=… seconds=…` line per step, a final
  `run: mode=daily exit=<n>`;
- drift guard: the bodies of `read_tag` and `read_proxy_file` in `deploy/systemd/ai-digest-run.sh` equal those in
  `deploy/ops/ad-ops-root` (extracted by function name, byte for byte);
- an unknown mode or extra argument → usage, exit 2.

#### 2. Wrapper

**File**: `deploy/systemd/ai-digest-run.sh` (new, mode 755; installed as `/usr/local/sbin/ai-digest-run`)

**Intent**: Implement the modes per Critical Implementation Details, mirroring `ad-ops-root`'s structure (`set -euf
-o pipefail`, fixed `PATH`, `LC_ALL=C`, one EXIT trap for cleanup, `run` helper printing `DRY:` lines in dry-run,
`logger`-free: output goes to stdout/stderr, which systemd sends to the journal). Bash 3.2 compatible so the macOS
test runs it.

**Contract**: `ai-digest-run daily|friday|check|alert <unit>`; exit 0/1/2 = worst step, 3 = could not run a step
(header comment lists the cases); never sources a file; `IMAGE=ghcr.io/vince307/ai-digest` and `APP_DIR=/opt/ai-digest`
fixed (test overrides only as above); no real host, IP or port in the file.

### Success Criteria:

#### Automated Verification:

- Red first: with only the test added, `node_modules/.bin/vitest run deploy/systemd/ai-digest-run.test.ts` fails (script absent)
- Green: the same command passes (sandbox disabled)
- Deliberate break + meta-check: (a) pass the proxy env-file to `summarise` too → the proxy-only-transcripts case red (meta-check: it reads the docker stub's argv per container, not output lines); (b) stop the daily chain after the first non-zero step → the fetch-exit-1 case red; (c) run `send` after build exit 2 → its case red; (d) skip the weekday gate → the weekday-1 case red; (e) change one character in the copied `read_proxy_file` → the drift case red. Each restored
- shellcheck locally: `docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0 deploy/systemd/ai-digest-run.sh` exits 0 (sandbox disabled)
- Local gate green in contract order (sandbox disabled for Vitest; baseline 41 files + 3, + Phase 1–3 tests); `pnpm build`

#### Manual Verification:

- [reviewer] The wrapper never prints the proxy value or a `secrets.env` value; no secret value ever becomes a process argument; nothing in `$APP_DIR` is sourced; the docker argv has no `--force`, no week label

---

## Phase 4: systemd units, installer, `ad-ops runs` and image smoke

Driver: impl
Driver why: declarative unit files and installer steps proven by `systemd-analyze verify` inside the installer container test; the static unit test and the `ad-ops runs` case are written with them.
Full e2e in phase gate: no

### Overview

The seven unit files, their installation by `install-ops.sh` (files + `daemon-reload` only; enabling the timers is a
separate maintainer command), offline verification in the installer test, a read-only `ad-ops runs`, and image-smoke
cases proving the new commands and a read-only `summarise` start in the image.

### Changes Required:

#### 1. Units

**Files**: `deploy/systemd/ai-digest-daily.service`, `ai-digest-daily.timer`, `ai-digest-friday.service`,
`ai-digest-friday.timer`, `ai-digest-check.service`, `ai-digest-check.timer`, `ai-digest-alert@.service` (all new)

**Intent**: `Type=oneshot` services running `/usr/local/sbin/ai-digest-run <mode>` as root, `SyslogIdentifier=
ai-digest-run`, `TimeoutStartSec` per Critical Implementation Details, `OnFailure=ai-digest-alert@%n.service` on the
three run services (not on the alert template); `Wants=`/`After=network-online.target docker.service`. Timers with the
calendars of Desired End State and `Persistent=true`, `WantedBy=timers.target`. The check service neither `Requires=`
nor `After=` the run services.

**Contract**: unit names fixed (the alert mode validates against them); no `ExecStart` contains `--force`, `send `
followed by an argument, or a week label.

#### 2. Installer

**Files**: `deploy/ops/install-ops.sh`, `deploy/ops/install-ops.test.sh`

**Intent**: Install the wrapper to `/usr/local/sbin/ai-digest-run` (755 root:root) and the units to
`/etc/systemd/system/` (644 root:root) with `install_file`; run `systemctl daemon-reload` only when a unit changed and
`/run/systemd/system` exists (systemd is PID 1); never `enable`/`start` anything (note line pointing at
`deploy/README.md` § 15). The test (header updated: systemd tools are installed, PID 1 is not systemd) installs
`systemd` in the container, asserts files/modes, runs `systemd-analyze verify` on the seven units (the alert
template through an instance name, e.g. `ai-digest-alert@ai-digest-daily.service.service`, if verify refuses the bare
template file — plan review F5) and fails on any
output line containing `Unknown key`/`Unknown section` or a non-zero exit, asserts `systemd-analyze calendar` of each
`OnCalendar` value exits 0, asserts no unit is enabled (`/etc/systemd/system/timers.target.wants/` has no
`ai-digest-*`), and keeps "second run: no changes".

**Contract**: new PASS lines `PASS: systemd units installed and verified` and `PASS: timers not enabled by the
installer`. Gate command unchanged in form: `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash
/src/deploy/ops/install-ops.test.sh` (CI job `ops-check`); shellcheck's `deploy/*.sh` set now includes
`deploy/systemd/ai-digest-run.sh` with no list change.

#### 3. `ad-ops runs` (read-only)

**Files**: `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops` (if it lists commands), `deploy/ops/ad-ops.test.ts`,
`deploy/ops/install-ops.test.sh`

**Intent**: A no-argument command printing, for the three timers, `timer=<name> enabled=<…> active=<…>
next=<…> last=<…>` from `systemctl show` and the last 30 lines of `journalctl -t ai-digest-run -o cat --no-pager`
that match `^run: mode=(daily|friday|check|alert) ` (wrapper identity lines only — engine output, including raw
error text at line start, never matches), each passed through `tr -cd '[:print:]'` and cut to 300 chars. Lets a later
agent observe the first runs without widening write rights. Fixed argv only: no caller input reaches `systemctl` or
`journalctl` (the case arm rejects arguments, like `status`).

**Contract**: `ad-ops runs`, exit 0 printed, 2 usage; in `usage()`; dry-run argv covered by `ad-ops.test.ts`
(including `runs x` → exit 2 and an engine line starting `run:` without `mode=` filtered out); the installer test
calls it through the forced command (no systemd → `enabled=unknown`, exit 0).

#### 4. Image smoke

**File**: `scripts/image-smoke.sh`

**Intent**: Prove in the image: `check-sent` on an empty root prints `not built`, exit 1; `notify-failure` without
SMTP variables exits 2 naming `SMTP_HOST`; `summarise` under the wrapper's flags (`--read-only`, tmpfs `/tmp`,
tmpfs `/home/node` uid 1000, `CLAUDE_CONFIG_DIR`, tmpfs `/srv/ai-digest` uid 1000, `--network none`) prints `No
videos waiting for a summary`, exit 0.

**Contract**: three new `ok` lines (`PASS: check-sent …`, `PASS: notify-failure fails closed …`, `PASS: summarise
starts read-only with a tmpfs Claude home`).

#### 5. Static unit test

**File**: `deploy/systemd/units.test.ts` (new)

**Intent**: Parse the unit files: every run service has `OnFailure=ai-digest-alert@%n.service` and an `ExecStart` of
the wrapper with its mode; the alert template has no `OnFailure`; calendars and `Persistent=true` as specified, each
with `Europe/Warsaw`; no `--force`, no week label, no `send <arg>` anywhere; the install list in `install-ops.sh`
names exactly the seven files.

### Success Criteria:

#### Automated Verification:

- `node_modules/.bin/vitest run deploy/systemd/units.test.ts deploy/ops/ad-ops.test.ts` passes (sandbox disabled)
- Installer container test: `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED` with the two new PASS lines (sandbox disabled)
- Image: `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` ends `ALL PASSED` with the three new PASS lines (sandbox disabled)
- shellcheck on the CI set: `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/ad-deploy deploy/ops/ad-deploy-root | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` exits 0 and the list includes `deploy/systemd/ai-digest-run.sh` (stage the new file first)
- Deliberate break + meta-check: (a) `OnCalendar=Fri *-*-* 25:00 Europe/Warsaw` in the Friday timer → the installer test FAILs at the verify step (meta-check: research saw verify exit 1 on a bad calendar; also the calendar assertion); (b) remove `OnFailure=` from the daily service → `units.test.ts` red; (c) `ExecStart=… friday --force` → `units.test.ts` red; (d) `systemctl enable` in the installer → the installer test's not-enabled assertion FAILs. Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline 41 files + 4, + Phase 1–4 tests); `pnpm build`

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> ops-check` lists `deploy/systemd/ai-digest-run.sh` under a line matching `^::: shellcheck \([0-9]+ files\)` and has `PASS: systemd units installed and verified` and a final `ALL PASSED` — format seen as `::: shellcheck (14 files)`, `PASS: second run: no changes`, `ALL PASSED` in `scripts/ci-local.sh --log ab831c5bd8be797b2c9376662cf09a469c6072c8 ops-check`
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> image` has `PASS: summarise starts read-only with a tmpfs Claude home` and a final `ALL PASSED` — format seen as `PASS: summarise loads in the image: nothing waiting, exit 0`, `ALL PASSED` in `scripts/ci-local.sh --log ab831c5bd8be797b2c9376662cf09a469c6072c8 image`
- [reviewer] `ad-ops runs` prints only systemd state and `run:` lines (no engine output, no secret); no `ad-ops` command installs, starts or triggers a unit

---

## Phase 5: Runbook, profile note, follow-ups bookkeeping, seam sweep and owner rows

Driver: impl
Driver why: runbook prose, follow-up files, a profile note and a read-only sweep of Phases 1–4 change no behaviour a failing test could lead; stale text found is fixed in place.
Full e2e in phase gate: no

### Overview

The maintainer's exact install and operation commands, the agent docs for the deploy layout, closing or carrying
every S-07-triggered follow-up, the profile note about the changed `ops-check` content, the seam sweep, and the
owner's `[human]` rows (installation, first runs, FR-012 acceptance).

### Changes Required:

#### 1. Runbook

**File**: `deploy/README.md` (§ 1 file list, § 3 installer note, § 7 schedule sentence, § 8 proof block: the `help`
comment lists `runs` and one `ssh ad-ops runs` proof line, new § 15 „Harmonogram (S-07)”)

**Intent**: § 15 in Polish: what runs when (table of the three timers, Europe/Warsaw), the exit rule and failure mail,
the check and its limit (no alarm when the VPS or its SMTP is down), exact install commands — copy `deploy/`, `sudo
bash deploy/ops/install-ops.sh`, `systemctl --version` (≥ 251 for `MONITOR_INVOCATION_ID`; below → the alert falls
back to the last 6 h of the unit's journal), `sudo systemctl enable --now ai-digest-daily.timer
ai-digest-friday.timer ai-digest-check.timer`, `systemctl list-timers 'ai-digest-*'` — then: test alert
(`sudo systemctl start ai-digest-alert@ai-digest-check.service`, mail expected), logs (`journalctl -u
ai-digest-daily.service`, `-t ai-digest-run`), a manual run (`sudo systemctl start ai-digest-daily.service`),
`ssh ad-ops runs`, disable (`systemctl disable --now …`), the missed-Friday rule (a catch-up Monday–Thursday sends
nothing and mails `missed`; send by hand), and that a deploy needs no reinstall (tag read per run) while a change of
`deploy/systemd/` needs the installer again. § 7: the one-off `docker run` lines stay for manual runs; the schedule is
§ 15.

#### 2. Agent docs

**File**: `AGENTS.md` (Project Structure: `deploy/systemd/` and `ad-ops runs`; the `install-ops.test.sh` command line
note that it now verifies the units)

**Intent**: One accurate line each; the run never installs or starts units (activation is the maintainer's).

#### 3. Profile note (gate content changed by Phase 4)

**File**: `context/foundation/autonomous-run.md` § 2 (and `autonomous-run.env` unchanged — no command value changes)

**Intent**: One line under the § 2 table: CI job `ops-check` (not a local gate row) now also runs `systemd-analyze
verify` of `deploy/systemd/` inside `deploy/ops/install-ops.test.sh` (apt installs `systemd`, slower), and shellcheck
covers `deploy/systemd/ai-digest-run.sh` through `deploy/*.sh`; local equivalent is the `docker run … install-ops.test.sh`
command. `updated:` bumped.

#### 4. Follow-ups bookkeeping

**Files**: archived `follow-ups/review-fixes.md` of `2026-11-11-env-failures-and-unsent-week`,
`2026-11-11-digest-email-delivery`, `2026-11-11-failed-item-retries`, `2026-11-11-observability-fixes`,
`2026-11-10-video-transcripts`, `2026-11-10-video-verdict-summary`, `2026-11-09-transcript-home-proxy`,
`2026-11-07-first-video-fetch-review`, `2026-11-09-gated-server-deploy` (each only if the item exists there);
`context/changes/automatic-friday-run/follow-ups/review-fixes.md` (new)

**Intent**: Add `Closed by automatic-friday-run, phase N: <one clause>` under: env-failures #9 (p1), #10 (p1), #6
(p1), #4 (p3: the alert mails the `uncertain` line), #3 (p1: superseded by the age bound); digest-email-delivery #3
(p3); failed-item-retries #4, #8 (p4: daily cadence); observability-fixes #1 (p3–p4), #6 (zero-channel half closed by
`sources.ts` `schema`, truncation kept report-only), #17 (light: `run: … app_tag=` lines); video-transcripts #2 (p3),
#11 (p3: the server validator forces `http://`); video-verdict-summary #1 (p3); transcript-home-proxy #3 (p3);
first-video-fetch-review #6 and gated-server-deploy cron `cd` (p3: mounted root, no `cd`). The new file lists, each
with a `Trigger:` line: metadata refresh (`Trigger: before 2026-12-10`); video-transcripts #9 NULL-language dub
(`Trigger: first server transcript of a NULL-language video picked a dub`); per-run cap (`Trigger: a daily run hitting
TimeoutStartSec`); Pi health check (`Trigger: a blocked-transcripts failure mail the Pi caused`); probe hardening P5/P7/
P9/T-13 (`Trigger: next probe change`); separate engine uid (`Trigger: CoiledSpring's deploy user leaving the docker
group`); off-server check / check liveness (`Trigger: owner reversing [human] 5.14, or a Friday with neither digest
nor alarm`); SE-7 weekly mail for an older week without its file (`Trigger: the batched audit-fix slice`); SDK version
in `summaries` and a running-process deploy verify (`Trigger: S-05 reader of summaries, or a deploy whose run used the
previous image`); observability-fixes #3 remainder.

#### 5. Seam sweep (all phases)

**Intent**: Wrapper modes, unit `ExecStart` modes, `notify-failure` unit regex and `deploy/README.md` § 15 name the
same unit names and timer times; the wrapper's step timeouts sit under each service's `TimeoutStartSec`; exit-code
comments of `runSend`, `runNotifyFailure`, `runCheckSent`, the wrapper header and `AGENTS.md` agree; `read_tag`/
`read_proxy_file` copies identical (Phase 3 test); no stale "never sent automatically" or "unsent older week" text; no
unused export left by `waitingSince`; `AGENTS.md` command list includes both new commands.

### Success Criteria:

#### Automated Verification:

- Seam sweep: `rg -n "ai-digest-(daily|friday|check|alert)" deploy src/core AGENTS.md` shows only the seven unit names, consistent across wrapper, units, `run-notify-failure.ts` and README; `rg -n "never sent automatically|unsent older week" AGENTS.md src/core deploy` prints nothing
- Follow-ups: `rg -c "Closed by automatic-friday-run" context/archive` totals ≥ 15 lines; the new `follow-ups/review-fixes.md` has ≥ 10 `Trigger:` lines
- Runbook: `rg -n "^## 15\. Harmonogram" deploy/README.md` prints the heading; `rg -n "enable --now ai-digest-daily.timer" deploy/README.md` prints the install line
- Profile: `rg -n "systemd-analyze verify" context/foundation/autonomous-run.md` prints the § 2 note; `git diff main -- context/foundation/autonomous-run.env` is empty
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` prints PASS
- Deliberate break (docs): put `unsent older week` back into `AGENTS.md` → the sweep `rg` prints it; restore
- Scope: `git diff main --stat` lists only `src/core/**`, `deploy/**`, `scripts/image-smoke.sh`, `AGENTS.md`, `context/foundation/autonomous-run.md`, `context/foundation/roadmap.md`, the archived follow-up files and the change dir
- Local gate green in contract order (sandbox disabled for Vitest; baseline 41 files + 4, + all new tests); `pnpm build`

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` has a line matching `Test Files .*45 passed` and none matching `Test Files .*failed` — format seen as `Test Files  41 passed (41)` (with ANSI colour codes) in `scripts/ci-local.sh --log ab831c5bd8be797b2c9376662cf09a469c6072c8 gate`
- [human] Install on the server per `deploy/README.md` § 15: copy `deploy/`, `sudo bash deploy/ops/install-ops.sh`, quote `systemctl --version` (≥ 251; below → note the alert fallback), `sudo systemctl enable --now ai-digest-daily.timer ai-digest-friday.timer ai-digest-check.timer`, quote `systemctl list-timers 'ai-digest-*'` (next elapses 05:00 daily, Fri 06:00/07:30, Fri 09:15 Warsaw time)
- [human] Test alert: `sudo systemctl start ai-digest-alert@ai-digest-check.service` delivers one mail „AI Digest — alarm: digest tygodnia nie wyszedł” with no secret value in it
- [human] First real daily run observed: `journalctl -u ai-digest-daily.service` of the first timer run quoted (`run: … app_tag=` lines, the three step exits); answers video-verdict-summary 5.9 (one real `summarise` with only `CLAUDE_CODE_OAUTH_TOKEN`, no `ANTHROPIC_API_KEY`, no auth failure — `apiKeySource` not denylisted), observability-fixes 6.13 (transcripts egress through the Pi: `ok` rows or a `blocked` that names the proxy), failed-item-retries #2 (the `exhausted=` count of the first `transcripts`/`summarise` lines); a failure mail, if any, arrived once
- [human] First Friday observed: the digest mail in the inbox by 09:00 Europe/Warsaw, `journalctl -u ai-digest-friday.service` shows `send: week=<label> sent`, the 07:30 run is a no-op (`already sent`), and `journalctl -u ai-digest-check.service` shows `check: week=<label> sent at …` with no alarm mail
- [human] Accept the same-VPS independent check against PRD FR-012's literal text (no alarm when the whole VPS or its outbound SMTP is down; the check's own liveness is unmonitored) — or ask for an off-server check later (follow-up in `follow-ups/review-fixes.md`)
- [human] Confirm the schedule decisions or change one: times (daily 05:00, Friday 06:00 + 07:30 retry, check 09:15), a missed Friday caught up Monday–Thursday sends nothing and mails `missed` (send by hand), the stuck-video bound counts a failure after 7 days of waiting

---

## Testing Strategy

### Unit Tests:

- `run-notify-failure.test.ts`, `run-check-sent.test.ts`: content, redaction by value, states, week boundary.
- `deploy/systemd/units.test.ts`: static unit invariants (OnFailure, calendars, no bypass).

### Integration Tests:

- Store and runner tests on temporary SQLite (age bound, send lines); local `smtp-server` for both mail paths.
- `deploy/systemd/ai-digest-run.test.ts`: the wrapper spawned through bash with stub binaries.
- `install-ops.test.sh` in `ubuntu:24.04`: install, `systemd-analyze verify`/`calendar`, not enabled, idempotent.
- `scripts/image-smoke.sh`: the new commands and a read-only `summarise` start in the built image.

### Manual Testing Steps:

1. Reviewer: the `[reviewer]` rows of Phases 1–4; CI rows at ship.
2. Maintainer: install, test alert, first daily run, first Friday, the two acceptance rows.

## Performance Considerations

A daily run makes three container starts; summarise is bounded by the existing streak/limit stops and a 3600 s step
timeout. The alert reads at most 500 journal lines. `--memory 2g --pids-limit 512` leaves room for the Claude CLI
subprocess on a shared VPS.

## Migration Notes

None (research R1). Units are installed by the maintainer; uninstall = `systemctl disable --now` the three timers
and remove the seven unit files and `/usr/local/sbin/ai-digest-run` (README § 15).

## References

- Change: `context/changes/automatic-friday-run/change.md`; research: `research.md` (same dir)
- Contract: `context/runs/2026-11-11-s07/agent-contract.md`; profile `context/foundation/autonomous-run.md` §§ 2, 4, 5, 7, 8
- Format example: `context/archive/2026-11-11-env-failures-and-unsent-week/plan.md`
- PRD: FR-003, FR-012, US-01, NFR „piątek do 9:00”; roadmap `### S-07`
- Code: `deploy/ops/ad-ops-root` `cmd_probe_transcripts`, `read_tag`, `read_proxy_file`; `deploy/ops/install-ops.sh`
  `install_file`; `deploy/ops/install-ops.test.sh`; `deploy/ops/ad-ops.test.ts`; `scripts/ci-local.sh`
  `job_ops_check`; `scripts/image-smoke.sh`; `src/core/run-send.ts` `runSend`, `sendOneWeek`;
  `src/core/mail/smtp.ts` `readMailConfig`, `createTransport`, `redactor`; `src/core/db/transcripts.ts`
  `waitingVideos`; `src/core/db/summaries.ts` `waitingForSummary`; `src/core/pending-failures.ts`;
  `src/core/db/digests.ts` `createDigestStore`; `src/core/digest/week.ts` `isoWeek`; `src/core/cli.ts`
- Follow-ups: see Phase 5 § 4

## Known risks

- **No alarm when the VPS or its SMTP is down**, and the check's own liveness is unmonitored (owner-accepted
  same-VPS design; `[human]` 5.14).
- **`summarise` read-only with the real token is unproven** until the first daily run (image smoke proves only the
  start); a failure surfaces as a failure mail (`[human]` 5.12).
- **systemd < 251** on the server: the alert falls back to the unit's last 6 h of journal (may include an earlier
  run's lines).
- **SE-7**: an older week without its file makes `send` exit 2 every Friday → a weekly failure mail until the batched
  audit fix (loud, accepted).
- **Mail volume**: ≤ 1 daily + ≤ 2 Friday + 1 alarm per week; a stuck video is bounded by the 7-day age rule.
- **Lock wait**: a daily run still holding the lock at 07:20 (only a late `Persistent` catch-up can: its step
  timeouts sum to ~2 h 17 min) makes the 06:00 Friday run fail (mail) and the 07:30 retry send.
- **The alert can stay silent** (plan review F1): with no local engine image at all, `secrets.env` missing, the
  SMTP host down, or the alert unit itself failing (no `OnFailure=` on the template) nothing is mailed; the journal
  and `ssh ad-ops runs` still show it. The `APP_TAG`/image-absent case falls back to the newest local image.
- **Age bound counts from collection, not from the first failure** (plan review F8): videos collected before the
  timers are installed (the 15 accepted on the server since 2026-11-11) count at their first outage failure once
  they are 7 days old, so a 3-day Pi outage right after a late installation can exhaust them. Accepted with
  `[human]` 5.15; `transcripts <id>` overrides the limit.
- **Phase sizes** (plan review F9): Phase 4 (nine rows, three Docker-based checks) is the heaviest phase; kept whole
  because its parts share the installer test. If its agent nears the context limit, `ad-ops runs` (4.9 + its
  `ad-ops.test.ts` case) is the piece to hand to a continuation.

## Autonomous decisions

- **Root wrapper + systemd timers + `OnFailure=` alert unit** (research R2). Rejected: cron (no `OnFailure=`, no
  journal per invocation), a wrapper that mails itself (misses crashes/timeouts). Would change it: the server's
  systemd lacking `MONITOR_INVOCATION_ID` and the fallback proving noisy — then the wrapper mails itself.
- **Independent check = separate timer on the same VPS** (owner decision, Step 0). This is **weaker than PRD
  FR-012's literal text** (an independent check that alarms when the digest did not go out): it cannot alarm when the
  whole VPS or its SMTP is down → `[human]` row 5.14. Rejected: off-server dead-man switch / GitHub Actions cron
  (cost/minutes shared with CoiledSpring). Would change it: the owner asking for an off-server check, or a Friday
  with neither digest nor alarm.
- **Times**: daily 05:00, Friday 06:00 (US-01) + 07:30 retry, check 09:15, all Europe/Warsaw, `Persistent=true`
  (research § 7). Would change it: the owner fixing other times (`[human]` 5.15).
- **Missed-slot policy (Friday/check outside Fri–Sun → `missed`, exit 1, nothing built or sent)**. Why: a Monday
  catch-up would build and send the new week almost empty and leave the missed week unsent. Rejected: catch up
  whenever (wrong week), no gate (same). Would change it: the owner preferring an automatic send of the previous
  week (`[human]` 5.15).
- **Stuck-video age bound: 7 days of waiting, no migration, batch only** (research R1; owner left the threshold to
  the plan). Age = `items.seen_at` (transcripts) / `ok` transcript `last_attempt_at` (summarise). Single-id runs keep
  never counting environment failures (owner rule 4.9 (b)). Rejected: migration 0007 with a first-uncounted-failure
  column (#9 gives it as an example only). Would change it: the owner wanting exact uncounted-time measurement.
- **Daily chain runs every step regardless of earlier exits; Friday skips `send` only after build exit 2** (research
  § 4). Would change it: a step whose failure makes the next harmful (none today: repeat-safe engine).
- **Proxy helpers copied, not sourced**, with a byte-identity test. Rejected: a shared sourced file (root scripts
  never source anything; `ad-ops-root` header). Would change it: a third copy appearing.
- **`install-ops.sh` installs files and reloads, never enables**; enabling is the maintainer's explicit command (D3).
  Would change it: the owner wanting one command to activate.
- **`ad-ops runs` added (read-only)** so a later agent can observe the first runs; it prints only systemd state and
  wrapper `run:` lines. Rejected: any trigger/install command (D3). Would change it: the owner refusing a wider
  `ad-ops` (then drop it; the human rows still observe).
- **One mail per failed invocation, no dedupe store** (research R3). Would change it: a mail flood in practice.
- **`notify-failure` redacts by value** the SMTP fields plus `YOUTUBE_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`,
  `ANTHROPIC_API_KEY`; body capped at the last 500 lines. Would change it: a new secret in `secrets.env`.
- **Container**: the probe's hardening plus tmpfs Claude home, `CLAUDE_CONFIG_DIR`, telemetry opt-out,
  `--memory 2g --pids-limit 512` on every engine step (video-verdict-summary #1). Would change it: the first daily run
  showing the CLI needs another writable path or more memory.
- **observability #6**: zero-channel half closed (`sources.ts` `schema` `youtube.min(1)`); truncation stays
  report-only (a truncated channel is not a failure). Would change it: a week where truncation hid new videos.
- **Gate content change**: Phase 4 changes what CI job `ops-check` runs (systemd-analyze in the installer test) and
  the image smoke, not any command line; profile § 2 gets a note in Phase 5, `autonomous-run.env` unchanged (no value
  changes). Would change it: a new CI job or command (then profile § 5 `CI_JOBS` and the env too).
- **Five coarse phases** as research proposed, docs folded per phase plus the closing phase. **No interview, no
  sub-agents**: research answered the codebase questions; complexity HIGH (systemd, root wrapper, two commands,
  ~20 follow-ups); the skill's complexity/budget/structure questions are replaced by these decisions (unattended run).
- **Roadmap sync**: S-07 row and body → `planning`, committed with the plan (step prompt).
- **Plan review (2026-11-11)** applied F1 (alert image fallback), F2 (Friday lock wait 4800 s), F3 (current-state
  corrections), F4 (`ad-ops runs` filter + README § 8), F5 (template verify), F6 (secrets only where read), F7
  (`.run-env.*` cleanup); F8, F9 under Known risks (`reviews/plan-review.md`).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Engine — stuck-video age bound and send lines, test-first

#### Automated

- [x] 1.1 Red first: new age-bound and send-line cases fail, other files pass — 5585761
- [x] 1.2 Green: store, run-transcripts, run-summarise and run-send tests pass — 5585761
- [x] 1.3 Deliberate breaks (no age check, > instead of >=, bound on limit failures, no not-tried line) go red and are restored — 5585761
- [x] 1.4 AGENTS.md transcripts/summarise/send entries: counted=age, not tried, no stale older-week text — 5585761
- [x] 1.5 Local gate green (baseline + delta) — 5585761

#### Manual

- [x] 1.6 [reviewer] No migration; ATTEMPT_LIMIT and rule R unchanged; single-id paths unchanged; no test opens data/ — impl-review

### Phase 2: Engine — `notify-failure` and `check-sent` commands, test-first

#### Automated

- [x] 2.1 Red first: notify-failure and check-sent tests fail (modules absent) — 3d9a353
- [x] 2.2 Green: both test files pass; check-sent on a temporary empty root prints not built, exit 1 — 3d9a353
- [x] 2.3 Deliberate breaks (YOUTUBE_API_KEY unredacted, uncertain as sent, week in UTC, any unit accepted) go red and are restored — 3d9a353
- [x] 2.4 AGENTS.md documents notify-failure and check-sent — 3d9a353
- [x] 2.5 Local gate green (baseline + 2 files + delta) — 3d9a353

#### Manual

- [x] 2.6 [reviewer] No real SMTP host in tests; send/build-digest untouched; no real secret values committed — impl-review

### Phase 3: Root wrapper `ai-digest-run`, test-first

#### Automated

- [x] 3.1 Red first: ai-digest-run.test.ts fails (script absent) — f0da74d
- [x] 3.2 Green: wrapper tests pass with stub binaries — f0da74d
- [x] 3.3 Deliberate breaks (proxy to summarise, chain stops early, send after build exit 2, no weekday gate, proxy helper drift) go red and are restored — f0da74d
- [x] 3.4 shellcheck of deploy/systemd/ai-digest-run.sh exits 0 — f0da74d
- [x] 3.5 Local gate green (baseline + 3 files + delta) — f0da74d

#### Manual

- [x] 3.6 [reviewer] No proxy or secrets.env value printed or passed as an argument; nothing sourced; no --force or week label in docker argv — impl-review

### Phase 4: systemd units, installer, `ad-ops runs` and image smoke

#### Automated

- [x] 4.1 units.test.ts and ad-ops.test.ts pass — 72e29e1
- [x] 4.2 Installer container test ALL PASSED with systemd-analyze verify and not-enabled PASS lines — 72e29e1
- [x] 4.3 Image build and image-smoke ALL PASSED with the three new PASS lines — 72e29e1
- [x] 4.4 shellcheck on the CI file set exits 0 and lists deploy/systemd/ai-digest-run.sh — 72e29e1
- [x] 4.5 Deliberate breaks (bad OnCalendar, no OnFailure, --force in ExecStart, installer enables) go red and are restored — 72e29e1
- [x] 4.6 Local gate green (baseline + 4 files + delta) — 72e29e1

#### Manual

- [x] 4.7 [reviewer] (CI at ship) ops-check log lists the wrapper under shellcheck, has the units PASS line and ALL PASSED — CI ci-local@ce4e69e
- [x] 4.8 [reviewer] (CI at ship) image log has the read-only summarise PASS line and ALL PASSED — CI ci-local@ce4e69e
- [x] 4.9 [reviewer] ad-ops runs prints only systemd state and run: lines; no ad-ops command installs, starts or triggers a unit — impl-review

### Phase 5: Runbook, profile note, follow-ups bookkeeping, seam sweep and owner rows

#### Automated

- [x] 5.1 Seam sweep: unit names and times consistent; no stale older-week text — b435118
- [x] 5.2 Follow-ups: Closed lines in archived files, new review-fixes.md with Trigger lines — b435118
- [x] 5.3 Runbook § 15 with install and enable commands — b435118
- [x] 5.4 Profile § 2 note present; autonomous-run.env unchanged — b435118
- [x] 5.5 validate-rule-files.sh PASS — b435118
- [x] 5.6 Deliberate break (docs) is caught and restored — b435118
- [x] 5.7 Scope: diff lists only the planned files — b435118
- [x] 5.8 Local gate green (baseline + 4 files + all deltas) — b435118

#### Manual

- [x] 5.9 [reviewer] (CI at ship) gate log Test Files 45 passed, none failed — CI ci-local@ce4e69e
- [x] 5.10 [human] Install units on the server, systemctl --version >= 251, enable the three timers, list-timers quoted — zrobione 2026-11-11: install-ops 10 zmian z e445f6a, systemd 255, timery włączone; list-timers: daily czw 04:00 UTC (05:00 Warsaw), friday pt 05:00 UTC, check pt 08:15 UTC
- [x] 5.11 [human] Test alert mail delivered once with no secret value — zrobione 2026-11-11: ai-digest-alert@ai-digest-check.service.service exit 0, `notify-failure: sent`, mail w odebranych, brak sekretu w dzienniku
- [x] 5.12 [human] First real daily run observed with its journal (answers video-verdict-summary 5.9, observability-fixes 6.13, failed-item-retries #2) — decyzja właściciela 2026-11-12: zamknięte z dowodem: daily Thu 05:00 (exit 0) i ręczny daily 2026-11-12 09:52 UTC z pełnym dziennikiem (check-mail, fetch, transcripts, summarise, `alert=no`)
- [x] 5.13 [human] First Friday send observed by 09:00, 07:30 no-op, check reports sent with no alarm — decyzja właściciela 2026-11-18: piątkowe przebiegi zalogowały `run: mode=friday exit=0` i `mode=check exit=0`
- [x] 5.14 [human] Accept the same-VPS independent check against PRD FR-012's literal text, or ask for an off-server check — decyzja właściciela 2026-11-11: ten sam VPS zaakceptowany, pod warunkiem codziennego testu gotowości SMTP z alarmem (follow-up #14)
- [x] 5.15 [human] Confirm schedule times, missed-Friday policy and the 7-day stuck-video bound, or change one — decyzja właściciela 2026-11-11: bez zmian (05:00, pt 06:00/07:30, pt 09:15, zaległy piątek pon–czw tylko alarm, limit 7 dni)
