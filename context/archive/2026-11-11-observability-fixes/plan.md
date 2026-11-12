# Observability fixes (non-roadmap) Implementation Plan

## Overview

One fix slice for the open findings of the five observability audits (2026-11-07 … 2026-11-11), ordered by the
maintainer ("review all audits so far and make one fix slice"). Every open CRITICAL and in-scope HIGH, plus the
cheap MEDIUM/LOW rows on the same code paths, becomes a better detail string, a count on an existing summary line,
a correct classification, or a report that was missing — never a new tracker. The engine (TS), the local CI
(bash), the deploy account (`ad-deploy-root`) and the `Deploy` workflow each get one phase; a new
`scripts/prod-drift.sh` makes "production is behind `main`" visible (D-1). Everything else is deferred with a
`Trigger:` in `follow-ups/review-fixes.md`. No roadmap row exists for this change: no roadmap status edit anywhere.

## Current State Analysis

Grounded in `context/changes/observability-fixes/research.md` (anchors re-read for this plan: `scripts/ci-local/gate.sh`,
`.github/workflows/ci.yml` step `typegen`/`tsc` line, `.github/workflows/deploy.yml` `concurrency.group` /
`jobs.build.if` / `jobs.deploy.if`, `scripts/deploy-workflow.test.ts` `BUILD_IF`/`DEPLOY_IF`/`GROUP` and the job-set
assertion, `deploy/ops/ad-deploy-root` `die`/`audit`/`smoke`/`prune`/`cmd_deploy`, `scripts/prod-common.sh`
`ops`/`ops_or_exit`/`app_tag_of`/`is_sha`, `src/core/run-transcripts.ts` summary line, `src/core/run-summarise.ts`
`stopped:` lines, `src/core/summarise/agent.ts` `SummariseOutcome`, `scripts/image-smoke.sh` CONNECT-403 check).

- **Detail strings are the only telemetry.** `fatal.ts` `fatalLine` prints `message` only; `feed-check.ts`
  `checkFeed` keeps `err.name`; `youtube/client.ts` `get` keeps `err.message` — every `fetch failed` loses
  `cause.code`. No `process.on('uncaughtException'|'unhandledRejection')`.
- **Transcripts.** `chain.ts` `RANK` puts `unavailable`/`age_restricted` (4) above `blocked` (3); yt-dlp's rate-limit
  text is a `WARNING:` line containing "Video unavailable … try again later … rate-limited", so `fallback.ts`
  `UNAVAILABLE` wins and the video becomes terminal (TR-1, critical). `primary.ts` `errorDetail` reads one `cause`
  level, so every proxy CONNECT failure reads `fetch failed: Request was cancelled.` (T-4). `run-transcripts.ts`
  `runTranscripts` has no per-video catch (TR-5) and its `transcripts: <status>=N …` line hides watch-path
  degradation (P2+T-9+TR-3). `types.ts` `sanitizeDetail` caps the joined `primary: …; fallback: …` at 200 (T-8+TR-2).
- **Summarise.** `agent.ts` `attempt` never reads `is_error`, `api_error_status`, the assistant `error` field,
  `errors[]` or `terminal_reason`, and passes no `stderr` callback (SU-1, SU-2). `run-summarise.ts` prints
  `summarise: ok=N failed=N` with no count of starved or transcript-less videos (SU-3 visibility, SU-5).
- **Local CI.** `gate.sh` runs `pnpm exec next typegen && pnpm exec tsc …` under `set -euo pipefail`: a failing
  typegen skips tsc and the job goes on (F6+P-1; proven `bash -c 'set -euo pipefail; false && true; echo continued'`).
  `ci-local.sh` treats any `gh` failure on the sha check as "push it first" exit 2 (F4+P-9; GitHub answers an
  unknown sha with **HTTP 422 `No commit found for SHA`**); `die`s before the pending post leave no status (F5);
  `recover_dead` forgets a dead status run when a `--no-status` run takes the lock (C1), posts `interrupted` once
  with stderr dropped (C4); lock takeover trusts `kill -0` only (C2).
- **Deploy account.** `ad-deploy-root` discards login/pull stderr (D-4), calls every smoke failure "better-sqlite3
  does not load" (D-5), logs `result exit=1` for every cause (D-6), and swallows prune errors (D-9).
- **Deploy workflow.** A disabled `DEPLOY_ENABLED`, or a `ci-local` success on a sha that is no longer `main`'s head,
  ends as an unexplained "skipped" (D-2, D-3); step `Resolve commit SHA` turns GitHub API errors into "not a commit of
  main" (D-11, D-12); step `Deploy` is a bare ssh pipe with no `::error::` (D-6 Actions half). Nothing compares
  `main`'s head with production `APP_TAG` (D-1, critical).
- No `context/foundation/lessons.md` (checked; nothing to apply). E2E off (contract). No UI, no design kit, no DESIGN-GAP.
  No migration (all fixes are in-memory ranks, computed counts and strings).

## Desired End State

- Every engine command's fatal line, blog feed failure and Data API transport failure names the error class and
  the transport `code`/`syscall` (e.g. `ENOTFOUND getaddrinfo`), through the existing key `redact` and
  `scrubUserinfo`; an uncaught exception or rejection exits 2 with that line. Test-plan risk #7 stays green.
- `pnpm run transcripts`: a rate-limited or blocked video stays waiting (never terminal `unavailable`); a proxy
  CONNECT failure names the proxy status (`proxy: Proxy response (407) …`) while keeping the substring
  `fetch failed: Request was cancelled.`; a blocked detail is the matching line; a timeout names the path; an
  exception inside the batch is one `status=error` line and the summary still prints; the summary carries
  `degraded=N`; the chain detail keeps both halves.
- `pnpm run summarise`: an expired token / auth error with `is_error` is an auth stop (no retry), a usage or rate
  limit stops the batch with its reason, other API errors name status and terminal reason, error results carry
  `errors[]` and a scrubbed stderr tail; the summary shows `no_transcript=N` and every `stopped:` line `not_tried=N`.
- `scripts/ci-local.sh`: a failing typegen fails `gate`; a non-422 `gh` error is exit 3 with gh's message; a status
  run that dies before pending leaves `error: <reason>` on the sha; a dead status run is never forgotten; the lock
  holder must be a `ci-local.sh` process.
- `ad-deploy-root deploy`: login/pull failures carry gh/docker's first line (token stripped); a Docker failure in
  the smoke is not called a better-sqlite3 failure; the audit line carries `reason=<token>`; prune failures warn.
  Exit codes unchanged (1 failed, 2 rejected).
- `Deploy`: an additive `decide` job explains every skipped deploy on a dispatch or `ci-local` success; GitHub API
  errors in `Resolve commit SHA` are `::error::`; a failed ssh deploy is `::error::` with its exit code. Name,
  input `sha`, `status` trigger, job ids `build`/`deploy`, both `if:` strings, `concurrency.group` and the `Verify`
  keys unchanged. `scripts/prod-drift.sh` exits 0 in sync, 1 drift, 2 usage, 4 GitHub or `ad-ops` unreachable.
- Verify: local gate green (baseline + 1 test file, + the new cases); image smoke `ALL PASSED`; install-ops
  container test `ALL PASSED`; shellcheck and actionlint clean; every deferral in `follow-ups/review-fixes.md` with a
  `Trigger:` line.

### Key Discoveries:

- GitHub answers `gh api repos/{owner}/{repo}/commits/<unknown sha>` with rc 1 and stderr `No commit found for SHA: …
  (HTTP 422)`; a 404 means repo/auth. F4's "push it first" keys on 422 only (research § 3 verification).
- Node 22.22.3 proxy CONNECT failure: `TypeError fetch failed` → `cause` `DOMException` with **numeric** `code: 0`,
  "Request was cancelled." → `cause.cause` `UND_ERR_ABORTED` "Proxy response (407) !== 200 when HTTP Tunneling"
  (same for 403/502). A helper must take `code` only when it is a string and walk ≥ 2 levels.
- yt-dlp 2026.10.26 under `--ignore-no-formats-error` prints the rate-limit as `WARNING: … This content isn't
  available, try again later. The current session has been rate-limited by YouTube …`, exit 0.
- SDK 0.3.322: API errors end as `result` `success` with `is_error: true`, `api_error_status`, error text in
  `result`; credentials map to assistant `error: "authentication_failed"`, 429/usage limit to `rate_limit`, 529 to
  `overloaded`; setup failures are `error_during_execution` with `errors: string[]`. `Options.stderr` exists.
- `scripts/image-smoke.sh` counts `fetch failed: Request was cancelled\.` on 4 youtube-transcript rows through a
  fake 403 proxy; `deploy/README.md` § 12 quotes the same text — T-4 must keep it inside the 200-char cap.
- `scripts/deploy-workflow.test.ts` pins `BUILD_IF`, `DEPLOY_IF`, `GROUP` and the job set `["build","deploy"]`, and
  forbids `${{` inside `run:`; rollback (`scripts/prod-deploy.sh rollback`) dispatches `deploy.yml` from `main`.
- `ad-deploy.test.ts` runs `ad-deploy-root` with `AD_DEPLOY_TEST_PATH` stubs (`docker`, `sudo`, `logger`, `flock`);
  the docker stub has `STUB_LOGIN_EXIT`, `STUB_PULL_EXIT`, `STUB_SMOKE1_EXIT`, `STUB_SMOKE2_EXIT` but no stderr text.

## What We're NOT Doing

- Nothing from the deferral list of `change.md` § Scope (copied with triggers into `follow-ups/review-fixes.md` in
  Phase 6), in particular: no server-side engine runs, journald capture, alerting or proxy health (T-1 group, T-2,
  D-7 → S-07); no summary failure table or attempt limits (SU-3 persistence, SU-4, TR-4, TR-6 → S-08/S-05); no
  egress proof through the Pi (T-3 → `[human]`, S-07); no `ci-status.sh` age threshold (C3, skill-owned).
- P-5's zero-channel half (unreachable: `config/sources.ts` `sourcesSchema` requires `youtube` `min(1)`); only the
  `truncated` count is added.
- No new exit codes for `ad-deploy-root` (exit 1 stays for every failure; text only), no change to `cmd_status`
  output, no change to `deploy.yml`'s name, input, trigger, job ids, `if:` strings, `concurrency.group` or `Verify`.
- No data fix for rows already misclassified `unavailable` (transcripts ran only by hand; never write `data/`).
- No migration; no change to the `transcripts` CHECK list or the `summaries` table.
- No `new_terminal=` count on the transcripts line (the line already lists `unavailable=` and `age_restricted=`).
- No profile (§ 5) edit for `scripts/prod-drift.sh`: that is the maintainer's decision (`[human]` row).
- No push, no `ssh ad-ops`, no `gh workflow run`; no IP, port or host of the Pi or the server in the repo.

## Implementation Approach

Engine first (one shared `describeError`, reused by Phases 2–3), then the two engine paths that consume it, then
the local CI, then the server-side root script, then the workflow plus the drift script, docs, follow-ups and the
seam sweep. All six phases are test-first: each finding has a test that is red today (research § Detailed
Findings). Each phase is green on its own and touches one harness. Exact-string tests that pin today's summary
lines are updated in the same phase as the line, never loosened to `toContain` of a fragment that would hide a
regression.

## Critical Implementation Details

- **`describeError` contract** (Phase 1; Phases 2–3 reuse it): `name: message`, then up to 3 `cause` levels —
  `code` only when a string, `syscall`, and the deepest message — then `redact` (when given) and `scrubUserinfo`.
  Never `util.inspect`, never a stack, never a URL. `checkFeed` uses only name + code/syscall (its test forbids the
  body text in messages); `client.ts` keeps `YouTubeError` cause-less (`client.test.ts` `expectNoKey` asserts
  `"cause" in e` is false).
- **One cause walker, two formats** (plan-review F2): `fatal.ts` exports the walker (e.g. `causeChain(err)` →
  levels of `{name, message, code?, syscall?}`) and `describeError` formats it; Phase 2's `primary.ts` `errorDetail`
  formats the same walker without the `TypeError:` name prefix, so the detail still starts `fetch failed: <cause
  message>` and `primary.test.ts`'s exact `toBe("fetch failed: Request was cancelled.")` (one cause level, no proxy)
  stays green. No second walker anywhere (seam sweep).
- **`ad-deploy-root` and `deploy.yml` are installed at different times** (server: `[human]` reinstall; workflow:
  merge). Every change is additive text with exit codes unchanged so old server + new workflow and the reverse work.
- **The `decide` job always exits 0** and never changes the run's conclusion; `prod-deploy.sh wait` reads the job
  named `deploy` and the run. Its `if:` is fully parenthesised:
  `${{ always() && (github.event_name == 'workflow_dispatch' || (github.event.context == 'ci-local' && github.event.state == 'success')) }}`
  so pending/failure/noise statuses still cost no runner minutes. Values reach `run:` only through `env:`.
- **F5 recursion**: `die` is reachable from inside `post_status`; posting `error` from `die` needs a guard flag.
- **C1 orphan record** lives at `$LOCK.orphan` (a sibling), never inside the lock dir (`cleanup`'s and the
  takeover's `rmdir "$LOCK"` need it empty); it is validated with the lock record's regexes before use.

## Phase 1: Engine error descriptions, test-first

Driver: tdd
Driver why: no `describeError`, fatal handlers, per-video batch catch or truncated count exist; each is pure logic a failing unit test can lead.
Full e2e in phase gate: no

### Overview

AS-1+AS-3+P-2, AS-2+P-3+PL-2 (high); P-5 truncated half, TR-5 (medium); P-4, T-11 (low). Test-plan risk #7 (no API
key in output) is this phase's guard rail.

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/fatal.test.ts`, `src/core/blogs/feed-check.test.ts`, `src/core/youtube/client.test.ts`,
`src/core/run-fetch.test.ts`, `src/core/run-transcripts.test.ts`, `src/core/run-probe-transcripts.test.ts`

**Intent**: Pin each finding's failure shape before fixing it.

**Contract**: cases —
- `describeError`: `TypeError("fetch failed", {cause: {code: "ENOTFOUND", syscall: "getaddrinfo"}})` → contains
  `TypeError`, `ENOTFOUND`, `getaddrinfo`; a numeric `code` is ignored; a 3-level chain yields the deepest message;
  `redact` applied to every part; userinfo scrubbed; a cycle in `cause` terminates;
- `fatalLine(Object.assign(new Error("database is locked"), {code: "SQLITE_BUSY"}))` contains `SQLITE_BUSY`; the
  non-Error case stays byte-identical (`toBe`);
- `installFatalHandlers(fakeProc)`: emitting `uncaughtException` / `unhandledRejection` writes one `fatalLine` to
  stderr and calls `exit(2)`;
- `checkFeed` with a transport `TypeError` carrying `cause.code` `ENOTFOUND` → reason contains `ENOTFOUND`, still no
  body text (existing "without the body" test green);
- `createYouTubeClient` `get` with the same failure → `YouTubeError` message contains `ENOTFOUND`; a case whose
  `cause.message` contains the key URL passes `expectNoKey` (risk #7);
- `runFetch`: a channel whose first page is 50 new videos with `nextPageToken` → the summary line contains
  `truncated=1`, exit unchanged (0); the three exact summary assertions updated to the new line;
- `runTranscripts`: injected `now` throwing `{code: "SQLITE_BUSY"}` on its 3rd call, two videos → one
  `video=<id> status=error detail="…SQLITE_BUSY…"` line, the summary printed with `error=1`, exit 1 (today the
  promise rejects); a mechanism throwing with `cause.code: "EPIPE"` → stored detail contains `EPIPE`;
- `run-probe-transcripts` `guarded`: a fallback throwing with `cause.code: "EPIPE"` → row contains `EPIPE`; the
  "kaboom" tests stay green.

#### 2. Helper, callers, CLI

**Files**: `src/core/fatal.ts`, `src/core/cli.ts`, `src/core/blogs/feed-check.ts`, `src/core/youtube/client.ts`,
`src/core/run-fetch.ts` (and `collect.ts` only if the truncated flag is not already returned — it is:
`collect.ts` returns `truncated`), `src/core/run-transcripts.ts`, `src/core/transcripts/chain.ts`,
`src/core/run-probe-transcripts.ts`

**Intent**: One helper used everywhere a transport or internal error becomes text; the batch survives one bad
video; the CLI maps uncaught errors to the existing fatal exit 2.

**Contract**: `describeError(err: unknown, redact?: (s: string) => string): string`; `fatalLine(err)` =
`describeError(err)` for an `Error`, unchanged otherwise; `installFatalHandlers(proc: Pick<NodeJS.Process, "on" |
"exit"> & { stderr?: … })` called once in `cli.ts` before `main()`. `runFetch` summary line gains `truncated=<n>`
(position: after the `new (… accepted)` part — the implementer fixes the exact text and updates `AGENTS.md` in
Phase 6). `runTranscripts` wraps `attempt` + `recordAttempt` per video in try/catch: `status=error` line via
`sanitizeDetail(describeError(e))`, counts `error`, sets `bad`, resets nothing else, continues. Both `guarded`
helpers use `describeError`.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/fatal.test.ts src/core/blogs src/core/youtube/client.test.ts src/core/run-fetch.test.ts src/core/run-transcripts.test.ts src/core/run-probe-transcripts.test.ts` fails on the new cases; every other test file passes
- Green: the same command passes; `client.test.ts` key tests (risk #7) pass unchanged
- Deliberate break + meta-check: (a) make `describeError` read `code` without the string check → the numeric-code case red; (b) drop `redact` from the `client.ts` call → the key-in-cause case red (meta-check: proves the redaction of the cause text, not of the top message); (c) remove the per-video try/catch → the SQLITE_BUSY batch case red. Each restored
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline + delta: +0 files, + the new cases); `pnpm build`

#### Manual Verification:

- [reviewer] No `util.inspect`, stack or URL in `describeError`; every new detail passes through `sanitizeDetail` where a column stores it; no test opens `data/ai-digest.db`

---

## Phase 2: Transcript classification, test-first

Driver: tdd
Driver why: the rate-limit pattern, the new `RANK` order, the deep proxy cause, the matched-line detail, the path-named timeout, `degraded=` and per-half caps are absent and each has a red unit test.
Full e2e in phase gate: no

### Overview

TR-1 (critical); T-4, T-5 (high); T-7, P2+T-9+TR-3, T-8+TR-2 (medium).

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/transcripts/fallback.test.ts`, `src/core/transcripts/primary.test.ts`,
`src/core/transcripts/proxy.test.ts`, `src/core/run-transcripts.test.ts` (`describe("chain")`, batch),
`src/core/transcripts/doc-shaped-samples.ts` (new sample `STDERR_RATE_LIMITED`, shaped like `STDERR_SIGN_IN`, built
from the yt-dlp 2026.10.26 wording in research § Phase 2)

**Contract**: cases —
- `fetchFallback` with `{code: 0, stderr: STDERR_RATE_LIMITED}` → `blocked`, detail contains `try again later`;
  `STDERR_SIGN_IN` still `blocked`; the existing unavailable fixture (`ytdlp-unavailable.log.txt`) still
  `unavailable` when it carries no rate-limit text;
- stderr whose only `BLOCKED` match is a `WARNING:` line → detail contains that line (T-5);
- chain `it.each` "merges %s + %s": `["blocked","unavailable","blocked"]` and `["unavailable","blocked","blocked"]`
  (the old `["unavailable","blocked","unavailable"]` row flips); a merged `blocked` video is returned by
  `waitingVideos` on the next run;
- `probePrimary` with a fetch throwing the real 3-level proxy chain (`DOMException` code 0 → `UND_ERR_ABORTED`
  "Proxy response (407) !== 200 when HTTP Tunneling") → detail contains `407` and `proxy:` and still contains
  `fetch failed: Request was cancelled.`; `proxy.test.ts` real 403 proxy → detail contains `403`;
- primary timeout on `player` → detail names `/youtubei/v1/player` and the ms limit (T-7);
- batch: primary `ok` with detail `innertube LOGIN_REQUIRED; path=watch` → summary contains `degraded=1`
  (exact summary assertion updated);
- chain: primary detail `"x".repeat(190)` + fallback `"fd"` → stored detail contains `fallback: blocked fd` (T-8).

#### 2. Classification

**Files**: `src/core/transcripts/fallback.ts`, `src/core/transcripts/chain.ts`, `src/core/transcripts/primary.ts`,
`src/core/transcripts/types.ts`, `src/core/run-transcripts.ts`, `scripts/image-smoke.sh` (assertion only)

**Intent**: A block on either mechanism keeps the video waiting; every blocked or proxy detail names its evidence.

**Contract**:
- `fallback.ts`: `RATE_LIMITED = /try again later|rate-limited by YouTube/i` tested **before** `UNAVAILABLE`,
  classed `blocked`; helper `firstMatchingLine(stderr, re)` is the base of the blocked detail (fallback to the
  current text when nothing matches).
- `chain.ts` `RANK`: `blocked` above `unavailable` and `age_restricted`; the doc comment states why (TR-1).
- `primary.ts` `errorDetail`: walks the chain with Phase 1's `describeError` logic (or a shared walker in
  `fatal.ts`), prefixes `proxy:` when the deepest message matches `/^Proxy response|Unable to connect to proxy/`,
  keeps `fetch failed: Request was cancelled.` first so the 200-char cap never cuts it;
  `observingFetch` records the timed-out path; timeout detail `timeout after <ms> ms on <path>`.
- `types.ts` `sanitizeDetail(text, max = 200)`; `chain.ts` caps each half (~150) and not the joined string.
- `run-transcripts.ts` summary: ` degraded=<n>` appended (count of `ok` rows whose detail starts `innertube `).
- `scripts/image-smoke.sh`: the CONNECT-403 check additionally requires `403` on the 4 youtube-transcript rows
  (the fake proxy answers 403 per the existing fail text); the old `Request was cancelled` count stays.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests and the sample changed, `node_modules/.bin/vitest run src/core/transcripts src/core/run-transcripts.test.ts` fails on the new cases
- Green: the same command passes (sandbox disabled: `proxy.test.ts` opens local ports)
- Deliberate break + meta-check: (a) test `UNAVAILABLE` before `RATE_LIMITED` → the rate-limit case red while `STDERR_SIGN_IN` stays green (meta-check: the order, not the pattern, is pinned); (b) restore the old `RANK` → both merge rows red; (c) read one cause level again → the 407 case red; (d) cap the joined chain string → the `fallback: blocked fd` case red. Each restored
- Image built and smoked locally (sandbox disabled): `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` prints `ALL PASSED`
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phase 1 delta, +0 files); `pnpm build`

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> image` has `PASS: probe-transcripts through a fake proxy: both mechanisms CONNECT www.youtube.com:443, proxy=set, no credentials in output` and `ALL PASSED` — both seen in `scripts/ci-local.sh --log 9be61461c069c850d85bb6e8dd90f7d906380cfd image`
- [reviewer] No migration, no `0002_transcripts.sql` CHECK change; `deploy/README.md` § 12 still matches the probe detail text

---

## Phase 3: Summarise SDK boundary, test-first

Driver: tdd
Driver why: `is_error`, assistant `error`, `errors[]`, `terminal_reason`, the stderr tail and the new counts are unread today; fakes of `query` and the store let failing tests lead.
Full e2e in phase gate: no

### Overview

SU-1, SU-2 (high); SU-3 visibility half; SU-5 (medium).

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/summarise/agent.test.ts`, `src/core/run-summarise.test.ts`, `src/core/db/summaries.test.ts`

**Contract**: cases —
- `init("none")` + assistant `{error: "authentication_failed"}` + `result({is_error: true, api_error_status: 401,
  result: "Invalid authentication credentials"})` → `{ok: false, auth: true, attempts: 1}`; the same with
  `api_error_status: 403` and no assistant error → `auth: true`;
- assistant `{error: "rate_limit"}` + `is_error` result (status 429) → `{ok: false, limit: true, attempts: 1}`;
- assistant `{error: "overloaded"}` + `is_error` (529) → retried once (`attempts: 2`), reason names `529`;
- `is_error` with `api_error_status: 500`, `terminal_reason: "api_error"` → reason contains `api error status=500
  api_error` and the scrubbed `result` text, not `invalid structured output`;
- `result({subtype: "error_during_execution", errors: ["boom detail"], terminal_reason: "api_error"})` → reason
  contains `boom detail` and `terminal=api_error`;
- `query` throwing after the `stderr` option received `"fatal: token at /home/u:pw@x"` → reason contains the scrubbed
  tail (no `u:pw@`), ≤ 500 chars of tail;
- pinned options test: `stderr` asserted by type (function), every other option unchanged;
- existing `toMatchObject({auth: false, attempts: 2})` cases keep non-`is_error` inputs and stay green;
- store: `countNoTranscript()` = accepted videos without a summary whose transcript is missing or not `ok`;
- command: one accepted video without a transcript → `summarise:` line contains `no_transcript=1`; streak stop →
  `stopped: 3 summaries failed in a row not_tried=1`; limit stop → `stopped: usage or rate limit (<reason>)
  not_tried=<n>`, exit 1; auth stop keeps exit 2 when no row was saved, else 1; `No videos waiting for a summary`
  unchanged (image smoke greps it).

#### 2. Adapter, store, command

**Files**: `src/core/summarise/agent.ts`, `src/core/db/summaries.ts`, `src/core/run-summarise.ts`

**Intent**: The SDK boundary reports the real cause; the batch says what it did not reach.

**Contract**: `SummariseOutcome` failure = `{ ok: false; reason: string; auth: boolean; limit: boolean; attempts:
number }`. Classification order: last assistant `error` first (`authentication_failed`, `oauth_org_not_allowed`,
`billing_error`, `account_on_hold` → auth; `rate_limit` → limit), then `api_error_status` (401/403 → auth, 429 →
limit), else retry. `options.stderr` keeps a bounded tail (~500 chars); every reason passes the existing
scrub-and-cap of `attempt`'s catch. `run-summarise.ts`: `not_tried = waiting.length − ok − failed` on every
`stopped:` line; `no_transcript=<n>` appended to the opening `summarise: <n> videos waiting` line (plan-review F5:
one place, printed on both the empty and the non-empty path, before `No videos waiting for a summary`, whose text and
exit 0 stay unchanged); the closing `summarise: ok=N failed=N` line is not changed; a `limit` outcome stops the
batch, exit 1.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/summarise src/core/run-summarise.test.ts src/core/db/summaries.test.ts` fails on the new cases
- Green: the same command passes; `rg -n "claude-agent-sdk" src` still shows imports only in `src/core/summarise/agent.ts` and `src/core/run-summarise.ts`
- Deliberate break + meta-check: (a) ignore `is_error` → the 401 case red with `invalid structured output` (meta-check: proves the `is_error` branch, not the denylist of `apiKeySource`, which the case sets to `none`); (b) drop the `stderr` tail → the stderr case red; (c) compute `not_tried` from `failed` only → the streak case red. Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phases 1–2 delta, +0 files); `pnpm build`

#### Manual Verification:

- [reviewer] No test imports the real SDK `query`; no reason or stderr tail prints an env value or a token; `ANTHROPIC_API_KEY` refusal unchanged

---

## Phase 4: Local CI signal, test-first

Driver: tdd
Driver why: the split gate line, 422-only "unknown", pre-pending `error` post, orphan record, retried recovery post and command-checked lock holder are absent; `scripts/ci-local.test.ts` stubs let failing tests lead.
Full e2e in phase gate: no

### Overview

F6+P-1, C1 (high); C4 (low); F4+P-9, F5, C2 (medium).

### Changes Required:

#### 1. Tests (red first)

**File**: `scripts/ci-local.test.ts`

**Contract**: cases —
- gate body: a copy of `gate.sh` run with `cd /work` redirected to a temp dir and fake `corepack`, `pnpm` (where
  `next typegen` exits 1) and `node_modules/.bin/vitest` on PATH → non-zero exit and no `tsc` call recorded;
- `GH_STUB` `unknown-commits` path prints `gh: No commit found for SHA: <sha> (HTTP 422)` to stderr (existing "exits
  2 … push it first" test stays green); a new variant failing with `x509: certificate signed by unknown authority` →
  exit 3, output contains the gh message, not "push it first";
- status mode, Docker not answering → a post `<sha>|error|ci-local|error: local Docker does not answer…`; lock held
  by a live `ci-local.sh` holder of the **same** sha → no `error` post on that sha;
- dead-run recovery: `--no-status` run on a dead status-mode lock, then a status run on `sha` → `posts()[0]` =
  `<deadSha>|error|ci-local|error: interrupted (run …)`; `$LOCK.orphan` removed afterwards; a hostile orphan record
  is refused like a hostile lock record;
- C4: recovery post refused once (`refuse-error` = 1) → retried and posted; refused twice → warning contains
  `HTTP 502` (the existing one-refusal test moves to 2 refusals);
- C2: the "live process holds the lock" test spawns a holder whose command contains `ci-local.sh` (still exit 3);
  a holder pid that is alive but not `ci-local.sh` (the vitest pid) → lock taken over.

#### 2. Scripts and workflow parity

**Files**: `scripts/ci-local/gate.sh`, `.github/workflows/ci.yml` (job `gate`), `scripts/ci-local.sh`

**Intent**: Each CI failure mode leaves the right status and the real cause.

**Contract**: `gate.sh` runs `step typegen` / `pnpm exec next typegen` and `step tsc` / `pnpm exec tsc --noEmit
--pretty false` as two commands; `ci.yml` job `gate` mirrors the split (two steps or two lines with no `&&`).
`ci-local.sh`: sha check captures stderr+rc — 422 / `No commit found for SHA` → exit 2 "push it first", any other
failure → `die "cannot ask GitHub about $sha: <gh first line>"` exit 3; `post_final_to <sha> <state> <desc>` (one
retry after `CI_LOCAL_RETRY_SLEEP`, keeps `post_err`) used by `post_final` and `recover_dead`; a status-mode `die`
after the sha is confirmed and before pending posts `error: <reason>` once (guard flag against recursion), except
when the live holder's record names the same sha; `recover_dead` writes a dead status-mode record to
`$LOCK.orphan` when the taker is `--no-status`, and a status run reads, recovers and removes it; holder alive =
`kill -0` **and** `ps -p "$holder" -o command=` contains `ci-local.sh`. Exit codes unchanged (0/1/2/3).

### Success Criteria:

#### Automated Verification:

- Red first: with only the test file changed, `node_modules/.bin/vitest run scripts/ci-local.test.ts` fails on the new cases
- Green: the same command passes (sandbox disabled)
- Deliberate break + meta-check: (a) rejoin the gate line with `&&` → the typegen case red (meta-check: the test runs the real `gate.sh` body, not a string match); (b) treat every gh error as unknown again → the x509 case red; (c) drop the orphan write → the C1 case red; (d) go back to `kill -0` only → the foreign-pid case red. Each restored
- shellcheck as in `AGENTS.md` Commands and actionlint on `.github/workflows/ci.yml` (sandbox disabled) report nothing
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phases 1–3 delta, +0 files); `pnpm build`

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> gate` has lines matching `^::: typegen$` and `^::: tsc$` and none matching `^::: typegen \+ tsc` — the replaced header `::: typegen + tsc` and `✓ Types generated successfully` were seen in `scripts/ci-local.sh --log 9be61461c069c850d85bb6e8dd90f7d906380cfd gate`

---

## Phase 5: Deploy account diagnostics, test-first

Driver: tdd
Driver why: login/pull stderr, the Docker-vs-node smoke split, `reason=` in the audit line and prune warnings are absent; the `AD_DEPLOY_TEST_PATH` stubs let failing tests lead.
Full e2e in phase gate: no

### Overview

D-4, D-5, D-6 audit half (high); D-9 (medium). Server-side: reaches production only after the `[human]` reinstall.

### Changes Required:

#### 1. Tests (red first)

**File**: `deploy/ops/ad-deploy.test.ts` (docker stub gains `STUB_LOGIN_ERR`, `STUB_PULL_ERR`, `STUB_SMOKE1_ERR`,
`STUB_RM_EXIT`)

**Contract**: cases —
- `STUB_LOGIN_EXIT=1`, `STUB_LOGIN_ERR="unauthorized: authentication required"` → stderr contains `registry login
  failed: unauthorized…`, never the token; exit 1; audit `reason=login`;
- `STUB_PULL_EXIT=1` + error text → `pull of … failed: <text>`; `reason=pull`;
- `STUB_SMOKE1_EXIT=125` + `docker: Error response from daemon…` → `smoke: docker run failed (exit 125)…`, not
  `better-sqlite3`; `reason=smoke-docker`; node's own exit 1 → the better-sqlite3 message, `reason=smoke-node`;
- lock busy → `AUDIT: result exit=1 reason=lock`; bad token → `reason=token`; label mismatch → `reason=label`;
  every existing `.toBe(1)` / `.toBe(2)` stays;
- `STUB_RM_EXIT=1` with a prunable tag → `warning: prune: rm <tag> failed: …` on stderr, audit `prune_failed tag=`,
  exit 0;
- `cmd_status` output byte-identical to today's case (no change).

#### 2. Root script

**File**: `deploy/ops/ad-deploy-root`

**Intent**: Every failure says its cause in stderr and journald; exit codes do not move.

**Contract**: `die` sets `REASON` (`token|lock|login|pull|missing|label|smoke-node|smoke-docker|usage`); the EXIT
trap logs `result exit=$rc reason=${REASON:-none} …`; login/pull capture `2>&1` and append the first line (≤ 200
chars, token stripped) after the existing prefixes `registry login failed` / `pull of … failed`; `smoke` captures rc
and output — 125/126/127 or a `docker:` prefix → `smoke: docker run failed (exit N): …`; `prune` warns per failed
`rm`/`ls` and audits `prune_failed tag=`. `cmd_status` untouched.

### Success Criteria:

#### Automated Verification:

- Red first: with only the test changed, `node_modules/.bin/vitest run deploy/ops/ad-deploy.test.ts` fails on the new cases
- Green: the same command passes
- Deliberate break + meta-check: (a) print the raw login output without the token strip → the never-the-token assertion red (meta-check: the stub echoes the token into its error text, so the strip is what is tested); (b) map exit 125 to the better-sqlite3 text → the smoke-docker case red; (c) drop `reason=` from the trap → the lock case red. Each restored
- Container test (sandbox disabled): `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` prints `ALL PASSED` (it greps the `registry login failed` prefix)
- shellcheck as in `AGENTS.md` Commands (sandbox disabled) reports nothing
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phases 1–4 delta, +0 files); `pnpm build`

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> ops-check` has `PASS: ad-deploy deploy reads the token from stdin through sudo` and `ALL PASSED` — both seen in `scripts/ci-local.sh --log 9be61461c069c850d85bb6e8dd90f7d906380cfd ops-check`
- [human] After the merge, re-install `deploy/ops/` on the server as root with `install-ops.sh` (`deploy/README.md` § 3, "repeat after every change in `deploy/ops/`"); the server keeps the old `ad-deploy-root` text until then. Then read one real deploy's journald line (`journalctl -t ad-deploy`) and confirm it carries `reason=`

---

## Phase 6: Deploy workflow decisions, drift script, docs and seam sweep

Driver: tdd
Driver why: `scripts/prod-drift.sh` and the `decide` job do not exist, and extract-and-run step tests plus a stubbed-ssh/gh script test can fail first; the docs and follow-ups ride on the same phase.
Full e2e in phase gate: no

### Overview

D-1 (critical); D-2, D-3 (high); D-11 (medium); D-12 (low); D-6 Actions half. Then `AGENTS.md`, `deploy/README.md`,
`follow-ups/review-fixes.md`, and the seam sweep over Phases 1–6.

### Changes Required:

#### 1. Tests (red first)

**Files**: `scripts/prod-drift.test.ts` (new; copies the `AD_OPS_SSH` stub harness of `scripts/prod-verify.test.ts`),
`scripts/deploy-workflow.test.ts`

**Contract**: cases —
- `prod-drift.sh`: production `app_tag` = main head → exit 0, `prod-drift: in sync <sha>`; different → exit 1, both
  shas and the head's `ci-local` state printed; any argument → exit 2; ssh 255 → exit 4; `gh` failure (stub
  `PROD_DRIFT_GH`) → exit 4; no secret, IP or host in output;
- workflow, parsed YAML: job set `["build","decide","deploy"]`; `BUILD_IF`, `DEPLOY_IF`, `GROUP`, name, input `sha`,
  `on` keys, `Verify` keys unchanged; `decide.if` equals the string in Critical Implementation Details;
  `decide.needs` = `[build, deploy]`; no `${{` inside any `run:`;
- extract-and-run `decide` step (`bash -e`, temp `GITHUB_STEP_SUMMARY`): `DEPLOY_ENABLED` empty → `::warning::`
  and summary say deploy disabled; `EVENT_SHA != HEAD_SHA` → "not the head of main"; build/deploy `success` →
  `::notice::` deployed; every case exit 0;
- extract-and-run `Resolve commit SHA` with a fake `gh` exiting 1 on compare, status or tip → `::error::GitHub API
  … failed`, exit 1 (today "is not a commit of main (compare status: unknown)");
- extract-and-run `Deploy` with an `ssh` stub exiting 1 → `::error::ad-deploy deploy exited 1`, exit 1; the
  token-piping line regex still matches.

#### 2. Workflow and script

**Files**: `.github/workflows/deploy.yml`, `scripts/prod-drift.sh` (new, executable)

**Intent**: Every skipped deploy explains itself; API errors fail loudly; drift between `main` and production is
one command away.

**Contract**: additive job `decide` (`needs: [build, deploy]`, the `if:` above, `runs-on: ubuntu-latest`, minimal
`permissions`, values via `env:` — `DEPLOY_ENABLED: ${{ vars.DEPLOY_ENABLED }}`, `EVENT_NAME`, `EVENT_SHA`,
`HEAD_SHA: ${{ github.sha }}`, `BUILD_RESULT`, `DEPLOY_RESULT`, `SKIP: ${{ needs.build.outputs.skip }}`), one
`::notice::`/`::warning::` + a `$GITHUB_STEP_SUMMARY` line, always exit 0. Levels (plan-review F3): `::warning::`
only for `DEPLOY_ENABLED` not `true` and for a failed/cancelled `build`/`deploy`; "not the head of main" is a
`::notice::` (every PR-branch `ci-local` success lands there and must not raise a warning annotation). `Resolve commit
SHA`: compare, status and tip calls capture gh's stderr and fail with `::error::GitHub API <call> failed: <gh first
stderr line>` and exit 1 (plan-review F4: an unknown sha answers compare with HTTP 404, so the gh line is what tells
"not in the repo" from "API down"). Test harness (plan-review driver check): the YAML is already parsed in
`deploy-workflow.test.ts` and no `run:` contains `${{`, so a step is run as `bash --noprofile --norc -e -c
<step.run>` (Actions' default for an unspecified `shell:` is `bash -e {0}`) with its `env:` keys given literally, a
temp `GITHUB_OUTPUT`/`GITHUB_STEP_SUMMARY`, `GITHUB_REPOSITORY`, and `gh`/`ssh` stubs first on PATH. `Deploy`: `… || rc=$?` on the piping line, then
`::error::ad-deploy deploy exited $rc` and `exit $rc`. `prod-drift.sh` on `prod-common.sh` (`ops_or_exit status`,
`app_tag_of`, `is_sha`), main head via `gh api repos/{owner}/{repo}/commits/main --jq .sha` behind `PROD_DRIFT_GH`,
head state via the commit status API (`ci-local` context); exit 0/1/2/4.

#### 3. Docs

**Files**: `AGENTS.md`, `deploy/README.md`

**Intent**: Every line the slice made stale is rewritten (code/comments English; README Polish).

**Contract**: `AGENTS.md` — Project Structure `scripts/` lists `prod-drift.sh` (exit 0 in sync, 1 drift, 2 usage, 4
unreachable); `deploy.yml` line names the `decide` job; `fetch` mentions `truncated=`; `transcripts` mentions
`degraded=` and that a block on either mechanism keeps a video waiting; `summarise` mentions `no_transcript=`,
`not_tried=` and the usage/rate-limit stop (exit 1); `ci-local.sh` exit 3 includes "GitHub could not be asked".
`deploy/README.md` — § 10 (the short `decide` job on `ci-local` successes and dispatches), § 11 (gate split,
`error:` status before pending, orphan record), § 12 (proxy detail now names the status, the old substring kept),
§ 13 (`reason=` in `journalctl -t ad-deploy`, `decide` notices, `scripts/prod-drift.sh`).

#### 4. Follow-ups

**File**: `context/changes/observability-fixes/follow-ups/review-fixes.md` (new)

**Intent**: Every deferral of `change.md` § Scope with its `Trigger:` — the 5 deferred CRITICAL/HIGH groups (T-1 +
P-7 + P-8 + PL-1; T-2; D-7; T-3 egress `[human]`; SU-3 persistence + SU-4), the 17 MEDIUM/LOW rows of the deferral
table, and the P-5 zero-channel half — 23 `Trigger:` lines. TR-4's entry notes that the TR-1 `RANK` change makes more
videos retry. Plus (plan-review F1) a `## Closed or carried from earlier slices` section with **no** `Trigger:` line of
its own (the 23 count stays): closed — `2026-11-09-transcript-home-proxy` #6 (Phase 1: every fatal line goes through
`describeError` + `scrubUserinfo`); `2026-11-10-video-transcripts` #12 (Phase 2 per-half cap) and #10's
exception-in-batch half (Phase 1; its streak-of-`error` and per-run cap half stays open under its own S-07/S-08
trigger); carried — `2026-11-10-video-verdict-summary` #8 (its trigger "next edit of `src/core/summarise/`" fires in
Phase 3; deferred because it is prompt-input and store hardening in `input.ts`/`summaries.ts` `get`/`save`, not
observability, and its other trigger S-05 is the first reader of `summaries`). Add a matching `Closed`/`Carried` line
to each of those three archived follow-up files.

#### 5. Seam sweep

**Intent**: One `describeError` (no second cause walker in `primary.ts` / `client.ts` / `feed-check.ts`), one
`post_final_to` (no leftover single-try post in `recover_dead`), no stale comment (`chain.ts` `RANK` doc,
`gate.sh` header "change both together" still true, `ad-deploy-root` header listing exit codes, `agent.ts`
`SummariseOutcome` doc), no test helper duplicated between `prod-verify.test.ts` and `prod-drift.test.ts` beyond the
stub harness pattern, and no stale `AGENTS.md` / `deploy/README.md` exit-code line.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run scripts/prod-drift.test.ts scripts/deploy-workflow.test.ts` fails (the script is missing; the `decide`/error-step cases fail)
- Green: the same command passes (sandbox disabled)
- Deliberate break + meta-check: (a) let `decide` exit 1 on `DEPLOY_ENABLED` empty → the always-exit-0 case red (meta-check: the test runs the extracted step body, so it proves the run conclusion cannot flip); (b) change `BUILD_IF` by one character → the pinned-if case red; (c) make `prod-drift.sh` exit 1 on ssh 255 → the exit-4 case red. Each restored
- actionlint and shellcheck as in `AGENTS.md` Commands (sandbox disabled) report nothing
- Seam sweep: `rg -n "function describeError" src` prints one line; `rg -c "Trigger:" context/changes/observability-fixes/follow-ups/review-fixes.md` prints 23; `rg -n "prod-drift.sh" AGENTS.md deploy/README.md` finds both; `rg -n "typegen && " scripts .github` prints nothing
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` prints PASS
- Scope: `git diff main --stat` lists only `src/core/**`, `scripts/**`, `deploy/**`, `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `AGENTS.md`, the change dir and the three archived `follow-ups/review-fixes.md` files named in § 4 (one `Closed`/`Carried` line each)
- Local gate green in contract order (sandbox disabled for Vitest; baseline + all deltas: +1 file `scripts/prod-drift.test.ts`, + the new cases); `pnpm build`

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> gate` has a line matching `Test Files .*passed` and none matching `Test Files .*failed` — seen as `Test Files 33 passed (33)` in `scripts/ci-local.sh --log 9be61461c069c850d85bb6e8dd90f7d906380cfd gate`
- [reviewer] This slice's own ship: the status-triggered `Deploy` run for the merge sha shows the `decide` job's `::notice::` and still deploys (`scripts/prod-deploy.sh wait` exit 0)
- [human] First live run of `scripts/prod-drift.sh` on the Mac (it reads `ssh ad-ops status`); decide whether it joins profile § 5 (and `autonomous-run.env`) as a run-close or preflight check
- [human] C3: stale-pending age threshold in the skill's `ci-status.sh` (skill owner; follow-up `2026-11-08-ci-local-pending-recovery` "Stale-pending age threshold")
- [human] T-3: egress proof through the Pi (live proxy) at S-07's first server run
- [human] Confirm or reverse: a subscription usage/rate limit stops the summarise batch (PRD § "Błąd pojedynczej pozycji nie zatrzymuje runu" read as per-item errors only; see Autonomous decisions)

**Implementation Note**: `prod-drift.sh` is never run against production by an agent in this run (profile § 5 names
only `prod-current-sha.sh`, `prod-verify.sh`, `prod-deploy.sh`); its proof is the stubbed Vitest.

---

## Testing Strategy

### Unit Tests:

- `fatal.test.ts`, `feed-check.test.ts`, `client.test.ts`: the cause chain, redaction, fatal handlers (risk #7).
- `fallback.test.ts`, `primary.test.ts`: rate-limit order, matched line, deep proxy cause, path-named timeout.
- `agent.test.ts`: SDK result classification with a fake `query`.

### Integration Tests:

- `run-fetch.test.ts`, `run-transcripts.test.ts`, `run-probe-transcripts.test.ts`, `run-summarise.test.ts`,
  `summaries.test.ts`: commands on temporary databases (never `data/`).
- `proxy.test.ts`: a real local CONNECT proxy answering 403.
- `scripts/ci-local.test.ts`, `deploy/ops/ad-deploy.test.ts`, `scripts/prod-drift.test.ts`,
  `scripts/deploy-workflow.test.ts`: bash under stubs; `install-ops.test.sh` in a container; image smoke.

### Manual Testing Steps:

1. Reviewer: the CI-at-ship rows of Phases 2, 4, 5, 6; the ship's `decide` notice.
2. Maintainer: the `[human]` rows (reinstall, drift run, C3, T-3, rate-limit stop).

## Performance Considerations

None material. The `decide` job adds one short runner job per `ci-local` success and per dispatch (shared Actions
minutes with CoiledSpring; noise statuses still skip at no cost).

## Migration Notes

No migration. `RANK` is in-memory; counts are computed; no column changes. Rows already stored as `unavailable`
stay terminal (no data fix; transcripts ran only by hand).

## References

- Change: `context/changes/observability-fixes/change.md` (finding table, § Scope, deferrals); research:
  `context/changes/observability-fixes/research.md`
- Audits: `context/audits/observability/` A1–A4; A5 on branch `docs/observability-audit-2026-11-10-s03-s04`
- Contract: `context/runs/2026-11-10-s03-s04/agent-contract.md`; profile `context/foundation/autonomous-run.md`
  §§ 2, 4, 5, 7, 8
- Format example: `context/archive/2026-11-10-video-verdict-summary/plan.md`
- Code: see research § Code References
- Test plan: `context/foundation/test-plan.md` risk #7

## Known risks

- **Unproven runtime shapes, pinned with fakes**: the Claude CLI sequence for an expired token, a usage limit and a
  529; YouTube's primary `reason` under a rate limit; tinyproxy's wording; the conclusion of an all-skipped
  `Deploy` run (the `decide` job now runs on successes, so such a run has one non-skipped job).
- **TR-1 makes more videos retry**: a truly removed video that the other mechanism reports blocked keeps coming
  back and feeds `BLOCKED_STREAK_LIMIT` (exit 1, loud) until S-08's attempt limit.
- **`deploy.yml` on `main` is the rollback path**: a broken file breaks rollback. Mitigated by the pinned-shape test,
  actionlint and the additive-only rule; the dispatch path stays unproven live.
- **Phase 6 is the largest phase** (plan-review O1): workflow + extract-and-run tests, a new script + test, two docs,
  the follow-ups file and the seam sweep. Pre-decided cut if the agent nears the context limit: commit 6.1–6.4
  (workflow + drift, green) and return `NEEDS_CONTINUATION` for docs, follow-ups and the sweep (6.5–6.8).
- **`describeError` prefixes the class name** (plan-review O3): a plain config error now prints `Error: …` instead of
  `…`. Every current CLI-spawn test and the image smoke match fatal text with `toContain`/`case *…*`, so they stay
  green; the implementer may omit the prefix for a bare `Error` if a test pins the old line.
- **Lock-takeover race** (plan-review O4): Phase 4's C2 edit touches the takeover next to the open
  `2026-11-08-ci-local` follow-up "Harden the signal and lock windows" (empty pid between `mkdir` and the pid write
  read as a dead holder); not in scope, its trigger has not fired; do not widen the race.
- **Server text lags**: until the `[human]` reinstall, journald and Actions show the old `ad-deploy-root` text; the
  workflow does not depend on the new text.

## Autonomous decisions

- **Six phases, as research proposed** (tdd ×6). Rejected: merging Phases 5 and 6 (two harnesses, server vs
  workflow, both near one agent's budget); splitting Phase 2 (TR-1/T-5 vs T-4/T-7/degraded/cap: one harness, one
  agent). Would change it: Phase 2 or 4 nearing the context limit — cut Phase 2 at TR-1+T-5 first.
- **Phase 6 driver `tdd`**, not `impl`: the script and the workflow steps are both led by failing tests
  (extract-and-run). Would change it: the extract-and-run harness proving impractical — then `tdd → impl` per
  contract rule 6 for the workflow half.
- **SU-1 limits**: `rate_limit`/429 stops the batch at once (new `limit` flag, exit 1); `overloaded`/529 keeps the
  one existing retry and then fails the item. Rejected: retry on rate limit (burns quota, same answer), stop on
  overloaded (transient). Why: research Open Question 1 leaning. Would change it: live evidence that a 429 clears
  within seconds. **Reading of the PRD**: "Błąd pojedynczej pozycji nie zatrzymuje runu" is read as per-item
  errors; an account-wide limit is not one — a stricter literal reading would forbid the stop, so a `[human]` row
  (6.14) asks the maintainer to confirm or reverse. Plan review upheld it against PRD § 4 ("Błąd pojedynczej pozycji
  nie zatrzymuje runu; digest i tak wychodzi") and FR-013: the stop ends only the `summarise` batch (not the
  digest, which S-05/S-07 run as their own step), the videos not tried keep no row and are retried on the next run,
  and the S-04 streak stop (3 failures, exit 1) already ends the same batch one or two calls later.
- **TR-1 `new_terminal=` count**: rejected (research Open Question 2): the summary line already lists `unavailable=`
  and `age_restricted=`. Would change it: a consumer needing "terminal this run" separately.
- **F5 scope**: every status-mode `die` after the sha is confirmed and before pending posts `error:`, except a lock
  held by a live run on the same sha (research Open Question 3). Would change it: a `die` whose reason may hold a
  secret (none today).
- **`decide` trigger**: dispatch or `ci-local` `success` only (research decision kept). Would change it: a need to
  report skipped failures too.
- **`ad-deploy-root` exit codes unchanged; `reason=` text only** (research decision kept).
- **`prod-drift.sh` is not run live by the run and not added to profile § 5**: profile § 5 limits server access to
  the named scripts; adding one is the maintainer's call (`[human]` row).
- **Image smoke tightened in Phase 2** (`403` on the 4 rows) instead of a new smoke step: it proves T-4 inside the
  image with the existing fake proxy. Would change it: the fake proxy not answering 403 (then assert `proxy:`).
- **Docs in Phase 6**, not per phase: one place for the seam sweep to check. Would change it: a phase shipping
  alone (it does not: one PR).
- **No interview, no subagents**: research answered every codebase question and the open questions are decided
  above; complexity HIGH by surface (four toolchains) but 0 open product questions after research.
- **Non-roadmap change**: no roadmap status edit (step prompt).
- **Plan review (2026-11-11)**: drivers kept `tdd` ×6 — every target symbol is absent on the branch
  (`describeError`, `installFatalHandlers`, `RATE_LIMITED`, `degraded=`, `no_transcript`, `not_tried`, `is_error`,
  the orphan record, `scripts/prod-drift.sh`, the `decide` job), and Phase 6's extract-and-run harness is practical
  (parsed YAML, env-only `run:` bodies, `bash -e` like Actions). Phases kept at six (Phase 6 cut pre-decided in Known
  risks). Fixes F1–F5 applied in place; see `reviews/plan-review.md`. Would change: a fresh agent finding a step body
  that needs an expression the harness cannot give through `env:` — then `tdd → impl` for that step only, with
  actionlint and the pinned-shape tests as proof.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Engine error descriptions, test-first

#### Automated

- [x] 1.1 Red first: the new engine error cases fail, other files pass — 4a335c1
- [x] 1.2 Green: the phase's test files pass; client.test.ts key tests unchanged — 4a335c1
- [x] 1.3 Deliberate breaks (numeric code, missing redact, no per-video catch) go red and are restored — 4a335c1 (correction at impl review: break (b) stayed green, because `client.ts` `fail()` redacts the whole message again; the layer is pinned by `fatal.test.ts` "applies redact to every part and scrubs userinfo", red when `describeError` skips `redact`, and the end result by `client.test.ts` "a key inside a cause message is redacted")
- [x] 1.4 Local gate green (baseline + delta) — 4a335c1

#### Manual

- [x] 1.5 [reviewer] No inspect, stack or URL in describeError; stored details sanitized; no test opens data/ — c3c44dd (impl review: `fatal.ts` `describeError` adds no stack/inspect/URL; stored details go through `sanitizeDetail` in `chain.ts`/`run-transcripts.ts`; tests open only `mkdtemp` databases)

### Phase 2: Transcript classification, test-first

#### Automated

- [x] 2.1 Red first: the new classification cases fail — 040b249
- [x] 2.2 Green: src/core/transcripts and run-transcripts pass — 040b249
- [x] 2.3 Deliberate breaks (pattern order, old RANK, one cause level, joined cap) go red and are restored — 040b249
- [x] 2.4 Image built and smoked locally: ALL PASSED — 040b249
- [x] 2.5 Local gate green (baseline + delta) — 040b249

#### Manual

- [x] 2.6 [reviewer] (CI at ship) image log has the fake-proxy PASS line and ALL PASSED — CI ci-local@0b0bc17
- [x] 2.7 [reviewer] No migration or CHECK change; deploy/README.md § 12 matches the probe detail — c3c44dd (impl review: no file under `src/core/db/migrations` changed; § 12 text matches `primary.ts` `errorDetail`)

### Phase 3: Summarise SDK boundary, test-first

#### Automated

- [x] 3.1 Red first: the new SDK boundary and count cases fail — c628915
- [x] 3.2 Green: summarise, run-summarise and summaries tests pass; SDK imports unchanged — c628915
- [x] 3.3 Deliberate breaks (is_error ignored, no stderr tail, wrong not_tried) go red and are restored — c628915
- [x] 3.4 Local gate green (baseline + delta) — c628915

#### Manual

- [x] 3.5 [reviewer] No real query in tests; no env value or token in reasons; API-key refusal unchanged — c3c44dd (impl review: `agent.test.ts` imports `query` as a type only; no reason is built from env; the CLI stderr tail is scrubbed of URL userinfo only, follow-up 24; `run-summarise.ts` refusal unchanged)

### Phase 4: Local CI signal, test-first

#### Automated

- [x] 4.1 Red first: the new ci-local cases fail — b605fef
- [x] 4.2 Green: scripts/ci-local.test.ts passes — b605fef
- [x] 4.3 Deliberate breaks (rejoined gate line, all gh errors unknown, no orphan, kill -0 only) go red and are restored — b605fef
- [x] 4.4 shellcheck and actionlint clean — b605fef
- [x] 4.5 Local gate green (baseline + delta) — b605fef

#### Manual

- [x] 4.6 [reviewer] (CI at ship) gate log has separate typegen and tsc headers, no joined header — CI ci-local@0b0bc17

### Phase 5: Deploy account diagnostics, test-first

#### Automated

- [x] 5.1 Red first: the new ad-deploy cases fail — 58af5e0
- [x] 5.2 Green: deploy/ops/ad-deploy.test.ts passes — 58af5e0
- [x] 5.3 Deliberate breaks (token not stripped, 125 as better-sqlite3, no reason=) go red and are restored — 58af5e0
- [x] 5.4 install-ops container test ALL PASSED — 58af5e0
- [x] 5.5 shellcheck clean — 58af5e0
- [x] 5.6 Local gate green (baseline + delta) — 58af5e0

#### Manual

- [x] 5.7 [reviewer] (CI at ship) ops-check log has the ad-deploy token PASS line and ALL PASSED — CI ci-local@0b0bc17
- [x] 5.8 [human] Re-install deploy/ops with install-ops.sh as root after the merge; read one journald reason= line — zrobione 2026-11-11 (reinstalacja z 4c2a90b, reason= w ad-deploy-root)

### Phase 6: Deploy workflow decisions, drift script, docs and seam sweep

#### Automated

- [x] 6.1 Red first: prod-drift and deploy-workflow cases fail — 44cf683
- [x] 6.2 Green: prod-drift.test.ts and deploy-workflow.test.ts pass — 44cf683
- [x] 6.3 Deliberate breaks (decide exits 1, BUILD_IF changed, drift exit on ssh 255) go red and are restored — 44cf683
- [x] 6.4 actionlint and shellcheck clean — 44cf683
- [x] 6.5 Seam sweep: one describeError, 23 Trigger lines, prod-drift.sh documented, no joined typegen line — 44cf683
- [x] 6.6 validate-rule-files.sh PASS — 44cf683
- [x] 6.7 Scope: diff lists only the planned paths — 44cf683
- [x] 6.8 Local gate green (baseline + all deltas) — 44cf683

#### Manual

- [x] 6.9 [reviewer] (CI at ship) gate log Test Files passed, none failed (Test Files 34 passed, Tests 652 passed) — CI ci-local@0b0bc17
- [ ] 6.10 [reviewer] Own ship: Deploy run shows the decide notice and still deploys
- [x] 6.11 [human] First live run of scripts/prod-drift.sh; decide whether it joins profile § 5 — decyzja właściciela 2026-11-11: prod-drift.sh wchodzi do preflightu runu (`PROD_DRIFT_CMD`, PR #36)
- [x] 6.12 [human] C3 stale-pending age threshold in ci-status.sh (skill owner) — decyzja właściciela 2026-11-11: próg 45 min (`CI_STALE_PENDING_MIN`), wdrożony w lokalnym skillu
- [x] 6.13 [human] T-3 egress proof through the Pi at S-07's first server run — decyzja właściciela 2026-11-12: zamknięte z dowodem: transcripts na serwerze 2026-11-12 `proxy=set`, 2/2 `ok` mechanism=primary (wyjście przez Pi)
- [x] 6.14 [human] Confirm or reverse: a usage/rate limit stops the summarise batch (PRD per-item rule) — decyzja właściciela 2026-11-11: zatrzymanie partii na limicie użycia zgodne z PRD — awaria środowiska, nie pozycji; digest i tak wychodzi
