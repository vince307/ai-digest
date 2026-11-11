---
change_id: observability-fixes
title: Observability fixes from the five audits 2026-11-07 … 2026-11-11
status: archived
created: 2026-11-11
updated: 2026-11-11
archived_at: 2026-11-11T00:58:08Z
---

## Notes

Source: all five observability audits 2026-11-07 … 2026-11-11.

**Non-roadmap fix slice**, ordered by the maintainer: "review all audits so far and make one fix slice". Run
`2026-11-10-s03-s04` (`context/runs/2026-11-10-s03-s04/agent-contract.md`). The roadmap has no row for it: no roadmap
status edit anywhere in this change.

Checked on `feat/observability-fixes` at `8eea528` (= `main`) on 2026-11-11. No `lessons.md` in `context/foundation/`
(nothing to apply). UI: none.

The five reports:

| Short | Path | Commit audited | Findings |
|---|---|---|---|
| A1 | `context/audits/observability/2026-11-07_2250-add-source.md` | `d5532f8` | 10 (0 C, 2 H, 5 M, 3 L) |
| A2 | `context/audits/observability/2026-11-08_2112-ci-local.md` | `676f1db` | 13 (1 C, 2 H, 7 M, 3 L) |
| A3 | `context/audits/observability/2026-11-09_0022-probe-transcripts-ci-local-recovery.md` | `2853e38` | 13 (0 C, 1 H, 6 M, 6 L) |
| A4 | `context/audits/observability/2026-11-09_2326-deploy-transcript-proxy.md` | `67d2ae6` | 38 (1 C, 14 H, 12 M, 11 L) |
| A5 | `context/audits/observability/2026-11-11_0029-video-transcripts-video-verdict-summary.md` — **only on branch `docs/observability-audit-2026-11-10-s03-s04` (PR #29, not merged)**: read it with `git show docs/observability-audit-2026-11-10-s03-s04:<path>` | `8eea528` | 16 (1 C, 4 H, 8 M, 3 L) |

### Review — every finding against the code on this branch now

90 findings. Duplicates (same root cause across reports) are merged into one row and named together: 10 merged
groups absorb 15 ids, so the table has **75 rows**: **8 fixed**, **0 obsolete**, **67 open**. "fixed" means the
report's failure shape no longer happens on this branch; a row fixed only in part says where the remainder lives.
Severity of a merged row = the highest of its ids. Evidence is a file + symbol (read on this branch) or a commit.

| Report | Finding id | Severity | Short claim | Status NOW | Evidence |
|---|---|---|---|---|---|
| A1, A1, A4 | AS-1 + AS-3 + P-2 (merged: transport `cause` dropped) | high | `fetch failed` loses `cause.code`; DNS/refused/TLS/proxy indistinguishable for blog feed and Data API (also in cron `fetch`) | open | `src/core/blogs/feed-check.ts` `checkFeed` catch keeps only `err.name`; `src/core/youtube/client.ts` `createYouTubeClient` → `get` catch keeps only `err.message` |
| A1, A4, A5 | AS-2 + P-3 + PL-2 (merged: top-level message only) | high | unexpected exception prints `message` only (no name, code, cause), exit 2, for every command | open (the userinfo scrub of transcript-home-proxy follow-up #6 is fixed: `fatalLine` calls `scrubUserinfo`) | `src/core/cli.ts` `main().then(…, err => console.error(fatalLine(err)))`; `src/core/fatal.ts` `fatalLine` |
| A1 | AS-4 | medium | duplicate check skips unresolvable handles, still `Added …` exit 0 | open | `src/core/run-add-source.ts` `findAlias` (`continue` after warning) |
| A1 | AS-5 | medium | `sources.yaml` read-modify-write without freshness check; concurrent add loses an entry | open | `src/core/run-add-source.ts` `runAddSource` → `save` writes from `text` read before the network checks |
| A1 | AS-6 | medium | feed 5xx/429/403 is a refusal (exit 1), not "could not check" | open | `src/core/blogs/feed-check.ts` `checkFeed` (`!res.ok` → `refused`) |
| A1 | AS-7 | medium | blog accepted (exit 0) but never collected until S-09, unsaid | open | `src/core/run-add-source.ts` `runAddSource` blog branch; `src/core/run-fetch.ts` `runFetch` reads YouTube only |
| A1, A4 | AS-8 + P-10 (merged) | low | corrupt `channels.json` warning has no cause; next `set` overwrites the cache | open | `src/core/youtube/channel-cache.ts` `createChannelCache` → `load` |
| A1 | AS-9 | low | add-source output exists only in the terminal | open | `src/core/run-add-source.ts` `defaultRunAddSourceDeps` |
| A1 | AS-10 | low | bug in serialisation reported as `Refused:` exit 1 | open | `src/core/run-add-source.ts` `save` (`addSourceEntry` throw → `Refused`, 1) |
| A2 | F1 | critical | reuse treats `context/**/*.mts` as docs-only → false green | **fixed** by `ci-local-reuse-allowlist` (`4dafad3`, PR #14) | `scripts/ci-local.sh` `reuse_from`: allow-list `context/*` + `\.(md\|env)$`; tests `reuses it when only a .md …`, `… .env …` |
| A2 | F2 | high | pending left forever after SIGKILL, no run identity | **fixed in part** by `ci-local-pending-recovery` (`5e7cd97`, `fc44f3d`); remainder = rows C1, C2, C3 | `scripts/ci-local.sh` lock record `<pid> <sha> <start> <mode>`, pending description `(run …, start …)`, `recover_dead` |
| A2 | F3 | high | fallback `error` post swallowed, no "LEFT PENDING" | **fixed** by `fc44f3d` | `scripts/ci-local.sh` `cleanup` → `post_final` retry, `LEFT PENDING` on fd 4 and `left-pending` in `summary` |
| A2, A4 | F4 + P-9 (merged) | medium | any gh error on the sha check → "push it first", exit 2 | open | `scripts/ci-local.sh` status-mode check `gh_ api commits/$sha … 2>/dev/null \|\| true` → `die "GitHub does not know $sha: push it first" 2` |
| A2 | F5 | medium | `die` before `post_status pending` leaves no status (reads as pending) | open | `scripts/ci-local.sh`: `docker_ info … \|\| die`, lock `die`s, `mktemp` before the pending post |
| A2, A4 | F6 + P-1 (merged) | high | `typegen && tsc` under `set -e`: failed typegen skips tsc, gate can be green | open | `scripts/ci-local/gate.sh` line `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` |
| A2 | F7 | medium | job bodies come from the working checkout, not the commit; not recorded | open | `scripts/ci-local.sh` `jobs_dir="$repo_root/scripts/ci-local"`, `run_in` copies `$jobs_dir/<job>.sh` |
| A2 | F8 | medium | Docker death / OOM 137 / 125 classed as job `failure` | open | `scripts/ci-local.sh` `run_job` (only 124 annotated) |
| A2 | F9 | low | `set -e` disabled inside `job_*` (called under `\|\|`) | open | `scripts/ci-local.sh` `run_job` → `"job_…" … \|\| rc=$?` |
| A2 | F10 | medium | one overwritten log dir per sha; `--log` can contradict GitHub | open | `scripts/ci-local.sh` `rm -rf "$logs"`; `reuse_from` writes `summary` only |
| A2 | F11 | low | reuse ignores the sha's own earlier `failure` | open | `scripts/ci-local.sh` `reuse_from` reads only the parent's status |
| A2 | F12 | low | missing binary in image smoke exits without a `FAIL:` line | open | `scripts/image-smoke.sh` `v="$(docker run … yt-dlp … --version)"` without `\|\| fail` |
| A2 | F13 | medium | test gaps for F1–F8 | open in part (F1, F3, Docker-down tests exist) | `scripts/ci-local.test.ts`: no test for typegen-fails, non-404 gh error, `die` before pending, rc 125/137 |
| A3 | P1 | medium | yt-dlp timeout hides 429/"not a bot" stderr | **fixed** by `transcript-home-proxy` (`f97dfd7`) | `src/core/transcripts/fallback.ts` `classifyFailure`: `BLOCKED.test` before `outcome.timedOut`, timeout appended as `timeoutNote` |
| A3, A4, A5 | P2 + T-9 + TR-3 (merged: InnerTube degradation hidden) | medium | `ok` via the watch page hides InnerTube `LOGIN_REQUIRED`/429 | open in part: the row detail now says it (`f97dfd7`); the summary still counts it as plain `ok` | `src/core/transcripts/primary.ts` `fetchPrimary`/`probePrimary` → `innertubeFailure` (`detail: innertube …; path=watch`); `src/core/run-transcripts.ts` summary line `transcripts: ok=…` has no `degraded=` |
| A3 | P3 | medium | probe exit 1 means both verdict and "did not run" | **fixed** by `7ea69e6` | `deploy/ops/ad-ops-root` `cmd_probe_transcripts`: exit 1 only with both `summary mechanism=` lines, else `die_probe` → exit 3 |
| A3 | P4 | medium | Docker down reported as "image not present" | **fixed** by `7ea69e6` | `deploy/ops/ad-ops-root` `image_check` (`No such image` → no, other error → `unknown` + `IMG_ERR`) |
| A3 | P5 | low | 137 = OOM or kill-after, `--rm` erases `OOMKilled` | open | `deploy/ops/ad-ops-root` `cmd_probe_transcripts` (`docker run --rm`, branch `137)`) |
| A3 | P6 | low | yt-dlp killed by signal → `exit null` | **fixed** by `9515408` | `src/core/transcripts/fallback.ts` `YtDlpOutcome.signal`, `defaultRunYtDlp` `close(code, signal)`, `classifyFailure` `signal …` |
| A3 | P7 | low | probe summary has no `suspect=` count | open | `src/core/run-probe-transcripts.ts` `runProbeTranscripts` summary over `CLASSES` only |
| A3 | P8 | low | leftover `ad-ops-probe` container → 125 name clash | **fixed** by `7ea69e6` | `deploy/ops/ad-ops-root` `cmd_probe_transcripts`: `docker rm -f ad-ops-probe` before `docker run` |
| A3 | P9 | low | probe result lines not kept in journald | open | `deploy/ops/ad-ops-root` `audit` (command + `result exit=` only) |
| A3 | C1 | high | a `--no-status` run taking a dead status run's lock overwrites the record → pending forever | open | `scripts/ci-local.sh` `recover_dead` (`status != 1` branch only echoes) then unconditional `mv "$LOCK.$$.tmp" "$LOCK/pid"` |
| A3 | C2 | medium | after a reboot `kill -0` hits a foreign pid → CI blocked with a wrong message | open | `scripts/ci-local.sh` lock takeover `kill -0 "$holder"` only |
| A3 | C3 | medium | lazy recovery; `ci-status.sh` has no age threshold | open — skill-owned (`.claude/skills/10x-autonomous-run/scripts/ci-status.sh`), follow-up `2026-11-08-ci-local-pending-recovery` "Stale-pending age threshold" | not in this repo's code |
| A3 | C4 | low | `interrupted` post on the dead sha: one try, stderr dropped | open | `scripts/ci-local.sh` `recover_dead` `post_status_to … 2>/dev/null \|\| echo warning` |
| A4 | D-1 | critical | nothing compares `main` head with production `APP_TAG`; a forgotten/red/exit-3 `ci-local` leaves prod behind silently | open (mitigated for run merges only: the ship step's `scripts/prod-deploy.sh wait` exits 1 when no deploy happened) | `.github/workflows/deploy.yml` `on: status`, `jobs.build.if`; no `scripts/prod-drift*` exists; `scripts/prod-current-sha.sh` reads `APP_TAG` |
| A4 | D-2 | high | `DEPLOY_ENABLED` off/typo → silent "skipped" like noise | open | `.github/workflows/deploy.yml` `jobs.build.if` / `jobs.deploy.if` `vars.DEPLOY_ENABLED == 'true'`, no always-run step |
| A4 | D-3 | high | status for an older sha dropped in job `if:` without a notice | open | `.github/workflows/deploy.yml` `jobs.build.if` `github.event.sha == github.sha` |
| A4 | D-4 | high | GHCR login/pull stderr discarded; fixed `die` text | open | `deploy/ops/ad-deploy-root` `cmd_deploy` (`login … >/dev/null 2>&1 \|\| die "registry login failed"`, `pull … \|\| die "pull … failed"`) |
| A4 | D-5 | high | any smoke `docker run` failure reported as "better-sqlite3 does not load" | open | `deploy/ops/ad-deploy-root` `smoke` |
| A4 | D-6 | high | journald gets `result exit=1` for every cause; Actions shows no `::error::` | open | `deploy/ops/ad-deploy-root` `audit`, `die` (always exit 1), EXIT trap; `.github/workflows/deploy.yml` step `Deploy` (bare ssh) |
| A4 | D-7 | high | Verify reads `deploy.env` just written; proves the file, not what runs | open | `.github/workflows/deploy.yml` step `Verify`; `scripts/prod-verify.sh`; `deploy/ops/ad-deploy-root` `cmd_status` |
| A4 | D-8 | medium | status path always rebuilds/pushes `:<sha>`; server keeps an older image of that tag | open | `.github/workflows/deploy.yml` step `Check for an existing image` (`if: workflow_dispatch` only); `ad-deploy-root` `cmd_deploy` `image_present` |
| A4 | D-9 | medium | prune failures silent; disk fills | open | `deploy/ops/ad-deploy-root` `prune` (`2>/dev/null`, `\|\| true`) |
| A4 | D-10 | medium | queued rollback can be replaced in concurrency group `deploy` (cancelled = no mail) | open | `.github/workflows/deploy.yml` `concurrency.group` (dispatch and status share `deploy`) |
| A4 | D-11 | medium | GitHub API error → "not a commit of main" / "state: none" | open | `.github/workflows/deploy.yml` step `Resolve commit SHA` (`\|\| rel=""`, `\|\| state=""`) |
| A4 | D-12 | low | tip lookup failure has no `::error::`; empty tip reads as "not tip" | open | `.github/workflows/deploy.yml` step `Resolve commit SHA` `tip="$(gh api …/commits/main …)"` |
| A4 | D-13 | low | missing deploy secrets surface only as an ssh error, after push | open | `.github/workflows/deploy.yml` job `deploy` (no preflight) |
| A4 | D-14 | low | stale `flock` gives "another deploy is running" without who | open | `deploy/ops/ad-deploy-root` `cmd_deploy` `flock -n 9 \|\| die` |
| A4, A4, A4, A5 | T-1 + P-7 + P-8 + PL-1 (merged: server runs of the engine have no proxy, no log, no alert) | high (critical once S-07 schedules) | proxy env-file only for the probe; no `transcripts`/`summarise` on the server; output of `--rm` runs kept nowhere; no alert | open (forward: no schedule exists yet) | `deploy/ops/ad-ops-root` `cmd_probe_transcripts` is the only `--env-file` user; allow-list `help`/`status`/`probe-transcripts`; no systemd unit in the repo |
| A4 | T-2 | high (critical after S-07) | no Pi/tinyproxy health check | open (forward) | `deploy/ops/ad-ops-root` `cmd_status` checks only the proxy file (`read_proxy_file`) |
| A4 | T-3 | high | `proxy=set` is intent, not route; `blocked` + `set` misread as "home IP blocked" | open in part: a warning now names a missing `NODE_USE_ENV_PROXY=1` (`f97dfd7`); no egress proof, `NO_PROXY` and `HTTP_PROXY`-only still read as `set` | `src/core/run-probe-transcripts.ts` `proxyReportFromEnv` |
| A4 | T-4 | high | tinyproxy 403/407/5xx all read `fetch failed: Request was cancelled.` | open | `src/core/transcripts/primary.ts` `errorDetail` (first `cause` level only, no `proxy:` prefix) |
| A4, A5 | T-5 | high | yt-dlp `blocked` without the matched line (`blocked by YouTube`); regex over the whole output | open | `src/core/transcripts/fallback.ts` `classifyFailure` → `blockedDetail` (`lastErrorLine ?? "blocked by YouTube"`), `BLOCKED` tested on all of `stderr` |
| A4 | T-6 | medium | age gate and any 403 labelled `blocked` | open in part: `age_restricted` is its own class (`AGE_REASON`, `AGE_GATE`, `9515408`); 403 on any path is still `blocked` | `src/core/transcripts/primary.ts` `classify` (`http` 403 any path); `fallback.ts` `BLOCKED` (`HTTP Error 403`) |
| A4 | T-7 | medium | primary timeout = fixed text, no path or cause | open | `src/core/transcripts/primary.ts` `classify` (`obs.timedOut` → `"timeout: request exceeded the per-request limit"`) |
| A4, A5 | T-8 + TR-2 (merged: 200-char cap) | medium | cap cuts the errno tail and the `fallback:` half of the chain detail | open | `src/core/transcripts/types.ts` `sanitizeDetail` (200); `src/core/transcripts/chain.ts` `runChain` caps `primary: …; fallback: …` as a whole (S-03 follow-up #12) |
| A4 | T-10 | low | non-JSON proxy error page dropped from the observation | open | `src/core/transcripts/primary.ts` `observingFetch` bare `catch {}` |
| A4, A5 | T-11 | low | internal bug in a mechanism → `error` with message only | open (now also in `chain.ts` `guarded`) | `src/core/run-probe-transcripts.ts` `guarded`; `src/core/transcripts/chain.ts` `guarded` |
| A4, A5 | T-12 + TR-7 (merged) | low | tmp-dir cleanup failure silent; `tee` failure misread | open | `src/core/transcripts/fallback.ts` `probeFallback`/`fetchFallback` `rm(dir).catch(() => undefined)`; `ad-ops-root` `\| tee "$OUT_COPY"` |
| A4 | T-13 | low | `proxy_file=invalid` without a reason in `status` | open | `deploy/ops/ad-ops-root` `cmd_status` (no `PROXY_REASON` printed) |
| A4 | P-4 | low | no `process.on('uncaughtException'\|'unhandledRejection')` → exit 1 collides with "channel failed" | open | `src/core/cli.ts` (no `process.on`) |
| A4 | P-5 | medium | `0/0 channels ok` and `truncated` channels exit 0 | open | `src/core/run-fetch.ts` `runFetch` (`total === 0` → 0; `truncated` only warned in `collect.ts`) |
| A4, A5 | P-6 + SU-7 (merged: no build identity in output) | medium | no `APP_SHA`/SDK version in engine output or `summaries` | open | `Dockerfile` (no `APP_SHA`); `src/core/run-summarise.ts` row prints `model`, `prompt` only |
| A4 | P-11 | low | `logger … \|\| true` can drop an audit line silently | open | `deploy/ops/ad-ops-root`, `ad-ops`, `ad-deploy-root` `audit` |
| A5 | TR-1 | critical | `unavailable`/`age_restricted` outrank `blocked` in `RANK` and are terminal → a misclassified block drops the video for good, exit 0 | open | `src/core/transcripts/chain.ts` `RANK` (`unavailable: 4`, `blocked: 3`); `fallback.ts` `UNAVAILABLE` (`Video unavailable`); `src/core/db/transcripts.ts` `waitingVideos`; `src/core/run-transcripts.ts` `failing` |
| A5 | TR-4 | medium | `blocked`/`error` retried forever; summary does not show stuck rows | open (S-03 follow-up #1) | `src/core/db/transcripts.ts` `waitingVideos` (no `attempts` limit) |
| A5 | TR-5 | medium | exception inside the batch (e.g. `SQLITE_BUSY`) → exit 2 after rows were written, no summary | open (S-03 follow-up #10) | `src/core/run-transcripts.ts` `runTranscripts` loop (`recordAttempt` not caught) |
| A5 | TR-6 | medium | `no_captions` becomes permanent after 48 h with no line | open | `src/core/db/transcripts.ts` `waitingVideos` (`NO_CAPTIONS_WINDOW_MS`) |
| A5 | SU-1 | high | SDK `success` + `is_error: true` (expired token, quota, 529) reported as `invalid structured output`, `auth=false` | open | `src/core/summarise/agent.ts` `createAgentSummariser` → `attempt` (`m.type === "result"` branch never reads `is_error`) |
| A5 | SU-2 | high | error results lose `errors[]`/`terminal_reason`; no `stderr` callback → `process exited with code 1` | open (the message is now scrubbed and capped, `cdd0114`) | `src/core/summarise/agent.ts` `attempt` (`result ${m.subtype}`; `options` without `stderr`) |
| A5 | SU-3 | high | failures leave no row → the same 3 oldest failing videos stop every batch; newer ones starve | open (attempt limit = S-04 follow-up #4, S-08; starvation not covered) | `src/core/run-summarise.ts` `FAILURE_STREAK_LIMIT`; `src/core/db/summaries.ts` `waitingForSummary` `ORDER BY i.published_at, i.id` |
| A5 | SU-4 | medium | no record of which summaries failed or why | open | `src/core/db/summaries.ts` (`save` on success only) |
| A5 | SU-5 | medium | accepted videos without an `ok` transcript are invisible to `summarise` | open | `src/core/db/summaries.ts` `waitingForSummary` (`JOIN transcripts t … t.status = 'ok'`) |
| A5 | SU-6 | low | corrupt `channels.json` → raw channel ids in the prompt, no warning | open | `src/core/summarise/input.ts` `channelLabels` (`catch { map.clear() }`) |

Merged groups (10): AS-1+AS-3+P-2; AS-2+P-3+PL-2; AS-8+P-10; F4+P-9; F6+P-1; P2+T-9+TR-3; T-1+P-7+P-8+PL-1;
T-8+TR-2; T-12+TR-7; P-6+SU-7. F2 is not a merge: its remainder is tracked by C1/C2/C3.

### Scope

Rule (step prompt): every open CRITICAL and HIGH, plus MEDIUMs that are cheap and on the same code paths; everything
else deferred with a `Trigger:`. Six coarse phases; the plan decides the order, drivers and tests.

| Phase (proposed) | In scope (ids) | Code path |
|---|---|---|
| 1. Engine error descriptions | AS-1 + AS-3 + P-2, AS-2 + P-3 + PL-2 (high); P-5, TR-5 (medium, cheap); P-4, T-11 (low, same lines) | one safe `describeError` (name, message, `cause.code`/`syscall`, through the key `redact` and `scrubUserinfo`) used by `checkFeed`, `createYouTubeClient` `get`, `fatalLine`, both `guarded`; `runTranscripts` catches per video; `runFetch` exit 2 on zero channels. Test-plan Risk #7 (no key in output) must stay green |
| 2. Transcript classification | TR-1 (critical); T-4, T-5 (high); T-7, P2 + T-9 + TR-3, T-8 + TR-2 (medium) | `chain.ts` `RANK`/`runChain`, `fallback.ts` `classifyFailure`, `primary.ts` `classify`/`errorDetail`, `run-transcripts.ts` summary (`degraded=`, new terminal count) |
| 3. Summarise SDK boundary | SU-1, SU-2 (high); SU-3 visibility half only (`not_tried=N` on the `stopped:` line); SU-5 (medium, same summary line) | `summarise/agent.ts` `attempt` (`is_error`, `api_error_status`, `errors[]`, `terminal_reason`, `stderr` tail), `run-summarise.ts` |
| 4. Local CI signal | F6 + P-1, C1 (high); C4 (low, same function); F4 + P-9, F5, C2 (medium, same status/lock path) | `scripts/ci-local/gate.sh` (and `ci.yml` parity), `scripts/ci-local.sh` `recover_dead`, lock takeover, sha check, `die` |
| 5. Deploy account diagnostics | D-4, D-5, D-6 (high); D-9 (medium, same `cmd_deploy`) | `deploy/ops/ad-deploy-root` `cmd_deploy`, `smoke`, `die`/`audit`, `prune`; proved by `deploy/ops/ad-deploy.test.ts` and the `install-ops.test.sh` container test; reaches the server only after the `[human]` reinstall |
| 6. Deploy workflow decisions and drift | D-1 (critical); D-2, D-3 (high); D-11 (medium); D-12 (low, same step); the `::error::` half of D-6 | `.github/workflows/deploy.yml` (an always-run, additive decision step/job; existing job gates unchanged), new `scripts/prod-drift.sh` on `prod-common.sh` with Vitest like `scripts/prod-verify.test.ts`; proved by `scripts/deploy-workflow.test.ts` + actionlint, live by this slice's own ship |

**Deferred CRITICAL/HIGH** (with reason):

- T-1 + P-7 + P-8 + PL-1, T-2, D-7 — `Trigger: S-07`. Nothing is scheduled on the server today (S-07 `proposed`;
  `ad-ops-root` runs no `transcripts`/`summarise`); the fix *is* S-07's unit/journald/`OnFailure=`/env-file design and
  cannot be proved without the server. D-7: the revision label is already checked at deploy time
  (`ad-deploy-root` `cmd_deploy`), and "what runs" has no process to compare until S-07.
- T-3 egress proof — `[human]` + `Trigger: S-07`: proving the route needs the live Pi/tinyproxy; the run has no proxy.
- SU-3 persistence half (failure rows, "never tried first") and SU-4 — `Trigger: S-08`: S-08 owns the failed-item
  model and attempt limits (roadmap `### S-08`, S-04 follow-up #4); a table now would pre-empt its design. Phase 3
  makes the starvation visible.

**Deferred MEDIUM/LOW** (each with its trigger):

| Ids | Trigger |
|---|---|
| AS-4, AS-10 | next edit of `src/core/run-add-source.ts` / `config/write-sources.ts`, or a duplicate channel seen in `sources.yaml` |
| AS-5, AS-9 | phase 2 web UI runs add-source unattended, or a lost `sources.yaml` entry |
| AS-6, AS-7 | S-09 (blog feeds become real) |
| AS-8 + P-10, SU-6 | S-05 (reuses `channelLabels`, S-04 follow-up #5) or the next edit of `channel-cache.ts` |
| F7, F10, F13 rest | next change to `scripts/ci-local/*.sh`, or a `--log` that contradicts the GitHub status |
| F8, F9 | first gate failure with exit 125/137, or a new line in a `job_*` body |
| F11 | a `ci-local` failure seen replaced by a reuse success |
| F12 | next edit of `scripts/image-smoke.sh` |
| C3 | `[human]`: skill owner (`ci-status.sh`), existing follow-up |
| P5, P7, P9, T-13 | S-07 (S-03 follow-up #3) |
| P-6 + SU-7, P-11 | S-07 (image identity and journald) |
| D-8 | retiring the `Image` workflow (gated-server-deploy follow-up), or a digest mismatch seen |
| D-10 | a rollback dispatched while a status-triggered deploy is queued |
| D-13, D-14 | a deploy secret rotation / "another deploy is running" seen |
| T-6 | first live `age_restricted` row or 403 on a non-player path (S-03 follow-up #4) |
| T-10, T-12 + TR-7 | next edit of `primary.ts` `observingFetch` / `fallback.ts` |
| TR-4, TR-6 | S-08 (attempt limit) and S-05 (digest lists such videos) |

**`[human]` rows** (the run cannot prove them):

1. Reinstall `deploy/ops/` on the server after the merge (`install-ops.sh` as root, `deploy/README.md` § 3: "repeat
   after every change in `deploy/ops/`"), then read one real deploy's journald line with the new `fail reason=`.
2. First live run of `scripts/prod-drift.sh` (it reads `ssh ad-ops status`, which profile § 5 allows the run only
   through the named `scripts/prod-*.sh`), and the maintainer's decision whether to add it to profile § 5.
3. C3: stale-pending age threshold in the skill's `ci-status.sh` (skill owner).
4. T-3: egress proof through the Pi (live proxy), at S-07's first server run.

### Design kit and migration

- Design-kit views bound: **none** (no UI; profile § 6 has no kit).
- Migration (profile § 4): **not expected**. The only finding that needs a schema change (SU-3/SU-4 failure history)
  is deferred to S-08. Would change: the plan deciding to persist summary failures here — then
  `src/core/db/migrations/0004_<name>.sql`, forward-only, one transaction, with a populated-table proof test if it
  alters `summaries`.

## Autonomous decisions

- **Next step.** Chosen: `/10x-research observability-fixes` (fixed by the step prompt). Rejected: `/10x-plan` (skill
  default), `/10x-frame`. Why: six code paths in four languages of tooling (TS, bash, Actions YAML, ops scripts) and
  several unproven runtime shapes (SDK `is_error`, undici CONNECT failures, yt-dlp wording). Would change: nothing in
  this run.
- **Duplicates.** Chosen: merge ids that share one root cause and one fix site (10 groups); F2 kept as its own row
  with its remainder pointed at C1–C3. Rejected: one row per id (75 vs 90 rows, but the same fix would appear 2–4
  times). Would change: a merged id whose fix site differs from the group's.
- **"Fixed" vs "open in part".** Chosen: "fixed" only when the report's failure shape is gone on this branch (8 rows);
  partial fixes stay open with the fixed part named (P2+T-9+TR-3, T-3, T-6, F13, AS-2 scrub). Rejected: counting
  partials as fixed. Would change: a later step proving the remainder harmless.
- **Obsolete.** None: every open row's code is still on the branch. D-1 is *mitigated* for run-driven merges by
  `scripts/prod-deploy.sh wait` (exit 1 when no deploy ran) but not for merges made by hand, so it stays open.
- **Scope cut.** Chosen: 6 phases covering both CRITICALs and 13 of the open HIGH rows; deferred the forward-looking
  HIGHs (T-1 group, T-2, D-7) to S-07, T-3's proof to `[human]`/S-07, and SU-3/SU-4 persistence to S-08. Rejected:
  doing S-07's journald/alert/env-file work here (needs the server; it is S-07's subject) and a failure table for
  summaries (S-08's model). Would change: S-07 being dropped or delayed past the first unattended run, or the
  maintainer asking for S-08's attempt limit now.
- **Deploy workflow changes.** Chosen: additive only (a new always-run decision step/job that reports, existing `if:`
  gates untouched), because the rollback path (`scripts/prod-deploy.sh rollback`) dispatches the same workflow from
  `main`; a broken `deploy.yml` would break rollback too. Rejected: rewriting job gates. Would change: a
  `deploy-workflow.test.ts` harness able to simulate the status and dispatch events end to end.
- **Mediums taken in.** Chosen: P-5, TR-5, T-7, P2+T-9+TR-3, T-8+TR-2, SU-5, F4+P-9, F5, C2, D-9, D-11 (one function or
  one line away from an in-scope HIGH). Rejected: F7, F8, F10, D-8, D-10, T-6, TR-6 (new mechanisms or a second code
  path). Would change: the plan finding one of the taken ones needs more than its phase's tests.
- **A5 lives on an unmerged branch.** Chosen: cite it by branch + `git show` path, not copy it. Rejected: copying the
  report into this change (PR #29 owns it). Would change: PR #29 merging (then the plain path works).
