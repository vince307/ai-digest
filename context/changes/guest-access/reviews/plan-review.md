<!-- PLAN-REVIEW-REPORT -->
# Plan Review: guest-access Implementation Plan

- **Plan**: `context/changes/guest-access/plan.md`
- **Mode**: Deep (claims checked against the code inline; no sub-agent, the claims were narrow enough to read directly)
- **Date**: 2026-11-28
- **Verdict**: REVISE → SOUND after the fixes below (applied to `plan.md` and `plan-brief.md` by this step)
- **Findings**: 3 critical, 5 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F5) |
| Blind Spots | FAIL → fixed (F2, F4, F6, F7, F8) |
| Plan Completeness | FAIL → fixed (F1, F3) |

## Grounding

Paths 8/8 ✓ (`src/app/session.ts`, `src/proxy.ts`, `src/core/portal/login.ts`, `src/core/portal/caller.ts`,
`src/components/reading-desk/nav.ts`, `src/app/login/actions.ts`, `src/app/guard-action-scan.test.ts`,
`src/core/run-backup.ts`); symbols 9/9 ✓ (`requireSession`, `hasSession`, `readSessionCookie`, `requestLoginLink`,
`confirmLoginLink`, `callerFromCookieHeader`, `NAV_LINKS`, `redactor`, `SESSION_DAYS`/`LINK_LIMITS`); brief↔plan ✓
(brief updated for the split).

**Entry-point inventory, enumerated independently** (`find src/app -name page.tsx|route.ts`, `grep -rn "use server" src`):
9 pages (owner 4: `page.tsx`, `items/[id]/share`, `settings`, `sources`; reader 2: `items`, `items/[id]`; open 3:
`landing`, `login`, `login/verify`); 7 routes (owner 4: `api/items/[id]/chat`, `api/items/[id]/share`,
`api/settings/preview`, `api/manual-run`; open 3: `api/health`, `api/health/ready`, `api/client-error`); 7 `"use server"`
files, all file-level, 22 exports = 19 owner (settings 9, sources 2, manual 1, chat 4, share 3) + `logout` + `requestLink`
+ `confirmLogin`; no inline `"use server"` anywhere in `src/`. **Matches the plan's owner/reader/open lists exactly; no
missed entry point.** `AppShell` is rendered by the owner/reader pages, `not-found.tsx` and `items/item-not-found.tsx`;
`error.tsx` is a client boundary without it.

**Security checks.** Owner path: `requestLoginLink` untouched for the empty field, owner bucket and `LINK_LIMITS`
unchanged (FR-029) ✓ — plus the whitespace rule (F7). Enumeration: typed address always answers `sent`, work in `after()`,
guest throttle invisible ✓. Replay: guest token one-time in an `immediate` transaction, guest and owner tokens/sessions in
separate stores, a guest session value under the owner cookie name fails `findSession` in `portal.db` ✓. Journal: no
address in any planned line, except the inherited `login_link send failed` tail (F4, fixed). Proxy redirect is a second
layer, guards are per entry ✓. Landing rewrite and `/api/health*` untouched ✓ (F8 makes the `signedIn` meaning explicit).
**Rollback to `49cbffa`:** the previous image has no `guests` track and never opens `data/guests.db`; its
`callerFromCookieHeader` matches only the two exact session cookie names (`NAMES`), and its proxy reads only
`sessionCookieName`, so a guest cookie is ignored (guest → `/login`, classed `anon`) ✓. `run-backup.ts` names files
explicitly, so `guests.db` stays out of the snapshot and the wrapper/Pi regexes ✓.

**Follow-ups whose `Trigger:` names this slice**: none (every `Trigger: S-02` in the archive is M-2's
`run-and-source-status` and is closed; `owner-login-link` #7 „next change to src/proxy.ts” is already closed;
`plan-usage-meter` items name S-03). The fired-by-edit ones (`portal-landing-page` #4, `signal-portal-settings` #6) are
in the plan; `landing-gates` F3 stays unfired.

## Findings

### F1 — Phase 4 too wide for one fresh agent

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: former Phase 4 „Portal login and the role gate”
- **Detail**: it carried 19 actions + 6 pages + 4 routes + logout + proxy + nav + `AppShell` + item page + login form +
  confirm cookie + a new scan test and five action-test files — exactly the width the run's step prompt names as the
  split line.
- **Fix**: split into Phase 4 „Role gate on every entry point” (guards, scan test, routes, proxy, logout; `tdd`, full
  E2E) and Phase 5 „Guest login door, role nav and the item page” (address field, guest cookie, `AppShell` `role`, chat-less
  item page; `tdd`, full E2E). Old 5 → 6, old 6 → 7 (7 phases). Progress renumbered (49 rows); every `[human]`/row
  reference in the body, decisions and testing strategy updated.
- **Decision**: FIXED

### F2 — Role-guard scan would pass on several new unguarded entry shapes

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 § Scan test
- **Detail**: the planned scan read only file-level `"use server"` files under `src/app`, matched only `export async
  function`, checked routes per file, never required reader pages to call `requireReader`, and ignored other App Router
  files. A later slice adding an inline Server Action in a component, an `export const x = async` action, an unguarded
  second method in a guarded route, a `layout.tsx` reading data, or a reader page dropping its guard would stay green.
- **Fix**: scan all of `src/`; report any non-file-level `"use server"`; refuse any export form other than `export async
  function` in a server file; per-method route check; reader pages must call `requireReader`; unknown `layout|template|
  default|metadata-route` files reported unless in `SPECIAL_OK`; the fixture proves each shape.
- **Decision**: FIXED

### F3 — Wrong phase-gate lines: Phase 3 breaks the typecheck and edits a login action with E2E off; Phase 1 edits the E2E seed with E2E off

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 § Confirm and session role; Phase 1 § Image, seed, docs
- **Detail**: Phase 3 changes `confirmLoginLink`'s result shape, but `src/app/login/actions.ts` `confirmLogin` reads
  `result.ok`/`result.sessionToken` — the phase cannot pass `tsc` without editing a `/login/verify` Server Action, which
  the owner's E2E login runs through, yet it said `Full e2e in phase gate: no`. Phase 1 edited
  `tests/e2e/support/engine-seed.ts` (the first project of every E2E run) with E2E off, so a broken seed would surface
  three phases later.
- **Fix**: Phase 3 makes the one forced edit explicit (`confirmLogin` keeps the owner cookie for `role=owner`, answers
  `invalid` for `role=guest` until Phase 5) and flips to `Full e2e in phase gate: yes`; the seed edit moves to Phase 7.
  Drivers re-checked: 1–5 `tdd` (nothing exists, rows can fail first), 6 `impl` (last impl, seam sweep), 7 `e2e` last ✓.
- **Decision**: FIXED

### F4 — Guest address can reach the journal through the inherited send-failure tail

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 § Link request by address
- **Detail**: `requestLoginLink` logs `login_link send failed` with `tail: redact("<name>: <message>")`; SMTP refusals
  typically echo the recipient. Reusing it for a guest relies on `redactor` matching the exact string the server echoes
  (it misses e.g. an IDN/punycode or quoted-local-part form). PRD guardrail: a guest address never in the journal.
- **Fix**: the guest path logs the `code=/response=/command=` detail only, no tail; test row with an echoed address in
  any case.
- **Decision**: FIXED

### F5 — Nav in its own Suspense boundary would flash the reader set for the owner

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architectural Fitness
- **Location**: former Phase 4 § Shell nav (now Phase 5)
- **Detail**: every page already resolves the role in its guard; reading cookies again inside `AppShell` under Cache
  Components needs a Suspense boundary whose fallback (the reader set) the owner sees on every navigation — a visible
  FR-029 change, and the plan itself listed it as a risk.
- **Fix**: `AppShell` takes a required `role` prop from each page's guard; `not-found.tsx` resolves it in its existing
  Suspense (fault → reader set). The former primary/ADAPT pair is inverted.
- **Decision**: FIXED

### F6 — Guest session lifetime never named

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 store / Phase 3 confirm
- **Detail**: `guest_sessions.expires_at` exists but no number; the implementer would guess.
- **Fix**: `GUEST_SESSION_DAYS = 30` (today's `SESSION_DAYS`), added to the `[human]` numbers row 7.5.
- **Decision**: FIXED

### F7 — Whitespace-only address field would silently drop the owner's link

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5 § Login and confirm
- **Detail**: „empty field” was undefined; a stray space would take the typed path → `ignored`, owner sees „sent”, no
  mail.
- **Fix**: absent, empty or `trim() === ""` → today's path byte-for-byte; deliberate-break row.
- **Decision**: FIXED

### F8 — `signedIn` semantics in the proxy left implicit

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 § Proxy
- **Detail**: `landingRewrite(pathname, method, signedIn)` is called with today's owner-only `signedIn`; if left
  owner-only, a guest's `GET /` would get the landing instead of `/items`, and `/login` for a guest needs a one-hop rule.
- **Fix**: `signedIn = role !== null`, guest `/login` → `/items` in one hop, test and deliberate-break rows.
- **Decision**: FIXED

### F9 — Global guest ceiling is spendable by anyone; `after()` loss; CLI invite on the server

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 `GUEST_LINK_LIMITS`; Phase 2 CLI
- **Detail**: typing guest addresses can exhaust the 30/24 h guest ceiling (owner unaffected); `after()` work dies with
  the process; `PORTAL_PUBLIC_URL` lives in `portal.env`, not the engine env.
- **Fix**: `## Known risks` in plan.md for the first two; runbook § 16 (Phase 6) names the server invocation of
  `pnpm run guests invite` with `portal.env`, and the CLI states which subcommands need no mail variables.
- **Decision**: FIXED (recorded)

### F10 — Backup deferral departs from PRD § Kompatybilność danych

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: § Autonomous decisions „Backup of guests.db deferred to S-07”
- **Detail**: PRD line „Adresy subskrybentów i gości trafiają do kopii zapasowej” (owner 2026-11-28). Not clearly
  wrong: one file-set change with S-07 in the same run, a loss costs re-inviting ≤ 10 people, the restore note and the
  `Trigger: S-07` follow-up are planned. Not overturned; `[human-review]` and `[human]` row 7.7 (blocks: S-07) already
  name it. Recorded under `## Known risks`.
- **Decision**: ACCEPTED

VERDICT: PROCEED — approach is sound and the entry-point inventory is complete; the three critical findings (Phase 4 width, scan coverage, phase-gate lines) and five warnings are fixed in plan.md.
