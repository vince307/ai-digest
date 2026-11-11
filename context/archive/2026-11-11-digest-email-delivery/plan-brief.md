# Digest e-mail delivery and explicit re-send (S-06) — Plan Brief

> Full plan: `context/changes/digest-email-delivery/plan.md`
> Research: `context/changes/digest-email-delivery/research.md`

## What & Why

The author should receive the same weekly digest by e-mail as HTML (PRD FR-010, US-01) and re-send a chosen week only
by an explicit command (FR-011). A repeated or interrupted automatic run must never send twice (test-plan #6), and
mailbox credentials must never leak to output or the repo (test-plan #7).

## Starting Point

`pnpm run build-digest` writes `digest/<YYYY>-W<ww>.md` and records `digests` (with an unused `sent_at`) and
`digest_items`. No HTML, no SMTP, no send command; a same-week rebuild appends to the week's file.

## Desired End State

`pnpm run send` mails the current week once (HTML via markdown-it with HTML disabled + the Markdown as plain text,
subject `AI Digest W45 — 3 warto obejrzeć`); a second run says `already sent`; `send <YYYY-Www>` re-sends any built
week. A sent week takes no new items. Without the six SMTP/MAIL variables `send` exits 2 naming them, so production
stays inactive until the owner adds them on the server.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| HTML renderer | markdown-it `html: false` (not `marked`) | Escapes raw HTML and refuses `javascript:` links without a sanitiser | Research |
| Libraries | nodemailer 10.3.1, markdown-it 15.0.3, dev smtp-server 3.21.3 | Old enough for pnpm's guard; one nodemailer copy | Research |
| Idempotency | `send_started_at` marker (migration 0006) before SMTP, `sent_at` after | Automatic path at-most-once across crashes | Research |
| Marker clear rule | `verify()` before the marker catches connect/login failures; after it only an explicit 4xx/5xx reply or a pre-payload code clears; every `CONN`-tagged socket error keeps it | Only certain non-delivery may be retried automatically; nodemailer tags post-`DATA` socket errors `CONN` (plan-review F1) | Plan + review |
| Current week not built | Automatic `send` exits 1 | A run-state failure for S-07, not a configuration error | Plan |
| Empty week | Sent | The author sees the run is alive | Plan |
| Recipient | One validated `MAIL_TO` | Personal digest | Plan |
| Subject count | Parsed from the stored file's summary line | Mail and file come from the same bytes | Research |
| Sent week | Claims nothing, file untouched; items go to next week | Sent mail and file stay equal | Research |
| Older unsent week | Reported, sent only by `send <week>` | No stale automatic mail | Research |
| Config | Fail closed on six env names, no enable flag | Missing credentials are the off switch | Change |

## Scope

**In scope:** composition module, migration 0006 + store methods, sent-week guard in `build-digest`, `send [<week>]`
command with TLS, error classification and redaction, `.env.example`, `AGENTS.md`, `deploy/README.md` § 7, image
smoke check (+ observability #14 fix), follow-ups #1, #2, #7, #8 (markdown) closed, live check on a copied DB.

**Out of scope:** scheduler and chained run (S-07), send history, recipient lists, `render.ts` changes (failed-item
retries #7 carried), any real SMTP or credential.

## Architecture / Approach

`send` reads config (fail closed) → opens the DB → picks the week → reads the stored Markdown → `composeDigestMail`
(subject, text, HTML) → `verify()` the SMTP login → in one immediate transaction re-reads the file, composes again and sets `send_started_at` → nodemailer over STARTTLS/465 → writes
`sent_at`. Errors are classified to clear or keep the marker and printed through `describeError` with a value
redactor. Tests talk to `smtp-server` on 127.0.0.1:0.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Dependencies and mail composition (tdd) | Pins, `composeDigestMail`, escaping end to end | pnpm silently adding a release-age exclude |
| 2. Send state and sent-week rule (tdd) | Migration 0006 with populated-v5 proof, store methods, build guard | Losing an item at the sent-week boundary |
| 3. `send [<week>]` over SMTP (tdd) | Fail-closed command, at-most-once, re-send, redaction | Duplicate send after an interruption; secret in output |
| 4. Ops, docs, image, live check (impl) | Env/runbook docs, image smoke, follow-ups, live fake-SMTP check | Image missing a dependency; doc drift |

**Prerequisites:** S-05 and S-08 merged (done); Docker for the image phase.
**Estimated effort:** ~4 sessions, one per phase.

## Open Risks & Assumptions

- An uncertain week (crash after `DATA`) needs `send <week>` by hand; S-07's failure mail must say so.
- Inbox vs spam is unprovable by the run: `[human]` check after the owner activates sending.
- Older weeks built since S-05 show up as `unsent older week` and are never sent automatically.

## Success Criteria (Summary)

- Against a fake SMTP server: two automatic runs send one mail; an interruption never causes a second automatic
  send; `send <week>` re-sends; no secret value appears in output; raw HTML in a title is escaped in the mail.
- The image builds and its smoke shows `send` failing closed without configuration.
- The owner can activate production sending by following the `[human]` row without reading code.
