<!-- PLAN-REVIEW-REPORT -->
# Plan Review: demo-account Implementation Plan

- **Plan**: context/changes/demo-account/plan.md
- **Mode**: Deep (code checked inline by the reviewer, no sub-agent)
- **Date**: 2026-12-04
- **Verdict**: REVISE → SOUND after the fixes below (applied in plan.md)
- **Findings**: 2 critical, 4 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING (F1) |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F2, F3, F4) |
| Plan Completeness | WARNING (F5, F6) |

## Grounding

Grounding: 8/8 paths ✓ (`src/app/session.ts`, `src/core/portal/login.ts`, `src/proxy.ts`, `src/core/portal/gate.ts`,
`src/app/role-guard-scan.test.ts`, `src/app/settings/settings-props.ts`, `src/app/items/[id]/reader-chat.ts`,
`deploy/ops/ad-ops-root`), 9/9 symbols ✓ (`requireOwner`, `requireReader`, `routeSession`, `chatForRole`, `navLinks`,
`sessionRole`, `confirmLoginLink`, `composeDigestMail` `footer?`, `stripOwnerSections`, `latestSent`, two
`LOGIN_TOKEN_TTL_MIN` in `portal-auth.ts`/`guests.ts`), brief↔plan ✓. Progress↔Phase 1:1 (python: P1 6+2, P2 7+1,
P3 8+1, P4 7+2, P5 7+8, P6 3+2), every phase opens with `Driver:`, `Driver why:`, `Full e2e in phase gate:`; no
checkbox in a phase body.

## Security check (step prompt a–f), against the code

- **(a) owner actions and routes refuse demo — PASS.** `requireOwner` redirects any `role !== "owner"` to `/items`;
  `routeSession("owner")` answers 403 for any non-owner; the plan edits neither. Every `"use server"` file
  (`settings`, `sources`, `guests`, `dashboard/manual-actions`, `items/[id]/chat`, `items/[id]/share`, `login`,
  `logout`) is scan-enforced. No route uses `routeSession("reader")` today (grep), so widening `reader` to demo opens
  nothing.
- **(b) no new reachable entry outside the scan — PASS.** New entries: four pages to `VIEWER_PAGES`,
  `sendDemoSampleAction` to `DEMO_ACTIONS`, `api/demo/request/route.ts` to `OPEN_ROUTES`, `removeDemoContactAction`
  as owner; root `layout.tsx` is the only layout. The tightened page rule needs one exemption (F5).
- **(c) server-side redaction covers every private field — PASS.** Checked the types the pages actually serialise:
  `RecipientsView.text` (recipient addresses), `PromptView.text` (prompt body; `VersionView` carries no text),
  `PoolView.today.costUsd`, `usage-card.tsx` USD, `manual-wire.ts` `log`, `chatProps` (threads, `usage-meter`
  USD), `guestsProps` addresses; `SubscribersView` is counts only; `readEngineStatus`/`readRunStatus`/
  `readManualStatus` carry no address (grep). Demo leads: owner-only section, demo variant tested (row 5.3).
- **(d) public door — PASS after F4.** Order type → size → body → switch → config → honeypot → Origin → consent →
  address → window → store mirrors `tester/door.ts`/`newsletter/door.ts`; durable caps 3/address, 10 global per 24 h
  bound arbitrary-address mail to 10/day; a capped request now writes nothing (F4).
- **(e) sample only to the confirmed address — PASS after F3.** The address comes only from the session row; the
  plan's `contactId` parameter vs `sessionContact(sessionToken)` was inconsistent and is fixed.
- **(f) no intermediate leak — PASS.** Phases 2–3: `chatForRole` is `role === "owner"`, `navLinks` filters every
  non-owner to `/items`, the four pages keep `requireOwner` (redirects demo) behind `demoRedirect` = `guestRedirect`.
  Phase 4 switches guard, redirect and props in one commit; even an early-narrowed `demoRedirect` would hit
  `requireOwner` and leak nothing.

## Rollback

- Previous image `ce38697` + `demo.db` present: never opened (no `demo` name in its `src/core/db`, `portal`,
  `proxy.ts`; row 1.7). Demo cookie: `sessionRole` reads only the owner and guest cookies → logged out. PASS.
- Old `deploy/` + new image: no `demo-prune` (retention a day late); readiness `demo_db=`/`demo=` match no case of
  `ad-ops-root` `portal_ready` (`db=*` needs the line to start with `db=`; the store case list is explicit) — row 3.5
  proves both parsers. PASS.
- Previous image + new `deploy/`: advisory `demo-prune` daily (newsletter precedent), Known risks. PASS.

## Follow-ups whose trigger names this slice

- `guest-access` #5, #6: taken (phases 2, 1). #4, #7: carried with reason. OK.
- `audit-s09-fixes` #1 (route edit): not fired — no route edited, guards unchanged. Convincing.
- `audit-m3-fixes` „next change to `public-form.ts`”: **fires** (phase 3 `WindowKind`); the plan said „carried” but did
  not re-arm it → F6.
- `portal-client-errors` #9 „a new portal route”: fires literally; `ROUTE_PATTERNS` is page patterns, no new page →
  re-armed with the same trigger (F6).

## Findings

### F1 — DemoStrip cannot be rendered by AppShell on the four viewer pages

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Phase 4 §1
- **Detail**: The plan has `AppShell` render `DemoStrip` for demo. `src/app/page.tsx`, `sources/page.tsx`,
  `settings/page.tsx`, `guests/page.tsx` all render `<AppShell role="owner">` statically, outside their Suspense and
  before the guard; the role is known only inside `Dashboard`/`Sources`/`Settings`/`Guests`. As written the strip (and
  phase 5's sample control in it) never shows on four of six pages. Moving `AppShell` inside the guard (items-page
  pattern) would spread `guest-access` #4's empty-nav fallback to the owner's four pages.
- **Fix**: render `DemoStrip` from each page's guarded component; `AppShell` keeps the static `role="owner"` on the four
  viewer pages (owner nav = demo nav), only its `role` type changes.
- **Decision**: FIXED (plan Phase 4 §1 „Placement”)

### F2 — E2E server-refusal proof of Server Actions was vacuous

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 6 §1 „Refusals”, row 6.2
- **Detail**: Phase 4 makes `readOnly` leaves bind no action; phase 6 then removes `disabled` on the demo page and
  submits. Nothing reaches the server, so the row stays green with `requireOwner` removed — the plan's own deliberate
  break (6.2, `addSourceAction`) could never go red.
- **Fix**: load the owner's page (action bound), swap the context cookies for the demo cookie only, submit; assert
  unchanged state read back as the owner and the redirect to `/items`.
- **Decision**: FIXED (plan Phase 6 Contract)

### F3 — Sample address source inconsistent (contactId vs session token)

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5 §1
- **Detail**: `sendDemoSample({…contactId…})` but „the address from `sessionContact` of the session row”, and
  `sessionContact` takes a session token. Left open, an implementer could pass an id from elsewhere.
- **Fix**: the action passes `requireDemo()`'s `Session.cookie.value`; `sendDemoSample` resolves contact and address
  through `sessionContact`; null → `refused reason=session`. Row 5.1 extended.
- **Decision**: FIXED

### F4 — A capped link request still wrote the contact

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 §1 `requestLink`
- **Detail**: „upsert the contact with `consent_at = now`, count, insert” stores a third party's address with consent
  even when the request is refused; the intent says the contact is written only past every check.
- **Fix**: look up, count, and write only when not capped; row 1.1 gains „a capped request writes no row”.
- **Decision**: FIXED

### F5 — Tightened page rule would fail on `WeekLabel`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 §3
- **Detail**: `src/app/page.tsx` `WeekLabel` is an async component calling `isoWeek` from `src/core` without a guard;
  the new rule as worded reports it on the real tree, leaving the implementer to guess (guarding it would make the
  owner's static week label dynamic).
- **Fix**: explicit `PURE_COMPONENTS` entry with a reason. Also named: `sessionRole`'s early `return null` on an
  absent/invalid guest cookie must fall through to the demo lookup (fault still null).
- **Decision**: FIXED

### F6 — Fired follow-ups not re-armed

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 5 §3 follow-ups file
- **Detail**: `audit-m3-fixes` „next change to `public-form.ts`” fires on phase 3's `WindowKind` and
  `portal-client-errors` #9 „a new portal route” fires literally; the plan carries both silently, so their triggers
  would be consumed.
- **Fix**: phase 5's `follow-ups/review-fixes.md` re-arms both with reasons.
- **Decision**: FIXED

### F7 — Component tests outside the Vitest include

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 §2, Phase 5 §1
- **Detail**: `vitest.config.ts` includes `src/core`, `src/app`, `src/lib`, `deploy`, `scripts` — not
  `src/components`. A `demo-strip.test.ts` beside the component would never run.
- **Fix**: tests under `src/app/shell/` (the `action-toast.test.ts` precedent); noted in plan.
- **Decision**: FIXED

### F8 — E2E also bounded by the per-process demo window

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Known risks
- **Detail**: `windowAllows("demo")` 10 per 10 min per process counts the whole suite's passing demo requests (~7).
- **Fix**: Known risks entry.
- **Decision**: FIXED (recorded)

### F9 — Phase 4 size

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Lean Execution
- **Location**: Phase 4
- **Detail**: Three components, thirteen `readOnly` leaves, four builders and the example chat: at the limit for one
  agent but not clearly over; F1's fix removes a page restructure that would have grown it. Phase 5 is broad but each
  part follows an existing pattern. Not split.
- **Fix**: Known risks names the only safe split (per page group, each group opened in its redaction commit).
- **Decision**: ACCEPTED

### F10 — Driver and E2E lines

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: all phases
- **Detail**: Checked: P1 tdd/no (store + CLI + wrapper, no rendered change), P2 tdd/yes (proxy and session
  change every page's gate), P3 tdd/yes (landing UI, open pair), P4 impl/yes (existing leaves), P5 impl/yes (UI +
  sweep), P6 e2e/yes after the sweep. All right; no change.
- **Decision**: DISMISSED (no issue)

## Product decisions vs PRD

Decisions 2 (retention from last entry), 3 (backup out, against D16 default wording), 4 (door behind `PORTAL_DEMO`),
6 (switch gates entries only), 7 (429 per-address „full”) are each tagged `[human-review]` and named in row 5.9; none
is clearly wrong against PRD v4 FR-030–FR-033 / OQ6. Decision 10 (certain failure frees the slot) is consistent with
FR-032. Nothing overturned.

VERDICT: PROCEED — approach sound and security invariants hold against the code; two critical plan defects (strip placement, vacuous E2E action refusal) and four warnings fixed in plan.md.
