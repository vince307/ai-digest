# tester-request-form — Plan Brief

> Full plan: [`plan.md`](plan.md) · Research: [`research.md`](research.md) · Change: [`change.md`](change.md)

## What & Why

PRD v4 FR-026: a logged-out visitor sends a „chcę testować” request from the landing; it reaches hello@ariom.cloud in a
fixed template, behind the same bot protection and hourly limit as the S-07 newsletter sign-up. Today the block is a
`mailto:` link that opens the visitor's mail program; FR-026 replaces it.

## Starting Point

- S-07 built the shared guard `src/core/portal/public-form.ts` (bounded body, Origin rule, honeypot, per-process
  window — 10-minute windows only) and the door pattern `src/core/newsletter/door.ts` `handleSubscribe`.
- The landing's `.beta-contact` block in `src/app/landing/newsletter.tsx` is a mailto; the E2E spec
  `signal-landing.anon.spec.ts` asserts it.
- Every portal failure word must be counted by the daily `faults=` ERE (emitters scan) and read by `ssh ad-ops runs`.

## Desired End State

The block holds a form (address, optional note ≤ 500 chars, consent, hidden honeypot). `POST /api/tester-request`
validates like the sign-up, allows 5 accepted requests per hour per process, and sends one mail synchronously:
`To: hello@ariom.cloud`, `From: MAIL_FROM`, `Reply-To:` the visitor, subject „AI Digest — zgłoszenie do testów”. The
journal word `tester_request=…` never carries an address; `failed`/`uncertain` raise the daily alarm count.

## Key Decisions Made

| Decision | Chosen | Rejected | Why |
|---|---|---|---|
| Send timing `[human-review]` | synchronous, 502 on certain failure, 202 on lost reply | 202 + `after()` (change.md d7) | fixed recipient = no oracle; `after()` failure loses the request silently |
| Hourly cap `[human-review]` | 5 accepted / 60 min / process, per-kind window in `public-form.ts` | persistent cap in a store | no store, no addresses kept; restarts rare and not external |
| Recipient | server constant `TESTER_INBOX` | env variable; `PORTAL_LOGIN_EMAIL` | PRD names the address; no owner config step |
| Mailto `[human-review]` | removed, address only as plain text in noscript/limit/error lines | keep as fallback link | FR-026 „Było: zwykły link mailowy” |
| SMTP word | no `rejected`; `RCPT TO` refusal is `failed` | newsletter-style `rejected` | recipient is ours |
| Stage classifier | moved to `smtp.ts` as `smtpStage`, shared | second copy | one classifier for both doors |
| Phases | 4 (research's route and form phases merged) | 5 | the route has no caller before the form; one E2E gate fewer |

## Scope

In: window kind, mail module, door, journal seam, route + gate, landing form + CSS, E2E fixes and new spec,
`ad-ops-root` word, runbook § 16, AGENTS.md, seam sweep.
Out: store/migration, owner view, guest auto-invite, newsletter opt-in, `readBoundedBody` refactor of owner routes
(re-armed follow-up, Trigger S-08), `landingRewrite`.

## Architecture / Approach

Door function with injected env/clock/transport (`src/core/tester/door.ts`), a two-line route shell, a client leaf
`tester-form.tsx` over client-safe `src/lib/tester-request.ts` (landing import guard), mail through the existing
`createTransport` with bounded timeouts.

## Phases at a Glance

| # | Phase | Driver | Full e2e |
|---|---|---|---|
| 1 | Core — hour window, tester mail, door and journal seam | tdd | no |
| 2 | Open route, gate and the landing form | impl | yes |
| 3 | Ops reader, docs and the seam sweep | impl | no |
| 4 | Browser proof of the tester request | e2e | yes |

Prerequisites: S-07 shipped (yes). Estimated effort: small–medium; no migration; one authorised reinstall at ship
(`ad-ops-root`).

## Open Risks & Assumptions

- A bot passing the Origin check can spend the 5 hourly slots; visible as `tester_request=capped`.
- A lost reply answers 202 though the mail may be missing; counted as `uncertain` in `faults=`.
- E2E may submit at most 4 valid requests per run (one process, 5/h window).

## Success Criteria (Summary)

Local gate green per phase (full E2E in phases 2 and 4: baseline + 3), deliberate breaks proven, CI ops-check and e2e
green at ship, owner accepts the copy, the cap, the sync send and the mailto removal, and the first real request
arrives in production with no address in the journal.
