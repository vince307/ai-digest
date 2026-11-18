# Adresy digestu i mail testowy — Plan Brief

> Full plan: `context/changes/digest-recipients-test-mail/plan.md`
> Research: `context/changes/digest-recipients-test-mail/research.md`

## What & Why

Roadmap S-09 (FR-013): the owner sets where the Friday digest goes on `/settings` and sends a test mail, while the login
address stays a server-only setting. Today `send` mails exactly one address, `MAIL_TO` from `secrets.env`.

## Starting Point

`settings.db` (S-07) is a key/value store the engine already reads through a never-throwing effective read
(`effectiveSummariseConfig`); the share composer already parses and mails several recipients (`parseRecipients`,
`sendShare`). `MAIL_TO` is also the alert address for `notify-failure` and `check-mail`.

## Desired End State

A card „Adresy digestu” stores the list; the Friday `send` mails all stored addresses in one message and says so with
counts only; a store fault still mails `MAIL_TO` but alerts. „Wyślij mail testowy” (portal) and `pnpm run test-mail`
(CLI) run one operation; the previous image keeps working unchanged after a rollback.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
|---|---|---|---|
| Storage | key `digest_recipients` in `settings`, comma-joined, re-validated on read | no migration, rollback-safe like the pool keys | Research |
| `MAIL_TO` | stays required: fallback digest address and alert address | alerts must not depend on a portal-editable store | Research |
| Send shape | one mail, all in `To`; partial rejection → marked sent, ` rejected=<n>`, exit 1 | keeps the per-week marker; no duplicate on retry | Research |
| Store fault | mail `MAIL_TO`, `store=` word, exit ≥ 1, Friday reason `recipients-store` | as loud as `settings-store` | Research |
| Test-mail transport | portal's SMTP copy, copy says so; CLI proves any env it runs with | no spool grammar change or reinstall dependency | Research |
| Portal fallback | portal test needs a saved list (`fallback: "none"`); CLI falls back to `MAIL_TO` | portal never sees `MAIL_TO`; E2E behaves like production | Plan |
| Cap | 5 test mails per Warsaw day, key `test_mail_day`, refusals not counted | bounds portal-triggered mail without a migration | Research |
| Follow-ups | filters-prompts-model 11 (one transaction) and 13 (log words) folded in | same files, triggers met | Research |
| Extra reason | `recipients-rejected` for a partial Friday send | one grep, records why the alert fired | Plan |

## Scope

**In scope:** store + operations + effective read; `send` on the list; test-mail operation, cap, compose (G3), CLI
`test-mail`, `settings set-recipients|default-recipients`; `/settings` card (G1, G2) and three Server Actions; Friday
reasons, `ad-ops-root` words; runbook §§ 7, 15, 16 and AGENTS.md; E2E through the SMTP sink.

**Out of scope:** moving the login or alert address; spool kind for an engine-path test; `Bcc`/per-address mails;
share-composer prefill; resend/forward; recipients history table; backup meta key.

## Architecture / Approach

`settings.db` key → `effectiveRecipients` (engine, FR-014) → `runSend`; `setRecipients`/`resetRecipients` and
`sendTestMail` in `src/core/settings/` are the only operations, called by the CLI and by Server Actions behind
`requireSession` (FR-015). Every log word is fixed or a count; every address is redacted.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Store, effective read, `send` on the list (tdd) | the Friday digest goes to the stored list | an address leaking into a line; byte drift of week lines |
| 2. Test-mail operation, cap, CLI (tdd) | one operation, every result word | cap consumed by refusals; portal falling back to `MAIL_TO` |
| 3. `/settings` card and actions (impl, full e2e) | the owner's UI with honest copy | form losing typed text; core imported into a client leaf |
| 4. Wrapper/ops words, runbook, seam sweep (tdd) | Friday reasons, journal word, docs | wrapper grep misfiring on an old image |
| 5. E2E (e2e, full e2e) | browser proof through the SMTP sink | shared `settings.db` state between specs |

**Prerequisites:** S-06 and S-07 done; branch `feat/digest-recipients-test-mail`.
**Estimated effort:** ~5 implementation steps plus review, visual gate and ship.

## Open Risks & Assumptions

- The portal test proves the portal's SMTP copy only; the daily `check-mail` covers the Friday copy's connect/AUTH.
- `To` exposes the list to each recipient; owner to confirm (`[human]` 3.5).
- Until `deploy/` is reinstalled, Friday alerts fire without a recorded reason and `test_mail=` lines are cut.

## Success Criteria (Summary)

- A list saved on `/settings` receives the next Friday digest; nothing in any log names an address.
- „Wyślij mail testowy” reaches every saved address and reports partial, cap and failure honestly.
- Rolling back the image leaves the digest going to `MAIL_TO` with no error.
