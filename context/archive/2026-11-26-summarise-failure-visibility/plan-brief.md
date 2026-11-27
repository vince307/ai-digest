# summarise-failure-visibility — Plan Brief

> Full plan: `context/changes/summarise-failure-visibility/plan.md`
> Research: `context/changes/summarise-failure-visibility/research.md`

## What & Why

The 2026-11-26 observability audit found that summarise and digest failures hide: auth words and a retired model
spend item attempts, a stopping failure streak has already spent its attempts, an invalid stored summary is never
retried so the Friday build exits 1 every week, skipped digest items lack an id, and nothing alarms when a whole week
of videos gets one verdict. This change makes each of them a word on an engine line and, where it matters, a reason
on the existing daily or Friday alarm mail.

## Starting Point

`src/core/summarise/agent.ts` maps 4 of 13 SDK error words; `run-summarise.ts` spends item attempts before the streak
decision and prints no verdict counts; `summaries.ts`/`digests.ts` never reclaim an invalid row; the wrapper's
`daily_alerts` reads summarise output only on exit 1. Production summarises 0–3 videos a night (11–14 per 7 nights).

## Desired End State

The nightly `summarise:` summary line carries this run's verdicts by kind and the last 168 h of stored video verdicts;
the daily mail gains advisory `verdict-skew` and `summarise-exhausted`, the Friday run `digest-skipped`. A stopped batch
spends nothing, a retired model or account error never burns attempts, and an invalid summary is re-summarised or,
after 3 tries, listed once as „nie udało się streścić”.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| SDK word map | auth 6 words, limit `rate_limit`, environment for ambiguous words and any other status, item only on positive evidence | Rule R already counts an item-caused failure when a later item passes | Research |
| Item-failure hold | second pending instance; counted on pass or natural end, dropped on a stop | Stops spend nothing, a lone bad item still reaches the limit | Research |
| Reclaim | re-summarise unclaimed invalid rows; invalid + 3 attempts → `summary_failed` | No migration; Friday exit 1 ends within 3 nights | Research |
| Skew window | stored video summaries of the last 168 h, engine prints `recent_*` | Real volume is ≤ 3 a night, so a one-night rule never fires | Plan (orchestrator input) |
| Skew threshold | ≥ 8 in the window, one verdict = 100 %, advisory `[human-review]` | Every 7-night window held 11–14 | Plan |
| Posts | counted, never judged | Post prompt v2 gives all `skip` by design | Research |
| `summarise-exhausted` / `digest-skipped` | advisory daily / ordinary Friday reason `[human-review]` | The digest still goes out (FR-013) | Research |
| Quiet night | summary line printed even with nothing waiting | The window stays visible every night | Plan |
| E2E | no `e2e` phase, no phase gate E2E | No UI or route touched; suite runs at impl-review and CI | Plan |

## Scope

**In scope:** OB-316, OB-324, OB-325, OB-335, OB-336, OB-317, OB-327, OB-328, OB-331, OB-332, OB-334, OB-339,
OB-340 (build line), OB-341, OB-337 (`digest-skipped`), fired follow-ups (verdict-skim #1, `get` part of #4,
`filters-prompts-model` #1/#3, DG-2).

**Out of scope:** migrations (by-id `weekEntries` suffix carried), post verdict alarm, Friday verdict line, `send-*`
tokens, chat/preview `AUTH_ERRORS` (follow-up), OB-318/320/321/323/326/330/333/338/342–344, live Claude calls.

## Architecture / Approach

Data path order: classifier → batch accounting and the summary line → stores' reclaim → digest render/build → the
wrapper and the alarm mail. The engine prints numbers; the wrapper compares them (`VERDICT_SKEW_MIN=8`) before its
exit-code gate, because an all-`skip` night exits 0. New EREs live once in `deploy/engine-line-fixtures.ts` with
old-image no-alarm rows.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Classifier (tdd) | 13-word map, `error=` word, clean reasons | An item-specific `invalid_request` held instead of spent |
| 2. Batch accounting + summary line (tdd) | item hold, write order, stop word, verdict and window words | Breaking rule R for environment entries |
| 3. Reclaim invalid summaries (tdd) | waiting filter, validated `get`, exhausted → `summary_failed` | Reclaiming a claimed row (no mail reached) |
| 4. Digest build and render (tdd) | readable-only counts, unreadable ids, build-line verdicts | Subject number change in the mail |
| 5. Wrapper, mail, seam, docs, sweep (tdd) | `verdict-skew`, `summarise-exhausted`, `digest-skipped`, sentences, follow-ups | Header `exhausted=` matched by mistake; old-image lines alarming |

**Prerequisites:** branch at `b2d50f7` + docs; no migration; reinstall of `deploy/` at ship (inside `DEPLOY_CMD`).
**Estimated effort:** ~5 agent phases, about 2–2.5 h.

## Open Risks & Assumptions

- The SDK word for a retired model is unproven; every candidate ends environment and uncounted.
- `verdict-skew` may fire in a genuinely skip-heavy week (≈ 9 % for 11 summaries at the corpus skip share) and repeats
  nightly while the window stays skewed.

## Success Criteria (Summary)

- A stopped summarise night leaves every attempt unspent; an auth stop names its word.
- The Friday build no longer exits 1 week after week for the same invalid summary.
- The owner gets one advisory mail when a week of videos is all one verdict, and none from old-image lines.
