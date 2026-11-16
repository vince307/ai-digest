# chat-share-obs-fixes — Plan Brief

> Full plan: `context/changes/chat-share-obs-fixes/plan.md`
> Research: `context/changes/chat-share-obs-fixes/research.md`

## What & Why

Close the 15 in-scope findings of audit 2026-11-16_0609 (PR #81) before the owner puts the chat token into
`portal.env`: a usage warning must never pause chat (OB-111), a share mail some recipients never got must never read as
fully sent (OB-135), and every chat, share and `/sources` failure must leave a fixed-word journal line and a named UI
state instead of „Nie udało się…”. Readiness and the Friday check must tell „chat disabled because …” and a broken
`chat.db`/`share.db` from „fine”.

## Starting Point

Production runs `8603f6f` with chat and share dark (no token). `agent.ts` pauses on any non-`allowed` rate-limit event;
`sendShare` reads only `messageId`; turn/share/sources catches flatten errors to `unavailable`/`failed kind=unknown`;
readiness prints a bare `chat=disabled` and no store probes; the client ignores `reason`/`until` and HTTP 401.

## Desired End State

Warning → turn continues, line says `limit_status=allowed_warning`; rejected → pause with `limit_type=`/`until=` and „(do
HH:MM)” in the UI. Partial send → row `sent` + `reason='partial'`, accepted addresses only, line
`share_send=partial … accepted= rejected=`, UI „do {a} z {n} adresów”. Every failure line has `cause=` or ` | Name CODE`.
Readiness: `chat=disabled reason= bin=`, `chat_db=`, `share_db=` (informational); Friday alarms `chat-db`, `share-db`,
`chat-config`.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Limit rule | pause only on `rejected` | Owner decision 2026-11-16 overrides PRD v2 „bliski wyczerpania”; `[human]` row to amend the PRD | Research + owner |
| Partial send | `sent` + `reason='partial'`, recipients = accepted, rejected list only in the action result | No migration, old image still reads the row | Research |
| Readiness facts | informational lines only; alarms in the Friday check | Any `problems=` token rolls back the deploy through `prod-verify.sh` | Research |
| `chat-config` alarm | `reason=api_key` or `bin=missing` | Image fault regardless of token; `image-smoke.sh` catches it before deploy | Research Q2 |
| Revoked token | journal cause + UI state, no escalation | No cheap way to test a token; follow-up with Trigger | Research Q1 |
| Causes | closed vocabulary from outcome path / SDK exit fields; no stderr capture | Message texts carry addresses, API text, stderr | Plan |
| Phase cut | research 3+4 merged; readiness before client; E2E last | Last impl phase carries the seam sweep, E2E after it | Plan |
| Migration | none | `shares.reason` is free TEXT; nothing must persist | Research |

## Scope

**In scope:** OB-111, OB-135, OB-112, OB-113 (adapter half), OB-114, OB-115, OB-116, OB-117, OB-125, OB-126 (journal),
OB-128, OB-136, OB-137, OB-138, OB-143; follow-ups item-chat F5, share store errors bullets 1–2, portal-sources #11
two bullets; OB-141 `smtp=<code>` ride-along; DESIGN-GAP copy G1–G7.

**Out of scope:** MEDIUM/LOW findings, OB-127, cgroup OOM read, auth escalation, rejected-list persistence, any
migration, `prod-verify.sh`/`ad-ops-root` changes, `/sources` copy, live checks.

## Architecture / Approach

Core first (adapter rule, share operation, turn/share/sources logging), then readiness and the Friday check as a
second-tier informational contract with shared fixtures for both shell parsers, then the client states over the new
results, then Playwright on the browser-level risks with the scripted fake `query` and the test SMTP sink.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. CRITICAL pair (tdd, e2e in gate) | warning continues; partial send is partial | nodemailer resolve shape (proved on real `smtp-server`) |
| 2. Cause words + store errors (tdd, e2e in gate) | `cause=`, ` \| Name CODE`, pause ordering, one-shot lines | free text leaking into lines |
| 3. Share transitions + sources journal (tdd, e2e in gate) | no stuck `sending`, draft `error`, sources tail/cause, never-throw loader | phase size |
| 4. Readiness + Friday + `deploy/` (impl, e2e in gate) | `chat=… reason= bin=`, `chat_db=`/`share_db=`, alarms, image smoke | a token slipping into `problems=` |
| 5. Client states + seam sweep (impl, e2e in gate) | G1–G7 copy, 401 → login, E2E fakes | unreachable states for the visual gate |
| 6. E2E (e2e) | warning, limit until, auth, 401, partial send specs | flaky stream timing |

**Prerequisites:** branch `feat/chat-share-obs-fixes` at `8603f6f` + docs; Docker for Phase 4.
**Estimated effort:** ~6 agent sessions; Phase 4 longest (image build).

## Open Risks & Assumptions

- SDK exit-error fields read from minified code; pinned by a fake-shaped test with `query_failed` fallback.
- After the merge the order is fixed: verified deploy → reinstall `deploy/` → token → first live turn (`[human]` rows).
- Partial send is never tested live (no real recipient rejection).

## Success Criteria (Summary)

- The day the token goes in, a warning does not pause chat and a real limit names its end.
- A partially delivered share never reads as fully sent, in the UI or the journal.
- Every chat/share/sources failure is diagnosable from `ssh ad-ops runs` and the Friday check without any value leaking.
