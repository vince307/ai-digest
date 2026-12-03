# newsletter-delivery-audit-fixes — Plan Brief

> Full plan: `context/changes/newsletter-delivery-audit-fixes/plan.md`
> Research: `context/changes/newsletter-delivery-audit-fixes/research.md`

## What & Why

The closing audit of S-08 (PR #157) found that the subscriber list run can fail without anyone hearing about it
(OB-419, high), that a one-click unsubscribe on a busy store answers 200 so the provider never retries (OB-420), and
that a few delivery outcomes are counted nowhere or named vaguely (OB-421..423, OB-425). The owner asked on 2026-12-03
to fix them before the first confirmed subscriber (H-335), to cut two owner-facing sections from the list mail (H-328)
and to fix the `action-skew` flaky if the cause is simple (H-334, #155).

## Starting Point

`mode_friday` starts `ai-digest-newsletter.service` after its alert line and ignores a failed start; `mode_newsletter`
prints only the counts line; `deliverEdition` swallows a `forget` fault and throws `Error("read")`; `handleDoor` answers
200 to every one-click result; `composeListMail` sends the edition unchanged.

## Desired End State

A failed list start alarms the owner through the Friday/Tuesday mail (`newsletter-start`); the list run's journal line
says `skipped|refused reason=<w>` or `result=none`; every delivery outcome lands in a count with fixed words; a
one-click on a busy/failed store answers 503 and the journal says `via=one_click|page`; subscribers get the edition
without „⚠️ Bez transkryptu” and „⚠️ Źródła z błędami”; the skew spec is deterministic.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| OB-419 alarm channel | Friday/Tuesday reason `newsletter-start`, exit ≥ 1 `[human-review]` | The owner's existing alarm mail; reverses the S-08 „list never touches the alert” rule under H-335 | Research / Plan |
| Check question at 09:15 | none | A 0-return start always ends in a result line or `OnFailure=` | Research |
| Silent list run | `result=none`, exit 1, only when the step exited 0 | Closes the last silent path without noise on already failing runs | Plan |
| Counts line | byte-compatible; `held` split on its own line | The old wrapper's anchored ERE must keep matching | Research |
| One-click on busy/failed | 503; other results 200 | The provider may retry; never retry an `ok`/`unknown` | Change / Research |
| `via=` placement | unsubscribe result lines only, after `reason=` | Every daily ERE stays unchanged | Research |
| H-328 strip | in `composeListMail`, titles exported from `render.ts` | The owner mail is untouched by construction | Research |
| #155 | test-only hydration wait, in the phase with the full E2E | Cause reproduced (2/8) and fixed (16/16) | Research / Plan |
| OB-424 | deferred, follow-up #1 | Needs an owner decision and a schema change | Change |
| Phases | 3 (research's 2 and 3 merged) | Every phase pays a fixed gate cost | Plan |

## Scope

**In scope:** OB-419, OB-420, OB-421, OB-422, OB-423, OB-425, H-328 (follow-up 5), #155 (follow-up 3), docs, seam sweep.

**Out of scope:** OB-424; any migration; the counts line, `runSend`, the owner mail; new copy for `result=none` or the
door clause; follow-ups whose triggers are not met.

## Architecture / Approach

Wrapper half (`deploy/systemd/ai-digest-run.sh`, `deploy/engine-line-fixtures.ts`, `run-notify-failure.ts`) reaches the
server with the reinstall after the deploy; engine half (`deliver.ts`, `newsletter-sends.ts`, `newsletter.ts`,
`door.ts`, `list-mail.ts`, `render.ts`) with the image. Any mix of old/new wrapper and image is safe (rollout matrix in
the plan); at 0 subscribers every mix prints `skipped reason=no_subscribers`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. List run alarm and run-line words (tdd, e2e no) | `newsletter-start`, outcome copy, `result=none`, DESIGN-GAP sentence | Reorder changes the Friday line order other tests read |
| 2. Delivery state words, one-click 503, skew wait (tdd, e2e yes) | uncertain on forget fault, `held` line, read-state words, 503 + `via=`, #155 | Counts line drifting from the anchored ERE |
| 3. List mail strip, docs, seam sweep (tdd, e2e no) | list mail without two sections, AGENTS.md + runbook | Strip boundary eating a following section |

**Prerequisites:** branch `feat/newsletter-delivery-audit-fixes` at research; Docker for the installer test.
**Estimated effort:** ~3 phase sessions plus review and ship.

## Open Risks & Assumptions

- Provider behaviour on a one-click 503 is unverified (RFC 8058 allows it).
- The wrapper half is silent until reinstalled; the reinstall refuses the Friday/Tuesday window.
- #155 fix is proven by sampling; ci-local and impl-review's `CI=true` run stay the gate.

## Success Criteria (Summary)

- A failed list start mails the owner with the `newsletter-start` sentence (owner accepts the copy, row 1.8).
- Every list run leaves one `run: mode=newsletter …` result line; no delivery outcome is counted nowhere.
- Subscribers see neither owner-facing section; the owner's mail is byte-identical.
