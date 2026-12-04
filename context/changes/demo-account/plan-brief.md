# demo-account — Plan Brief

> Full plan: `context/changes/demo-account/plan.md`
> Research: `context/changes/demo-account/research.md`

## What & Why

S-10 of M-3 (PRD v4 US-04, FR-030–FR-033): a prospective client enters a read-only demo of the real portal on their
own — a mailed link to an address given with consent — sees the dashboard, items, sources, settings and guests page
without any private value, and can mail themselves the latest edition once a day. The owner sees the leads and a
weekly counter. The risk is security: demo must never change anything and never see an address, a USD amount, prompt
text, the owner's chat or the run log — enforced on the server.

## Starting Point

Two roles today (owner, guest) with four guards (`requireOwner`, `requireReader`, `routeSession`, the proxy) and the
`role-guard-scan.test.ts` net; every owner Server Action and route already refuses any non-owner. Private values reach
the browser through server props builders (settings, guests, usage, manual run, chat). People stores follow the
`guests.db` pattern; public doors share `public-form.ts`.

## Desired End State

With `PORTAL_DEMO=1` the landing shows „Wypróbuj demo”; a link confirms on `/login/verify` into a 7-day demo cookie;
the demo sees the five owner pages with a `.demo-strip` banner, disabled controls captioned „W demo tylko podgląd”,
example rows „przykład”, a static example chat, and none of the private values in HTML or RSC payload; „Wyślij mi
próbkę” mails the latest sent edition to the confirmed address. The owner has „Kontakty demo” on `/guests` and „Demo: N
nowych w 7 dni” on „Przegląd”; `pnpm run demo` and a daily `demo-prune` step keep 12-month retention.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Store | `data/demo.db`, own track `demo-migrations/0001` | a `guests-migrations/0002` breaks guest login on the previous image | Research |
| Login | reuse `/login/verify`; third lookup in `confirmLoginLink`; own cookie, 7 days | no new confirm page; precedence owner > guest > demo | Research |
| Guards | new `requireViewer` (pages) and `requireDemo` (sample); `requireOwner`/`routeSession` untouched | every existing write and route keeps refusing demo with no edit | Research |
| Redaction | role-shaped props in server builders + serialisation tests (both sides) | client-leaf props ship in the RSC payload | Research |
| No leak in between | phase 2 treats demo like a guest; phase 4 opens pages with their redaction | no commit exposes an unredacted page | Plan |
| Door | `POST /api/demo/request` (+ `GET` open state), durable limits 3/10 per 24 h, 429 „full” | FR-030 wants the visible message; per-process windows don't survive restarts | Plan `[human-review]` |
| Go-live switch | `PORTAL_DEMO=1` in `portal.env`, landing block hidden by a client fetch | OQ6: first real entry waits for the owner's consent text; landing is static | Plan `[human-review]` |
| Retention | 12 months from the last entry; unconfirmed addresses 7 days | each entry renews consent | Plan `[human-review]` |
| Backup | `demo.db` out of the people backup for now | avoids regex widening and a home-device step mid-run | Research `[human-review]` |
| Sample | sync Server Action; session's address only; failed doesn't consume the slot, uncertain does | the demo sees the true result; no duplicate on doubt | Plan |
| Owner side | contacts on `/guests`, tile in its own row under `MetricStrip` | no new nav link; strip is a fixed 4-cell grid | Research |

## Scope

**In scope:** store + CLI + daily prune; third role, cookie, guards, gate, scan (+ follow-ups guest-access #5, #6);
public door, link mail, switch, landing block, readiness lines; read-only views with redaction; sample; owner contacts
and tile; journal/ops words; docs; E2E.

**Out of scope:** demo backup; any owner route edit (`readBoundedBody` swap stays carried); chat/pool for demo (S-03
forward note); `ssh ad-ops status` keys or alarms for `demo_db`; new owner nav link.

## Architecture / Approach

Store (`src/core/db/demo.ts`) → operations (`src/core/demo/`) used by the CLI, the door and the portal → session layer
(`sessionRole`, three cookies) → gate (`demoRedirect`, open pair) → pages guarded by `requireViewer` whose builders take
the role and return demo types without private fields → leaves with `readOnly` → the sample action guarded by
`requireDemo`. Server refusals are the barrier; the disabled UI is presentation.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Store, operations, CLI, prune (tdd) | `demo.db`, limits, consume, prune, `pnpm run demo`, `demo-prune` step | limit edges; rollback of the wrapper step |
| 2. Third role and guard net (tdd, e2e) | cookie, confirm, `requireViewer`/`requireDemo`, proxy, scan | precedence and fail-closed |
| 3. Door, mail, switch, landing (tdd, e2e) | public entry with consent and „full” copy | check order, Origin, enumeration |
| 4. Read-only views + redaction (impl, e2e) | strip, five pages, 13 leaves read-only, example chat | a private value left in props |
| 5. Sample, owner side, ops, sweep (impl, e2e) | sample mail, contacts, tile, words, docs | address taken from input; deploy/ words |
| 6. E2E journeys and refusals (e2e) | browser proof incl. HTML/RSC markers and bypassed forms | demo link budget (10) per run |

**Prerequisites:** S-02 and S-08 shipped (yes); branch `feat/demo-account` from `ce38697`.
**Estimated effort:** ~6 implement sessions; deploy + `deploy/` reinstall at ship.

## Open Risks & Assumptions

- Owner must accept the consent text before setting the switch (row 5.14); until then nobody can enter.
- A per-address „full” answer leaks that an address was used today (PRD literal; decision 7).
- Rollback to `ce38697` with the new wrapper mails a daily `demo-prune` advisory until roll-forward.
- 12 DESIGN-GAP copy proposals await the owner (row 5.9).

## Success Criteria (Summary)

- A stranger enters through the landing, sees the real portal read-only, and no seeded private marker appears in any
  page the demo receives; every write is refused even with the UI bypassed.
- The sample reaches only the confirmed address within the limits.
- The owner sees and removes demo contacts and the 7-day counter.
