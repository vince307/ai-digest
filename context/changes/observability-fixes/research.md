---
date: 2026-11-11T00:41:32+01:00
researcher: Claude (autonomous run 2026-11-10-s03-s04, research step)
git_commit: 5aea41ad494992d7e3213e1eb7e065e0a9573e8f
branch: feat/observability-fixes
repository: ai-digest
topic: "observability-fixes: fix shape, red test and risk for every in-scope finding; deferrals checked"
tags: [research, observability, transcripts, summarise, ci-local, deploy, ad-deploy-root, deploy-workflow]
status: complete
last_updated: 2026-11-11
last_updated_by: Claude (autonomous run 2026-11-10-s03-s04, research step)
---

# Research: observability-fixes

**Date**: 2026-11-11T00:41:32+01:00 · **Git Commit**: `5aea41a` (= `main` `8eea528` + the change-identity commit) · **Branch**: `feat/observability-fixes` · **Repository**: ai-digest

## Research Question

For each in-scope finding of `change.md` § Scope (six proposed phases): the current behaviour (evidence), the smallest
fix that follows existing patterns, the test that goes red today, and the fix's risk. Source the runtime facts the
audits only read statically (yt-dlp rate-limit wording, the undici proxy `cause` chain, SDK result fields for an
expired token / limit / 529, `github.sha` on `on: status`). Say what must stay backward-compatible in `deploy/ops/` and
`.github/workflows/deploy.yml`. Check the scope against "one fresh agent per phase", and confirm or challenge the
deferrals.

Method: four read-only research workers (engine errors; transcripts; summarise SDK; deploy account + workflow) plus a
local read of the CI scripts (phase 4). Decisive anchors were re-read in the main context (`chain.ts` `RANK`,
`db/transcripts.ts` `waitingVideos`, `summarise/agent.ts` `attempt`, `deploy-workflow.test.ts` job-set assertion,
`fallback.ts` `BLOCKED`/`UNAVAILABLE`, `config/sources.ts` schema, `deploy.yml` `concurrency.group`). No
`lessons.md` exists in `context/foundation/`. Anchors below are file + symbol; no line numbers.

## Summary

- All six phases have a small, pattern-following fix and a concrete test that is red today. **No migration** is
  needed: `RANK` is in-memory, the summary counts are computed, and no column changes.
- **Runtime facts proven here:**
  - the undici proxy chain on Node 22.22.3 (the image's version), with a local CONNECT proxy;
  - the yt-dlp 2026.10.26 rate-limit wording (from source at the pinned tag);
  - the SDK result types (`sdk.d.ts` of `@anthropic-ai/claude-agent-sdk` 0.3.322) and the CLI's error builders (strings in the bundled binary);
  - GitHub's answer for an unknown commit: **HTTP 422 `No commit found for SHA`**, not 404 (live `gh api` read);
  - `github.sha` on `status` = head of the default branch (GitHub docs);
  - `set -e; false && true` continues (local bash).
- **Unproven runtime facts:**
  - the exact message sequence the Claude CLI emits for an expired `CLAUDE_CODE_OAUTH_TOKEN`, a subscription usage limit and a 529 after retries;
  - whether YouTube's `reason` under a rate limit is literally "Video unavailable" for the primary (InnerTube) too;
  - tinyproxy's own wording;
  - the conclusion of a Deploy run whose jobs are all skipped.

  The plan's tests pin the shapes with fakes. Live proof is not possible in the run.
- **Backward compatibility:** keep every `ad-deploy-root` change additive (stderr detail, `reason=` in the audit line,
  warnings) **with exit 1 unchanged**. That way an old server and a new workflow, or the reverse, both behave.
  `deploy.yml` changes must leave the name, the input `sha`, the `status` trigger, the job ids `build`/`deploy`, both
  `if:` strings, `concurrency.group` and the `Verify` keys untouched. Rollback dispatches this file from `main`.
- **Scope:** six phases fit one fresh agent each. One cut: P-5's zero-channel half is unreachable (the
  `sourcesSchema` requires `youtube` `min(1)`). It moves to deferred, and only the `truncated` count stays.

## Detailed Findings

### Phase 1 — engine error descriptions (driver: tdd)

**Shared helper.**
- **Where:** `describeError(err, redact?)` in `src/core/fatal.ts`, next to `fatalLine`, which already imports `scrubUserinfo` from `src/core/transcripts/types.ts`.
- **What it does:**
  - prints `name: message`;
  - walks `cause` up to 3 levels, taking `code` only when it is a string, plus `syscall` and the deepest message;
  - then applies `redact` (when given) and `scrubUserinfo`.
- **What it never does:** `util.inspect(cause)`, print the stack, or print the request URL.
- **Callers:** callers that store a `detail` keep wrapping it in `sanitizeDetail`.

**Observed `fetch failed` shapes** (Node 22.22.3, `node -e` on local ports):

| Failure | `cause` shape |
|---|---|
| refused | `cause.code=ECONNREFUSED`, `syscall=connect`; the message names the IP:port, with no userinfo |
| DNS | `ENOTFOUND`/`getaddrinfo` + `hostname` |
| reset | `ECONNRESET` |
| `AbortSignal.timeout` | `DOMException TimeoutError` with **no** cause |
| proxy CONNECT refused (`NODE_USE_ENV_PROXY=1`) | `cause` = `DOMException` with a **numeric** `code: 0` and message "Request was cancelled.", then `cause.cause` = `RequestAbortedError` `UND_ERR_ABORTED` "Proxy response (407) !== 200 when HTTP Tunneling" (the same for 403 and 502) |

| Finding | Now (evidence) | Smallest fix | Red test today | Risk |
|---|---|---|---|---|
| AS-1+AS-3+P-2 (high) | `blogs/feed-check.ts` `checkFeed` catch → `feed request failed (${err.name})`; `youtube/client.ts` `createYouTubeClient` → `get` keeps `err.message` (through `redact`, via `fail`) — `cause` lost in both | `checkFeed`: `describeError` limited to name + `cause.code`/`syscall` (see risk); `get`: `describeError(err, redact)`; `YouTubeError` stays cause-less | `feed-check.test.ts`: a `TypeError("fetch failed",{cause:{code:"ENOTFOUND",syscall:"getaddrinfo"}})` → expect `/ENOTFOUND/`; `client.test.ts` (`fakeFetch` harness): the same → `YouTubeError` message contains `ENOTFOUND`; plus a Risk #7 case whose `cause.message` holds the key URL, checked with `expectNoKey` | `feed-check.test.ts` "throws a message without the body on transport failure" asserts no `secret-body` from the top-level message, so `checkFeed` must not print messages (codes only). `client.test.ts` `expectNoKey` asserts `"cause" in e` is false: keep the error cause-less |
| AS-2+P-3+PL-2 (high) | `fatal.ts` `fatalLine` = `scrubUserinfo(message)`; `cli.ts` prints it on a rejected `main()` and exits 2 | `fatalLine(err) = describeError(err)` (Error path); the non-Error path is unchanged | `fatal.test.ts`: `Object.assign(new Error("database is locked"),{code:"SQLITE_BUSY"})` → expect `SQLITE_BUSY` | `fatal.test.ts` "stringifies a non-Error" uses `toBe` — keep that path byte-identical |
| P-5 (medium) | `run-fetch.ts` `runFetch`: `total === 0` → exit 0; `truncated` only warned in `collect.ts` | **Only the truncated half:** count truncated channels on the summary line, exit unchanged (exit 1 would collide with "channel failed") | `run-fetch.test.ts` (`deps()` + `fetchFake`): a full page of 50 new videos with `nextPageToken` → summary mentions `truncated=1` | run-fetch.test.ts asserts the summary with exact `toBe` (3 tests) — update them. Zero-channel half: **unreachable** (`config/sources.ts` `sourcesSchema` `youtube … .min(1)`, `loadSources` not injected) → deferred |
| TR-5 (medium) | `run-transcripts.ts` `runTranscripts` loop: `attempt` → `store.recordAttempt` uncaught; `finally` closes the DB, no summary, cli exit 2 after rows were written | try/catch per video: print `video=<id> status=error detail="<sanitizeDetail(describeError(e))>"`, count it in `error`, set `bad`, continue; summary always printed, exit 1 | `run-transcripts.test.ts` (`deps()` with a real `openDatabase` on a tmp dir): injected `now` throws `{code:"SQLITE_BUSY"}` on its 3rd call, two videos → expect exit 1 and the summary with `error=1`; today the promise rejects | low; continuing after a DB error may fail again per video — acceptable, each line says so |
| P-4 (low) | `cli.ts` registers no `process.on`; Node's default prints an unscrubbed stack, exit 1 (= "channel failed" / "pair not ok") | `installFatalHandlers(proc)` in `fatal.ts`: `uncaughtException`/`unhandledRejection` → `fatalLine` + exit 2 (2 = fatal/nothing ran for every command; `ssh ad-ops` exit 3 untouched) | a fake emitter in `fatal.test.ts` (no other harness; the tsx spawn in `run-fetch.test.ts` is heavier) | none on existing tests; no real engine path reaches it today |
| T-11 (low) | `run-probe-transcripts.ts` `guarded` → `detail: err.message`; `transcripts/chain.ts` `guarded` → `sanitizeDetail(message)` | `describeError(err)` in both | `run-probe-transcripts.test.ts` (`harness({fallback})`) throw with `cause.code:"EPIPE"` → row contains `EPIPE`; same in `run-transcripts.test.ts` with `primary` throwing → stored `detail` | the "kaboom" `toContain` tests stay green |

Test-plan Risk #7 (no key in output) is the guard rail for this phase: the helper takes `redact` and the
`client.test.ts` key tests must stay green.

### Phase 2 — transcript classification (driver: tdd)

**Runtime facts:**
- **yt-dlp 2026.10.26** (`Dockerfile` `YTDLP_VERSION`; source read at that tag):
  - `extractor/youtube/_video.py` builds the message as `reason` (`errorScreen.playerErrorMessageRenderer.reason`, or else `playabilityStatus.reason`) plus `. <subreason>`.
  - A message containing "This content isn't available, try again later" is rewritten to `<reason>. This content isn't available, try again later. The current session has been rate-limited by YouTube for up to an hour. …`.
  - Our argv passes `--ignore-no-formats-error`, so `common.py` `raise_no_formats(expected=True)` turns it into a **`WARNING:`** line with exit 0. That matches the fixture `src/core/youtube/recordings/ytdlp-unavailable.log.txt`.
  - Consequences: `lastErrorLine` finds nothing, no `BLOCKED` term matches, and `UNAVAILABLE` (`Video unavailable`) wins.
- **Unproven:** whether YouTube's `reason` under a rate limit is literally "Video unavailable". If it is, `primary.ts` `UNAVAILABLE_REASON` returns `unavailable` too, so "terminal only when both agree" would not save the video. The `RANK` change below does not depend on that.

| Finding | Now (evidence) | Smallest fix | Red test today | Risk |
|---|---|---|---|---|
| TR-1 (critical) | `chain.ts` `RANK` unavailable/age_restricted 4 > blocked 3, merge picks the higher; `fallback.ts` `classifyFailure` `UNAVAILABLE` → `unavailable` "video unavailable"; `db/transcripts.ts` `waitingVideos` re-queues only no row / `blocked` / `error` / young `no_captions`; `run-transcripts.ts` `failing` counts blocked+error → exit 0 | (a) `fallback.ts`: a rate-limit pattern (`/try again later\|rate-limited by YouTube/i`) tested **before** `UNAVAILABLE`, classed `blocked`; (b) `chain.ts` `RANK`: `blocked` above `unavailable`/`age_restricted` (a block on either mechanism keeps the video waiting); update the `RANK` doc comment. No migration (`0002_transcripts.sql` CHECK lists the 6 statuses; `RANK` is not persisted) | `fallback.test.ts` `describe("fetchFallback")` with `harness({code:0, stderr: STDERR_RATE_LIMITED})` (new sample in `doc-shaped-samples.ts`, shaped like `STDERR_SIGN_IN`, from the yt-dlp wording above) → `blocked` + detail with "try again later"; `run-transcripts.test.ts` `describe("chain")` `it.each` "merges %s + %s": `["blocked","unavailable","blocked"]`, then the video waits again on the next run | the existing `it.each` row `["unavailable","blocked","unavailable"]` must flip; a truly removed video blocked on the other mechanism is retried and feeds `BLOCKED_STREAK_LIMIT` (exit 1 — loud, not silent). Rows already misclassified stay terminal; transcripts ran only by hand (no schedule), so no data fix is proposed |
| T-4 (high) | `primary.ts` `errorDetail` reads one `cause` level; that level's `code` is the number 0, so 403/407/502 all print `fetch failed: Request was cancelled.` | walk the chain to the deepest message / string `code`; prefix `proxy:` when it matches `/^Proxy response\|Unable to connect to proxy/`; keep the substring `fetch failed: Request was cancelled.` | `primary.test.ts` `describe("probePrimary transport causes…")`: a `boom` fetch throwing the real 3-level chain → detail contains `407` | exact strings in `primary.test.ts` ("a cause without a code -> its message", and the one in the error case further down) and `proxy.test.ts` (`detail="${CAUSE}"`, real 403 proxy) need updating; `scripts/image-smoke.sh` greps the substring; `deploy/README.md` quotes it. Can reuse phase 1's chain walk |
| T-5 (high) | `fallback.ts` `classifyFailure` → `blockedDetail` = `lastErrorLine ?? "blocked by YouTube"`; `BLOCKED` tested on the whole stderr | helper `firstMatchingLine(stderr, re)` as the detail base | `fallback.test.ts`: stderr whose only match is a `WARNING:` line → detail contains that line | the timeout-suffix test stays green; nothing asserts "blocked by YouTube" |
| T-7 (medium) | `primary.ts` `classify` `obs.timedOut` → fixed text; `observingFetch` stores a boolean only | `obs.timedOutPath = url.pathname`; detail `timeout after <ms> ms on <path>` | next to `primary.test.ts` "a fetch that never resolves": route `player` to never resolve → `/youtubei/v1/player` | low (`toMatch(/timeout/i)`) |
| P2+T-9+TR-3 (medium) | `primary.ts` `innertubeFailure` puts `innertube …; path=watch` in the detail; `runChain` returns it on primary ok; `run-transcripts.ts` summary counts plain `ok` | count `ok` rows whose detail starts `innertube ` (or a `degraded` flag on `MechanismResult`); append ` degraded=N` to the `transcripts:` line | `run-transcripts.test.ts` "batch": primary `okText` + `detail:"innertube LOGIN_REQUIRED; path=watch"` → summary contains `degraded=1` | the exact summary assertion in `run-transcripts.test.ts` must be updated; no code/script/ops consumer parses `transcripts: ok=` (searched `src`, `scripts`, `deploy`; only archived docs and audits mention it) |
| T-8+TR-2 (medium) | `types.ts` `sanitizeDetail` caps at 200; `chain.ts` `runChain` caps `primary: …; fallback: …` as a whole | `sanitizeDetail(text, max = 200)`; cap each half (~150) and not the joined string (the `detail` column has no length limit) | `run-transcripts.test.ts` "chain": primary detail `"x".repeat(190)`, fallback `"fd"` → stored detail contains `fallback: blocked fd` | short-detail `it.each` assertions still hold |

### Phase 3 — summarise SDK boundary (driver: tdd)

**SDK facts** (`node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts`, version 0.3.322):

- `SDKResultMessage = SDKResultSuccess | SDKResultError`.
- `SDKResultSuccess`:
  - fields `subtype:'success'`, `is_error: boolean`, `api_error_status?: number | null`, `result: string`, `structured_output?`, `terminal_reason?`;
  - **no `errors`**;
  - its doc comment says that with `is_error` true, `result` holds the error text.
- `SDKResultError`: `subtype` ∈ {`error_during_execution`, `error_max_turns`, `error_max_budget_usd`, `error_max_structured_output_retries`}, plus `is_error`, `errors: string[]` and `terminal_reason?`.
- `TerminalReason` includes `api_error`, `model_error`, `blocking_limit` and others.
- `Options.stderr?: (data: string) => void`.
- `SDKAssistantMessage.error?: SDKAssistantMessageError` ∈ {`authentication_failed`, `oauth_org_not_allowed`, `account_on_hold`, `verification_required`, `billing_error`, `rate_limit`, `overloaded`, `invalid_request`, `model_not_found`, `server_error`, `unknown`, `max_output_tokens`, `cloud_credential_error`}.
- There are also `SDKAPIRetryMessage` (`system`/`api_retry`) and `SDKAuthStatusMessage`.
- The bundled CLI binary's builders show:
  - an API-error turn ends as `success` with `is_error`, `api_error_status` and the error in `result`;
  - invalid credentials map to assistant `error:"authentication_failed"`;
  - 429 and usage-limit matches map to `rate_limit`;
  - 529 maps to overloaded;
  - setup failures are `error_during_execution` with `errors:[…]`.
- **Unproven:** the exact sequence for an expired OAuth token, whether a subscription limit carries a status, whether a 529 after retries ends as `is_error` success or `error_during_execution`, and the stderr text on exit 1.
- **Classification therefore keys on the assistant `error` field first, `api_error_status` second.**

| Finding | Now (evidence) | Smallest fix | Red test today | Risk |
|---|---|---|---|---|
| SU-1 (high) | `summarise/agent.ts` `createAgentSummariser` → `attempt`: `auth` only from the `system/init` `apiKeySource` denylist (`API_KEY_SOURCES`); a `success` with `is_error` goes to `safeParse(structured_output)` → `invalid structured output`, `auth=false`, retried (`MAX_ATTEMPTS` 2); assistant `error` ignored | remember the last assistant `m.error`; on `is_error` success → `auth` when that error ∈ {authentication_failed, oauth_org_not_allowed, billing_error, account_on_hold} or `api_error_status` ∈ {401, 403}; else `retry` with `api error status=<s> <terminal_reason>: <sanitized result>`. `rate_limit`/`overloaded`: stop the batch too (reuse the `auth` stop path with its own reason, or a new kind) — plan's decision | `agent.test.ts` (seam `createAgentSummariser({query: fake, prompt})`, `fakeQuery`, helpers `init()`/`result()`): `init("none")`, assistant `{error:"authentication_failed"}`, `result({is_error:true, api_error_status:401, structured_output:undefined, result:"Invalid authentication credentials"})` → expect `auth:true, attempts:1`; today `auth:false, attempts:2` | `agent.test.ts` `toMatchObject({auth:false, attempts:2})` cases must keep their inputs non-`is_error`. `run-summarise.ts` already stops the batch on `outcome.auth` ("stopped: authentication failure", exit 2 if `ok===0`, else 1) — the reason text now names the real cause |
| SU-2 (high) | `attempt`: non-success → `result ${m.subtype}`, `errors[]`/`terminal_reason` dropped; `options` has no `stderr` → `query failed: … process exited with code 1` | error subtype → `result <subtype> terminal=<tr> errors=<sanitized join>`; `options.stderr` keeps a bounded tail (~500 chars) appended (sanitized) to the `query failed` reason. Reuse the existing scrub/cap (`scrubUserinfo` + whitespace collapse + cap in `attempt`'s catch, `cdd0114`) or `sanitizeDetail` | `agent.test.ts`: `result({subtype:"error_during_execution", errors:["boom detail"], terminal_reason:"api_error"})` → reason contains `boom detail` | the pinned-options test in `agent.test.ts` asserts the exact `options` — add `stderr` there (a function: assert by type). The stderr tail may hold paths; scrub it |
| SU-3 visibility half (high) | `run-summarise.ts` `FAILURE_STREAK_LIMIT` 3 stops the batch; `db/summaries.ts` `waitingForSummary` `ORDER BY i.published_at, i.id` → the same oldest failures starve newer ones; summary prints `summarise: ok=N failed=N` only | add `not_tried=<waiting.length − ok − failed>` to the `stopped:` line (and the summary) | `run-summarise.test.ts` streak test: expect a line with `not_tried=1` | exact `toContain` on `"summarise: ok=1 failed=0\|1"` and `"stopped: 3 summaries failed in a row"` and the empty-case `toEqual` — update. `scripts/image-smoke.sh` matches "No videos waiting for a summary": keep that string |
| SU-5 (medium) | `waitingForSummary` `JOIN transcripts t … t.status = 'ok'` → accepted videos without an ok transcript are invisible | a store count (accepted, no summary, transcript missing or not ok) printed as `no_transcript=N` on the `summarise:` line | `run-summarise.test.ts` with one accepted video without a transcript → `no_transcript=1` | same exact-string tests as SU-3; read-only query, no migration |

### Phase 4 — local CI signal (driver: tdd; tests in `scripts/ci-local.test.ts`)

Harness: `scripts/ci-local.test.ts` copies the script into a fixture repo. It fakes `DOCKER` and `GH` with whole-command stubs (`DOCKER_STUB`, `GH_STUB`, controlled by files in `STUB_DIR`), and points `CI_LOCAL_LOCK` and `CI_LOCAL_DIR` at temp paths. The Docker stub never executes `gate.sh`.

| Finding | Now (evidence) | Smallest fix | Red test today | Risk |
|---|---|---|---|---|
| F6+P-1 (high) | `scripts/ci-local/gate.sh` `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` under `set -euo pipefail`: a failed non-last `&&` member does not trigger `-e` (observed: `bash -c 'set -euo pipefail; false && true; echo continued'` prints `continued`, rc 0) → tsc skipped, gate can end green on `pnpm build` | two lines (`pnpm exec next typegen`, then `pnpm exec tsc …`), and the same split in `.github/workflows/ci.yml` job `gate` (the header of `gate.sh` says "change both together"; in Actions the line is the whole step so it is not broken there, only for parity) | new test in `ci-local.test.ts`: run a copy of `gate.sh` with `cd /work` pointed at a temp dir and a fake `pnpm`/`corepack`/`node_modules/.bin/vitest` on PATH where `next typegen` exits 1 → expect non-zero and no `tsc` call (today: exit 0, no tsc). A static guard ("no `&&` in gate.sh") is the cheaper alternative | test "copies the job body in…" compares `job-copy.sh` with `gate.sh` byte-for-byte (reads the file, so stays green). actionlint covers the `ci.yml` edit |
| C1 (high) | `scripts/ci-local.sh` `recover_dead`: with `status != 1` it only echoes; then the record is overwritten (`mv "$LOCK.$$.tmp" "$LOCK/pid"`) → the dead status run's sha is forgotten, its pending lives forever | a `--no-status` taker of a dead **status-mode** record writes that record to a sibling file `$LOCK.orphan` (not inside the lock dir: `cleanup`'s `rmdir "$LOCK"` and the takeover `rmdir` need it empty); the next status-mode run's `recover_dead` also reads `$LOCK.orphan` and removes it after the check | `describe("dead-run recovery")`: run `--no-status` on the dead lock, then a status run on `sha` → expect `posts()[0]` = `<deadSha>\|error\|ci-local\|error: interrupted (run …)`; today no post on `deadSha` | the test "with --no-status names the dead sha and never calls gh" stays green; validate the orphan record with the same regexes as the lock record (hostile-start test pattern) |
| C4 (low) | `recover_dead`: `post_status_to … 2>/dev/null \|\| echo warning` — one try, gh's message dropped | generalise `post_final` to `post_final_to <sha> <state> <desc>` (one retry after `CI_LOCAL_RETRY_SLEEP`, keeps `post_err`); `recover_dead` uses it and puts `post_err` into the warning | "only warns when the recovery post is refused…": with `refuse-error` = 1 the retry lands → expect the dead-sha post (today none); with 2 → warning contains `HTTP 502` | the existing test asserts no dead-sha post with one refusal — it flips (set the stub to 2 refusals) |
| F4+P-9 (medium) | status-mode sha check `gh_ api "repos/{owner}/{repo}/commits/$sha" --jq .sha 2>/dev/null \|\| true` → any gh failure = "GitHub does not know $sha: push it first", exit 2 | capture stderr and rc; "unknown" only when stderr matches `No commit found for SHA` / `HTTP 422` (live probe: `gh api …/commits/<unknown sha>` → stderr `gh: No commit found for SHA: … (HTTP 422)`, rc 1; 404 would mean repo/auth) → exit 2; any other failure → `die "cannot ask GitHub about $sha: <gh message>"` (exit 3, infrastructure) | `describe("status hardening")`: a `GH_STUB` variant failing with `x509: certificate signed by unknown authority` → expect exit 3 and the gh message (today exit 2 "push it first") | `GH_STUB` `unknown-commits` path exits 1 **without** stderr — it must print the 422 message, or the existing "exits 2 … push it first" test turns red |
| F5 (medium) | `die` before `post_status pending` (Docker down, lock held, `mktemp`) leaves no status on the sha | after the sha is confirmed on GitHub, a `die` in status mode before pending posts `error: <reason>` (one try, `post_final`), **except** when the lock holder is alive and its record names the same sha (would overwrite that run's pending) | "exits 3 when Docker does not answer" in status mode → expect `error\|ci-local\|error: local Docker does not answer…`; today no status | `die` runs inside `post_status` failures too — guard against recursion (a flag) |
| C2 (medium) | lock takeover trusts `kill -0 "$holder"` only; after a reboot a foreign pid keeps the lock "held" | treat the holder as alive only if `ps -p "$holder" -o command=` contains `ci-local.sh` (portable on macOS and Linux procps) | "exits 3 when a live process holds the lock" writes `process.pid` (vitest, not ci-local) → after the fix it is taken over; new test: a spawned `bash -c 'exec -a ci-local.sh sleep 30'`-style holder stays respected | the existing live-holder test must spawn a process whose command contains `ci-local.sh` |

C3 stays `[human]` (skill-owned `ci-status.sh`), confirmed: no file of this repo holds it.

### Phase 5 — deploy account diagnostics (driver: tdd; `deploy/ops/ad-deploy.test.ts` + container test)

Harness:
- `deploy/ops/ad-deploy.test.ts` spawns the shim, or `ad-deploy-root` with `AD_DEPLOY_DRY_RUN=1`.
- `AD_DEPLOY_TEST_PATH` puts stubs for `docker`, `sudo`, `logger` and `flock` first on PATH. Audit lines go to stderr as `AUDIT:`.
- The docker stub already has `STUB_LOGIN_EXIT`, `STUB_PULL_EXIT`, `STUB_SMOKE1_EXIT` and `STUB_SMOKE2_EXIT`. It needs `STUB_*_ERR` stderr text and `STUB_RM_EXIT`.
- The container proof is `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` (CI job `ops-check`). It runs with no Docker inside and greps `registry login failed` for a well-formed token, checks that the token is never printed, that `env_reset` blocks `AD_DEPLOY_DRY_RUN`, and that the shim rejects bad commands with exit 2.

| Finding | Now (evidence) | Smallest fix | Red test today | Risk |
|---|---|---|---|---|
| D-4 (high) | `ad-deploy-root` `cmd_deploy`: `docker login … >/dev/null 2>&1 \|\| die "registry login failed"`; pull `\|\| die "pull of … failed"` with stderr discarded | `out="$(… 2>&1)" \|\| die "registry login failed: <first line, ≤200 chars, token stripped>"`; same for pull. Keep the prefixes | `ad-deploy.test.ts`: `STUB_LOGIN_EXIT=1` + `STUB_LOGIN_ERR="unauthorized: …"` → stderr contains it and not the token; same for pull (no root-script test for login/pull failure exists today) | `install-ops.test.sh` greps the `registry login failed` prefix — keep it; in the container the detail becomes "docker: command not found"-like, harmless |
| D-5 (high) | `smoke`: any failure → "better-sqlite3 does not load" | capture rc + output; 125/126/127 or a `docker:` prefix → `smoke: docker run failed (exit N): …`; node's own exit 1 keeps the better-sqlite3 message | `STUB_SMOKE1_EXIT=125` + a daemon error → not "better-sqlite3" | low |
| D-6, audit half (high) | `die` always exits 1; the EXIT trap logs `result exit=$rc …` only | `die` sets `REASON=<token\|lock\|login\|pull\|missing\|label\|smoke-node\|smoke-docker\|usage>`; the trap logs `result exit=$rc reason=$REASON …`. **Exit stays 1** | lock busy → stderr contains `AUDIT: result exit=1 reason=lock` | many tests pin `.toBe(1)` (`ad-deploy.test.ts` token, label, smoke, lock; `install-ops.test.sh` stdin path) — distinct exit codes are rejected for this reason and for clashing with 2 (reject) and ssh 255 |
| D-9 (medium) | `prune`: `docker image rm … >/dev/null 2>&1 \|\| true`, `image ls … 2>/dev/null` | `warning: prune: rm <tag> failed: <msg>` on stderr + audit `prune_failed tag=`; deploy still succeeds | `STUB_RM_EXIT=1` → warning present, exit 0 | low |

**Backward compatibility (phase 5):**
- The shim `deploy/ops/ad-deploy` `exec sudo -n ad-deploy-root …` passes exit codes through.
- Nothing parses the stdout of `deploy`.
- `Verify` (in `deploy.yml`) and `scripts/prod-verify.sh` parse only `app_tag=` and `image_present=` from `status`. Phase 5 must not touch `cmd_status` output.

Because every change is additive text with exit 1 kept, old server + new workflow and new server + old workflow both work. They reach the server only after the `[human]` reinstall with `install-ops.sh`.

### Phase 6 — deploy workflow decisions and drift (driver: tdd for `prod-drift.sh`, impl for `deploy.yml` with static + extracted-step tests)

**GitHub facts:**
- On `status`, `GITHUB_SHA` is the "Last commit on default branch" (docs, "Events that trigger workflows" § status). So `github.event.sha` is the commit that got the status, and `github.sha` is the head of `main`.
- A job with `needs:` runs after a skipped or failed need only when its `if:` uses a status function such as `always()` (workflow-syntax docs).
- **Unproven:** when `github.sha` is captured (event or queue time), and the conclusion of a run where every job is skipped. `scripts/prod-deploy.sh` wait mode assumes `success`.

| Finding | Now (evidence) | Smallest fix | Red test today | Risk |
|---|---|---|---|---|
| D-1 (critical) | no step or script compares the head of `main` with production `APP_TAG` (searched `scripts/`, `deploy/`, `.github/`) | new `scripts/prod-drift.sh` on `scripts/prod-common.sh`: production via `ops_or_exit status` + `app_tag_of` (as `prod-current-sha.sh`), main via `gh api repos/{owner}/{repo}/commits/main --jq .sha` behind a `PROD_DRIFT_GH` stub hook (pattern `PROD_DEPLOY_GH`); exit 0 in sync, 1 drift (both shas + the head's `ci-local` state), 2 usage, 4 GitHub or `ad-ops` unreachable. Runs outside Actions (a runner reaches the server only as `ad-deploy`) | new `scripts/prod-drift.test.ts` copying the `AD_OPS_SSH` stub harness of `prod-verify.test.ts`: equal → 0, drift → 1, ssh 255 → 4, gh failure → 4 (red: the script does not exist) | live use is `[human]` row 2 (first live run, decision on profile § 5); `validate-rule-files.sh` path roots include `scripts` — name it in `AGENTS.md` only after it exists |
| D-2, D-3 (high) | `jobs.build.if` / `jobs.deploy.if` require `vars.DEPLOY_ENABLED == 'true'` and `github.event.sha == github.sha`; a disabled deploy or an older-sha success is just "skipped" | an additive job `decide`: `needs: [build, deploy]`, `if: ${{ always() && (github.event_name == 'workflow_dispatch' \|\| (github.event.context == 'ci-local' && github.event.state == 'success')) }}` (fully parenthesised; restricted to `success` so pending/failure noise adds no runner time); values via `env:` only (`DEPLOY_ENABLED`, event name, `EVENT_SHA`, `HEAD_SHA: github.sha`, `needs.*.result`, `needs.build.outputs.skip`); prints one `::notice::`/`::warning::` with the reason and appends to `$GITHUB_STEP_SUMMARY`; **always exits 0** | `deploy-workflow.test.ts`: extract the `decide` step's `run:` from the parsed YAML, run it with `bash -e` and temp `GITHUB_STEP_SUMMARY`: `DEPLOY_ENABLED=` → summary says deploy disabled; `EVENT_SHA != HEAD_SHA` → "not the head of main" | `deploy-workflow.test.ts` asserts the job set equals `["build","deploy"]` and pins `BUILD_IF`, `DEPLOY_IF`, `GROUP` — the first assertion must become `["build","decide","deploy"]`, the pins stay. A failing `decide` would fail the run that `prod-deploy.sh wait` reads (it checks the job named `deploy`, and the run) — hence exit 0. README § 10 (skipped runs cost no minutes) needs a line about the extra short job on ci-local successes |
| D-11 (medium) + D-12 (low) | step `Resolve commit SHA`: `\|\| rel=""`, `\|\| state=""` turn API errors into "not a commit of main"; `tip="$(gh api …/commits/main …)"` has no `::error::` | `\|\| { echo "::error::GitHub API <call> failed"; exit 1; }` for compare, status and tip | extracted-step test with a fake `gh` on PATH exiting 1 → expect `::error::` (today "is not a commit of main (compare status: unknown)") | a GitHub outage now fails the run instead of skipping — correct for a dispatch (rollback must not silently skip), visible for status runs |
| D-6, Actions half | step `Deploy` is a bare `printf … \| ssh … deploy "$SHA"` | `… \|\| rc=$?` on the same line, then `::error::ad-deploy deploy exited $rc` (255 ssh, 2 rejected, 1 failed — reason in the server's stderr above) and `exit $rc` | extracted-step test with an `ssh` stub exiting 1 → `::error::` | `deploy-workflow.test.ts` regex pins the single token-piping line — keep the pipe on one line; it forbids `${{` inside `run:` (use `env:`) |

**Must not change in `deploy.yml`:**
- the workflow name `Deploy`, the input `sha`, and the `status` trigger;
- job id `deploy` (`prod-deploy.sh` waits for it), and a `success` conclusion when the deploy works;
- both `if:` strings and `concurrency.group`;
- the `Verify` keys `app_tag=`/`image_present=`.

Rollback (`scripts/prod-deploy.sh rollback`) runs `gh workflow run Deploy --ref main -f sha=<sha>`, so a broken `deploy.yml` on `main` breaks rollback. The workflow must not require new server output or exit codes. This slice's own ship exercises the status path live; the dispatch path stays unproven live (the profile records that `PROD_ROLLBACK_CMD` has never run).

### Deferrals — checked

- **Confirmed: T-1 + P-7 + P-8 + PL-1, T-2, D-7 → `Trigger: S-07`.** `deploy/ops/ad-ops-root` allows `help`, `status` and `probe-transcripts` only, and no systemd unit exists in the repo, so nothing runs the engine on the server to proxy, log or alert.
- **Confirmed: T-3 egress proof → `[human]` + S-07.**
- **Confirmed: SU-3 persistence + SU-4 → `Trigger: S-08`.** No failure column or table exists (`db/summaries.ts` `save` writes on success only), and phase 3 adds the visibility count.
- **Confirmed: TR-4 and TR-6 → S-08/S-05.** The `RANK` fix for TR-1 makes more videos retry, which raises the value of TR-4's attempt limit; the TR-4 trigger should mention it.
- **New deferral: P-5 zero-channel half.** Unreachable through `sourcesSchema` `min(1)`. `Trigger: sources.yaml gains blog-only configs (S-09) or loadSources becomes injectable`.
- **Challenged, still deferred: D-10** (rollback replaced in concurrency group `deploy`). Phase 6 adds a job but does not touch the group. It stays deferred with its trigger.
- **Challenged, still deferred: T-6.** The phase 2 `RANK` change does not touch the 403 → `blocked` mapping.
- No deferred id needs a migration in this slice.

## Code References

- `src/core/fatal.ts` `fatalLine` — home of the proposed `describeError` / `installFatalHandlers`
- `src/core/cli.ts` — `main()` rejection → `fatalLine`, exit 2; no `process.on`
- `src/core/blogs/feed-check.ts` `checkFeed`; `src/core/youtube/client.ts` `createYouTubeClient` → `get`, `redact`, `fail`
- `src/core/run-fetch.ts` `runFetch`; `src/core/collect.ts` truncated warning; `src/core/config/sources.ts` `sourcesSchema`
- `src/core/run-transcripts.ts` `runTranscripts`, `attempt`, `failing`; `src/core/db/transcripts.ts` `waitingVideos`, `NO_CAPTIONS_WINDOW_MS`
- `src/core/transcripts/chain.ts` `RANK`, `runChain`, `guarded`; `fallback.ts` `BLOCKED`, `UNAVAILABLE`, `classifyFailure`, `blockedDetail`; `primary.ts` `errorDetail`, `classify`, `observingFetch`, `innertubeFailure`, `UNAVAILABLE_REASON`; `types.ts` `sanitizeDetail`, `scrubUserinfo`
- `src/core/run-probe-transcripts.ts` `guarded`
- `src/core/summarise/agent.ts` `createAgentSummariser` → `attempt`, `API_KEY_SOURCES`, `MAX_ATTEMPTS`; `src/core/run-summarise.ts` `FAILURE_STREAK_LIMIT`; `src/core/db/summaries.ts` `waitingForSummary`
- `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` `SDKResultSuccess`, `SDKResultError`, `TerminalReason`, `SDKAssistantMessageError`, `Options.stderr`
- `scripts/ci-local/gate.sh`; `.github/workflows/ci.yml` job `gate`; `scripts/ci-local.sh` `die`, `post_final`, `recover_dead`, lock takeover, status-mode sha check; `scripts/ci-local.test.ts` `GH_STUB`, `describe("dead-run recovery")`, `describe("status hardening")`, `describe("lock")`
- `deploy/ops/ad-deploy-root` `cmd_deploy`, `smoke`, `die`, `audit`, `prune`, `cmd_status`; `deploy/ops/ad-deploy`; `deploy/ops/ad-deploy.test.ts`; `deploy/ops/install-ops.test.sh`
- `.github/workflows/deploy.yml` `concurrency.group`, `jobs.build.if`, `jobs.deploy.if`, steps `Resolve commit SHA`, `Deploy`, `Verify`; `scripts/deploy-workflow.test.ts`
- `scripts/prod-common.sh` `ops_or_exit`, `app_tag_of`, `is_sha`; `scripts/prod-current-sha.sh`; `scripts/prod-verify.sh`; `scripts/prod-deploy.sh`; `scripts/prod-verify.test.ts`
- `Dockerfile` `YTDLP_VERSION`; `src/core/youtube/recordings/ytdlp-unavailable.log.txt`; `src/core/youtube/doc-shaped-samples.ts`

## Architecture Insights

- **Detail strings are the engine's only telemetry.** Every fix here is a better string, a count on an existing summary line, or a correct exit code. That fits the CLI + cron model: no tracker exists, and none is introduced.
- **Every boundary has an injection seam,** so each phase can go test-first:
  - fetch (`fakeFetch`);
  - yt-dlp (`runYtDlp` harness);
  - the SDK (`query`);
  - gh/docker (`GH`/`DOCKER` stubs);
  - ssh (`AD_OPS_SSH`);
  - docker/logger (`AD_DEPLOY_TEST_PATH`).
  `deploy.yml` is the exception. It is tested statically, and the proposal adds extract-and-run tests of single steps.
- **Exit codes are contracts.** Engine: 0/1/2. ci-local: 0/1/2/3. prod-*: 0/1/2/4. ad-deploy: 1 = failed, 2 = rejected. Each fix keeps them, and P-4 maps to the existing 2.

## Historical Context (from prior changes)

- `context/archive/2026-11-10-video-transcripts/` — S-03, which defined `RANK`, the chain cap and the summary line. Its follow-ups #1 (attempts), #10 (batch exception) and #12 (cap) correspond to TR-4, TR-5 and TR-2 (per `change.md`).
- `context/archive/2026-11-10-video-verdict-summary/` — S-04. Follow-up #4 (attempt limit → S-08) and follow-up #5 (`channelLabels` → S-05) back the deferrals of SU-3/SU-4 and SU-6.
- `context/archive/2026-11-08-ci-local-pending-recovery/` — introduced the lock record and `recover_dead` (C1/C4 extend them). Its follow-up "Stale-pending age threshold" is C3.
- `context/archive/2026-11-09-gated-server-deploy/` — `deploy.yml`, `ad-deploy-root` and the additive-gate rationale; the `Image`-retirement follow-up is D-8's trigger.
- `context/archive/2026-11-09-transcript-home-proxy/` — `f97dfd7` (P1 fixed, T-3 warning).

## Related Research

- `context/archive/2026-11-10-video-transcripts/research.md` and `context/archive/2026-11-10-video-verdict-summary/research.md`, if present: the S-03/S-04 design research. Not re-read here, because the code is the source.

## Open Questions

1. **SU-1:** stop the batch on `rate_limit`/`overloaded` too (saves quota, but delays the batch until the next run), or retry? This is the plan's decision. The research leans to stopping on `rate_limit` and retrying `overloaded` once.
2. **TR-1:** add a `new_terminal=` count to the `transcripts:` line? It is cheap and shows any remaining misclassification.
3. **F5:** the exact set of pre-pending `die`s that post `error`. The proposal is all of them except "lock held by a live run on the same sha".
4. **Unproven at runtime, to pin with fakes:** the SDK sequence for an expired token, a usage limit and a 529; YouTube's primary `reason` under a rate limit; tinyproxy's wording; the conclusion of an all-skipped Deploy run.
