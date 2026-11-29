# newsletter-signup — Plan Brief

> Full plan: `context/changes/newsletter-signup/plan.md`
> Research: `context/changes/newsletter-signup/research.md`

## What & Why

A logged-out visitor signs up for the digest on the landing, confirms by a mailed link and leaves by one link (PRD v4
US-03, FR-025 sign-up half); the owner sees confirmed and pending counts and removes one typed address (FR-028). The
list is the precondition for S-08 (sending editions to subscribers) and the form guard is reused by S-09.

## Starting Point

The landing newsletter block is a disabled fieldset with a „Wkrótce” note, pinned by tests. The only logged-out write
is `POST /api/client-error`. Tokens are hashed random values spent atomically; separate stores follow the `guests.db`
pattern. The backup leaves `guests.db` out and fails on a newer optional store.

## Desired End State

The landing form works and answers the same „Zgłoszenie przyjęte…” for every address. The mail's confirm and „To nie
ja — usuń” links open pages that change nothing until their button POSTs. `/settings` section 07 „Subskrybenci” shows
two counts and removes a typed address. `pnpm run newsletter counts|remove|prune` is the CLI twin, run nightly for
retention. `guests.db` and `newsletter.db` enter the backup once the owner enables it.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Store | Separate `data/newsletter.db`, own track, created by the first write | The previous image never opens it; `ai-digest.db` stays at track 8 | Research |
| Tokens `[human-review]` | Confirm hashed (7 days), unsubscribe raw per row | No server secret; S-08 must put the unsubscribe link into every mail | Research |
| GET never mutates | Page + form POST for confirm and unsubscribe, `303` back | Mail scanners prefetch GETs | Research |
| Same answer | `202` for new, pending, quiet and confirmed; address-independent caps before the lookup; mail in `after()` | No enumeration oracle by status or timing | Research + Plan |
| Bot protection | Honeypot, required consent, JSON-only, exact Origin, double opt-in | No third-party CAPTCHA | Research |
| Caps `[human-review]` | 10/10 min per process, 1/address/24 h, 20/24 h global, 50 pending, `SUBSCRIBER_CAP` 50 | PRD OQ4's proposal; the global cap guards the shared mailbox | Research |
| Page states | `invalid` for expired+unknown, `done` for ok+unknown | No oracle on token existence; the journal keeps the detail | Plan |
| No-JS | Submit disabled until hydration, noscript note | A no-JS post would hit the JSON route's raw `415` | Plan |
| Owner view `[human-review]` | `/settings` section 07 | Mail recipients live there; kickers 01–06 stay | Research |
| Retention | Prune on write + daily `newsletter prune`, advisory on failure | 7-day bound holds without visitors | Research |
| Backup `[human-review]` | Opt-in by root-owned `/opt/ai-digest/backup-people`, flag `AI_DIGEST_BACKUP_PEOPLE=1` | The owner copies the Pi script first, so the nightly pull never breaks | Research + Plan |

## Scope

**In scope:** store and CLI, public door (gate predicate, three routes, two pages), landing form, owner section,
retention step, people backup opt-in, `too_new` skip for optional stores, journal words and seam, docs, E2E.

**Out of scope:** list mail and `List-Unsubscribe` (S-08), the tester form (S-09), CAPTCHA, IP limits, a suppression
list, an address list in the portal, a readiness line, refactoring the four old `readBoundedBody` copies.

## Architecture / Approach

Landing client leaf → `POST /api/newsletter/subscribe` (shared guard `src/core/portal/public-form.ts`) →
`src/core/newsletter/operations.ts` → `src/core/db/newsletter.ts`; the mail goes in `after()`. Mailed links →
`/newsletter/{confirm,unsubscribe}` pages (no store import) → form POST → route → operation → `303` with a state word.
The owner's section and the CLI call the same operations. The proxy opens exactly five path/method pairs.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Store, rules, operations, CLI (`tdd`, e2e no) | List, tokens, caps, prune, confirmation mail, `pnpm run newsletter` | Cap order leaking address state |
| 2. Public door (`tdd`, e2e yes) | `newsletterOpen`, three routes, two pages, scan lists | An open path wider than listed |
| 3. Landing form (`impl`, e2e yes) | Working form, `ALLOWED` entry, test rewrites, F7 case | Landing graph reaching `src/core` |
| 4. `/settings` section 07 (`impl`, e2e yes) | Counts and removal by typed address | An address rendered or logged |
| 5. Ops, backup, seam, docs (`impl`, e2e no) | Prune step, people backup opt-in, pull regex, words, runbook | Breaking the nightly pull |
| 6. Browser proof (`e2e`, e2e yes) | Public flow and owner removal specs | Process window across the suite |

**Prerequisites:** S-06 shipped (main `77c14f9`); no new secret; `portal.env` already holds `SMTP_*`, `MAIL_FROM`,
`PORTAL_PUBLIC_URL`.
**Estimated effort:** ~6 phase sessions plus review and ship.

## Open Risks & Assumptions

- Caddy forwards `Origin` unchanged (documentation default); the first real sign-up row proves it.
- A bot can close the process window for 10 minutes; a failed confirmation mail blocks that address for 24 h.
- Copy for DESIGN-GAPs 1–5 is ours until the owner accepts it (`[human]` rows).

## Success Criteria (Summary)

- A real visitor signs up, confirms and unsubscribes in production with no address in any log line.
- The owner sees the counts and removes one address on `/settings`.
- The nightly backup keeps passing before and after the owner enables the people backup.
