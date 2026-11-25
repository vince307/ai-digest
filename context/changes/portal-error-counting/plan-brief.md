# portal-error-counting — Plan Brief

> Full plan: `context/changes/portal-error-counting/plan.md`
> Research: `context/changes/portal-error-counting/research.md`

## What & Why

The portal already writes a fixed-word `portal:` line for every caught fault, restart and swallowed repeat, but the daily
alarm counts only `request_error` and owner `client_error`. A broken store, a failed share mail, an OOM restart or a
burst of deduplicated errors therefore never reaches the owner; and a `usage.db` that cannot be written leaves the chat
pool open for good. Audits (11-24) theme B and (11-18) OB-177/178/187.

## Starting Point

`portal_errors_line` in `deploy/systemd/ai-digest-run.sh` greps five EREs (`PORTAL_ERROR_EREs`) under the advisory reason
`portal-errors` (owner-accepted thresholds 3 / 5 / 3 / 1). `portalLog` dedups for 60 s and loses pending counts;
`request_error` has no caller; no process-level listeners; the pool gate fails closed only on read faults; readiness lacks
`settings_db=` and repeats the file version.

## Desired End State

One daily line `portal_errors= client_owner= skew= capped= thumb= faults= anon_errors= refused= restarts= oom= starts=
dropped=` counts every class including swallowed repeats, under the same advisory reason and mail sentence. Request and
process errors carry `caller=`/`route=process`. Three write faults close the chat pool (15-min half-open). Readiness,
the check, `ssh ad-ops status` and `prod-verify.sh` all know `settings_db=` and `usage_db=write_fault`.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| New counts | fields on the existing daily line, same advisory reason | no new mail sentence, accepted counters untouched | Research / Plan |
| Caller class | session-cookie presence, no store read | a broken `portal.db` no longer hides the owner | change.md / Research |
| `portal_errors=` | all `request_error` minus `caller=anon` | process and older caller-less lines keep counting | Plan |
| Repeat totals | `repeats=<n>` flush lines + exit flush, no timer | exact sums without leak-prone timers | Research / Plan |
| OB-259 | count `restarts=`/`oom=`/`starts=`; unit unchanged | `OnFailure=` already mails per failed run (measured) | Research |
| OB-178 | in-memory breaker, N = 3, half-open after 15 min | no migration, no probe writes, existing `unavailable` path | Plan |
| Copy | reuse `unavailable` refusal copy | the contract forbids invented copy | Plan |
| Readiness | `settings_db=`, `<v>/<track>`, `usage_db=write_fault`; optional verify keys | an old `ad-ops-root` must not disable chat checks | Research |
| Phases | 6 (research proposed 5) | docs + sweep split off the three-parser phase | Plan |

## Scope

**In scope:** OB-257, OB-258 counting half, OB-259, OB-260, OB-261, OB-262 (11-24); OB-178, OB-177, OB-187 (11-18);
`portal-error-alarms` F4/F5; OB-113 OOM count; runbook, `AGENTS.md`, follow-ups.

**Out of scope:** OB-248 (second alarm channel); new advisory reasons or mail sentences; changing thresholds 3 / 5 / 3 / 1;
unit changes; migrations; new UI copy; Next's own action-id `console.warn`.

## Architecture / Approach

Portal side writes complete, classed lines (`log.ts`, `client-error.ts`, `caller.ts`, `request-error.ts`,
`instrumentation.ts`); the wrapper counts them through one ERE source proven by seam rows; the breaker lives on
`globalThis` and feeds both the guard and readiness; readiness words flow through the wrapper, `ad-ops-root` and verify.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Log and limiter totals (tdd, e2e yes) | `repeats=`, exit flush exports, cookie caller on `/api/client-error`, windowed `bad_body` | dedup sweep cost / correctness |
| 2. Process listeners, request caller (tdd, e2e yes) | `route=process`, `caller=` on `request_error`, once-only listeners | interfering with Next's own listeners |
| 3. Wrapper counting (tdd, e2e no) | seven new fields, sums, new thresholds | allow-list drift vs call sites |
| 4. Usage write-fault breaker (tdd, e2e yes) | pool closes after 3 write faults | half-open spends one unmetered call |
| 5. Readiness through every parser (tdd, e2e yes) | `settings_db=`, `write_fault`, status keys, verify classes | verify misclassifying → wrong rollback |
| 6. Docs, follow-ups, seam sweep (impl, e2e no) | runbook §§ 15–16, `AGENTS.md`, follow-ups | stale docs |

**Prerequisites:** branch at `01bd73d`, baseline 202 files / 3751 tests, e2e 113 passed.
**Estimated effort:** ~6 phase sessions plus review; 12 `[human]` rows for the owner.

## Open Risks & Assumptions

- `process.on("exit")` must run on the container's SIGTERM path; otherwise only counts pending at a stop are lost.
- A forged session-named cookie counts as owner (bounded: owner cap 60, one advisory mail a day).
- The fault allow-list is a snapshot; new fault words need an ERE row.

## Success Criteria (Summary)

- A day with caught faults, an OOM restart or a burst of deduplicated errors mails the `portal-errors` advisory.
- A read-only `usage.db` stops chat, share and preview within three calls, visible in readiness and the check.
- `ssh ad-ops status` and `prod-verify.sh` show and classify the settings and usage store words.
