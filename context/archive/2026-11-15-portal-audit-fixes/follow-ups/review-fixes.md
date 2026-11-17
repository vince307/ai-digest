# Follow-ups — portal-audit-fixes (impl review 2026-11-15)

## F3 — lock-busy record can remove the holder's in-flight record container

`deploy/systemd/ai-digest-run.sh` `record_run` removes and runs the fixed container name `ai-digest-run-record`. Since
this slice a lock-busy run records too (`RUN_STARTED` before `lock`), so a waiter whose `flock -w` expires while the lock
holder is inside its own `record_run` (~12 s) kills the holder's record (`record=failed`, stamp `last-record-failed`,
Friday alarm `record-failed`). Loud, never silent; rare. Fix: name the container per mode (`ai-digest-run-record-$MODE`)
in both `docker rm -f` calls and the `docker run --name`, plus a wrapper test that two modes use different names.

Trigger: the next edit of `record_run` in `deploy/systemd/ai-digest-run.sh`, or a `record=failed` line next to a
`lock-busy` run in `ssh ad-ops runs`.

## F4 — `docker:` head in `cmd_runs` keeps the text before the first colon

`deploy/ops/ad-ops-root` `cmd_runs` sed `/^docker:/` keeps `docker:<text up to the next colon>` (plan Phase 5 § 1). A
head carrying a path or a name before its first colon would pass. Tighten to a fixed allowlist of Docker heads (for
example `Error response from daemon`) or to `docker: error` when a real line shows a value there.

Trigger: the next edit of `cmd_runs`, or the first `docker:` line in `ssh ad-ops runs` that carries anything but a fixed
Docker phrase.

Closed by manual-run-with-log (fixed `docker:` heads)

## F6 — `onRequestError` fires once per error digest per server process (visual gate 2026-11-15)

On the standalone build (Next 16.4.6) the same temporary render throw, requested 4–8 times, gave Next's own `⨯ Error`
line on every request but only one `portal: request_error … digest=<d>` line per distinct digest (`src/instrumentation.ts`
`onRequestError` → `src/core/portal/request-error.ts` `logRequestError`; the function itself has no dedup). A recurring
error stays visible once per process, but its repeat count is not in the `portal:` lines. Not a defect of this slice;
record only. A fix would count repeats from Next's `⨯` lines or document the behaviour in the runbook § 16.

Trigger: an alert or report that needs the number of failing requests, or a Next upgrade that changes `onRequestError`.
