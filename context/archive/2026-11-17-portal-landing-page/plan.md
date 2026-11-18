# portal-landing-page Implementation Plan

## Overview

A visitor without a session who opens `/` sees a static "wizytówka" of AI Digest (what it is, how it works in three
steps, a „Zaloguj” link to `/login`); the signed-in owner still sees the dashboard „Przegląd” at `/`. Owner decision
2026-11-16 (`change.md`). The landing reads no database and imports nothing from `src/core/**`. Mechanism: the proxy
rewrites a logged-out `GET|HEAD /` to a separate static route; `src/app/page.tsx` `Home` is untouched (research § 3,
option B).

## Current State Analysis

- `src/proxy.ts` `proxy` computes `signedIn` (cookie + `hasSession`, reads `portal.db`), passes `/login` (or sends a
  signed-in visitor to `/`), passes every signed-in request (after `itemRouteDecision`), passes `OPEN_PATHS`, answers
  401 on `/api` and `/api/*`, and redirects everything else with a 307 to `/login` (for `next === "/"`) or
  `/login?next=…`. No method check. The `OPEN_PATHS` comment says "Everything else needs a live session".
- `src/app/page.tsx` `Home` = `AppShell` + `<Suspense>` holes (`WeekLabel`, `Dashboard` with `requireSession`,
  `readEngineStatus`, `readRunStatus`). Under Cache Components a session read inside the page must sit behind
  `<Suspense>` (Next docs `02-guides/authentication-with-cache-components.md` § Step 2), so a branch inside `Home` would
  make both audiences request-time and keep the engine readers in the logged-out module graph (research § 2, rejected).
- Precedent for a proxy rewrite and a pure, table-tested proxy decision: `src/core/status/item-route.ts`
  `itemRouteDecision` + `ITEM_MISSING_PATH` (rewrite with `request.nextUrl.clone()`).
- The old `/` → `/login` redirect is asserted in five places that must change with the wiring: `tests/e2e/auth.setup.ts`
  (`goto("/")` → `toHaveURL(/\/login$/)`, a dependency of every signed-in project),
  `tests/e2e/run-and-source-status.anon.spec.ts` (raw 307 on `/`), `tests/e2e/portal-boundary.anon.spec.ts`
  (stale-cookie replay on `/` → `/login$`), `scripts/portal-local.sh` smoke ("PASS: / redirects to /login") and
  `scripts/image-smoke.sh` (client line `root …`, `grep -qx 'root 307 login'`, run only by the `ci-local` `image` job).
- Design: no landing view on the board (2026-11-14) or in `designs/docs/SCREENS.md` → DESIGN-GAP (layout and copy). The
  nearest pattern is `## Login /login`: the quiet single-column frame of `src/app/login/page.tsx` and the card surface
  of `src/app/login/login-form.tsx` `LoginForm`. Copy is limited to the sourced lines in `change.md` § Design sources.
- `context/foundation/lessons.md` does not exist (checked) → no lesson applies to any phase.
- `context/foundation/roadmap.md` has no item with Change ID `portal-landing-page` → roadmap untouched.

## Desired End State

- Logged-out `GET /` and `HEAD /` (any query) answer 200 with the landing; the URL stays `/`; no engine string, no
  count, no source name in the HTML; `<meta name="robots" content="noindex, nofollow">`; the stored theme applies before
  paint; no theme switch, no „Wyloguj”.
- „Zaloguj” is a link (role `link`) to `/login`.
- Logged-out `POST /` keeps the 307 to `/login`; a direct logged-out `GET /landing` keeps `/login?next=%2Flanding`;
  every other path keeps today's answer (`/items` → `/login?next=%2Fitems`, `/api/*` → 401).
- Signed-in `/` is the dashboard, unchanged; signed-in `/login` still redirects to `/`; logout still lands on `/login`.
- The logged-out `/` answer carries no shared-cache directive (`public` or `s-maxage`) in `Cache-Control`.
- `AGENTS.md`, the `src/proxy.ts` comments and both smoke scripts describe the new boundary.

### Key Discoveries:

- `src/proxy.ts` `proxy` — one new branch, after the `if (signedIn)` block and before `OPEN_PATHS`.
- `src/core/status/item-route.ts` `itemRouteDecision` / `item-route.test.ts` — the pure-decision + table-test pattern.
- Rewritten requests do not meet the proxy again (`node_modules/next/dist/server/lib/router-utils/resolve-routes.js`
  `resolveRoutes`, one `name: 'middleware'` entry; research § 3, inference) — so `/landing` needs no `OPEN_PATHS` entry.
  The E2E of Phases 2 and 3 proves it end to end (the landing renders at `/`).
- Next docs `03-api-reference/03-file-conventions/proxy.md`: Server Functions are POSTs to the route where they are
  used → the method restriction keeps `POST /` gated; `NextResponse.rewrite` propagates RSC headers.
- `src/components/ui/button.tsx` `Button` supports `asChild` (radix `Slot`) → `<Button asChild><Link href="/login">`.
- `src/app/items/item-not-found.tsx` is the only existing noindex example; the landing uses `metadata.robots` instead.
- `scripts/image-smoke.sh` `ok()` prints `PASS: <text>`; the last image log of this tree is `.ci-local/d2dbe605485e668c382ae8c23d383c4ac4ccf30c/image.log`
  (main `2f44d88` reuses it: `summary` = `reused d2dbe60… same tree`) and contains `PASS: portal / redirects to /login`,
  `PASS: portal /login renders the login screen` and `ALL PASSED`.

## What We're NOT Doing

- No change to `src/app/page.tsx` `Home`, the dashboard, `requireSession` or any engine reader.
- No other public page (`/about`, `/start`), no public deep link; `/landing` is internal (logged-out direct GET still
  redirects to login; a signed-in direct GET renders the same static page — harmless, no data, not worth a 404 branch).
- No change to `src/app/logout.ts` (logout still lands on `/login`; `portal-boundary.anon.spec.ts` pins it).
- No theme switch on the landing (matches `/login`, pinned by `tests/e2e/theme.anon.spec.ts`).
- No `deploy/` change (Caddy already sends `X-Robots-Tag "noindex, nofollow"`), no migration, no store, no `robots.txt`.
- No copy beyond `change.md` § Design sources (no tagline, feature list, author, schedule hours, counts, source names).
- No hand edit of `context/foundation/prd-v2.md` (skill-owned) — a `[human]` row instead.

## Implementation Approach

Lead with the decision as a pure function and a table test (Phase 1, unwired: wiring alone would rewrite `/` to a
route that does not exist yet). Phase 2 lands the static route, wires the proxy, and changes in the same commit every
test and smoke that asserts the old redirect, plus the docs (it is the last impl phase, so it carries the seam sweep).
Phase 3 adds the browser-level risk spec for the boundary edges over the built feature.

## Critical Implementation Details

- **Ordering in `proxy`:** the landing branch must sit after `if (signedIn) { … }` (a signed-in `/` must stay the
  dashboard) and before the final redirect; placing it before the `/login` branch is harmless but placing it before
  `signedIn` would serve the landing to the owner.
- **Rewrite URL:** clone `request.nextUrl`, set `pathname = LANDING_PATH`, clear `search` (same pattern and comment as
  the item rewrite: the standalone server's origin must stay internal). Do not carry the item-missing header.
- **Cache-Control:** set `Cache-Control: private, no-store` on the rewrite response in `proxy`, unconditionally (plan
  review F2). Next docs `02-guides/cdn-caching.md` § Cache-Control headers: a static page (no revalidation) is sent with
  `s-maxage=31536000`, and `/landing` is static by design, so the "measure, then decide" branch would always fire.
  `node_modules/next/dist/server/send-payload.js` sets the render's `Cache-Control` only `if (… !res.getHeader('Cache-Control'))`,
  and `router-server.js` applies the proxy's response headers before render, so the proxy's value wins. Measure after
  `pnpm build` with `curl -sI` on a logged-out `/` and quote the value in handoff §3; the smoke (Phase 2) pins "no
  `public`, no `s-maxage`". Why: one URL serves two audiences — a cached landing under `/` must never be shown to the
  signed-in owner (or a cached dashboard to anyone).

## Phase 1: Landing decision

Driver: tdd
Driver why: the decision function is absent and a table test over (pathname, method, signedIn) can fail first.
Full e2e in phase gate: no

### Overview

A pure function that says whether a request gets the landing, tested over every row of research § 4. Not wired yet.

### Changes Required:

#### 1. Decision module

**File**: `src/core/portal/gate.ts` (new), `src/core/portal/gate.test.ts` (new)

**Intent**: Put the one new boundary rule in a pure, testable function, like `itemRouteDecision`, so the proxy and a
later reader see it in one place.

**Contract**: `export const LANDING_PATH = "/landing"`; `export function landingRewrite(pathname: string, method: string,
signedIn: boolean): boolean` — true exactly when `!signedIn && pathname === "/" && (method === "GET" || method ===
"HEAD")`. Table rows (all must be asserted): logged-out `GET /` true; `HEAD /` true; `POST /` false; `PUT`/`OPTIONS`
`/` false; lowercase `get` false (Next hands the method upper-case; the function does not normalise); `//`, `/x`,
`/landing`, `/items`, `/login`, `/api/health` false; signed-in `GET /` false. Imports nothing.

### Success Criteria:

#### Automated Verification:

- `gate.test.ts` green over every row above, written first and seen red against a missing module
- Deliberate breaks, each red then restored: drop the method check → the `POST /` row red; `pathname.startsWith("/")`
  instead of `===` → the `/x` and `/items` rows red. Meta-check: the rows call the real exported function with literal
  inputs, so each break proves the rule, not a mock
- Gate counts: Vitest = baseline 114 files / 2441 tests + delta (handoff §3); lint, typecheck, build, smoke 3100 green
  (E2E skipped: `Full e2e in phase gate: no`); port 3100 free after

#### Manual Verification:

- [reviewer] `gate.ts` imports nothing; no other caller yet; `LANDING_PATH` is the only place the internal path is named in `src/core`

**Implementation Note**: phase commit only on the local gate (contract § Verification).

---

## Phase 2: Static landing route, proxy rewrite and the boundary tests

Driver: impl
Driver why: a rendered static page, proxy glue and the edits of existing specs and smokes that encode the boundary; browser behaviour is proven by the edited specs here and Phase 3.
Full e2e in phase gate: yes

### Overview

The landing route, the proxy branch, the import-scan test, every test and smoke that asserted the old redirect, the
docs, and the seam sweep — one commit, so `/` never changes without its tests.

### Changes Required:

#### 1. Landing page

**File**: `src/app/landing/page.tsx` (new)

**Intent**: A static server page in the `/login` frame (`main` classes of `src/app/login/page.tsx`, the card surface of
`LoginForm`), no `AppShell`, with only the sourced copy of `change.md` § Design sources: `BrandMark`; an `h1` „AI
Digest”; the "what it is" paragraph; the three steps as an ordered list (zbieranie — codziennie, YouTube i blogi;
streszczenie — Claude, po polsku, werdykt watch/skim/skip; digest — piątek, Markdown + e-mail); a „Zaloguj” link
styled as a button (`<Button asChild><Link href="/login">Zaloguj</Link></Button>`). A `DESIGN-GAP` comment at the top
names the missing board/`SCREENS.md` view and that layout and copy await the owner (`[human]` row 2.9).

**Contract**: `export const metadata` with `robots: { index: false, follow: false }` (title stays the root „AI
Digest”). No request data (no `cookies`, `headers`, `connection`, `searchParams`), so `next build` lists `/landing` as
static (`○`). Imports only `next/link`, `next` types, `src/components/ui/button`, `src/components/reading-desk/brand-mark`
(and `primitives` `Card` if used). Tokens only (`scripts/ui-literals.test.ts` covers the file automatically). Steps use
Polish copy with tool names in English (`CLAUDE.md`).

#### 2. Import scan

**File**: `src/app/landing/landing-imports.test.ts` (new)

**Intent**: Keep "Nic z danych" true after later edits: a static check that the landing's module graph reaches no
engine, session, logout or database code — directly **or through a component** (plan review F1: a denylist on direct
specifiers misses `@/components/reading-desk/item-row`, which imports `../../core/status/items`, and `AppShell`, which
imports `@/app/logout`).

**Contract**: reads every `.ts`/`.tsx` under `src/app/landing/` (excluding the test itself) and follows every local
import (`@/…` → `src/…`, relative paths; resolve `.ts`, `.tsx`, `/index.ts(x)`) transitively; fails with file:specifier
when a reached file lies under `src/core/` or under `src/app/` outside `src/app/landing/`, or when a direct specifier of
a landing file is not on the allowlist `next/link`, `next`, `react`, `@/components/ui/button`,
`@/components/reading-desk/brand-mark`, `@/components/reading-desk/primitives`. Package imports reached through those
components (`radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`) are not followed. Same file-scanning style
as `scripts/ui-literals.test.ts`.

#### 3. Proxy wiring

**File**: `src/proxy.ts`

**Intent**: After the signed-in block, `if (landingRewrite(pathname, request.method, signedIn))` rewrite to
`LANDING_PATH` (see Critical Implementation Details: clone, clear `search`, Cache-Control rule). Update the header and
`OPEN_PATHS` comments: the login flow and the loopback health endpoints pass; a logged-out `GET|HEAD /` gets the static
landing by rewrite; everything else needs a live session.

**Contract**: `proxy` decision order: `/login` → signed-in → landing → `OPEN_PATHS` → `/api` 401 → redirect. Exact `/`,
GET/HEAD only.

#### 4. Specs that asserted the old redirect

**File**: `tests/e2e/auth.setup.ts`, `tests/e2e/run-and-source-status.anon.spec.ts`, `tests/e2e/portal-boundary.anon.spec.ts`

**Intent**: `auth.setup.ts` goes to `/`, sees the landing heading, clicks the „Zaloguj” link (role `link`), lands on
`/login$`, then the unchanged login flow — covering the CTA in every run. `run-and-source-status.anon.spec.ts`: raw
`GET /` (`maxRedirects: 0`) is 200 with no `SECRETS` in the body; the page shows the landing heading and no
„Wyloguj”; test title updated to say „shows the landing”. `portal-boundary.anon.spec.ts` stale-cookie replay: URL stays
`/`, landing heading visible, no „Wyloguj”, no „Przegląd” heading; the logout assertion (`/login$`) and the other
tests unchanged.

**Contract**: role-based locators (`getByRole("heading", { name: "AI Digest", level: 1 })`, `getByRole("link", { name:
"Zaloguj" })`); no new login link requested beyond the existing setup (throttle untouched).

#### 5. Smokes

**File**: `scripts/portal-local.sh`, `scripts/image-smoke.sh`

**Intent**: `portal-local.sh` smoke: replace the "/ redirects to /login" block with `GET /` 200 containing `>Zaloguj<`
(rendered-node rule) and a `Cache-Control` without `public`/`s-maxage` (`PASS: / renders the landing`), plus `GET
/items` 307 with `location` `/login?next=%2Fitems` (`PASS: /items redirects to /login`). `image-smoke.sh`: the client
keeps the bogus session cookie on `/` but prints `root <status> <landing|no-landing>` (body has `>Zaloguj<`) and adds
`items <status> <login|no-login>` for `/items` (manual redirect); assertions `grep -qx 'root 200 landing'`
(`PASS: portal / renders the landing`) and `grep -qx 'items 307 login'` (`PASS: portal /items redirects to /login`);
the header comment's Portal checks sentence updated.

**Contract**: `scripts/portal-local.test.ts` must change with the smoke (plan review F3): its stub server
(`describe("portal-local.sh smoke reuse")`) answers `/` with a 307 and serves the login HTML with status 200 for every
other URL, so the new `/items` check would fail before the reuse branch. Stub `/` → 200 with a `>Zaloguj<` body (no
`public`/`s-maxage` header), `/items` → 307 `Location: /login?next=%2Fitems`; expectations `PASS: / renders the
landing` and `PASS: /items redirects to /login` replace `PASS: / redirects to /login`; the test still ends on
`serves another build` (exit 1).

#### 6. Docs and seam sweep

**File**: `AGENTS.md`, `src/proxy.ts`, `deploy/README.md` (only if it states the old `/` redirect)

**Intent**: `AGENTS.md` § Project Structure gate sentence ("every path except `/login` … needs a live session") and the
root-page clause name the logged-out `/` landing (`src/app/landing/`, rewrite in `src/proxy.ts`, `src/core/portal/gate.ts`);
§ Phase 2 web app "Every route except the login flow checks the session first" gains "and the static landing at `/`".
Sweep: `grep -rn "redirects to /login\|every path except\|Every route except\|Everything else needs" AGENTS.md
deploy/README.md src scripts tests` — every hit true after the change; no duplicated landing helper; no stale comment
in `proxy.ts`. Foundation docs (`prd-v2.md`, `test-stack.md`) are not edited; a stale line there becomes a follow-up in
`follow-ups/review-fixes.md` with `Trigger: next /10x-prd or /10x-e2e-setup run`.

**Contract**: prose only.

### Success Criteria:

#### Automated Verification:

- `pnpm build` lists `/landing` as static (`○`); `curl -sI` logged-out `/` on 3100 → 200, `Cache-Control` without `public`/`s-maxage` (value quoted in handoff §3)
- `landing-imports.test.ts` green; `scripts/ui-literals.test.ts` green over the new page
- Edited specs green: `pnpm exec playwright test tests/e2e/auth.setup.ts tests/e2e/run-and-source-status.anon.spec.ts tests/e2e/portal-boundary.anon.spec.ts` (with their projects)
- Smoke 3100 green with the new PASS lines; `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` (sandbox disabled) prints `PASS: portal / renders the landing`, `PASS: portal /items redirects to /login` and `ALL PASSED`
- Deliberate breaks, each red then restored: (a) remove the landing branch from `proxy` → `auth.setup.ts`, the two edited anon specs and the smoke `/` block red; (b) add `import "../session"` to the landing page → `landing-imports.test.ts` red, and separately import `@/components/reading-desk/item-row` (a component that reaches `src/core/status/`) → red; (c) swap the branch above the signed-in block → `tests/e2e/seed.spec.ts` (signed-in `/` dashboard) red. Meta-check: (a) and (c) run the built server through the real proxy, so they prove the wiring and its order, not the pure function of Phase 1
- Gate counts: Vitest = baseline 114 files / 2441 tests + delta; E2E = baseline 51 passed + delta (0 new tests, edited ones); local gate (contract § Verification) green incl. full E2E and smoke 3100; ports 3100, 3102, 3103 free after

#### Manual Verification:

- [reviewer] The landing imports nothing from `src/core/**`, no `session`/`logout`; no `AppShell`, no `ThemeToggle`; copy equals `change.md` § Design sources line by line; `DESIGN-GAP` comment present
- [human] Owner amends `context/foundation/prd-v2.md` FR-001 („cały portal jest za logowaniem”) and § Access Control Changes („bez stron publicznych”, „Niezalogowany … widzi tylko ekran logowania”) through `/10x-prd` to: whole portal behind login except the static data-free landing at `/`
- [human] Owner accepts the landing copy and layout (DESIGN-GAP: no landing view on the board or in `designs/docs/SCREENS.md`) from the visual-gate screenshots
- [reviewer] `proxy` order `/login` → signed-in → landing → `OPEN_PATHS` → `/api` → redirect; exact `/`, GET/HEAD only; rewrite clears `search`
- [reviewer] Seam sweep: `AGENTS.md` gate sentences, `src/proxy.ts` header and `OPEN_PATHS` comments, `image-smoke.sh` header comment match the code; foundation-doc stale lines recorded as follow-ups with `Trigger:`
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha> image` has `PASS: portal /login renders the login screen` and `ALL PASSED` (both seen in `--log d2dbe605485e668c382ae8c23d383c4ac4ccf30c image`, which main `2f44d88` reuses) and lines matching `^PASS: portal / renders the landing$` and `^PASS: portal /items redirects to /login$`
- [visual] Screenshots at 1280 and ~400 px: landing logged out, light and dark (stored theme); signed-in `/` still the dashboard „Przegląd”, light and dark — recorded in `reviews/visual-review.md`

**Implementation Note**: phase commit only on the full local gate (contract § Verification).

---

## Phase 3: E2E — the landing boundary

Driver: e2e
Driver why: the method gate, the internal path and the no-data promise cross routing, auth and rendered HTML; the feature is built in Phase 2 and the contract says E2E=on (test-plan § 2 has no portal risk id; risk named `portal-landing`, `portal-boundary` family).
Full e2e in phase gate: yes

### Overview

One reviewed anon spec for the boundary edges that the edited specs of Phase 2 do not cover.

### Changes Required:

#### 1. Spec

**File**: `tests/e2e/portal-landing.anon.spec.ts` (new)

**Intent**: Prove, in the browser and over HTTP, that only a logged-out `GET|HEAD /` opens and that it carries no data.

**Contract**: tests titled `portal-landing: …`, modelled on `tests/e2e/seed.spec.ts`, role-based locators, assertions
inside page regions: (1) `goto("/?x=1")` → URL path `/`, landing heading, „Zaloguj” link → click → `/login$` with
„Wyślij link logowania”; HTML free of `SEED_SOURCES`, `SEED_ITEMS` titles, `SEED_FAILURE_REASON`, `SEED_DAILY_REASON`
(`support/seed-constants.ts`); `<meta name="robots">` contains `noindex`; (2) `request.head("/")` 200;
`request.post("/", { maxRedirects: 0 })` 307 with `location` ending `/login`; (3) `request.get("/landing", {
maxRedirects: 0 })` 307 with `location` `/login?next=%2Flanding`; (4) stored `light` theme (`localStorage`
`ai-digest-theme`) → `html.light`, no theme switch, no „Wyloguj”. Requests no login link.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/portal-landing.anon.spec.ts` green (with its project dependencies)
- Deliberate breaks, each red then restored: drop the method check in `landingRewrite` → test (2) red; add `/landing` to `OPEN_PATHS` → test (3) red; hard-code one `SEED_SOURCES` name into the landing copy → test (1) red. Meta-check: (2) and (3) go through the built server's proxy, so they prove the shipped boundary, not Phase 1's unit table
- Gate counts: E2E = baseline 51 passed + Phase 2 delta + new tests; Vitest unchanged from Phase 2; local gate green incl. full E2E and smoke 3100; ports 3100, 3102, 3103 free after

#### Manual Verification:

- [reviewer] Spec follows `.claude/skills/10x-e2e/references/e2e-quality-rules.md`: one risk, role locators, no sleeps, no login link requested, no DB write

**Implementation Note**: commit the spec only after its deliberate breaks turned it red (contract § E2E).

---

## Testing Strategy

### Unit Tests:

- `src/core/portal/gate.test.ts`: the full decision table (Phase 1).
- `src/app/landing/landing-imports.test.ts`: no engine/session import (Phase 2); `scripts/ui-literals.test.ts` covers tokens.

### Integration Tests:

- Smokes: `scripts/portal-local.sh smoke 3100` (landing, Cache-Control, `/items` redirect) and `scripts/image-smoke.sh` in the image.
- E2E: `auth.setup.ts` click-through, edited anon specs (Phase 2), `portal-landing.anon.spec.ts` (Phase 3), signed-in `seed.spec.ts` unchanged.

### Manual Testing Steps:

1. Logged out, open `/` at 1280 and 400 px in light and dark; click „Zaloguj”.
2. Log in; `/` shows „Przegląd”.
3. Log out; lands on `/login`; open `/` again → landing.

## Performance Considerations

The landing is prerendered; the proxy's `hasSession` read on `/` already happens today. No new cost.

## Migration Notes

None. Rollback to the previous image re-gates `/` (redirect to `/login`); no data involved.

## References

- Research: `context/changes/portal-landing-page/research.md`
- Change identity and copy sources: `context/changes/portal-landing-page/change.md`
- Pattern: `src/core/status/item-route.ts` `itemRouteDecision`, `src/proxy.ts` item rewrite
- Frame: `src/app/login/page.tsx`, `src/app/login/login-form.tsx` `LoginForm`
- Next docs: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`, `02-guides/authentication-with-cache-components.md`, `02-guides/cdn-caching.md`
- Format example: `context/archive/2026-11-16-chat-share-obs-fixes/plan.md`

## Open Risks & Assumptions

- Rewrite non-re-entry is inferred from Next's installed source, not a doc sentence; Phase 2's E2E (`auth.setup.ts`
  reaching the landing at `/`) fails loudly if wrong.
- `HEAD /` behaviour of the standalone server on a static page is assumed 200; Phase 3 test (2) pins it.
- The shipped behaviour deviates from `prd-v2.md` FR-001 until the `[human]` amendment row is done.
- (plan review F4) A logged-out direct `GET /landing` redirects to `/login?next=%2Flanding`, so an owner who logs in
  from that URL lands on the wizytówka, not the dashboard. Harmless (static, no data, nobody links there); accepted
  rather than a `safeNextPath` special case.
- (plan review F2) The proxy's `Cache-Control` winning over the render's rests on `send-payload.js` checking for an
  existing header; the Phase 2 `curl -sI` measurement and the smoke assertion fail loudly if a Next upgrade changes it.

## Autonomous decisions

- **Decided against the PRD's literal text:** `prd-v2.md` FR-001 („cały portal jest za logowaniem”) and § Access
  Control Changes („bez stron publicznych”) — chosen: ship the owner's 2026-11-16 decision (public static `/` for a
  logged-out visitor); rejected: waiting for the PRD amendment, hand-editing the skill-owned PRD. Why: the owner's
  decision is newer and specific; only the document lags. → `[human]` row 2.8. Would change: the owner saying the
  landing must wait for `/10x-prd`.
- **DESIGN-GAP copy and layout accepted provisionally** — chosen: the `/login` frame and only the sourced lines of
  `change.md`; rejected: inventing a hero/tagline or using `AppShell`. → `[human]` row 2.9. Would change: owner copy or a
  board/`SCREENS.md` view for public pages.
- **Mechanism = proxy rewrite (research option B), `Home` untouched.** Rejected: session branch in `Home`. Why: Cache
  Components (static shell lost, engine modules in the logged-out graph). Would change: a Next where the proxy re-runs
  on rewrites.
- **Internal path `/landing`; a signed-in direct visit renders it.** Rejected: a 404 branch for signed-in `/landing`
  (more proxy code for a harmless, data-free page); a private `_` folder (not routable, cannot be a rewrite target).
  Would change: the owner wanting `/landing` hidden from the owner too.
- **GET/HEAD only; `POST /` keeps the 307.** Why: Server Actions are POSTs to their route; defence in depth over
  `requireSession`. Would change: a form on the landing.
- **Cache-Control rule: `private, no-store` set on the rewrite unconditionally; measured and quoted; the smoke pins
  the absence of `public`/`s-maxage`** (research Open Question 1; changed by plan review F2 — the docs fix a static
  page's header at `s-maxage=31536000`, so the conditional always fired). Would change: a CDN in front of the portal.
- **`auth.setup.ts` clicks through „Zaloguj”** (research Open Question 3, recommended). Rejected: `goto("/login")`.
  Why: covers the CTA every run at no throttle cost. Would change: flakiness of the click in the setup project.
- **Logout target unchanged (`/login`), no theme switch, noindex metadata** (research decisions 5, change.md 8). Would
  change: owner asking for „Wyloguj” to land on the wizytówka or for the switch on public pages.
- **Three phases (tdd → impl → e2e)** as research proposed; Phase 1 stays unwired because wiring alone would rewrite `/`
  to a missing route. Rejected: a separate docs phase (folded into Phase 2's seam sweep, the last impl phase). Would
  change: Phase 1 judged too small by plan review (then it merges into Phase 2 as its first commit).
- Skill's interactive steps (complexity confirmation, questions, phase approval, clipboard) skipped: unattended run;
  answers from research, `change.md`, handoff and the step prompt. Roadmap untouched (no item with this Change ID).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Landing decision

#### Automated

- [x] 1.1 gate.test.ts green over every decision row, written first and seen red — 9f44e45
- [x] 1.2 Deliberate breaks: method check dropped, prefix match — each red then restored — 9f44e45
- [x] 1.3 Gate counts baseline + delta; lint, typecheck, build, smoke 3100 green (E2E skipped); port free — 9f44e45

#### Manual

- [x] 1.4 [reviewer] gate.ts imports nothing; LANDING_PATH the only naming of the internal path in src/core — impl-review bb75a49

### Phase 2: Static landing route, proxy rewrite and the boundary tests

#### Automated

- [x] 2.1 Build lists /landing static; logged-out / is 200 with no public/s-maxage Cache-Control — c4918f9
- [x] 2.2 landing-imports.test.ts and ui-literals.test.ts green — c4918f9
- [x] 2.3 Edited specs green: auth.setup, run-and-source-status.anon, portal-boundary.anon — c4918f9
- [x] 2.4 Smoke 3100 new PASS lines; image built and image-smoke.sh ALL PASSED with the landing and /items lines — c4918f9
- [x] 2.5 Deliberate breaks: landing branch removed, session import, branch above signed-in — each red then restored — impl-review bb75a49
- [x] 2.6 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — c4918f9

#### Manual

- [x] 2.7 [reviewer] Landing imports no core/session, no AppShell/ThemeToggle, copy equals change.md sources, DESIGN-GAP comment — impl-review bb75a49
- [x] 2.8 [human] Owner amends prd-v2.md FR-001 and Access Control Changes via /10x-prd: all behind login except the static landing at / — decyzja właściciela 2026-11-18: PRD poprawiony 2026-11-18 (context/foundation/prd-v3.md)
- [x] 2.9 [human] Owner accepts the landing copy and layout (DESIGN-GAP) from the visual-gate screenshots — decyzja właściciela 2026-11-18: akceptuję, zmiana w razie potrzeby jako follow-up lub /settings
- [x] 2.10 [reviewer] proxy order and exact GET/HEAD / rule; rewrite clears search — impl-review bb75a49
- [x] 2.11 [reviewer] Seam sweep: AGENTS.md, proxy.ts comments, image-smoke.sh header match the code; foundation stale lines as follow-ups — impl-review bb75a49
- [x] 2.12 [reviewer] (CI at ship) image log has portal /login renders the login screen, ALL PASSED and the two new landing/items PASS lines — CI ci-local@08d7ee7
- [x] 2.13 [visual] Landing logged out light + dark and signed-in / dashboard light + dark at 1280 and ~400 px

### Phase 3: E2E — the landing boundary

#### Automated

- [x] 3.1 portal-landing.anon.spec.ts green — d7a19e8
- [x] 3.2 Deliberate breaks: method check dropped, /landing in OPEN_PATHS, seeded name rendered — each red then restored — d7a19e8
- [x] 3.3 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — d7a19e8

#### Manual

- [x] 3.4 [reviewer] Spec follows e2e-quality-rules: one risk, role locators, no sleeps, no login link, no DB write — impl-review bb75a49
