---
date: 2026-11-11T20:25:46+01:00
researcher: Claude (autonomous run 2026-11-11-s07, research step)
git_commit: e3e0e36b8f7dfac9043efbaa7dcc154c06730d00
branch: feat/automatic-friday-run
repository: ai-digest
topic: "S-07 automatic-friday-run: scheduled daily and Friday runs on the VPS, failure mail, independent sent check, triggered follow-ups"
tags: [research, deploy, systemd, ops, run-send, transcripts, summarise, mail]
status: complete
last_updated: 2026-11-11
last_updated_by: Claude (autonomous run 2026-11-11-s07)
---

# Research: S-07 `automatic-friday-run`

**Date**: 2026-11-11T20:25:46+01:00
**Researcher**: Claude (autonomous run 2026-11-11-s07)
**Git Commit**: e3e0e36 (branch head; `main` at ab831c5)
**Branch**: feat/automatic-friday-run
**Repository**: ai-digest

## Research Question

Derived from `change.md` (roadmap claims 3–10, follow-ups table, decisions D1–D7) and the run contract's S-07 rules:
how is the scheduled engine container started on the server (units, docker run line, image tag at run time, secrets,
data mount, proxy for transcripts only, `--read-only` with a writable Claude home), which Europe/Warsaw times meet
"Friday by 09:00" with room for a retry, how a run failure becomes one e-mail (exit mapping, SMTP reuse, redaction,
repeats), what the same-VPS independent check checks, how runs never overlap, logging, the stuck-video age bound
(env-failures #9, migration 0007?), the "current week not tried" line (#10), the cadence follow-ups, and how units
are tested offline.

## Summary

- **No scheduler exists**; the engine already holds the repeat-safety the slice needs (`summarise` takes only
  videos without a summary; automatic `send` of a sent week exits 0; `build-digest` in a sent week adds nothing).
  S-07 must add no path around it (no `--force`, no explicit `send <week>` from a timer).
- **Recommended shape**: one root wrapper script in `deploy/` (bash, `.sh` so `ops-check` shellchecks it), installed
  to `/usr/local/sbin/`, with modes `daily | friday | check | alert`, started by systemd `Type=oneshot` services and
  `OnCalendar=… Europe/Warsaw` timers. The wrapper reads `APP_TAG` from `/opt/ai-digest/deploy.env` once per run
  with the `read_tag` rule, holds one `flock`, and runs each engine step in a hardened `docker run` copied from
  `cmd_probe_transcripts` plus `--env-file /opt/ai-digest/secrets.env`, the data mount, a tmpfs Claude home, and the
  proxy env-file (from `read_proxy_file`) **only** for the `transcripts` step.
- **Times** (recommendation): daily `05:00`, Friday `06:00` (US-01) with a retry `07:30`, check `09:15`, all
  `Europe/Warsaw`, `Persistent=true`. Observed: systemd 255 parses `Fri *-*-* 07:30 Europe/Warsaw` and normalises it
  to the right UTC instant.
- **Failure mail**: one new engine command (`notify-failure`) reusing `readMailConfig`, `createTransport`,
  `redactor` from `src/core/mail/smtp.ts`, fed the failed invocation's journal (stdout **and** stderr, audit SE-8)
  by an `OnFailure=` alert unit using `$MONITOR_INVOCATION_ID`. A run fails when any engine step exits non-zero.
  One failed invocation → one mail; no dedupe store.
- **Independent check**: a separate `check` timer (Fri 09:15) runs a new engine command `check-sent`: current ISO
  week (Europe/Warsaw) `digests.sent_at` set → exit 0; otherwise exit 1 with the state (`not built`, `built, not
  sent`, `uncertain`), which its own `OnFailure=` turns into an alarm mail. Same VPS (owner decision) → no alarm when
  the VPS or its SMTP is down (`[human]` row).
- **Migration: none needed.** The #9 age bound can use stored data: `items.seen_at` (waiting for a transcript) and
  the `ok` transcript's `last_attempt_at` (waiting for a summary). Under daily cadence and `ATTEMPT_LIMIT` 3, a video
  still waiting after 7 days has had uncounted failures. A literal "first uncounted failure" time would need a new
  column (0007) and is not recommended.
- #10 is a small `runSend` change (one line naming the current week when an older week's `stop` returns early);
  #6 (outer catch drops `worst`) fits the same phase.
- Offline unit tests work: `ubuntu:24.04` + `apt-get install systemd` gives `systemd-analyze verify` and
  `calendar` (observed in this step; details below).

## Detailed Findings

### 1. How engine containers run on the server today

- Probe (`deploy/ops/ad-ops-root`, `cmd_probe_transcripts`): `timeout --kill-after=10 900 docker run --rm --name
  ad-ops-probe --pull never --read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt
  no-new-privileges --memory 1g --pids-limit 256 [--env-file <proxy env>] "$IMAGE:$tag" probe-transcripts`. No mount,
  no `secrets.env`, default bridge network. `IMAGE="ghcr.io/vince307/ai-digest"` is hard-coded in `ad-ops-root` and
  `ad-deploy-root`; the tag comes from `read_tag` (40 lowercase hex only).
- One-off runs (`deploy/README.md` § 7 „Sekrety i katalog danych”): `docker run --rm --env-file
  /opt/ai-digest/secrets.env -v /opt/ai-digest/root:/srv/ai-digest "ghcr.io/vince307/ai-digest:$SHA" fetch|…` with
  no hardening, `SHA` from `sed -n 's/^APP_TAG=//p' /opt/ai-digest/deploy.env`. § 7 says the schedule belongs to S-07.
- `deploy.env` is `KEY=value` (`APP_TAG`, optional `PREV_TAG`), `root:root` 644, written by `ad-deploy-root`
  `write_env` under `.deploy.lock`; every reader parses it with `sed`, never sources it. → A wrapper reusing the
  `read_tag` rule fits; systemd `EnvironmentFile=` would skip the sha validation and break that convention.
- `secrets.env` `root:root` 600 (orchestrator fact in `change.md`: `CLAUDE_CODE_OAUTH_TOKEN`, six `SMTP_*`/`MAIL_*`,
  `YOUTUBE_API_KEY`, no `ANTHROPIC_API_KEY`). The docker CLI reads `--env-file` client-side, so the wrapper must run
  as root (systemd system unit) — it does.
- `/opt/ai-digest/root` is uid 1000 755; the image runs `USER node` (uid 1000 in `node:22.22.3-bookworm-slim`,
  `Dockerfile`), `ENV AI_DIGEST_ROOT=/srv/ai-digest`, `WORKDIR /app`, `ENTRYPOINT tsx src/core/cli.ts`. So the
  scheduled container needs no `cd` and no `--user` (closes first-video-fetch-review #6 by construction).
- `ad-deploy-root` keeps `KEEP_IMAGES=3` (`APP_TAG`, `PREV_TAG`, newest others), so a deploy during a run does not
  prune the image in use when the tag is read once at the start of the run.

### 2. Proxy for transcripts only

- `ad-ops-root` `read_proxy_file`: the file must be a root-owned regular non-symlink file, no group/other bits,
  ≤ 512 bytes, one line, matching `^http://((user):(pass)@)?(host):(port)/?$` (host in `100.64.0.0/10` or a lowercase
  DNS name). It writes, under `umask 077`, a temp env-file in `/opt/ai-digest` with `HTTPS_PROXY`, `HTTP_PROXY`,
  `NO_PROXY=localhost,127.0.0.1`, `NODE_USE_ENV_PROXY=1`, `NODE_OPTIONS=--disable-warning=UNDICI-EHPA`, removed by the
  EXIT trap. `ssh ad-ops status` (read-only, this step) printed `proxy_file=set`.
- The scheduled wrapper must produce the same five lines (transcript-home-proxy #3: "the same five-line env-file and
  only it") and pass it only to the `transcripts` container. Recommendation: factor `read_proxy_file` into a shared
  sourced helper or copy it verbatim with its tests; the plan decides. A proxy state `invalid` should fail the
  transcripts step (failure mail), `none` runs transcripts direct (the VPS IP is blocked, so it ends `blocked` → exit
  1 → mail).
- video-transcripts #11 (`scrubUserinfo` in `src/core/transcripts/types.ts` misses a scheme-less proxy): on the
  server path the validator above forces `http://`, so the proxy always has a scheme → **close for S-07** (only a
  hand-set local env could be scheme-less).

### 3. `summarise` under `--read-only`

- `src/core/summarise/agent.ts` (`createAgentSummariser`) passes no `env`, `persistSession: false`,
  `settingSources: []`; the SDK subprocess inherits the container env. No `CLAUDE_CONFIG_DIR`/`HOME` override in
  `Dockerfile` (only `DISABLE_UPDATES=1`). The bundled CLI may write under `$HOME/.claude*` (`/home/node`) —
  inference; never exercised read-only with a real call (`scripts/image-smoke.sh` runs summarise offline only).
- The SDK bundle references `CLAUDE_CONFIG_DIR`, `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`, `DISABLE_TELEMETRY`,
  `DISABLE_ERROR_REPORTING`, `DISABLE_AUTOUPDATER` (grep of `node_modules/@anthropic-ai/claude-agent-sdk/*.mjs`).
- Recommendation (video-verdict-summary #1): `--tmpfs /home/node:rw,nosuid,nodev,size=64m,uid=1000,gid=1000` plus
  `-e CLAUDE_CONFIG_DIR=/home/node/.claude -e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1` on every engine container
  (harmless for the others). Network: default bridge (Claude API, YouTube, SMTP need egress).
- `apiKeySource` is checked against the denylist `API_KEY_SOURCES` in `agent.ts` and not logged on success →
  video-verdict-summary #2 / plan row 5.9 stay a first-run `[human]` observation (an `auth` failure would surface as
  exit 2 → failure mail).

### 4. Exit codes the chain sees (from `src/core/run-*.ts`)

| Step | 0 | 1 | 2 |
|---|---|---|---|
| `fetch` (`runFetch`) | all channels ok (`truncated=` never changes it) | a channel failed | config, missing `YOUTUBE_API_KEY`, throw |
| `transcripts` (`runTranscripts`) | nothing waiting or no `blocked`/`error` | some `blocked`/`error`, incl. the 3-in-a-row stop | usage, DB open |
| `summarise` (`runSummarise`) | all ok / nothing waiting | a failure, 3-in-a-row stop, usage/rate-limit stop | `ANTHROPIC_API_KEY` set, auth failure with no success in the batch, DB |
| `build-digest` (`runBuildDigest`) | built (incl. empty, incl. `already sent; nothing added`) | an invalid summary skipped (file still written) | usage, DB, build failed (nothing written) |
| `send` (`runSend`, auto) | current week sent, or already sent | `not built`, `uncertain` (older or current week), send failed (`marker=…`) | mail config missing/invalid, DB, file missing, outer catch |

- Observability #6 zero-channel half: `sources.yaml` `youtube` is `.min(1)` in `src/core/config/sources.ts`
  (`schema`), so `0/0 channels ok` cannot come from a valid config → **close**; truncation stays report-only (plan may
  keep it).
- `send` auto mode loops `store.unsentOlder(week)` oldest first and **does send a certain older week automatically**
  (`runSend`, comment "a certain one is sent before the current week"); `if (r.stop) return worst` returns before the
  current week with no line naming it — that is #10 / audit SE-6. The outer `catch` prints `send: <error>` and
  returns 2, dropping `worst` (#6). **AGENTS.md is stale**: it says older weeks "are never sent automatically" and
  names a line `send: unsent older week=<label>` that does not exist in `src/core/run-send.ts` (grep). The plan's
  docs phase must correct the `send` entry.
- Mapping recommendation: the run fails iff any step exits non-zero. Daily: run all three steps in order regardless
  of an earlier step's code (a failed channel must not block summaries of already collected videos), exit = worst.
  Friday: `build-digest` then `send`; skip `send` only on build exit 2 (nothing written). Exit 1 lines (`not built`,
  `uncertain`, failed with `marker=kept`) are carried verbatim because the mail body is the journal of the
  invocation (stdout + stderr).

### 5. Failure mail

- Reusable: `readMailConfig(env)` (six variables, problems by name), `createTransport(config)`, `redactor(config)`
  (masks host, user, pass, from, to) in `src/core/mail/smtp.ts`. `composeDigestMail` (`src/core/mail/compose.ts`)
  requires a digest week and summary line → not reusable for a notice; the notice builds its own Polish subject, text
  and an escaped `<pre>` html.
- Recommended: engine command `notify-failure` (lazy-imported in `cli.ts` like `send`), reading the body from stdin,
  subject e.g. `AI Digest — błąd: <unit> (<exit>)`, applying `redactor` to every line, exit 0 sent / 1 send failed /
  2 config. Invoked by the wrapper's `alert` mode from `ai-digest-alert@.service`, the `OnFailure=` target of the run
  and check services, which reads `journalctl _SYSTEMD_INVOCATION_ID=$MONITOR_INVOCATION_ID -o cat` (systemd ≥ 251
  passes `MONITOR_*` to `OnFailure=` units; Ubuntu 24.04 ships 255 — the server's systemd version itself is not in
  the repo, `[human]` install row must confirm `systemctl --version`).
- Why `OnFailure=` and not a wrapper-only mail: it also covers a wrapper crash, a missing docker daemon, a lock
  timeout and `TimeoutStartSec` kills, with one mail path. The wrapper exits non-zero and never mails itself, so no
  double mail.
- Repeats/duplicates: one mail per failed invocation. Volume is bounded: ≤ 1 daily + ≤ 2 Friday (06:00, 07:30) + 1
  check alarm per week; a stuck video is bounded by #9 (≤ ~7 daily mails). A persistent dedupe store is not
  recommended (state that can itself hide a failure). SMTP down → the alert unit fails, journal only (residual).
- Secrets: engine output never prints secret values by design (AGENTS.md `send`), and `notify-failure` re-applies
  `redactor`; `YOUTUBE_API_KEY`/`CLAUDE_CODE_OAUTH_TOKEN` are not covered by `redactor` — plan should add them to the
  notice's redaction (test-plan risk #7: assert values, not names).

### 6. Independent sent check (owner decision: separate timer, same VPS)

- Stored fact: `digests` (migrations 0004, 0006): `week`, `path`, `created_at`, `built_at`, `sent_at`,
  `send_started_at`; `createDigestStore(db).digest(week)` returns `{week, path, sentAt, sendStartedAt}`;
  `isoWeek(now)` in `src/core/digest/week.ts` gives the Europe/Warsaw label.
- Recommended `check-sent` command (no network, no secret except for its alarm via `OnFailure=`): exit 0 `sent`,
  exit 1 with one line `check: week=<label> not built | built, not sent | uncertain (send started <ts>)`. Its unit
  `ai-digest-check.service` is not ordered after and does not depend on the run units; timer `Fri 09:15
  Europe/Warsaw`, `Persistent=true`.
- Cheap extra in the wrapper's `check` mode: report `systemctl is-enabled/is-active` of the daily and Friday timers
  in its output (a disabled schedule is named in the alarm). It stays weaker than FR-012 literally: the VPS or its
  SMTP down → no alarm; the check's own liveness is unmonitored (roadmap risk; test-plan failure mode „strażnik żyje,
  skoro nie alarmuje”). Both go to `[human]` rows.

### 7. Times (Europe/Warsaw)

| Timer | OnCalendar | Why |
|---|---|---|
| `ai-digest-daily.timer` | `*-*-* 05:00 Europe/Warsaw` | daily fetch → transcripts → summarise (owner); before the Friday build |
| `ai-digest-friday.timer` | `Fri *-*-* 06:00 Europe/Warsaw` and `Fri *-*-* 07:30 Europe/Warsaw` | US-01 says 06:00; 07:30 is the repeat-safe retry, 1.5 h before the 09:00 NFR |
| `ai-digest-check.timer` | `Fri *-*-* 09:15 Europe/Warsaw` | after the delivery bound |

- `Persistent=true` on all three (a reboot over the slot runs it at boot). Observed in an `ubuntu:24.04` container
  with systemd 255: `systemd-analyze calendar "Fri *-*-* 07:30 Europe/Warsaw"` → next elapse `Fri 2026-11-13 06:30:00
  UTC`, `"*-*-* 05:00 Europe/Warsaw"` → `04:00:00 UTC`.
- The Friday run waits for a still-running daily run via the shared lock (below), so the 05:00 → 06:00 gap is not a
  correctness bound. The 07:30 retry after a 06:00 success is a no-op (`already sent; nothing added`, `send` exit 0).

### 8. Locking and overlap

- Engine: no process lock in `src/core`; `openDatabase` (`src/core/db/open.ts`) sets WAL and `busy_timeout = 5000`,
  writes that must not interleave use `.immediate()` transactions. A batch waiting > 5 s can hit `SQLITE_BUSY`.
- systemd starts no second instance of an active service, but daily and Friday are different units. Recommended:
  wrapper `flock -w <bound> /opt/ai-digest/.run.lock` for `daily`/`friday` (Friday waits for daily), no lock for
  `check` (read-only); per-step `timeout --kill-after` like the probe, and `TimeoutStartSec=` on each service
  (oneshot services otherwise have no start timeout). Pattern exists: `.probe.lock` and `.deploy.lock` (`flock -n 9`).
- Container name per step (`ai-digest-run-<step>`) with `docker rm -f` of a leftover, as `ad-ops-probe` does.

### 9. Logging and identity

- Today: `logger -t ad-ops` / `-t ad-deploy` audit lines, `journalctl -t …`. Recommended: services log to journald
  (`SyslogIdentifier=ai-digest`), wrapper prints `run: mode=<m> app_tag=<sha> step=<s> exit=<n>` per step (covers
  observability #3 partially and #17 light: the image tag every scheduled run used; audit PL-3 `APP_SHA` in the image
  stays out unless the plan folds it in).
- Agent visibility: `ad-ops` has only `status` and `probe-transcripts` (`deploy/ops/ad-ops-root` `cmd_*`). A
  read-only `ssh ad-ops runs` (timer states + last result lines) would let a later agent observe the first run;
  it widens `ad-ops` read-only and needs the human reinstall anyway — **plan's choice, lean in** (D3 forbids install
  /trigger commands, not reads).

### 10. Stuck-video age bound (env-failures-and-unsent-week #9, owner decision 4.7) — migration?

- Selection: `createTranscriptStore.waitingVideos` (`src/core/db/transcripts.ts`) — no row, or `blocked`/`error`
  with `attempts < ATTEMPT_LIMIT` (3, `src/core/db/attempts.ts`), or young `no_captions`; an uncounted failure
  overwrites `status`/`last_attempt_at` and keeps `attempts` (rule R, `pending-failures.ts`). Summarise:
  `waitingForSummary` (`src/core/db/summaries.ts`); uncounted summarise failures leave **no row**.
- Columns: no `first_*` column exists (migrations 0001–0006 read in this step). "First uncounted failure time" is
  not derivable → would need migration 0007 on `transcripts` and `summary_failures` (and a row for summarise
  failures that today leave none), with the populated-table proof test (`src/core/db/db.test.ts`
  `describe("migrations")`, "applies 000N to a populated …" pattern).
- Recommended **no migration**: age = time waiting, from stored NOT NULL data: `items.seen_at` for transcripts, the
  `ok` transcript's `last_attempt_at` for summarise. Rule: an uncounted failure of a video waiting ≥ 7 days is counted
  anyway. Justification: with daily runs and limit 3, a video still waiting after 7 days has had failures that were
  not counted (or was never tried); counting from then exhausts it within 3 more runs. Deviation from #9's example
  wording ("e.g. the first uncounted failure time" — an example, not a requirement) → record in the plan; reversal:
  the owner wanting the bound to measure uncounted time exactly.
- Supersedes env-failures #3 (stuck-only queue retried daily) once it lands.

### 11. Other triggered follow-ups

- **video-transcripts #9** (auto-dub with NULL `audio_language`): `collect.ts` writes `audioLanguage` on insert and
  `resolvePending` since migration 0002; NULL remains for videos whose API answer lacks `defaultAudioLanguage`. The
  server database was first filled on 2026-11-11 by the current code, so the "legacy rows" case does not apply there;
  how many server rows are NULL is **not observable** from the run (no `ad-ops` DB command). Recommend: defer with
  trigger "first server transcript of a NULL-language video picked a dub" (rare path: needs primary to fail too).
- **video-transcripts #10** per-run cap: not recommended (15 waiting on the server; the 3-in-a-row, usage-limit and
  timeout stops bound a run).
- **failed-item-retries #4/#8** cadence: the daily timer *is* the cadence (limit 3 ≈ 3 days). #2 exhausted count →
  first-run `[human]`.
- **digest-email-delivery #3**: Friday chain + exit mapping above. #4 closed already.
- **env-failures #4** (`uncertain` → mail) and SE-8 (line on stdout): covered because the mail carries the whole
  invocation journal.
- **first-video-fetch metadata refresh**: keep deferred (D4); not one small phase (new `videos.list` step, quota, an
  update path for `title`/`duration_sec`). Trigger stays "before 2026-12-10".
- **observability #2** Pi health: a `blocked` transcripts run already exits 1 → mail; dedicated check deferred.

### 12. Offline testing of units and the wrapper

- Observed in this step (sandbox off, `ubuntu:24.04`, `apt-get install systemd` → systemd 255.4-1ubuntu8.18):
  `systemd-analyze verify` exits 0 on a valid oneshot service + timer; exits 1 on a bad `OnCalendar` ("Timer unit lacks
  value setting") and on an `ExecStart` that does not exist; an unknown key only warns. So the test must install the
  wrapper at its `ExecStart` path first and should grep the warnings itself.
- Where: extend `deploy/ops/install-ops.test.sh` (already in `ops-check`, 900 s timeout in `job_ops_check`) when
  `install-ops.sh` installs the units; its header claims "without Docker or systemd" — update it.
- Wrapper: Vitest with stub binaries on `PATH`, the existing pattern of `deploy/ops/ad-ops.test.ts` (docker stub
  logging its argv, `DRY:` lines, refusing before docker on a bad proxy file).
- shellcheck: `job_ops_check` in `scripts/ci-local.sh` picks `deploy/*.sh` (bash `case`, `*` matches `/`), so a new
  `deploy/**/*.sh` is linted automatically; an extensionless script must be added to that `case` and to
  `.github/workflows/image.yml` (the `ops-check` job lives there, not in `ci.yml`).
- Installing: `install-ops.sh` already installs root scripts idempotently (`install_file` compares content, mode,
  owner) and only touches systemd via `systemctl reload ssh.service` guarded by `command -v systemctl`. Extending it
  to copy units to `/etc/systemd/system/`, `daemon-reload`, `enable --now` the three timers keeps one maintainer
  command (`deploy/README.md` § 3). Activation stays `[human]` (D3).

## Code References

- `deploy/ops/ad-ops-root` — `cmd_probe_transcripts` (hardened run flags), `read_proxy_file`, `read_tag`, `cmd_status`
- `deploy/ops/ad-deploy-root` — `write_env`, `KEEP_IMAGES`, `.deploy.lock`
- `deploy/ops/install-ops.sh` — `install_file`, `ensure_dir`; `deploy/ops/install-ops.test.sh`
- `deploy/README.md` — § 3, § 7, § 13, § 14
- `Dockerfile` — `USER node`, `ENV … AI_DIGEST_ROOT=/srv/ai-digest`, `ENTRYPOINT`
- `scripts/ci-local.sh` — `job_ops_check`; `.github/workflows/image.yml` ops-check
- `src/core/cli.ts` — `main` allowlist and lazy imports
- `src/core/run-send.ts` — `runSend` auto loop, `sendWeek` `stop`, outer `catch`
- `src/core/mail/smtp.ts` — `readMailConfig`, `createTransport`, `redactor`
- `src/core/db/transcripts.ts` `waitingVideos`; `src/core/db/summaries.ts` `waitingForSummary`; `src/core/db/attempts.ts` `ATTEMPT_LIMIT`
- `src/core/db/digests.ts` `createDigestStore`; `src/core/digest/week.ts` `isoWeek`
- `src/core/db/open.ts` `openDatabase`; `src/core/db/db.test.ts` `describe("migrations")`
- `src/core/summarise/agent.ts` `createAgentSummariser`, `API_KEY_SOURCES`
- `src/core/transcripts/types.ts` `scrubUserinfo`; `src/core/config/sources.ts` `schema`
- `deploy/ops/ad-ops.test.ts` — stub-binary test pattern

## Architecture Insights

- Root-side shell owns server facts (tag, secrets, proxy, locks); the engine owns data semantics (what is waiting,
  sent, exhausted). S-07 keeps that split: the wrapper never interprets engine output, it only aggregates exit codes;
  the engine gains `notify-failure` and `check-sent`.
- Repeat-safety lives in the engine's stored state, so retries and `Persistent=true` catch-ups are safe by design.

## Historical Context (from prior changes)

- PRD `context/foundation/prd.md`: FR-003 (daily fetch, must-have), FR-012 (repeat-safe Friday run, failure mail,
  independent check by Friday 09:00), US-01 (Friday run at 6:00), NFR "piątek do 9:00", Non-Goals „Brak alertów w
  czasie rzeczywistym” (read as content alerts — the PRD does not say; FR-012 explicitly wants the failure mail).
  **PRD silent/contradictory**: only fetch is daily (owner since made transcripts + summarise daily, failed-item-retries
  #8); no retry, no daily-run failure policy, no definition of "błąd runu"; `ai-digest-2-PLAN.md` §6 still shows a
  weekly cron with `cd` (superseded by Docker + systemd). Recommendation: treat any non-zero step exit in any scheduled
  run as "błąd runu".
- `context/archive/2026-11-11-env-failures-and-unsent-week/plan.md` owner rows 4.7 (age bound ~7 days), 4.8 (stop
  after 3 in a row stays), 4.9 (rule R stays; add the "current week not tried" line).
- `context/archive/2026-11-11-observability-fixes/follow-ups/review-fixes.md` #1 (unit, journald, `OnFailure=`,
  env-file), #3, #6, #17; audit `context/audits/observability/2026-11-11_1908-env-outage-retries-unsent-week-send.md`
  PL-1 (no timer; fix: journald + `OnFailure=`, mail carries stdout and stderr), EF-2, SE-6, SE-8; EF-1, EF-5, SE-7
  out of scope (SE-7: an older week without its file gives a permanent exit 2 — it will mail every Friday until fixed;
  acceptable as a loud failure).
- `context/foundation/test-plan.md` risk #1 / phase 4: "run działa w okrojonym środowisku jak z harmonogramu",
  failure modes „Działa ręcznie, więc działa z harmonogramu”, „strażnik żyje, skoro nie alarmuje”; level
  integration + server smoke.
- `shape-notes.md` `## Forward: tech-stack`: `CLAUDE_CODE_OAUTH_TOKEN`, never `ANTHROPIC_API_KEY`/`--bare`; the
  one-year token needs a renewal reminder (not in S-07 scope; a later failure mail covers expiry as `auth` exit 2).

## Related Research

- `context/archive/2026-11-11-observability-fixes/research.md`, `context/archive/2026-11-11-failed-item-retries/research.md`

## Proposed phase shape for `/10x-plan` (5 coarse phases, no UI)

1. **Engine: retries and send lines** — Driver: tdd. #9 age bound in `waitingVideos`/`waitingForSummary` counting
   (no migration), #10 not-tried line and #6 outer catch in `runSend`.
2. **Engine: `notify-failure` and `check-sent`** — Driver: tdd. Reuse `src/core/mail/smtp.ts`; in-process
   `smtp-server` tests; redaction asserted on values incl. `YOUTUBE_API_KEY`/`CLAUDE_CODE_OAUTH_TOKEN`.
3. **Root wrapper `deploy/…/ai-digest-run.sh`** — Driver: tdd (Vitest with stub `docker`/`flock`/`journalctl`):
   modes daily/friday/check/alert, `read_tag`, lock, hardened run line, proxy env-file for transcripts only, tmpfs
   Claude home, step aggregation, identity lines.
4. **systemd units + installer + offline verify** — Driver: impl. Units in `deploy/systemd/`, `install-ops.sh`
   installs/enables, `install-ops.test.sh` runs `systemd-analyze verify`/`calendar`; optional read-only
   `ad-ops runs`.
5. **Docs and human rows** — Driver: impl. `deploy/README.md` new section (install, times, logs, manual run,
   disable), AGENTS.md command entries (incl. the stale `send` text), `[human]` rows: install + `systemctl --version`,
   accept same-VPS check vs FR-012, first daily run observation (5.9 `apiKeySource`, 6.13 egress, exhausted count),
   first Friday send + check.

## Open Questions

- Server systemd version and OS (needed for `MONITOR_INVOCATION_ID`): not in the repo; `[human]` install row.
- Real `summarise` under `--read-only` + tmpfs home with the OAuth token: unproven until the first daily run
  (`[human]`); the image smoke can at least prove the CLI starts read-only.
- Count of NULL `audio_language` accepted rows on the server: not observable by the run.
- Whether the owner wants the #9 bound measured as exact uncounted time (would bring migration 0007).
