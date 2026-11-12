# Follow-ups — observability-fixes

Deferred findings of the five observability audits (2026-11-07 … 2026-11-11); ids are those of `change.md` § Review.
Each item ends with its trigger line; later slices grep for them.

1. T-1 + P-7 + P-8 + PL-1: server runs of `transcripts`/`summarise` have no proxy env-file, no kept log and no alert (the unit, journald, `OnFailure=` and env-file design).
   Trigger: S-07
2. T-2: no Pi/tinyproxy health check (`ad-ops-root` `cmd_status` checks only the proxy file).
   Trigger: S-07
3. D-7: `Verify` reads the `deploy.env` just written, which proves the file, not the running process.
   Trigger: S-07 (first scheduled process to compare against)
4. T-3: egress proof through the Pi (`proxy=set` is intent, not route; `NO_PROXY` and `HTTP_PROXY`-only still read as `set`). `[human]` row 6.13.
   Trigger: S-07 (first server run through the live proxy)
5. SU-3 persistence + SU-4: failures leave no `summaries` row, so the same oldest failing videos can stop every batch and there is no record of why (Phase 3 only made the starvation visible with `not_tried=`).
   Trigger: S-08
   Closed by failed-item-retries (S-08), phase 4: SU-3 storage and SU-4: failures are stored in `summary_failures` (migration 0005) and counted against `ATTEMPT_LIMIT`; a batch orders by attempts, so the same failing videos no longer stop every batch.
6. P-5 zero-channel half: `0/0 channels ok` still exits 0 (only `truncated=` is counted on the `fetch` summary line, Phase 1), and a truncated channel does not change the exit code.
   Trigger: S-07 (cron `fetch`), or the first truncated channel seen in a log
7. AS-4, AS-10: duplicate check skips unresolvable handles yet prints `Added`; a serialisation bug is reported as `Refused:`.
   Trigger: next edit of `src/core/run-add-source.ts` / `config/write-sources.ts`, or a duplicate channel seen in `sources.yaml`
8. AS-5, AS-9: `sources.yaml` read-modify-write without a freshness check; add-source output exists only in the terminal.
   Trigger: phase 2 web UI runs add-source unattended, or a lost `sources.yaml` entry
9. AS-6, AS-7: a feed 5xx/429/403 is a refusal; a blog is accepted but never collected until blog feeds are real.
   Trigger: S-09
   Closed by blog-post-summaries (phase 1: `checkFeed` and the collector classify 403/408/429/5xx as temporary; phase 2: blogs are collected by `fetch`) (AS-6, AS-7).
10. AS-8 + P-10, SU-6: a corrupt `channels.json` warns without a cause and the next `set` overwrites it; the prompt then carries raw channel ids.
   Trigger: S-05 (reuses `channelLabels`), or the next edit of `channel-cache.ts`
11. **Partly closed by portal-walking-skeleton (p1): tests for the format and audit steps** (the rest stays open). F7, F10, F13 rest: job bodies come from the working checkout, one overwritten log dir per sha, remaining `ci-local` test gaps.
   Trigger: next change to `scripts/ci-local/*.sh`, or a `--log` that contradicts the GitHub status
12. F8, F9: Docker death / OOM 137 / 125 classed as a plain job `failure`; `set -e` is off inside `job_*`.
   Trigger: first gate failure with exit 125/137, or a new line in a `job_*` body
13. F11: reuse ignores the sha's own earlier `failure`.
   Trigger: a `ci-local` failure seen replaced by a reuse success
14. F12: a missing binary in the image smoke exits without a `FAIL:` line.
   Trigger: next edit of `scripts/image-smoke.sh`
   Closed by digest-email-delivery (S-06), phase 4: every bare `$(docker run ...)` capture in `scripts/image-smoke.sh` has `|| fail "<what>"`; a renamed binary (`yt-dlpx`) prints `FAIL: yt-dlp does not run`.
15. C3: stale-pending age threshold in the skill's `ci-status.sh` (skill owner; earlier follow-up `2026-11-08-ci-local-pending-recovery` "Stale-pending age threshold"). `[human]` row 6.12.
   Trigger: skill owner picks it up (`.claude/skills/10x-autonomous-run/scripts/ci-status.sh`)
16. P5, P7, P9, T-13: probe 137 ambiguity, no `suspect=` count, probe lines not in journald, `proxy_file=invalid` without a reason.
   Trigger: S-07 (earlier follow-up `2026-11-08-server-transcript-probe` #3)
17. P-6 + SU-7, P-11: no build identity (`APP_SHA`, SDK version) in engine output or `summaries`; `logger … || true` can drop an audit line.
   Trigger: S-07 (image identity and journald)
18. D-8: the status path always rebuilds and pushes `:<sha>`, and the server keeps an older image of that tag.
   Trigger: retiring the `Image` workflow (follow-up of `2026-11-09-gated-server-deploy`), or a digest mismatch seen
19. D-10: a queued rollback can be replaced inside concurrency group `deploy` (a cancelled run sends no mail).
   Trigger: a rollback dispatched while a status-triggered deploy is queued
20. D-13, D-14: missing deploy secrets surface only as an ssh error after the push; a stale `flock` says "another deploy is running" without who.
   Trigger: a deploy secret rotation, or "another deploy is running" seen
21. T-6: any 403 on a non-player path is still labelled `blocked` (the age gate has its own class). Note: the TR-1 `RANK` change of Phase 2 makes more videos retry, so a stuck `blocked` shows up faster in `BLOCKED_STREAK_LIMIT`.
   Trigger: first live `age_restricted` row or a 403 on a non-player path (earlier follow-up `2026-11-10-video-transcripts` #4)
22. T-10, T-12 + TR-7: a non-JSON proxy error page is dropped from the observation; tmp-dir cleanup and `tee` failures are silent.
   Trigger: next edit of `primary.ts` `observingFetch` / `fallback.ts`
23. TR-4, TR-6: `blocked`/`error` retried forever (the TR-1 `RANK` change makes more videos retry); `no_captions` becomes permanent after 48 h with no line.
   Trigger: S-08 (attempt limit) and S-05 (the digest lists such videos)
   Closed by failed-item-retries (S-08), phase 4: TR-4: `blocked`/`error` stop being retried at `ATTEMPT_LIMIT` and are listed once in the digest; TR-6 half: the `no_captions` 48 h rule is unchanged (already listed).

Closed by automatic-friday-run, light: the wrapper prints `run: ... app_tag=` lines (no SDK version in `summaries`, carried)

Closed by automatic-friday-run, phase 1, zero-channel half: `sources.yaml` `schema` rejects an empty list; truncation stays report-only

Closed by automatic-friday-run, phase 3-4: the wrapper gives transcripts the proxy env-file and the journal keeps the step lines

## Closed or carried from earlier slices

- Closed: `2026-11-09-transcript-home-proxy` #6 (top-level error without the userinfo scrub): Phase 1, every fatal line goes through `describeError` + `scrubUserinfo`.
- Closed: `2026-11-10-video-transcripts` #12 (the 200-character cap cut the `fallback:` half): Phase 2, per-half cap.
- Closed in part: `2026-11-10-video-transcripts` #10, the exception-in-batch half (Phase 1); its streak-of-`error` and per-run cap half stays open under its own S-07/S-08 trigger.
- Carried: `2026-11-10-video-verdict-summary` #8 (prompt-input hardening): its "next edit of `src/core/summarise/`" trigger fired in Phase 3, but it is prompt-input and store hardening in `input.ts` and `summaries.ts` `get`/`save`, not observability; its other trigger S-05 (first reader of `summaries`) stands.

## From the implementation review (2026-11-11)

24. `src/core/summarise/agent.ts` `oneLine`/`tailSuffix` and the `is_error` reason: the CLI stderr tail and `result` text are scrubbed of URL userinfo only (no token-shaped redaction, no `"`/control-character strip), and the `is_error` reason (detail + `errors`) has no cap on the total; `run-summarise.ts` prints it inside `reason="…"`, so a quote breaks the key=value line.
   Trigger: S-05 (first reader of summarise output), or the next edit of `src/core/summarise/agent.ts`
25. `scripts/image-smoke.sh` CONNECT-403 check counts `403` anywhere on the row (`ms=1403` would match); tighten to the `Proxy response (403)` text.
   Trigger: next edit of `scripts/image-smoke.sh` (with item 14)
   Closed by digest-email-delivery (S-06), phase 4: the CONNECT-403 check counts the text `Proxy response (403)` per row (four rows matched in the smoke run); changed to `(407)` it prints `FAIL:`.
26. `describeError` is not used everywhere an error becomes text: `transcripts/fallback.ts` internal catches in `probeFallback`/`fetchFallback`, the `openDatabase` catches of `run-transcripts.ts`/`run-summarise.ts`, `run-add-source.ts`, `collect.ts` channel reason still keep `err.message` only (a `SQLITE_*` or spawn `code` is lost).
   Trigger: next edit of any of those files, or a bare `fetch failed`/`database is locked` line without a code seen in a log
27. `scripts/ci-local.sh`: a root commit's `rev-list --parents` line has no parent, so `cut -f2-` yields the sha itself and `reuse_from` compares it with itself; the lock-holder check matches `*ci-local.sh*` anywhere in the command line (an editor on a reused pid keeps the lock "alive").
   Trigger: next change to the lock or reuse code of `scripts/ci-local.sh` (with item 11)
