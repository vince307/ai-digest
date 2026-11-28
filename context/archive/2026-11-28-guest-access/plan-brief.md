# guest-access — Plan Brief

> Full plan: `context/changes/guest-access/plan.md`
> Research: `context/changes/guest-access/research.md`

## What & Why

S-02 of M-3: the owner invites a guest by e-mail address, disables and removes them; the guest activates access with
the first link, logs in and browses the item list and item pages. Everything else (dashboard, sources, settings,
manual run, digest addresses, chat, team summary) stays owner-only and refuses a guest at the server (PRD v4 FR-021,
FR-022, FR-029, FR-015). It is the door S-03 (guest chat in a pool) walks through.

## Starting Point

One owner account, no role anywhere: `portal.db` sessions carry no person, `requireSession` checks only „a live
session” on 6 pages, 4 routes and 20 actions, the login form has no address field and always mails the owner, the
link throttle and token voiding are global, and the journal's caller class counts any cookie as the owner.

## Desired End State

An owner page `/guests` lists guests (zaproszony / aktywny / wygasło / wyłączony, last login, history) with invite,
re-invite, disable/enable and remove. The invitation link works once for 7 days; later the guest types their address
on `/login`. A guest sees only „Materiały” and item pages without chat; owner pages redirect to `/items`, owner
actions refuse, owner API routes answer 403. A scan test fails on any unguarded owner entry. No guest address ever
appears in the journal. The owner's login and every owner view are unchanged.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Where guest state lives | new optional `data/guests.db`, own track | a `portal.db` migration would lock the owner out on rollback (`DB_TOO_NEW`) | Research |
| Backup of guest addresses | deferred to S-07 `[human-review]` | one file-set change with subscribers; departs from the PRD's literal line | Research / Plan |
| Identity | separate guest cookie name | caller class stays store-free; guests never count as owner | Research |
| Owner login | empty field = today's path byte-for-byte | FR-029 and `auth.setup.ts` | Research |
| Enumeration | typed address always answers „sent”, work in `after()` `[human-review]` | no membership leak by reply or timing | Research |
| Numbers | 7-day invite; 3/15 min, 10/24 h per guest; 30/24 h global; 10 guests `[human-review]` | PRD gives no numbers | Research / Plan |
| Guards | `requireOwner` / `requireReader` / `routeSession`, `requireSession` removed | a name that reads „any session” is a trap for later slices | Plan |
| Guest on owner surfaces | pages → `/items`, routes → 403, proxy redirect as defence in depth | server refusal everywhere, not hidden UI | Research |
| Guest store faults | existing `… db error` words, no readiness line | a guest fault must never enter `ready` | Plan |
| `/guests` placement | own page modelled on `/sources` (DESIGN-GAP 2) | guests are people, not configuration | Research / Plan |

## Scope

**In scope:** guests store and track; invite/reinvite/disable/enable/remove/list operations, invitation mail, CLI
`pnpm run guests`; guest login by link and typed address with per-guest limits; role gate on every page, route and
action; role-aware nav; item page without chat for a guest; `/guests` owner view; `caller=guest`, `role=` and
`guest_admin=` journal words, `ad-ops-root` word; docs; E2E guest path.

**Out of scope:** guest chat, threads, pool, self-only share (S-03); backing up `guests.db` (S-07); any change to
`portal.db`, the owner cookie or the owner's throttle; a guest error threshold; self-registration.

## Architecture / Approach

`sessionRole` resolves the owner cookie against `portal.db` first, then the guest cookie against `guests.db` (active
guests only), fail closed. Pages, routes and Server Actions call `requireOwner` / `requireReader` / `routeSession`;
the proxy adds a guest redirect. Login: the empty field keeps the owner path; a typed address is routed in `after()`
to the owner bucket, a guest bucket plus mail, or nothing. Confirm tries the owner store first, then the guest store,
and sets the matching cookie. `/guests` and the CLI call the same `src/core/guests/operations.ts`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Guest store and track (tdd) | `guests.db`, derived states, buckets, tokens, sessions, login log | state rules at the expiry bound |
| 2. Operations, invite mail, CLI (tdd) | one operation set for portal and CLI | an address leaking into a line |
| 3. Login core, caller class (tdd, full E2E) | address routing, guest confirm, `sessionRole`, `caller=guest` | owner path drifting from today |
| 4. Role gate (tdd, full E2E) | guards on every page/route/action, scan test, proxy redirect | a missed owner entry point |
| 5. Login door, role nav, item page (tdd, full E2E) | address field, guest cookie, `AppShell` `role`, no chat for a guest | owner login drifting from today |
| 6. `/guests` view, journal word, docs/ops sweep (impl, full E2E) | owner management UI, `guest_admin=`, `ad-ops-root`, runbook | copy is a DESIGN-GAP proposal |
| 7. Guest path in the browser (e2e) | GA-E1…GA-E5 through the SMTP sink | sink mail matching by `To:` |

(Plan-review F1 split the former Phase 4; see `reviews/plan-review.md`.)

**Prerequisites:** branch `feat/guest-access` at `f328da7`; S-01 merged (`49cbffa`).
**Estimated effort:** ~7 phase sessions plus review and ship.

## Open Risks & Assumptions

- `AppShell` takes the role as a prop from each page's guard (no cookie read in the shell, no nav flash).
- A guest whose mail failed sees „sent” (by design); the owner sees `failed` in the journal.
- Guest `request_error` lines raise the owner's `portal_errors` count.

## Success Criteria (Summary)

- A real guest is invited, activates, logs in by address and is refused on every owner surface (row 6.4).
- The owner's login, views and E2E suite are unchanged; rollback to `49cbffa` keeps the owner working.
- No guest address in any journal line; the scan test guards every later slice.
