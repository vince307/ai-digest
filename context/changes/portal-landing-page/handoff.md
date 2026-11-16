# Handoff — `portal-landing-page` (slice fix:portal-landing-page)

Written by the `/10x-research` step: `research.md` answers the mechanism, gate, test and design questions; no code yet.
The next agent must not get wrong: the landing is a **proxy rewrite** for a logged-out `GET|HEAD /` only (to a static
route that imports nothing from `src/core/**`); `Home` stays the dashboard, `POST /` and every other path keep today's
answer — and `tests/e2e/auth.setup.ts`, `scripts/portal-local.sh` smoke and `scripts/image-smoke.sh` all assert the old
`/` → `/login` redirect and must change in the same phase as the proxy.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-landing-page`, cut from `main` at `2f44d88` |
| Commits | 2 on top of `2f44d88`: `docs(portal-landing-page): change identity (autonomous run)`, `docs(portal-landing-page): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (three files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-landing-page/research.md` | research: options A (branch in `Home`, rejected) vs B (proxy rewrite, recommended) with Next 16 doc citations, the proxy decision table, E2E/smoke changes, design reuse, theme, noindex, phase proposal, open questions |
| `context/changes/portal-landing-page/change.md` | frontmatter only: `status: new → preparing`, `updated` (via the skill's metadata guard) |
| `context/changes/portal-landing-page/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-landing-page` |
| Read of `node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md` § Steps 1–2 | a cookie read outside `<Suspense>` is a build error under Cache Components → option A loses the static shell |
| Read of `.../03-file-conventions/proxy.md` (Server Functions note; "RSC requests and rewrites") | Server Actions are POSTs to the route; `NextResponse.rewrite` propagates RSC headers |
| `grep` of `resolve-routes.js` `resolveRoutes` | proxy is one `name: 'middleware'` route entry → rewritten request not re-gated (inference) |
| `grep goto/toHaveURL tests/e2e/*` | 3 files assert the old `/` redirect: `auth.setup.ts`, `run-and-source-status.anon.spec.ts`, `portal-boundary.anon.spec.ts` |
| `grep 307\|/login scripts deploy` | `scripts/portal-local.sh` smoke and `scripts/image-smoke.sh` (`root 307 login`) assert the old redirect; no `deploy/` script does |
| `cat deploy/caddy/sites/ai-digest-portal.caddy` | `X-Robots-Tag "noindex, nofollow"` site-wide, no cache directive |
| `test -f context/foundation/lessons.md` | absent; no lesson applies |
| Gate suites (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step. Baseline on main at `2f44d88` (contract, inherited, unverified): unit 114 files / 2441 tests, e2e 51 passed |

No deliberate break: nothing testable was changed.

## 4. Next command

`/10x-plan portal-landing-page`

## 5. Open

- Open measurement: `Cache-Control` of a logged-out `/` after `pnpm build` (research Open Question 1); if a shared-cache
  `s-maxage` appears, the plan decides `private, no-store` on the rewrite response in `src/proxy.ts` `proxy`.
- Plan choice: internal landing path name (`/landing` suggested) and a signed-in direct visit (render vs 404).
- `scripts/image-smoke.sh` runs only in the `ci-local` `image` job: the implement phase must build the image and run it
  (sandbox disabled) or CI turns red.
- `[human]` PRD amendment: `context/foundation/prd-v2.md` FR-001 and § Access Control Changes contradict the owner's
  2026-11-16 decision; amend through `/10x-prd` (`change.md` `### [human] rows`).
- `[human]` Accept the landing copy and layout (DESIGN-GAP: no landing view on the board or in `designs/docs/SCREENS.md`).
- Docs the slice updates: `AGENTS.md` § Phase 2 web app and § Project Structure gate sentence; `src/proxy.ts`
  `OPEN_PATHS` comment.

## 6. Autonomous decisions

1. **Mechanism = proxy rewrite (option B).** Rejected: session branch in `src/app/page.tsx` `Home` (option A). Why: Cache
   Components forces the cookie read behind `<Suspense>`, so neither the dashboard shell nor the landing could be
   prerendered, and the logged-out request would run the dashboard module; the repo already rewrites in `proxy`
   (`ITEM_MISSING_PATH`). Would change: a Next version where the proxy re-runs on rewritten requests, or an owner wish
   for a personalised logged-out `/`.
2. **Only `GET`/`HEAD` open the landing; `POST /` keeps the 307.** Why: Server Actions are POSTs to the route; defence
   in depth on top of `requireSession` in every action. Would change: a form on the landing (none planned).
3. **Three coarse phases (tdd decision → impl landing + wiring + existing tests/smokes → e2e risk spec).** Rejected: a
   separate docs phase (folded into phase 2). Would change: plan finding the decision too small for its own phase.
4. **`auth.setup.ts` should click through the landing's „Zaloguj”** (recommended, not fixed). Would change: link
   throttle or flakiness concerns raised by the plan.
5. **No theme switch and noindex metadata on the landing.** Why: matches `/login` (pinned by `theme.anon.spec.ts`);
   Caddy's header covers only the public deploy. Would change: owner asking for the switch on public pages.
