---
change_id: signal-landing
title: Tokeny Signal w globals.css i nowa publiczna strona startowa /landing
status: archived
created: 2026-11-22
updated: 2026-11-22
archived_at: 2026-11-22T18:48:22Z
---

## Notes

NON-ROADMAP change `fix:signal-landing` (run `2026-11-22-signal`, first of two changes; the second is `signal-portal`),
branch `feat/signal-landing`, cut from `main` at `89b3b8e`. No roadmap status edit (the roadmap has no slice for it).

Source (owner request 2026-11-22, `context/runs/2026-11-22-signal/agent-contract.md` line 4): apply the owner-accepted
Signal design package in the local-only folder `designs/signal/` (read-only, never committed, excluded through
`.git/info/exclude`; values and fonts are copied into the repo, code never references a `designs/` path). This change:

- **(a) Tokens.** Merge the Signal values (dark + light, gradients, `signal-primary`, radius/spacing/motion) from
  `designs/signal/dist/app/tokens.css` and the adapter `designs/signal/tokens/tailwind-v4.css` into
  `src/app/globals.css` as new tokens/aliases, without breaking any name the app uses today. The logged-in views are
  restyled by the NEXT change `signal-portal`; here they must look **the same or better** (decision 3 says which).
- **(b) Landing.** Rebuild the public landing (`src/app/landing/`, served for a logged-out `GET|HEAD /` by the proxy
  rewrite) from `designs/signal/dist/` (`index.html`, `style.css`, `app.js`): header, hero, product preview with three
  tabs, topics strip, workflow (3 steps), deep-dive questions, newsletter + beta contact, footer. Server components with
  small client leaves (the tab switcher); CSS scoped under `.signal-landing`; the existing self-hosted fonts; the landing
  keeps its own dark look and never changes the stored theme preference.

Owner decisions (contract line 4), binding:

- Newsletter form **visible but DISABLED** with a „wkrótce” note: no endpoint, no `fetch`, no storage, no route
  handler, no table (the backend is a later slice per `designs/signal/BACKEND-HANDOFF.md`).
- Beta contact `mailto:hello@ariom.cloud` with subject „Chcę przetestować AI Digest” **is published** (owner-approved
  public contact, the one exception to „no addresses in the repo”).
- „Otwórz aplikację” / „Zaloguj” link to the existing login (`/login`).
- No engine data. The prototype's demo content (three tabs, chat, W47) stays static illustrative copy, clearly marked
  as an example („dane przykładowe”, as the package already says).
- Signal supersedes the Reading Desk palette and the 2026-11-14 board for these views; `AGENTS.md` § Phase 2 web app
  lines that name the board must be updated by this change, not violated silently.

Keep: auth, `src/proxy.ts`, landing data isolation (`src/app/landing/landing-imports.test.ts`), Server Actions, query
params, the ui-literals rule (values become tokens), every E2E selector/role/text the specs rely on unless the same
phase updates the spec.

### Package claims checked against the repo now (`feat/signal-landing` at `89b3b8e`, 2026-11-22)

| Claim (package) | Repo now | Correction |
|---|---|---|
| „Użyj już istniejących fontów Inter / Space Grotesk / IBM Plex Mono” (README step 3); fonts + licences in `dist/fonts` | `public/fonts/` holds the **same 8 woff2 files and 3 licences, byte-identical** (`shasum` diff empty); `src/app/fonts.css` is byte-identical to `dist/fonts.css` (latin + latin-ext, Plex Mono 400/500); `public/fonts/manifest.json` identical | holds: **no font file to add**. `/fonts/` is already outside the proxy matcher |
| „Zachowaj test izolacji importów landing page” (README step 6) | `landing-imports.test.ts` `violations`: every specifier of every file under `src/app/landing/` must be in `ALLOWED` (`next/link`, `next`, `react`, `@/components/ui/button`, `@/components/reading-desk/brand-mark`, `@/components/reading-desk/primitives`); local imports are then followed transitively and `src/core/**` / `src/app/**` outside the landing are violations | a split into `LandingHeader`, `Hero`, `ProductPreview`… with **relative imports between landing files** (`./product-preview`) or a **CSS import** (`./landing.css`) fails the test as written (their specifiers are not in `ALLOWED`). The test must learn „a relative specifier that resolves inside `src/app/landing/` is allowed” (and the CSS import, if CSS lives there) **in the same phase**, keeping the transitive ban; prove it with a deliberate break (a landing file importing `@/core/...` or `../session`) |
| „Wartości kolorów przenieś do tokenów `globals.css` zgodnie z zakazem literałów w widokach” (README step 4) | `scripts/ui-literals.test.ts` scans **only `.tsx`** under `src/app/**` and `src/components/reading-desk/*`; `.css` files are not scanned. `dist/style.css` carries **87 distinct hex literals** (many alpha variants such as `#b9a6ff12`, `#0003`) plus `linear-gradient`s with literal stops | a scoped landing stylesheet would pass the test with literals inside — a loophole, not compliance. Values become tokens in `globals.css` (role tokens + a small set of named landing tokens, alpha via `color-mix`/opacity on tokens); research decides whether the landing CSS lives in `globals.css` `@layer components` under `.signal-landing` or in a landing CSS file, and in the latter case `ui-literals` is extended to scan it (hex + colour functions) |
| `tokens/tailwind-v4.css`: „Zachowaj nazwy tokenów… sprawdź `text`/`foreground` i `accent`/`primary`” | app names: `--text` (+ alias `--foreground`), `--text-muted` (+ `--muted-foreground`), `--text-faint`, `--accent` = **lavender role** (+ `--primary` alias), `--accent-foreground`, `--watch-background`/`--watch-foreground` (+ skim/skip), `--nav-active(-foreground)`, `--shadow-card`, `--muted` = surface. Utility use in `.tsx`: `text-text-muted` ×103, `bg-surface` ×8, `bg-surface-raised` ×8, `text-foreground` ×6, `bg-primary` ×4, `bg-accent`, `text-accent-foreground`, `*-watch-*`, `*-nav-active*` | the adapter **redefines `--accent` = `--watch-bg` and `--muted` = surface-raised** (shadcn meaning). Taking it verbatim would repaint every `bg-accent`/`text-accent`/`.timestamp-link`/`::selection` from lavender to watch-purple-bg. Correction: keep the app's `--accent` (lavender) and `--muted` meanings; map Signal values onto the existing names (`--watch-bg`→`--watch-background`, `--watch-fg`→`--watch-foreground`, `--foreground`→`--text`, `--muted-foreground`→`--text-muted`), add only the missing names (`--gradient-start/end`, `--gradient-foreground`, `--feature-start/end`, `--highlight-start/end`, `--signal-primary` utility, motion, reading width) |
| `--primary-foreground`: `tokens.css` sets `#211831` in **both** themes; the adapter sets light `#ffffff` | today `--primary-foreground: var(--accent-foreground)` = `#ffffff` light / `#14111f` dark | the package contradicts itself; follow the adapter (white on the solid light primary, `#211831` dark) and use `--gradient-foreground` (`#211831`) on gradient buttons (APP-HANDOFF step 3) |
| Radius 6/10/16 px (`--radius-sm/md/lg`) | `@theme inline`: `--radius-sm` = `--radius-md` = `--radius` (10 px), `--radius-lg` 12 px, `--radius-xl`/`2xl` 16 px; used by `rounded-sm/md/lg/xl/2xl` across the portal (29 lines) | redefining Tailwind's `--radius-sm` to 6 px / `--radius-lg` to 16 px **changes the logged-in views now**. Landing radii go through new names (or the landing CSS), the shared scale is left to `signal-portal` |
| Spacing step 4 px, `--sidebar-width: 224px`, `--content-width: 1200px`, `--reading-width: 68ch` | `--spacing: 0.25rem` (same step), `--spacing-sidebar: 232px`, `--container-page: 1200px`; the reading measure is a **ui-literals exception** `max-w-[68ch]` (`item-detail.tsx`, `primitives.tsx`, follow-up of `portal-theme-refresh`) | spacing and content width already hold; sidebar 224 belongs to `signal-portal`. Publishing `--container-reading: 68ch` here is cheap and lets `signal-portal` drop those exceptions (optional for this change) |
| Motion `--motion-fast: 160ms`, `--motion-ease: cubic-bezier(0.2,0,0,1)` | `.panel-reveal` already uses exactly `160ms cubic-bezier(0.2, 0, 0, 1)` as literals; the global `prefers-reduced-motion` block disables animations/transitions | add the two tokens and point `.panel-reveal` at them (no visual change); reduced motion already covered |
| Login link: the package's absolute production URL (`index.html` header; host deliberately not written here) | `/login` is same-origin; the repo never writes a host name (runbook § 17 rule, contract) | **relative `/login`** (`next/link`), no host in the repo |
| Logo `mark.svg` (gradient tile `#c8b6ff`→`#ab8ef4`, glyph `#211831`) loaded as `<img src="mark.svg">` | `src/components/reading-desk/brand-mark.tsx` `BrandMark` = flat `bg-accent` tile with the **same glyph path** (`M7 5v14M11 8h8M11 12h6M11 16h4`, 24-box); `src/app/icon.svg` is the old Reading Desk favicon (`#1C1A17`, `#D5AC73`); the proxy matcher passes only `_next/static`, `_next/image`, `icon.svg`, `fonts/` | a new `public/mark.svg` would be **gated by the proxy** for a logged-out visitor (307 to `/login`). Use an inline SVG (or a `BrandMark` variant) whose gradient stops are tokens; the favicon swap is `signal-portal`'s or a follow-up (it shows on every page) |
| Landing has its own dark motif, „nie zmienia preferencji użytkownika” | the root layout renders `<html class="dark">` and the head script swaps it to the stored `light`; `@custom-variant dark` excludes anything under `.light`; `body` paints `bg-background` from the `html` theme | a wrapper `class="dark signal-landing"` re-scopes the **CSS variables** (they are defined on `.dark`), but `dark:` utilities inside it would **not** match under `html.light`, and the body/overscroll stays light. The landing uses variables (no `dark:` variants), paints its own full-bleed background and `color-scheme: dark`, and never writes `localStorage`. E2E already asserts `html` keeps class `light` (`portal-landing.anon.spec.ts`, 4th test) — that assertion stays true and proves „preference unchanged” |
| Newsletter: validation, states, network error, fetch to `newsletterEndpoint` (`app.js`) | no endpoint exists; owner: disabled | **no client JS for the form at all**: `disabled` `fieldset` (input, consent, button) + a visible „wkrótce” note in a `role="status"`/plain paragraph; no `action`, no `fetch`, no `config.js` port |
| Beta button label: HTML `Napisz do hello@ariom.cloud ↗`, screenshot `Napisz w sprawie testów ↗` | — | the two package sources disagree; research/plan pick one (the address is public either way) and record it |
| Three tabs work with mouse and keyboard (arrows, Home, End), ARIA tabs | — | holds as the one client leaf (`ProductPreview`, React state, roving `tabIndex`); the three examples are static data in that file, labelled „dane przykładowe” |
| „Link do pominięcia nawigacji”, `prefers-reduced-motion`, visible focus (DIRECTION § Ruch) | global `:focus-visible` and reduced-motion rules exist in `globals.css` | holds; add the skip link (`#main`) inside the landing |
| Current landing sections/copy | `src/app/landing/page.tsx` `LandingPage`: one card, `BrandMark`, **h1 „AI Digest”**, one description paragraph, `STEPS` (Zbieranie / Streszczenie / Digest), a `Button asChild` **link „Zaloguj” inside `main`**, `metadata.robots` noindex/nofollow, a DESIGN-GAP comment (no landing design then) | everything is replaced; the DESIGN-GAP comment is resolved by the Signal package. Keep `robots` noindex (asserted; Caddy also sends `X-Robots-Tag`) — indexing is an owner call, follow-up |

### Tests that assert current landing copy/selectors (update in the phase that changes them)

| Test | What it asserts today | Signal impact |
|---|---|---|
| `tests/e2e/portal-landing.anon.spec.ts` test 1 | `main` → `heading` level 1 name **„AI Digest”**; no „Wyloguj”; `meta[name=robots]` noindex; no seeded engine string in the HTML; `main` → `link` **„Zaloguj”** → `/login` | Signal h1 is „Mniej szumu. Więcej konkretów.”; the login link sits in the **header** (outside `main`) as „Otwórz aplikację ↗” |
| same file, test 4 (light theme) | stored `light` → h1 „AI Digest” visible, `html` has class `light`, no „Wyloguj”, no `/motyw/i` button | h1 name; the rest must stay true |
| same file, tests 2–3 | `HEAD /` 200 no public cache; `POST /` 307; direct `/landing` 307 | unaffected (proxy untouched) |
| `tests/e2e/auth.setup.ts` | `heading` „AI Digest” level 1, then `link` „Zaloguj” click (page-wide) | **every logged-in E2E depends on it** — must be updated in the same phase |
| `tests/e2e/run-and-source-status.anon.spec.ts` (`dashboard-matches-engine` anon) | `heading` „AI Digest” level 1, no „Wyloguj” | h1 name |
| `tests/e2e/portal-boundary.anon.spec.ts` (stale cookie replay) | `replay` → `heading` „AI Digest” level 1, no „Wyloguj”, no „Przegląd” | h1 name |
| `tests/e2e/manual-run.anon.spec.ts` | only that `/` shows no dashboard buttons and no „Wyloguj” | unaffected (negative assertions) |
| `scripts/portal-local.sh` `smoke` | `GET /` body contains **`>Zaloguj<`** | gate smoke (profile § 2) — keep a node `>Zaloguj<` or change script + test together |
| `scripts/portal-local.test.ts` | its fake server answers `<a>Zaloguj</a>` and expects `PASS: / renders the landing` | follows the script |
| `scripts/image-smoke.sh` | `/` body `includes(">Zaloguj<")` → `root 200 landing` | CI `image` job; same choice as above |
| `src/app/landing/landing-imports.test.ts` | the isolation scan (see table above) | must be extended for a multi-file landing, same phase |
| `scripts/ui-literals.test.ts` | `.tsx` literals | new landing `.tsx` must be clean; extend to the landing CSS if it lives outside `globals.css` |
| `src/core/portal/gate.test.ts` | `landingRewrite` decision table | unaffected |

Take (for research/plan): the cheapest stable contract is **one exact login link node** whose text is `Zaloguj` (e.g. the
header CTA rendered as `<span>Zaloguj</span>` + an `aria-hidden` arrow, or a „Zaloguj” link next to „Otwórz
aplikację”) — then both smoke scripts and their test stay untouched, and only the four h1 assertions plus the
`main`-scoped link locator change. A copy change of the CTA needs the owner's word; the prompt names both labels
(„Otwórz aplikację”/„Zaloguj”), so either is in scope.

### Migration

**None expected.** No database, store, route handler or Server Action is added or changed: the landing is static, the
newsletter is disabled with no endpoint, the beta contact is a `mailto:` link. Rollback to `89b3b8e` is safe (the
previous image serves the old landing and the old tokens).

### Security / exposure

- Public surface unchanged: exactly a logged-out `GET|HEAD /` (proxy rewrite to `/landing`, `LANDING_HEADER`); no new
  public path, no new asset path outside the matcher (inline SVG, fonts already open).
- Newly public data: the contact address `hello@ariom.cloud` (owner-approved). No form posts anywhere.
- The landing must still import nothing from `src/core`, `session`, `logout` (`landing-imports.test.ts`).
- `archive/2026-11-17-portal-landing-page` follow-up 2 (`LANDING_HEADER` spoofable) has `Trigger: any change that adds
  data to the landing page` — this change adds **no data** (static illustrative copy only), so it does not fire.

### Docs this change updates (code-adjacent, not skill-owned)

- `AGENTS.md` § Phase 2 web app: the line „UI values come from the owner's decision of 2026-11-14 (board …) and the
  `theme-values.md` …” → Signal (`globals.css` header comment as the record of values and their source, since
  `designs/` is not committed); „`designs/` is a historical, read-only kit” → name `designs/signal/` as the owner's
  current local-only source. The `landing/` sentence in § Project Structure (sections, client leaf, disabled newsletter,
  mailto).
- `src/app/globals.css` header comment (today cites `theme-values.md`).
- Not hand-edited (skill-owned): `context/foundation/autonomous-run.md` § 6 still names the 2026-11-14 board as the
  design source → `[human]`/orchestrator row (re-run `/10x-autonomous-run --setup` or an owner edit).

### Open follow-ups whose `Trigger:` names the landing or a theme/UI change

| Source | Item | Take |
|---|---|---|
| `archive/2026-11-17-portal-landing-page/follow-ups/review-fixes.md` #2 | `LANDING_HEADER` is spoofable; `Trigger: any change that adds data to the landing page` | **does not fire** (no data added); keep |
| same file #1 | `prd-v2.md` FR-001 still says no public pages; `Trigger: next /10x-prd run` | not this change; unchanged |
| same file #4 | `src/core/portal/gate.ts` not Prettier-formatted; `Trigger: the next change that edits gate.ts` | fires only if this change edits `gate.ts` — it should not need to |
| `archive/2026-11-14-portal-theme-refresh/change.md` § follow-ups (Materiały) | `max-w-[68ch]` → container token; `item-row.tsx` grid literals → tokens; two icon sets; `EmptyState` heading level | belong to `signal-portal` (logged-in views). This change may **publish** `--container-reading` (68ch) so `signal-portal` can drop the exceptions; it does not touch the views |
| `archive/2026-11-16-portal-sources/follow-ups/review-fixes.md` #5 | dialog width token; `Trigger: a second dialog in the portal` | does not fire (no dialog) |
| `archive/2026-11-13-item-browse-and-page/follow-ups/review-fixes.md` #6 (verdict labels written twice), #9 („Wyloguj” off-screen at 400 px) | Triggers: owner copy change / a nav-adding slice or a portal-UI fix slice | `signal-portal` (shell and verdicts); the landing's verdict pills are illustrative copy, not `VerdictBadge` |
| `archive/2026-11-07-ci-gate/follow-ups/review-fixes.md` (Google Fonts fetch in build) | Trigger: a red build naming fonts.googleapis.com | does not fire: fonts are self-hosted, no `next/font/google` |

### Suggested phase cut (coarse, for `/10x-plan`; research may move rows)

1. Tokens: Signal values onto the existing role names in `:root, .light` / `.dark`, new gradient/feature/highlight/
   motion/reading tokens, `signal-primary`/`signal-heading`/`signal-feature` utilities; `AGENTS.md` + `globals.css`
   source comment. Visual check of the logged-in Przegląd and Materiały in both themes (same or better).
2. Landing: server components (`LandingHeader`, `Hero`, `ProductPreview` client leaf, `Workflow`, `DeepDive`,
   `Newsletter` disabled + beta `mailto:`, `LandingFooter`), scoped CSS, inline mark; `landing-imports.test.ts` and
   (if needed) `ui-literals.test.ts` extended with deliberate breaks; the four h1 E2E assertions and `auth.setup.ts`
   updated in this phase; tab keyboard behaviour covered (unit or E2E).
3. E2E + visual gate: landing at 1280/400 under a stored `light` and `dark` preference (stays dark, `html` class
   unchanged), tab switching by keyboard, newsletter disabled, mailto href exact, login link → `/login`; logged-in
   regression screenshots.

## Autonomous decisions

1. **Next step `/10x-research signal-landing`, not `/10x-plan`** (the skill's default). Chosen: research — the step
   prompt fixes it, and the token merge (name collisions `accent`/`muted`/radius), the multi-file isolation test and the
   CSS-literal rule need grounding before a plan. Rejected: `/10x-frame` (the owner's intent is explicit). Would change:
   nothing — the prompt fixed it.
2. **Title in Polish, change notes in English** (like the archived examples). Would change: an owner rule on language
   of change docs.
3. **Logged-in portal after (a): „the same or better”, provisionally „better within near-identical values”.** Chosen
   (provisional, for research/plan to confirm): map the Signal dark and light values onto the **existing role names**
   (one source of truth; dark differs by a few RGB steps, e.g. surface `#161824`→`#14151f`, accent `#b9a6ff`→`#c0a9ff`;
   light accent moves `#6b4fd8`→`#7250ad`, contrast documented in the package `CONTRAST.md`), but **keep** the app's
   `--accent`/`--muted` meanings and the Tailwind radius scale, so no component changes shape or role. Rejected: (i)
   the adapter verbatim (repaints `accent` to watch-bg — a regression); (ii) Signal values only inside `.signal-landing`
   (a second copy of the palette that `signal-portal` would have to undo). Would change: the visual gate showing a
   logged-in regression (contrast of `--text-faint`/`--nav-active`, light accent on `--nav-active`) → fall back to (ii)
   for the conflicting roles and leave them to `signal-portal`.
4. **No font files added.** `public/fonts/` and `src/app/fonts.css` are byte-identical to the package. Would change: a
   glyph the landing needs outside latin/latin-ext or a Plex Mono weight other than 400/500.
5. **Login link relative `/login`, not the package's absolute production URL.** Why: no host names in the repo, same
   origin. Would change: nothing foreseeable.
6. **No newsletter client code at all** (disabled fieldset + „wkrótce” note), beyond the owner's „disabled”: no
   `config.js` port, no validation JS. Why: a disabled form needs no state; less public JS. Would change: the newsletter
   backend slice.
