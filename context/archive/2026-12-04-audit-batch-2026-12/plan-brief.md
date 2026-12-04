# audit-batch-2026-12 — Plan Brief

> Full plan: `context/changes/audit-batch-2026-12/plan.md`
> Research: `context/changes/audit-batch-2026-12/research.md`

## What & Why

One batched fix for the open observability findings the owner put in scope (H-339): a manual `send` silently skips the
subscriber list (OB-426), an uncertain edition alarms forever (OB-392), a wrong `PORTAL_PUBLIC_URL` stays silent
(OB-416), and several journal words and alarm sentences say less than they should (OB-417, OB-418, OB-424, OB-427–OB-432).
The wrapper half must be deployed and reinstalled before Tuesday 2026-12-08 05:00, when the owner enables the Tuesday
timer (H-179).

## Starting Point

The list starts only from `mode_friday`; the 09:15 check asks nothing about it and has no per-reason sentence map. The
only way out of `uncertain:` is a duplicate send. No check compares the public URL with the domain Caddy serves. The code
tree equals the audited `3562af8`.

## Desired End State

The 09:15 check names a missed list (`newsletter-missing`) and a public-URL mismatch (`portal-url`) with a fixing sentence
each; `send --confirm` closes an uncertain edition without mail; the list run's journal shows held rows, dead addresses
and the faulted store; every unsubscribe POST line says where it came from; `origin_mismatch=` counts only the doors that
require `Origin`; the runbook and `AGENTS.md` match.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| OB-426 mechanism | read-only `newsletter check` + check reason `newsletter-missing` `[human-review]` | catches every start path, needs no env file or migration | Research |
| Check budget | `TimeoutStartSec` 11 → 13 min, once, in phase 1 | the new step and the URL exec exceed the 660 s sum | Research / Plan |
| OB-416 | (a'): portal's own host via `docker exec` vs the Caddy site file `[human-review]` | deterministic; also covers the list mail link | Research |
| OB-392 | `send --confirm`, `sent_at = send_started_at`, legacy week too `[human-review]` | the 36 h list window counts from the real send | Research |
| OB-424 | `dead=<n>` after 3 rejected editions, exit unchanged `[human-review]` | existing rows answer it; removal needs the owner | Research |
| OB-427/428/424 journal | one `run: mode=newsletter detail …` line; counts line byte-equal | old wrapper + new image stay compatible | Research |
| OB-418 | count only signup and tester `[human-review]` | confirm/unsubscribe mismatches are scripts only | Research |
| OB-430 | copy only `[human-review]` | counting is the owner's H-300…H-321 decision | change.md |
| Phases | six, research's order, no `e2e` phase | no new browser-level risk | Plan |

## Scope

**In scope:** OB-426, OB-427, OB-428, OB-429, OB-430 (copy), OB-431, OB-432, OB-416, OB-417, OB-418, OB-392, OB-403,
OB-424 (signal); runbook `Deploy` wording follow-up; closing follow-up `2026-11-29-two-weekly-editions` #9 with evidence.

**Out of scope:** OB-414, OB-401, OB-409, OB-410 (follow-ups with triggers); automatic removal of dead addresses; any
migration; changes to the counts line, the daily fourteen-field line or thresholds; `ad-ops status`/`prod-verify` keys.

## Architecture / Approach

New facts travel on new engine lines with their own fixture ERE and a wrapper copy kept equal by a test; old anchored
lines stay byte-equal, and an older image meets a new wrapper as `predates`, never an alarm. The check reads stores with
read-only openers and no env file; the portal's URL reaches the wrapper only through `docker exec`. Alarm copy lives in
`run-notify-failure.ts` (`FRIDAY_SENTENCE`, a new `CHECK_SENTENCE` with a key-subset test).

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. List after a manual send (tdd) | `newsletter check`, `newsletter-missing`, `CHECK_SENTENCE`, 13 min budget, § 15 | deadline-critical; budget sum |
| 2. Uncertain editions (tdd) | `send --confirm`, new `edition-uncertain` sentence, § 7 | two-store write order |
| 3. List-run words (tdd) | `db=`, `dead=`, `detail` run line, ops tails | anchored counts ERE must not move |
| 4. Served-URL check (tdd) | `portal_url=`, `portal-url`, § 16 | server file path unobserved |
| 5. Doors and counters (tdd, full E2E) | `via=` everywhere, `no_one_click_field`, narrowed ERE, clauses | seam rows and ERE copies |
| 6. Test, docs, sweep (impl) | OB-432 test, runbook/AGENTS, follow-ups, seam sweep | stale words left behind |

**Prerequisites:** branch `feat/audit-batch-2026-12` at `0c33ee0`+docs; Docker for the installer test.
**Estimated effort:** one run, six phase agents; ship Friday after 09:15 to Monday 2026-12-07.

## Open Risks & Assumptions

- The Caddy paths are the runbook's; a deviation reads `unknown` (silent, not a false alarm).
- Production has no confirmed subscriber yet, so `newsletter_check=skipped` is the expected first word.
- Six `[human-review]` decisions and eight DESIGN-GAP sentences wait for the owner's Step 6 session.

## Success Criteria (Summary)

- A list missed after a manual send produces a check alarm naming the start command, at most twice.
- An uncertain edition can be closed without a duplicate mail.
- A wrong `PORTAL_PUBLIC_URL` alarms at the next 09:15 check.
