# Public landing at `/` — Plan Brief

> Full plan: `context/changes/portal-landing-page/plan.md`
> Research: `context/changes/portal-landing-page/research.md`

## What & Why

The portal has no public face: a logged-out visitor at `/` is redirected to `/login`. The owner decided (2026-11-16)
that `/` should show a static "wizytówka" — what AI Digest is, how it works (collect → summarise → digest) and a
„Zaloguj” link — with no data at all, while the signed-in owner keeps the dashboard „Przegląd”.

## Starting Point

`src/proxy.ts` `proxy` gates every path but the login flow and health endpoints; `/` without a session is a 307 to
`/login`. `src/app/page.tsx` `Home` is the dashboard behind `requireSession`. Five tests/smokes assert the old redirect.

## Desired End State

Logged-out `GET|HEAD /` renders a prerendered landing (URL stays `/`, noindex, stored theme, no data, no switch).
`POST /`, the internal `/landing` path and every other gated path keep today's answers; signed-in `/` is unchanged.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Mechanism | Proxy rewrite of logged-out `GET`/`HEAD /` to static `/landing`; `Home` untouched | Cache Components would make a branch in `Home` request-time and keep engine readers in the logged-out graph | Research |
| Decision code | Pure `landingRewrite` in `src/core/portal/gate.ts`, table-tested | Same pattern as `itemRouteDecision` | Research / Plan |
| Methods | GET/HEAD only; `POST /` keeps the 307 | Server Actions are POSTs to their route | Research |
| Internal path | `/landing`; logged-out direct visit still redirects; signed-in direct visit renders it | Harmless static page; no extra branch | Plan |
| Cache-Control | `private, no-store` set on the rewrite unconditionally (static page default is `s-maxage=31536000`); measured; smoke pins absence | One URL, two audiences | Plan (changed by plan review F2) |
| Setup login | `auth.setup.ts` clicks the landing's „Zaloguj” | Covers the CTA in every run | Research / Plan |
| Copy and frame | `/login` frame, only `change.md`-sourced lines, DESIGN-GAP comment | Profile § 6: never invent | change.md |
| PRD | Ship the owner decision; `prd-v2.md` FR-001 amendment is a `[human]` row | Foundation docs are skill-owned | change.md / Plan |

## Scope

**In scope:** decision function; static landing route; proxy branch; import-scan test; edits of `auth.setup.ts`, two
anon specs, `portal-local.sh` and `image-smoke.sh`; `AGENTS.md` and proxy comments; new anon E2E spec.

**Out of scope:** dashboard changes, other public pages, logout target, theme switch on public pages, `deploy/`,
migrations, PRD hand edits, invented copy.

## Architecture / Approach

`proxy`: `/login` → signed-in (dashboard, item 404) → **landing rewrite** → `OPEN_PATHS` → `/api` 401 → redirect.
The landing route imports only UI components (`BrandMark`, `Button asChild` + `Link`), so it prerenders and cannot read
the engine; a Vitest scan keeps it that way.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Landing decision (tdd, e2e no) | `landingRewrite` + table test, unwired | Too small alone (merge into 2 if review says so) |
| 2. Landing route, proxy rewrite, boundary tests (impl, e2e yes) | The visible feature, all redirect assertions updated, docs + seam sweep, image smoke run locally | Missing one old-redirect assertion turns CI red |
| 3. E2E — landing boundary (e2e, e2e yes) | `portal-landing.anon.spec.ts`: query, HEAD/POST, `/landing` direct, no seeded data, theme | Rewrite re-entry assumption (inferred) |

**Prerequisites:** branch `feat/portal-landing-page`; Docker for the image smoke; ports 3100, 3102, 3103 free.
**Estimated effort:** ~3 implement steps, small.

## Open Risks & Assumptions

- Proxy not re-run on rewritten requests (inferred from Next source); Phase 2 E2E proves it.
- Behaviour deviates from `prd-v2.md` FR-001 until the owner amends it (`[human]` 2.8); copy/layout await owner acceptance (`[human]` 2.9).

## Success Criteria (Summary)

- A logged-out visitor sees the wizytówka at `/` and reaches `/login` through „Zaloguj”; no engine data leaks.
- Every other path, `POST /` and the owner's dashboard behave exactly as before; local gate, image smoke and E2E green.
