# Handoff — `portal-landing-page` (slice fix:portal-landing-page)

Written by the `/10x-new` step: the change folder exists with `change.md` (claims checked, design binding, security
consequence, decisions). No code yet. The next agent must not get wrong: the public surface is **exactly `GET /`
without a live session** — every other path keeps the gate, and the logged-out `/` must run no engine reader and no
`requireSession` (its `redirect("/login")` would restore the old behaviour).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-landing-page`, cut from `main` at `2f44d88` |
| Commits | 1 on top of `2f44d88`: `docs(portal-landing-page): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below were staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-landing-page/change.md` | change identity: source intent, claim/repo/correction table, design binding and copy source per line, migration (none), security consequence, `[human]` rows, follow-up scan, suggested phase cut, `## Autonomous decisions` |
| `context/changes/portal-landing-page/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-landing-page` |
| `grep -n 'Trigger:' context/archive/*/follow-ups/review-fixes.md` filtered for landing/public/login/`/` | no follow-up names this change or a landing page |
| Read of `src/proxy.ts` `proxy` | logged-out `/` → 307 `/login` (no `next`); `OPEN_PATHS` = `/login`, `/login/verify`, `/api/health`, `/api/health/ready` |
| Gate suites (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed. Baseline on main at `2f44d88` (contract, inherited, unverified): unit 114 files / 2441 tests, e2e 51 passed |

No deliberate break: nothing testable was changed.

## 4. Next command

`/10x-research portal-landing-page`

## 5. Open

- `[human]` PRD amendment: `context/foundation/prd-v2.md` FR-001 and § Access Control Changes („bez stron
  publicznych”, „Niezalogowany … widzi tylko ekran logowania”) contradict the owner's 2026-11-16 decision; amend through
  `/10x-prd` (change.md `### [human] rows`).
- `[human]` Accept the landing copy and layout (DESIGN-GAP: neither the board nor `designs/docs/SCREENS.md` has a
  landing view; copy limited to the sourced lines in change.md `### Design sources this change binds`).
- Research questions: how `src/app/page.tsx` `Home` branches on the session under Cache Components without running
  `Dashboard`/`WeekLabel` for a logged-out request (session read via `src/app/session.ts` `readSessionCookie` +
  `hasSession`, or a proxy rewrite to a separate landing route); whether `src/components/ui/button.tsx` styles a link;
  whether the landing carries `theme-toggle.tsx`.
- E2E that changes: `tests/e2e/portal-boundary.anon.spec.ts` (stale cookie replay on `/` expects `/login$`; after this
  slice it lands on the landing at `/`). `src/app/logout.ts` `logout` target stays `/login` (decision 8).
- `AGENTS.md` § Phase 2 web app („Every route except the login flow checks the session first”) and the `src/proxy.ts`
  `OPEN_PATHS` comment need updating in the slice.

## 6. Autonomous decisions

See `context/changes/portal-landing-page/change.md` `## Autonomous decisions` (8 entries). In short:
1. Next step `/10x-research` (fixed by the step prompt) — rejected `/10x-plan`, `/10x-frame`.
2. PRD binding corrected from `prd.md` to `prd-v2.md` — would change if phase 2 moved into `prd.md`.
3. PRD amendment left as a `[human]` row, not hand-edited (foundation docs are skill-owned) — would change if the owner
   runs `/10x-prd` first or makes the landing wait for it.
4. Public surface = exact `GET /`, logged-out only; rejected a separate public path and a not-found landing — would
   change if the owner wants another public page.
5. No migration, no `deploy/` change (Caddy keeps `noindex`) — would change if the owner wants indexing.
6. Copy limited to sourced lines + „Zaloguj”; the rest DESIGN-GAP — would change with owner-written copy.
7. Frame = the login page's quiet single column, no `AppShell` — would change with a board screen for public pages.
8. Logout keeps redirecting to `/login` — would change if the owner wants „Wyloguj” to land on the wizytówka.
