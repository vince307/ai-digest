<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: guest-access (S-02)

- **Plan**: context/changes/guest-access/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6, 7
- **Date**: 2026-11-29
- **Verdict**: NEEDS ATTENTION (no CRITICAL; two WARNINGs fixed here, two WARNINGs queued as follow-ups)
- **Findings**: 0 critical, 4 warnings, 5 observations

Reviewed by the `/10x-impl-review` step of run `2026-11-28-m3` (autonomous; triage decided in place, contract rule 1).
Plan-drift read by a subagent over every phase's „Changes Required”; the security review, suites, breaks and the
migration proof were run in this step. No lessons file exists.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

## Suites (observed in this step; contract baseline main 49cbffa: unit 211 files / 4029 tests, e2e 115)

| gate | result |
|---|---|
| `pnpm lint && pnpm format:check` | OK (both before and after the fixes) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| Vitest full on `44f9abd` (branch head, before fixes) | 224 files / 4206 tests = baseline + 13 files / + 177 tests (224 − 211 = 13; 4206 − 4029 = 177), matches the handoff |
| Vitest full after the fix commit | 224 files / 4208 tests = baseline + 13 files / + 179 tests (+2 over the branch head: the F1 row in `guests.test.ts`, the F2 row in `src/app/login/actions.test.ts`); lint, format:check, typegen + tsc, build, smoke 3100 re-run OK on the final tree |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, OK (9 PASS, `portal-local: ok`) |
| `pnpm exec playwright test` (after the fixes) | 120 passed in 2.0 min = baseline 115 + 5 (GA-E1…GA-E5), with the F2 fix and its URL assertion; ports 3100–3103 empty before and after |

## Security review

Every entry point enumerated by hand (not only by the scan test):

| kind | entry | guard at the server |
|---|---|---|
| owner pages (5) | `page.tsx` (dashboard), `sources/page.tsx`, `settings/page.tsx`, `guests/page.tsx`, `items/[id]/share/page.tsx` | `requireOwner()` (guest → `redirect("/items")`) |
| reader pages (2) | `items/page.tsx`, `items/[id]/page.tsx` | `requireReader()`; the item page builds the chat pane only through `chatForRole(role, …)`, so `chatProps` (owner threads) never runs for a guest |
| open pages (3) | `login`, `login/verify`, `landing` | none by design (landing reads no data, `landing-imports.test.ts`) |
| owner routes (4) | `api/items/[id]/chat` POST, `api/items/[id]/share` POST, `api/settings/preview` POST, `api/manual-run` GET | `routeSession("owner")` → 401 none / 403 guest |
| open routes (3) | `api/health`, `api/health/ready`, `api/client-error` | unchanged; no store with guest data |
| owner Server Actions (24) | settings 9, sources 2, manual 1, chat 4, share 3, guests 5 | first statement `await requireOwner()` (checked with awk over every `export async function` of every `"use server"` file) |
| reader / open actions | `logout` (`requireReader()`), `requestLink`, `confirmLogin` | as planned |
| inline `"use server"` | none in `src/` | — |

- Guest cookie against owner surfaces: E2E GA-E3 (live server, real guest cookie: `/`, `/sources`, `/settings`, `/guests`,
  `/items/<id>/share` end on `/items`; `POST /api/items/<id>/chat` → 403); unit rows in each `actions.test.ts` ("refuses a
  guest … before the operation"), `session.test.ts`, the route tests. Proxy redirect is defence in depth only.
- Replay / expiry / disable / remove: tokens are stored as SHA-256 hashes, spent in one `immediate` transaction
  (`consumeGuestToken`: `used_at IS NULL`, token expiry, guest not disabled, invitation not expired); sessions resolve only
  joined to `state = 'active'` (`findGuestSession`); `setDisabled` deletes sessions and voids tokens in one transaction;
  `deleteGuest` cascades (FK on in `openDatabase`). GA-E5 proves a disabled guest's next navigation lands on `/login`.
- Session fixation: the session token is always minted server-side at confirm (`newToken`), never taken from the client.
- Enumeration: a typed address always answers `sent` at once, the work runs in `after()` (`requestLink`); unknown,
  disabled, expired, malformed → `ignored role=none`, nothing stored, nothing sent, and `openGuests` never creates
  `guests.db` for an anonymous request. GA-E4 shows the same status and no mail for `SEED_UNKNOWN_ADDRESS`.
- Limits: per guest 3 / 15 min and 10 / 24 h, global guest ceiling 30 / 24 h (`guestLinkAllowed`), counted on issue
  (`recordGuestLinkRequest`); owner throttle untouched.
- FR-029 owner door: `requestLink` with `address.trim() === ""` calls today's `requestLoginLink` (now a thin wrapper of
  `requestOwnerLink(…, "")`, so the line is byte-equal `portal: login_link result=<w>`); owner confirm line unchanged
  (` role=guest` only for a guest); owner cookie name, attributes and `portal.db` track unchanged.
- CSRF: the new Server Actions are ordinary Next Server Actions like every other action of the repo (Next's Origin check);
  `sameSite: "lax"` on the guest cookie, as the owner's.
- Open redirect: `confirmLogin` still goes through `safeNextPath`; the guest link builder uses `safeNextPath` and
  `encodeURIComponent`.
- Address in logs: every new `portal:` format string carries fixed words; error tails go through `describeDbError` (name and
  code only, never the message); a guest SMTP failure logs `code/response/command` and no tail; `guest_admin=` lines carry no
  id or address; `ad-ops-root` `cmd_runs` only gains the `guest_admin=` word and cuts free text (test row asserts no
  address); `guests list` (operator stdout) is the only address printer and is not an `ad-ops` command.
- Rollback: `git grep "guests\|ai_digest_guest" 49cbffa -- src` is empty: main never opens `guests.db` and does not know the
  guest cookie name, so its proxy treats a guest as logged out (redirect to `/login`, no 500).
- Hook bypass: none (no `--no-verify`, no harness edit in the branch).

## Migration proof (temporary file, scratchpad root, `tsx`)

`withGuestsRead` on an absent file → `{ok:false,state:"none"}`, file not created; `openGuestsWriter` → created at
`user_version 1`; insert one guest, close, re-open → `user_version 1`, 1 row (0001 idempotent); raw `user_version = 2` →
reader `unavailable`, writer refused `DB_TOO_NEW`.

## Deliberate breaks re-executed in this step

| break | result | restored |
|---|---|---|
| `requireOwner()` removed from `startManualRun` (`src/app/dashboard/manual-actions.ts`) | `role-guard-scan.test.ts` red twice (`app/dashboard/manual-actions.ts: startManualRun` reported; owner actions 23 < 24) and `manual-actions.test.ts` „refuses a guest or a visitor before anything else” red. Meta: a different action than the implementer broke; the scan names the symbol, the behavioural row proves the refusal | `git checkout` |
| Phase 1 RED re-check: `ON DELETE CASCADE` dropped from `guest_sessions` | `guests.test.ts` „removing a guest cascades tokens, sessions, link requests and logins” red | `git checkout` |
| Phase 1: the invitation-expiry check in `consumeGuestToken` removed | **stayed green** in all of `src/core` (136 files) → F1; new row red under the break, green restored | `git checkout` |
| E2E: F2 production fix absent (`confirmLogin` back to `redirect(safeNextPath(next))`), spec with the new URL assertion | `GA-E2` red: `expect(page).toHaveURL(/\/items$/)` received `http://127.0.0.1:3102/`; GA-E3…E5 did not run (serial). Meta: proves the new assertion catches the address-bar bug, not a selector | fix re-applied, full gate re-run |

## Findings

### F1 — Invitation-expiry guard in `consumeGuestToken` was untested

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: src/core/db/guests.ts `consumeGuestToken`; src/core/db/guests.test.ts
- **Detail**: Plan row 1.4 claims "refuses … an expired invitation". The only row used the invite token itself, whose own
  `expires_at` equals the invitation bound, so removing the separate `invited && now > invite_expires_at` check left every
  test green. The guard matters for a 15-minute login token issued just before an invited guest's invitation expires.
- **Fix**: New row „refuses a still-valid login token of an invited guest once the invitation has expired” (token issued 5 min before the bound, consumed 1 ms after it).
- **Decision**: FIXED (red under the break, green restored)

### F2 — Guest login left the address bar at `/`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/app/login/actions.ts `confirmLogin`; tests/e2e/guest-access.spec.ts GA-E2
- **Detail**: The follow-up found by GA-E2 (`Trigger: S-03 | impl-review`): a guest confirm redirected to `next` = `/`, the
  proxy answered with `/items`, the URL stayed `/`.
- **Fix**: `confirmLogin` sends a guest whose `next` is `/` to `/items` (owner unchanged); unit row in `src/app/login/actions.test.ts`; GA-E2 asserts `toHaveURL(/\/items$/)` again.
- **Decision**: FIXED

### F3 — Owner nav on the item list and item page is empty during loading

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: src/app/items/page.tsx `Items`, src/app/items/[id]/page.tsx `ItemPage`, src/components/reading-desk/app-shell.tsx `AppShell` (`role: NavRole | null`)
- **Detail**: Plan Phase 5 said "no nav Suspense; the owner's nav never flickers (FR-029)". The two reader pages moved
  `AppShell` inside `Suspense`, and the fallback renders `role={null}` (shell without links), so the owner sees an empty nav
  until the guard resolves. No data risk; a visible change of the owner's two most used views.
- **Fix A ⭐ Recommended**: Judge it in the visual gate (next step) and, if visible, follow up (S-03 touches the same pages).
  - Strength: the visual gate is the step that sees it; the alternatives each show the wrong set to someone.
  - Tradeoff: the owner may see a short empty nav until then.
  - Confidence: MED — depends on how long the guard takes under PPR.
  - Blind spot: not measured at 400 px.
- **Fix B**: Fallback with the guest set („Materiały” only), which is never wrong for a guest and a subset for the owner.
  - Strength: no empty nav.
  - Tradeoff: still a flicker for the owner (fewer links, then four).
  - Confidence: MED.
  - Blind spot: none significant.
- **Decision**: DEFERRED → `follow-ups/review-fixes.md` (Trigger: visual gate | S-03)

### F4 — Role-guard scan's page rule is looser than planned

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Pattern Consistency
- **Location**: src/app/role-guard-scan.test.ts (page rule (3); `SPECIAL_FILE`)
- **Detail**: Plan rule (3) wanted the guard "in its default export before any other await"; the test accepts the guard
  regex anywhere in the file (its fixture `app/d/page.tsx` guarded only in an inner component passes on purpose, because
  the reader pages guard inside their Suspense child). A page with one guarded component and a second unguarded data
  component would pass. `not-found`/`error`/`global-error` are skipped by name, not listed by path in `SPECIAL_OK`. Every
  page today is correctly guarded (hand enumeration above).
- **Fix**: Require the guard in every async server component of a `page.tsx` that calls a `src/core` reader (or forbid a second async component), and list the boundary files by path.
- **Decision**: DEFERRED → `follow-ups/review-fixes.md` (Trigger: S-03, which adds guest surfaces)

### F5 — Dead and duplicated helpers left by the phases

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/session.ts `readSessionCookie` (no caller but its test); src/core/db/guests.ts `findGuestByAddress` (no caller, uses `new Date()`), `LOGIN_TOKEN_TTL_MIN` (also in `db/portal-auth.ts`); src/components/reading-desk/nav.ts `NavRole` = src/app/session.ts `Role`; owner-address `.trim().toLowerCase()` in both `login.ts` `requestLinkForAddress` and `guests/operations.ts` `inviteGuest`; `request-error.ts` inline caller union instead of `Caller`.
- **Detail**: Seam leftovers of a phase-by-phase build; no behaviour at stake.
- **Fix**: One cleanup pass (follow-up).
- **Decision**: RECORDED → follow-up

### F6 — `src/core/guests/test-support.ts` ships beside production code

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/core/guests/test-support.ts
- **Detail**: An `smtp-server` helper (dev dependency) under `src/core`, imported only by tests. Not traced into the portal bundle (nothing imports it); in the engine image it is an unused file.
- **Fix**: Move beside the tests or rename to a `*.test-support.ts` excluded from the image if the image ever type-checks `src/core`.
- **Decision**: RECORDED

### F7 — Small contract deviations

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/run-guests.ts `reportOp`; src/app/guests/actions.ts `idOf` callers; playwright.config.ts project `guests`
- **Detail**: CLI exits 2 on a failed store (header comment says so; plan said 1 for `failed`); an unparseable id in
  reinvite/disable/enable/remove answers `not_found` with no `guest_admin=` line; project `guests` depends on `manual`
  (serial order; `setup` reached transitively) instead of `setup`.
- **Fix**: none needed; documented here.
- **Decision**: RECORDED

### F8 — Owner cookie wins on a shared browser

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/portal/login.ts `sessionRole`; src/app/login/actions.ts `confirmLogin`
- **Detail**: A guest confirming in a browser that already holds a live owner session stays the owner there (owner wins,
  planned); confirming one role does not clear the other cookie (logout clears both). Only reachable on the owner's own
  device; no escalation path for a guest.
- **Fix**: none.
- **Decision**: ACCEPTED (plan decision „identity by cookie name”)

### F9 — Accepted risks carried

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/db/guests.ts `guestLinkAllowed`; src/app/login/actions.ts `requestLink`
- **Detail**: Plan § Known risks: the 30 / 24 h global ceiling can be spent by anyone typing guest addresses (owner bucket
  unaffected); `after()` work is lost on a process exit. Unchanged.
- **Decision**: ACCEPTED (plan-review F9)

## Manual rows

- 6.10 `[reviewer]` seam sweep: done here (F5, F6 recorded; AGENTS.md guest bullet, runbook §§ 16–17 and the `ad-ops-root`
  word list match the code; follow-ups file present) → ticked.
- 1.7, 6.11, 7.8 `[reviewer] (CI at ship)`: left open for ship; each names its job and regex (`image` `^PASS: guests track in
  the image$`, `ops-check` `^ALL PASSED$`, `e2e` `^\s+[0-9]+ passed`, expected baseline + 5 = 120).
- `[human]` 5.5, 6.8, 7.4–7.7 and `[visual]` 5.6, 6.9: pending (visual gate next; human rows at Step 6).

MERGE: CLEAR — no CRITICAL; every owner page, route and Server Action refuses a guest at the server (hand enumeration, scan, unit and E2E), no address reaches a log line, the migration is proven forward-only and invisible to 49cbffa; F1 and F2 fixed, F3 and F4 queued with triggers.
