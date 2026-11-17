---
change_id: portal-landing-page
title: Publiczna strona startowa portalu dla niezalogowanych (wizytówka projektu)
status: archived
created: 2026-11-17
updated: 2026-11-17
archived_at: 2026-11-17T00:45:25Z
---

## Notes

NON-ROADMAP change `fix:portal-landing-page` (run `2026-11-17-landing-obs-s07-s08`, first of four slices), branch
`feat/portal-landing-page`, cut from `main` at `2f44d88`. The PRD has no FR for it, so no roadmap status edit.

Source (owner decision 2026-11-16, verbatim intent as handed to the run): the portal has no landing page. At `/`, a
logged-out visitor sees a public "wizytówka" of the project: what AI Digest is and how it works (collect → summarise →
digest), with a „Zaloguj” button to the login flow. A signed-in owner still sees the dashboard „Przegląd” at `/` as
today. "Nic z danych": the page is static — no item titles, no sources, no counts, no engine state, nothing read from
any database.

### Source claims checked against the repo now (`feat/portal-landing-page` at `2f44d88`, 2026-11-17)

| Claim | Repo now | Correction |
|---|---|---|
| "The portal has no landing page" | True. `src/app/page.tsx` `Home` renders only the dashboard „Przegląd” inside `AppShell`; `Dashboard` calls `requireSession` and reads `readEngineStatus`, `readRunStatus`. No other public view besides `src/app/login/` and `src/app/not-found.tsx` | holds |
| "Today `/` is behind the session gate; logged out it redirects to `/login?next=…`" | `src/proxy.ts` `proxy`: `/` is not in `OPEN_PATHS`; `safeNextPath("/")` is `/`, and the redirect drops `next` for `/`, so the answer is a 307 to **plain `/login`** (no `?next=`). Pinned by `tests/e2e/portal-boundary.anon.spec.ts` (stale cookie replay on `/` → `/\/login$/`) | redirect target is `/login`, not `/login?next=…`; that e2e assertion must change with this slice |
| "A signed-in owner still sees the dashboard at `/` as today" | `proxy` passes every signed-in request; `Dashboard` reads the engine behind `requireSession` in a `Suspense` boundary, `WeekLabel` reads the clock | holds; the root page must branch on the session **without** running any engine reader for a logged-out request (today `requireSession` inside `Dashboard` would `redirect("/login")`, which a public `/` must not do) |
| „Zaloguj” button to the login flow | `/login` (`src/app/login/page.tsx`, `login-form.tsx`: `BrandMark`, heading „Wróć do czytelni”, submit „Wyślij link logowania”). „Zaloguj” is already the **confirm button** of `src/app/login/verify/` (e2e `getByRole("button", { name: "Zaloguj" })`) | the landing CTA is a **link** to `/login` labelled „Zaloguj” (role `link`, so no locator collision with the verify button); a signed-in visit to `/login` already redirects to `/` |
| PRD reference: `context/foundation/prd.md` § Access Control, FR-001 | `prd.md` is the **phase 1** PRD (Access Control: „Jeden użytkownik, bez logowania i ról”; FR-001 = sources in a config file). The portal's rules live in `context/foundation/prd-v2.md` (status `draft`): FR-001 [new] „cały portal jest za logowaniem”; § Access Control Changes: „portal pod publicznym adresem, wszystko za logowaniem (bez stron publicznych)” and „Niezalogowany, który wejdzie na dowolną stronę portalu, widzi tylko ekran logowania” | the rule this slice changes is `prd-v2.md` FR-001 and § Access Control Changes (two lines), plus `AGENTS.md` § Phase 2 web app („Every route except the login flow checks the session first; an unauthenticated request gets the login page or 401”) |
| "Nothing read from any database" | the root layout `src/app/layout.tsx` reads nothing (metadata title „AI Digest”, theme script); `proxy` itself calls `hasSession` (reads `portal.db`) for every request, and `itemExists` only for a signed-in request | holds for the page; the proxy's session lookup on `/` stays (it decides landing vs dashboard) and returns nothing to the visitor |
| Copy "collect → summarise → digest" | `prd-v2.md` § Current System Overview: „dzienny przebieg (fetch → transcripts → summarise), piątkowy digest (build-digest → send)” | holds; steps described in Polish with tool names in English (`CLAUDE.md`) |
| Not in roadmap | `context/foundation/roadmap.md` has no landing slice | holds; skip the roadmap edit |

### Design sources this change binds (profile § 6)

- **Board** (owner's 2026-11-14 decision, https://claude.ai/artifact/RWMC8fw8gKQKguqDXQeMco) and
  `context/archive/2026-11-14-portal-theme-refresh/theme-values.md`: visual values only (tokens, violet accent, two
  themes, display font). The board has **no landing view** → **DESIGN-GAP** (layout).
- **`designs/docs/SCREENS.md`**: no landing/public screen (sections cover the dashboard, items, sources, shares and
  `## Login /login`) → **DESIGN-GAP** (layout and copy). The nearest pattern is `## Login /login`: „a single column …
  within a quiet page; small Reading Desk mark” — the landing reuses that quiet, shell-less page frame
  (`src/app/login/page.tsx` `main` classes), not `AppShell` (its nav and „Wyloguj” belong to the signed-in portal).
- Components to reuse: `src/components/reading-desk/brand-mark.tsx` `BrandMark`, `primitives.tsx` `Card`,
  `src/components/ui/button.tsx` (link styled as a button, if it supports it — research), tokens from
  `src/app/globals.css`; no new colour or bracketed value (`scripts/ui-literals.test.ts`). Theme switch on the landing:
  open question for research (`theme-toggle.tsx` is a client leaf; the head script already applies the stored theme).
- **Copy source per line** (never invented beyond the owner's intent and the PRDs):

| Line on the page | Source |
|---|---|
| Name „AI Digest” | `src/app/layout.tsx` metadata title; `AppShell` brand row |
| What it is: osobisty tygodniowy digest nowych filmów (YouTube) i wpisów (blogi) od wybranych twórców AI / dev-tooling, streszczonych po polsku z werdyktem watch/skim/skip | `prd-v2.md` § Current System Overview „Cel”; `CLAUDE.md` first paragraph |
| How it works, three steps: zbieranie (codziennie, YouTube i blogi) → streszczenie (Claude, werdykt watch/skim/skip) → digest (piątek, Markdown + e-mail) | owner intent „collect → summarise → digest”; `prd-v2.md` § Current System Overview „Architektura”, „Wynik”; `prd.md` § Vision („raz w tygodniu, w piątek rano”) |
| CTA „Zaloguj” → `/login` | owner intent (verbatim label) |

  Anything beyond these lines (taglines, feature lists, a portal-features paragraph, author name) is out: a DESIGN-GAP
  comment, not invented copy. No schedule hours (they are the dashboard's data-adjacent facts and the kit's 07:00 is
  already a known gap), no counts, no source names.

### Migration

**None expected.** The page is static and reads no database (profile § 4: no engine, `portal.db`, `runs.db`,
`chat.db` or `share.db` change). Rollback to `2f44d88` is safe: the previous image simply gates `/` again.

### Security consequence

- **Newly public path: exactly `GET /`** (and its RSC/prefetch requests, same pathname) for a request **without a live
  session**. Every other path keeps today's gate (`/items`, `/sources`, `/api/*` 401, `/login?next=` for others).
  Static assets the landing needs (`/_next/static/`, `/fonts/`, `icon.svg`) are already outside the proxy matcher.
- The proxy must answer `/` with the landing **only when not signed in**, and must not rewrite every unknown path to
  it; `/` stays an exact match (not a prefix), so no oracle and no data path opens.
- A logged-out `/` must render nothing from the engine: the landing must not import `src/core/status/**` or call
  `requireSession` (a redirect there would loop back to the old behaviour). The test that proves it: a logged-out
  `/` answers 200 with the landing and with **no** engine string seeded by `tests/e2e/support/engine-seed.ts`.
- Public exposure of the project's description on the owner's domain: Caddy already sends
  `X-Robots-Tag "noindex, nofollow"` (`deploy/caddy/sites/ai-digest-portal.caddy`), which stays — no `deploy/` change.
- **The PRD rule changes:** `prd-v2.md` FR-001 „cały portal jest za logowaniem” and § Access Control Changes „bez
  stron publicznych” / „Niezalogowany … widzi tylko ekran logowania” become false once `/` is public. Foundation
  documents are skill-owned (`AGENTS.md` Hard Rules), so the run does not hand-edit them → `[human]` decision row
  (below). `AGENTS.md` § Phase 2 web app and the `src/proxy.ts` `OPEN_PATHS` comment are code-adjacent docs the slice
  updates itself.
- Logout: `src/app/logout.ts` `logout` redirects to `/login`; whether it now lands on `/` is a scope call for the plan
  (default: unchanged).

### `[human]` rows

- [ ] [human] Amend `context/foundation/prd-v2.md` (FR-001, § Access Control Changes) through `/10x-prd` (or by
  owner decision recorded there): „cały portal za logowaniem, z wyjątkiem statycznej strony startowej `/` bez danych”.
  Until then the shipped behaviour deviates from the draft PRD by the owner's 2026-11-16 decision.
- [ ] [human] Accept the landing copy (DESIGN-GAP lines above) and its layout in both themes from the visual gate
  screenshots.

### Open follow-ups whose `Trigger:` names this change or a landing page

None. `grep -n 'Trigger:' context/archive/*/follow-ups/review-fixes.md` has no line naming `portal-landing-page`, a
landing page, `/` for a logged-out visitor or a public page. Nearest neighbours checked and **out of scope**:
`2026-11-12-portal-walking-skeleton` #10 (`Trigger: the next change under deploy/caddy/`) — this change does not touch
`deploy/caddy/`, so it does not fire; `2026-11-13-portal-login-readiness` rows (`Trigger: next portal-supervision fix
slice`) — this is not a supervision slice.

### Suggested phase cut (coarse, for `/10x-plan`; research may move rows)

1. Gate: `src/proxy.ts` passes an exact `/` without a session; unit tests for the proxy decision (signed-in `/` →
   dashboard, logged-out `/` → pass, other paths unchanged).
2. View: the root page branches on the session (landing vs dashboard) without running engine readers when logged out;
   the static landing component with the copy above, `BrandMark`, „Zaloguj” link; DESIGN-GAP comments.
3. E2E: an anon spec (landing visible, „Zaloguj” leads to `/login`, no seeded engine string on the page, `/items`
   still redirects) and the updated `portal-boundary.anon.spec.ts` replay assertion; visual gate in both themes at
   1280/400.
4. Docs: `AGENTS.md` § Phase 2 web app and `src/app/` structure line (public `/`).

## Autonomous decisions

1. **Next step `/10x-research`, not `/10x-plan`** (the skill's default). Chosen: research — the step prompt fixes it,
   and the root page's session branch under Cache Components (`Suspense`, `connection()`, `requireSession` redirect)
   needs grounding in `node_modules/next/dist/docs/` before a plan. Rejected: `/10x-frame` (owner intent is clear, not
   a bug framing). Would change: none — the prompt fixed it.
2. **PRD reference corrected to `prd-v2.md`.** Chosen: bind the change to `prd-v2.md` FR-001 and § Access Control
   Changes. Rejected: `prd.md` (phase 1, has no portal). Why: the portal's access rule lives only in `prd-v2.md`. Would
   change: a PRD merge that moves phase 2 into `prd.md`.
3. **PRD amendment is a `[human]` row, not a hand edit.** Chosen: record it; the slice changes code and `AGENTS.md`
   only. Rejected: editing `prd-v2.md` (foundation docs are skill-owned, `AGENTS.md` Hard Rules). Why: the owner already
   decided the behaviour; only the document lags. Would change: the owner running `/10x-prd` before ship, or saying
   the landing must wait for the amendment.
4. **Public surface = exact `GET /` only, logged-out only.** Chosen: one exact path. Rejected: a separate public path
   (`/about`, `/start`) with `/` redirecting there — the owner said „At `/`”. Rejected: making the landing the
   not-found target for unknown paths (would change `/login?next=` behaviour the e2e suite pins). Would change: the
   owner wanting a deep link or a second public page.
5. **No migration, no `deploy/` change.** Why: static page, Caddy already sends `noindex`. Would change: the owner
   wanting the page indexed (Caddy `X-Robots-Tag` change, `deploy/caddy/` → fires walking-skeleton follow-up #10).
6. **Copy limited to three sourced lines plus the CTA**; everything else is a DESIGN-GAP. Why: profile § 6 „never
   invent”; the owner's intent names only what/how/„Zaloguj”. Would change: copy written by the owner or added to
   `designs/docs/SCREENS.md`.
7. **Landing frame = the login page's quiet single-column frame, no `AppShell`.** Rejected: `AppShell` (its nav links
   and „Wyloguj” are signed-in controls that would 307 to login). Would change: a board screen for a public page.
8. **Logout target unchanged (`/login`).** Why: smallest change; the e2e suite pins it. Would change: the owner wanting
   „Wyloguj” to land on the wizytówka — a one-line change in `src/app/logout.ts` the plan may still take.
