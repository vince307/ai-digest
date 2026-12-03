# newsletter-delivery — Plan Brief

> Full plan: `context/changes/newsletter-delivery/plan.md`
> Research: `context/changes/newsletter-delivery/research.md`

## What & Why

S-08 of M-3 (PRD v4 US-03, FR-025): a confirmed subscriber gets every edition (Tuesday and Friday) by a separate track
that runs after the owner's mail, with a list ceiling (50) and a 5 s pause between mails, an unsubscribe link in every
mail, and a list failure that never blocks or delays the owner's digest or the alarms.

## Starting Point

S-07 stores confirmed subscribers in `newsletter.db` with a raw unsubscribe token; S-06 records editions and the
owner's send in `editions.db`. Nothing mails the list, no mail carries `List-Unsubscribe`, and the public unsubscribe
door reads its token only from a form body, so a provider's one-click POST unsubscribes nobody.

## Desired End State

After each owner send, the wrapper starts `ai-digest-newsletter.service`, which runs `pnpm run newsletter send`: the
newest owner-sent edition (≤ 36 h) goes to each confirmed subscriber, one mail per address, 5 s apart, with a footer
link and RFC 8058 headers. A one-click POST or the footer page ends the subscription. A delivery record makes reruns
idempotent; lines carry counts only.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Delivery record | new `data/newsletter-sends.db`, key `sha256(unsubscribe_token)`, not backed up | a `0002` on existing tracks breaks the previous image; ids are reusable | Research |
| Where the list runs | static unit started `--no-block` by `mode_friday` after its alert line `[human-review]` | an in-unit step would delay the Friday alarm mail | Research |
| Run record | journal only, no `record-run` | a `runs` migration would make the previous image alarm | Research |
| Base URL | the list unit reads `portal.env` `[human-review]` | no owner step, one source of `PORTAL_PUBLIC_URL` | Research |
| Failure handling | 4xx/5xx/auth/no-reply stop; RCPT 550–554 → `rejected`; uncertain never re-sent `[human-review]` | a duplicate to a stranger is worse than a missed edition | Research + Plan |
| Failure alert | any non-zero list exit mails the owner via `OnFailure` `[human-review]` | only the owner can restart within 36 h | Plan |
| Edition pick | newest label with owner `sent_at`, ≤ 36 h | covers the 07:30 retry; a stale edition is never mailed late | Plan |
| One-click | query token + `List-Unsubscribe=One-Click` field → 200; GET → 303 to the page | one route, GET never mutates | Research |
| Rollback guard | old usage line → `skipped reason=image_predates`, exit 0 | no alert mail per edition after a rollback | Plan |
| People backup | `[human]` row, not a code gate | it protects addresses from loss, not from a mis-send | change.md |

## Scope

**In scope:** store + readers; `newsletter send` with footer and headers; door one-click + GET redirect; wrapper mode,
unit, Friday trigger, every unit list, failure-mail intro; runbook and AGENTS.md; E2E chain spec.

**Out of scope:** owner `send` changes; backup of the record; owner-view line; resend-to-list command; follow-ups #1
and #4 of `2026-11-29-newsletter-signup`; enabling any timer (H-179).

## Architecture / Approach

`mode_friday` (Fri/Tue) → owner `send` → alert line → `systemctl start --no-block ai-digest-newsletter.service` →
`ai-digest-run newsletter` (`portal.env`, `lock 600`, container 1200 s) → `newsletter send` → `deliverEdition`
(`editions.db` read, `newsletter.db` read, `newsletter-sends.db` write, SMTP one mail per subscriber). The mail's
`List-Unsubscribe` points at `/api/newsletter/unsubscribe?token=…`, served by the existing public door.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Store and readers (tdd) | `newsletter-sends.db`, `confirmedSubscribers`, `latestSent`, image-smoke line | idempotency rule wrong → duplicates |
| 2. `newsletter send` (tdd) | list mail, headers, send loop, CLI | owner mail changed by the footer hook |
| 3. One-click door (tdd, full E2E) | one-click 200, GET 303, gate pair | proxy pair too wide |
| 4. Ops, docs, seam sweep (impl) | wrapper mode, unit, trigger, lists, intro, runbook | trigger leaking into Friday exit |
| 5. E2E chain (e2e) | sign-up → list mail → one-click → gone | spec touching shared E2E state |

**Prerequisites:** S-06 and S-07 shipped (done); no owner step before ship.
**Estimated effort:** ~5 implement sessions; phase 4 the largest.

## Open Risks & Assumptions

- Provider handling of a 200 one-click answer is unverified until the first real list send (post-ship `[human]` row).
- Until H-179 (Tuesday timer) is enabled, subscribers get Friday only.
- Two throttled Friday runs leave the rest unsent; after 36 h they miss that edition.

## Success Criteria (Summary)

- A confirmed subscriber receives the edition once, with a working footer link and one-click unsubscribe.
- The owner's Friday/Tuesday mail, exit and alarms are byte-identical; a list failure mails one alert of its own.
- No address ever appears in a journal line; rollback to the previous image stays silent and safe.
