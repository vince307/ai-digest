---
date: 2026-11-17T00:54:44+0100
researcher: Claude (autonomous run 2026-11-17-landing-obs-s07-s08, research step)
git_commit: 2fca9d3b657e1fd44c2cfda67ae4de3d3dc70a58
branch: feat/portal-landing-page
repository: ai-digest
topic: "How the root route serves a public landing to a logged-out visitor and the dashboard to the owner, without opening any other path"
tags: [research, portal, proxy, cache-components, landing, e2e, smoke]
status: complete
last_updated: 2026-11-17
last_updated_by: Claude (autonomous run, research step)
---

# Research: public landing at `/` for a logged-out visitor

**Date**: 2026-11-17T00:54:44+0100
**Researcher**: Claude (autonomous run, research step)
**Git Commit**: 2fca9d3 (`feat/portal-landing-page`, one docs commit on `main` 2f44d88)
**Branch**: feat/portal-landing-page
**Repository**: ai-digest

## Research Question

From `change.md` (owner decision 2026-11-16): at `/`, a visitor without a session sees a static "wizytówka" (what AI
Digest is, how it works, a „Zaloguj” link to `/login`); the signed-in owner still sees „Przegląd”. Questions fixed by
the step prompt: (1) server-side branch in `src/app/page.tsx` vs proxy rewrite under Next.js 16 with Cache
Components; (2) which proxy rule changes and how every other path stays gated (`/?x=…`, HEAD, POST to `/`, Server
Actions); (3) the logged-out branch touches no `src/core/status` and no DB opener; (4) E2E projects and existing specs
that change; (5) noindex/robots posture; (6) tokens/components to reuse and the theme script without `AppShell`;
(7) schema (none expected); (8) a coarse phase shape. Research only; no product code. `context/foundation/lessons.md`
does not exist (checked), so no lesson applies.

## Summary

- **Recommended mechanism: a proxy rewrite.** In `src/proxy.ts` `proxy`, a request that is **not signed in**, has
  pathname exactly `/` and method `GET` or `HEAD` is answered with `NextResponse.rewrite` to a separate, fully static
  landing route (for example `src/app/landing/page.tsx`; the URL in the browser stays `/`). `src/app/page.tsx` `Home`
  stays the dashboard, unchanged. Rejected: branching inside `Home` on the session — under Cache Components a cookie
  read must sit behind `<Suspense>` (Next docs `02-guides/authentication-with-cache-components.md` § Step 2: "reading
  `cookies()` outside a boundary is a build error"), so `AppShell` would leave the prerendered static shell for both
  audiences, the landing could not be prerendered, and the page module (which imports `../core/status/dashboard`,
  `runs`, `schedule`, `format`) would serve the logged-out request.
- **Gate:** only one new branch, decided before `OPEN_PATHS`; every other path keeps today's answer. A logged-out
  `POST /` (a Server Action call: Next docs `03-api-reference/03-file-conventions/proxy.md` "Server Functions … are
  handled as POST requests to the route where they are used") keeps today's 307 to `/login`. `/?x=1` has pathname `/`
  and gets the landing (static, query ignored); a signed-in `/` is unchanged (`pass`).
- **The rewritten request does not meet the proxy again** (inference from `node_modules/next/dist/server/lib/router-utils/resolve-routes.js`
  `resolveRoutes`: the proxy is one entry, `name: 'middleware'`, in the route list walked once). So the landing route
  itself needs no `OPEN_PATHS` entry; a **direct** logged-out GET of the landing path keeps the login redirect
  (`/login?next=%2Flanding`), i.e. the public surface stays exactly `GET|HEAD /`.
- **Gate changes outside the app (both break otherwise):** `scripts/portal-local.sh` smoke asserts `GET /` is a 307 to
  `/login` ("PASS: / redirects to /login") and `scripts/image-smoke.sh` asserts `root 307 login` (the `ci-local`
  `image` job). Both must assert the landing at `/` and keep a redirect assertion on a gated path (e.g. `/items`).
- **E2E changes:** `tests/e2e/auth.setup.ts` (goes to `/` and expects `/login$` — would break every signed-in project),
  `run-and-source-status.anon.spec.ts` (expects 307 on `/`), `portal-boundary.anon.spec.ts` (stale-cookie replay on
  `/` expects `/login$`). Plus one new anon spec for the landing.
- **noindex:** confirmed, `deploy/caddy/sites/ai-digest-portal.caddy` sets `X-Robots-Tag "noindex, nofollow"` for the
  whole site and has no cache directive. No `robots.txt` route exists. Recommended belt-and-braces: landing
  `metadata.robots` noindex (the only existing example: `src/app/items/item-not-found.tsx` `<meta name="robots" content="noindex" />`).
- **Theme:** `src/app/layout.tsx` `RootLayout` puts `ThemeScript` in `<head>` for every route, so the landing gets the
  stored theme before paint exactly like `/login` (proven by `tests/e2e/theme.anon.spec.ts`). No `ThemeToggle` (only
  `AppShell` renders it; `/login` has none and the spec pins that).
- **Schema: none.** No migration, no store, no DB read on the landing (profile § 4 unchanged).
- **Phases: three** (gate decision → landing + wiring + existing tests/smokes → new anon E2E spec + docs).

## Detailed Findings

### 1. Today's root behaviour

- `src/proxy.ts` `proxy`: computes `signedIn` (session cookie + `hasSession`, which reads `portal.db`) for every
  matched request; `/login` signed-in → 307 `/`; signed-in → `itemRouteDecision` then `pass`; `OPEN_PATHS` (`/login`,
  `/login/verify`, `/api/health`, `/api/health/ready`) → `pass`; `/api` and `/api/*` → 401; everything else → 307 to
  `/login` (for `next === "/"`) or `/login?next=…`. No method check anywhere in `proxy`.
- `config.matcher` excludes `_next/static/`, `_next/image`, `icon.svg`, `fonts/`; so the landing's CSS, fonts and icon
  are already served without the proxy.
- `src/app/page.tsx` `Home`: `AppShell` (static shell) + two `<Suspense>` holes: `WeekLabel` (`connection()`, clock) and
  `Dashboard` (`connection()`, `requireSession()`, `readEngineStatus`, `readRunStatus`, `nextDigestAt`).
- `src/app/session.ts` `requireSession`: `redirect("/login")` when the cookie is absent or not a live session — so any
  design that renders `Home` for a logged-out request either redirects (old behaviour) or must skip `Dashboard`.
- No unit test covers `proxy` (grep for `proxy` imports in `src/**/*.test.ts`: only transcript-proxy tests). The
  existing pattern for a testable proxy decision is a pure function: `src/core/status/item-route.ts`
  `itemRouteDecision` with `item-route.test.ts`.

### 2. Option A — branch inside `Home` (rejected)

- Cache Components is on (`next.config.ts` `cacheComponents: true`, `partialPrefetching: true`). Per
  `authentication-with-cache-components.md` § Step 1–2, a session read is request-time and must be behind
  `<Suspense>`; everything outside the boundary is the static shell.
- Consequence for `/`: the shell would have to be neutral (no `AppShell`, no landing), both pages would stream behind
  one fallback per request, the dashboard loses its prerendered sidebar, and the landing (meant to be static,
  "Nic z danych") becomes request-time.
- The session decision would exist twice (proxy and page) and must agree; `Home`'s module graph imports
  `src/core/status/**` even when the logged-out branch runs no reader — weaker than the change's "touches nothing"
  requirement (`change.md` § Security consequence).

### 3. Option B — proxy rewrite to a static landing route (recommended)

- `proxy.md` lists rewriting as a Proxy response ("`rewrite` the response by displaying a given URL") and
  § "RSC requests and rewrites": "When you use `NextResponse.rewrite()`, Next.js automatically propagates the required
  RSC rewrite headers upstream" — so client-router/RSC requests for `/` follow the same branch as the HTML request
  (Flight headers are not exposed to the proxy, so it cannot treat them differently by accident).
- Precedent in this repo: the item 404 already uses `NextResponse.rewrite` with `request.nextUrl.clone()` and a changed
  `pathname` (`proxy`, `ITEM_MISSING_PATH`); the archived plan `context/archive/2026-11-13-item-browse-and-page/plan.md`
  (Variant C) records that "a rewrite to an existing page keeps status 200" — which is what the landing wants. Reuse
  the same clone pattern (the standalone server's own origin must stay internal; comment in `proxy`).
- The landing route is a plain server page with no request data, so it prerenders (`○` in `next build`); it imports
  nothing from `src/core/**` and never calls `requireSession`. That is checkable statically (see § 7).
- Rewrite re-entry: `resolve-routes.js` `resolveRoutes` walks its route list once and the proxy is the single
  `name: 'middleware'` entry, so the rewritten `/landing` request is not re-gated (inference from the installed source,
  not from a doc sentence; the plan's E2E proves it end to end: a logged-out `/` must render the landing, which it
  could not if the proxy redirected the rewritten path).
- Direct access to the internal path: logged-out `GET /landing` falls through to the existing redirect
  (`/login?next=%2Flanding`) — not public. Signed-in `GET /landing` renders the static landing (harmless, no data);
  the plan may instead treat it as not found, but nothing requires it.
- Caching: Caddy's site has no cache (`ai-digest-portal.caddy`: `header` + `reverse_proxy` only) and
  `02-guides/cdn-caching.md` says the proxy should run before any CDN cache. A prerendered page may carry a
  shared-cache `Cache-Control` (`s-maxage`); browsers ignore `s-maxage`. **Not measured in this step** → the plan's
  phase should `curl -sI` a logged-out `/` after `pnpm build` and, if a shared-cache header appears, decide whether the
  proxy sets `Cache-Control: private, no-store` on the rewrite response (open question 1).

### 4. Proxy rule — exact change and what stays gated

Proposed decision (pure function, e.g. `src/core/portal/gate.ts` `rootLanding(pathname, method, signedIn)` or a wider
`gateDecision`, tested like `itemRouteDecision`), placed in `proxy` after the `/login` branch and before `OPEN_PATHS`:

| Request (no live session) | Today | After |
|---|---|---|
| `GET /`, `HEAD /` | 307 `/login` | 200 landing (rewrite) |
| `GET /?x=1` | 307 `/login?next=%2F%3Fx%3D1` (`safeNextPath` keeps the query, so `next !== "/"`) | 200 landing (pathname is `/`; the static page ignores the query) |
| `POST /` (incl. a Server Action id) | 307 `/login` | unchanged (method not GET/HEAD) |
| `GET /landing` (direct) | 307 `/login?next=%2Flanding` | unchanged |
| `/items`, `/sources`, `/anything?x=1`, `/items/<id>/share` | 307 `/login?next=…` | unchanged |
| `/api/*` | 401 | unchanged |
| `/login`, `/login/verify`, `/api/health*` | pass | unchanged |
| signed-in `/` | dashboard | unchanged |
| portal config invalid (`readSessionConfig` not ok) | `signedIn` false → 307 `/login` | landing at `/` (static, no data); other paths unchanged |

Notes: the `GET /?x=1` "today" row is read from `proxy` and `src/core/portal/login.ts` `safeNextPath`, not measured; the
plan's unit test should pin the after-state only. `pathname === "/"` must be an exact match (no prefix, no trailing-slash
variants beyond what Next normalises). Every Server Action except the login ones already calls `requireSession`
(`AGENTS.md` § Project Structure, `src/app/logout.ts` `logout`), so the method restriction is defence in depth, not
the only guard.

### 5. E2E and smoke — what changes

- `tests/e2e/auth.setup.ts` (project `setup`, a dependency of `chromium`, `share`, `anon`): `page.goto("/")` then
  `toHaveURL(/\/login$/)`. **Breaks with the landing.** Change to: `goto("/")`, see the landing, click the „Zaloguj”
  link (role `link`), land on `/login` — this also covers the CTA in every run — or `goto("/login")` directly.
- `tests/e2e/run-and-source-status.anon.spec.ts` (risk dashboard-matches-engine, anon side): asserts `GET /` raw
  status 307 with `location` `/login` and that the page ends at `/login$`. Change to: raw `GET /` 200, body free of
  the seeded `SECRETS`, landing visible, no „Wyloguj”.
- `tests/e2e/portal-boundary.anon.spec.ts` "a link logs in once…": after „Wyloguj” it expects `/login$` — unchanged
  (`logout` still redirects to `/login`, change.md decision 8); the stale-cookie replay `replay.goto("/")` then
  `toHaveURL(/\/login$/)` and the login button — change to: URL stays `/`, landing visible, no „Wyloguj”, no
  dashboard heading „Przegląd”. The other two tests (`/anything?x=1`, `/items`) are unchanged and keep proving the gate.
- Unaffected (checked by grep of `goto`/`toHaveURL`): `items.anon`, `item-chat.anon`, `portal-sources.anon`,
  `team-summary-share.anon` (gated paths), `theme.anon` (`/login`), `portal-readiness.anon`, and the signed-in
  `seed.spec.ts`/`theme.spec.ts` (`goto("/")` with storageState → dashboard).
- New anon spec (e.g. `tests/e2e/portal-landing.anon.spec.ts`, risk `portal-boundary` / landing): logged-out `/` shows
  the landing heading and the „Zaloguj” link → `/login`; no seeded engine string (`SEED_SOURCES`, `SEED_ITEMS`,
  `SEED_FAILURE_REASON`, `SEED_DAILY_REASON` from `support/seed-constants.ts`) in the HTML; `request.post("/")` without
  a session is not 200-landing (307 `/login`, `maxRedirects: 0`); `request.head("/")` 200; stored light theme gives
  `html.light` and no theme switch. Requests no login link (throttle untouched).
- `scripts/portal-local.sh` smoke: "Without a session the gate redirects every page to /login" block → assert `GET /`
  200 with the landing's rendered node (`>Zaloguj<`, per the contract's `>text<` rule) and `GET /items` 307 to
  `/login?next=%2Fitems`.
- `scripts/image-smoke.sh` client script (`root …` line, `grep -qx 'root 307 login'`): sends a bogus session cookie
  to `/` so the proxy opens `portal.db` (header comment). Keep the bogus cookie (it still forces `hasSession` when the
  session config is valid) but expect `root 200 landing`, and add a gated path (`/items` → `307 login`). It runs in the
  `ci-local` `image` job, not the local gate — the implement step must run it (`docker build` + `scripts/image-smoke.sh`,
  sandbox disabled) or CI turns red.

### 6. Design: copy, components, tokens, theme

- Design sources (profile § 6): the board and `theme-values.md` have no landing view; `designs/docs/SCREENS.md` has no
  public screen → DESIGN-GAP for layout and for every line not in `change.md` § Design sources (copy table: name, what
  it is, three steps, „Zaloguj”). No new copy is sourced by this research.
- Frame: reuse the `/login` frame — `src/app/login/page.tsx` `main` (`flex min-h-screen items-center justify-center
  bg-background px-4 text-foreground`) and the card surface of `src/app/login/login-form.tsx` `LoginForm` (`rounded-2xl
  border bg-surface p-8 shadow-card`, `BrandMark`, `font-display text-h2`, `text-small text-text-muted`). All are
  existing tokens from `src/app/globals.css`; `scripts/ui-literals.test.ts` scans `src/app/**/*.tsx`, so a new landing
  file is covered automatically.
- Components: `src/components/reading-desk/brand-mark.tsx` `BrandMark` (no client directive, server-safe);
  `src/components/reading-desk/primitives.tsx` `Card` (`section`, optional `title`) if a card per step is wanted;
  `src/components/ui/button.tsx` `Button` supports `asChild` through radix `Slot.Root`, so
  `<Button asChild><Link href="/login">Zaloguj</Link></Button>` gives a button-styled link (role `link`; no collision
  with the verify page's `button` „Zaloguj”). `asChild` is already used in `confirm-delete.tsx` (on radix triggers).
- Theme: `ThemeScript` in `RootLayout` `<head>` applies the stored theme before paint on every route, the server
  renders `DEFAULT_THEME` (`dark`); nothing landing-specific is needed. `ThemeToggle` is rendered only by
  `app-shell.tsx` `AppShell`; recommend none on the landing (matches `/login`, pinned by `theme.anon.spec.ts`
  "has no switch").
- Metadata: root `metadata.title` "AI Digest"; landing may add `robots: { index: false, follow: false }`.

### 7. "Touches no engine, no DB" — how to prove it

- Runtime: new anon E2E asserts no seeded engine string (above).
- Static: a Vitest check that the landing route's source imports nothing from `core/` and no `session` module (same
  scanning style as `scripts/ui-literals.test.ts`), so a later edit cannot silently add a reader.
- The proxy's `hasSession` read of `portal.db` on `/` stays (it decides landing vs dashboard) and returns nothing to the
  visitor (`change.md` claim table).

### 8. Docs the slice updates itself

- `AGENTS.md` § Phase 2 web app ("Every route except the login flow checks the session first") and § Project Structure
  `src/proxy.ts` gate sentence ("every path except `/login`, `/login/verify` and `/api/health` … needs a live session").
- `src/proxy.ts` `OPEN_PATHS` comment.
- `context/foundation/prd-v2.md` FR-001 ("cały portal jest za logowaniem") and § Access Control Changes ("bez stron
  publicznych", "Niezalogowany … widzi tylko ekran logowania") contradict the owner decision; skill-owned → stays the
  `[human]` row in `change.md`. The PRD is not silent but contradicts the 2026-11-16 decision; recommendation: ship
  per the owner decision, amend via `/10x-prd`.

## Code References

- `src/proxy.ts` `proxy`, `OPEN_PATHS`, `pass`, `redirectTo`, `config.matcher` — the gate to change.
- `src/app/page.tsx` `Home`, `Dashboard`, `WeekLabel` — unchanged dashboard.
- `src/app/session.ts` `requireSession`, `readSessionCookie` — not used by the landing.
- `src/core/status/item-route.ts` `itemRouteDecision`, `ITEM_MISSING_PATH` — pure-decision and rewrite precedent.
- `src/app/login/page.tsx` `LoginPage`, `src/app/login/login-form.tsx` `LoginForm` — frame to reuse.
- `src/components/ui/button.tsx` `Button` (`asChild`), `src/components/reading-desk/brand-mark.tsx` `BrandMark`,
  `primitives.tsx` `Card`.
- `src/app/layout.tsx` `RootLayout`, `src/components/reading-desk/theme-script.tsx`, `theme-toggle.tsx`.
- `tests/e2e/auth.setup.ts`, `run-and-source-status.anon.spec.ts`, `portal-boundary.anon.spec.ts`, `playwright.config.ts` projects.
- `scripts/portal-local.sh` (smoke block "Without a session the gate redirects every page to /login"),
  `scripts/image-smoke.sh` (`root` line, `grep -qx 'root 307 login'`).
- `deploy/caddy/sites/ai-digest-portal.caddy` (`X-Robots-Tag`).
- Next docs: `03-api-reference/03-file-conventions/proxy.md` (Server Functions note, RSC rewrites),
  `02-guides/authentication-with-cache-components.md` (Steps 1–2), `02-guides/cdn-caching.md`.

## Architecture Insights

- The proxy is the single place that knows "signed in" for routing; pages behind it re-check through the DAL
  (`requireSession`). Keeping the landing decision in the proxy preserves that split and leaves `Home` untouched.
- Proxy decisions that matter are extracted as pure functions with table tests (`itemRouteDecision`); the landing
  decision should follow.
- Gate scripts (`portal-local.sh`, `image-smoke.sh`) encode the boundary too; a boundary change must update them in
  the same phase as the proxy.

## Historical Context (from prior changes)

- `context/archive/2026-11-13-item-browse-and-page/plan.md` Variant C — proxy rewrite to a path no route matches for a
  real 404; "a rewrite to an existing page keeps status 200" (supported; reused here for a 200 landing).
- `context/archive/2026-11-13-owner-login-link/change.md` — "no public pages" from `prd-v2.md` (contradicted by the
  owner's 2026-11-16 decision for `/` only).

## Related Research

- `context/archive/2026-11-13-owner-login-link/research.md` (session cookie, `next` handling).

## Open Questions

1. Cache-Control on the rewritten static landing (measure `curl -sI` logged-out `/` after `pnpm build`; if `s-maxage`
   appears, decide `private, no-store` on the rewrite response). Not measured here.
2. Internal path name (`/landing` suggested) and whether a signed-in direct visit renders it or 404s — plan choice;
   either keeps the public surface at `GET|HEAD /`.
3. `auth.setup.ts`: click through the landing's „Zaloguj” (covers the CTA every run) vs `goto("/login")` — recommend
   the click-through.
4. `[human]` rows from `change.md` (PRD amendment, copy/layout acceptance) remain.

## Phase proposal (for `/10x-plan`)

1. **Gate decision (Driver: tdd; no rendered UI).** Pure function in `src/core/portal/` (e.g. `gate.ts`) deciding
   landing vs today's outcomes from `pathname`, `method`, `signedIn`, with a table test covering every row of § 4.
   Not wired into `proxy` yet (wiring changes `/` and must ship with its tests). Full e2e in phase gate: no.
2. **Landing route + proxy wiring + existing boundary tests (Driver: impl; touches rendered UI and routes).** The static
   landing page (sourced copy, DESIGN-GAP comments, `BrandMark`, `Button asChild` + `Link`, noindex metadata), the
   rewrite in `proxy`, the import-scan Vitest check, updates to `auth.setup.ts`, `run-and-source-status.anon.spec.ts`,
   `portal-boundary.anon.spec.ts`, `portal-local.sh` smoke and `image-smoke.sh` (run the image smoke), plus `AGENTS.md`
   and the `OPEN_PATHS` comment. Cache-Control measurement here. Full e2e in phase gate: yes.
3. **Landing E2E risk spec (Driver: e2e; routes).** New `*.anon.spec.ts` per § 5 with a deliberate break (e.g. drop
   the method check or route the landing through `Home`) turning it red. Full e2e in phase gate: yes. Visual gate
   (1280/400, both themes) belongs to impl-review.
