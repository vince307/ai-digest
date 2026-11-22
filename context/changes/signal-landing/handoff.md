# Handoff — `signal-landing` (slice non-roadmap, `fix:signal-landing`)

Written by the `/10x-research` step of run `2026-11-22-signal`. `research.md` answers the seven research questions and
proposes five coarse phases; nothing is planned or implemented. The next agent must not take the package's Tailwind
adapter verbatim (it redefines `--accent`/`--muted` and the radius scale) and must keep every literal colour in
`src/app/globals.css` only (research § 1, § 3).

## 1. State

| | |
|---|---|
| Branch | `feat/signal-landing`, cut from `main` at `89b3b8e` |
| Commits | 2 on top of `89b3b8e`: `docs(signal-landing): change identity (autonomous run)`, `docs(signal-landing): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| Progress rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the three files below were staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/signal-landing/research.md` | findings: token mapping table (Signal → existing names, both themes), new names, ≈25 consolidated `--landing-*` tokens for the prototype's 87 hex literals, fixed-dark wrapper `dark signal-landing` + `html:has(.signal-landing)`, CSS in `src/app/landing/landing.css` with `ui-literals` extended to `.css`, component tree with one client leaf (`ProductPreview`) and pure `nextTab`, import-test extension, login-link/smoke contract, a11y/motion/width checks, metadata, 5-phase cut with drivers |
| `context/changes/signal-landing/change.md` | frontmatter only: `status: new` → `preparing` |
| `context/changes/signal-landing/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/signal-landing` |
| `grep -oiE '#[0-9a-f]{3,8}\b' designs/signal/dist/style.css \| sort -u \| wc -l` | 87 distinct hex literals (4 used more than once) |
| read `next.config.ts` `turbopack.rules`, `vitest.config.ts`, `src/app/fonts.css` weights, `src/proxy.ts` `config.matcher` | as cited in research §§ 3–4 |
| Next docs `01-app/01-getting-started/11-css.md` | global CSS imported by a page is not removed on navigation; CSS Modules recommended for scoped CSS (research § 3) |
| Gate (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan signal-landing`

## 5. Open

- Choices for the plan (research § Open Questions): header CTA copy „Otwórz aplikację” (recommended, then the smoke
  marker in `scripts/portal-local.sh`, `scripts/portal-local.test.ts`, `scripts/image-smoke.sh` becomes `href="/login"`;
  `image-smoke.sh` is only exercised by the `ci-local` `image` job) vs „Zaloguj” (no script change).
- E2E/locators to change in the landing phase: `tests/e2e/portal-landing.anon.spec.ts` (tests 1 and 4),
  `tests/e2e/auth.setup.ts` (h1 + login link locator), `tests/e2e/run-and-source-status.anon.spec.ts`,
  `tests/e2e/portal-boundary.anon.spec.ts`.
- Risk: the logged-in portal changes colour values in phase 1 (light accent `#6b4fd8`→`#7250ad`); the visual gate
  checks Przegląd and Materiały in both themes; fallback in `change.md` decision 3.
- Unproven: CSS Modules under the `*.css` turbopack rule (`next.config.ts`); only if the plan chooses modules.
- `[human]`: `context/foundation/autonomous-run.md` § 6 still names the 2026-11-14 board (skill-owned). Owner
  acceptance of the landing and of the logged-in colour shift at the visual gate.
- Follow-up candidates (for `signal-portal`): favicon `src/app/icon.svg` in Signal colours; `--container-reading` to drop
  the `max-w-[68ch]` exceptions in `scripts/ui-literals.test.ts` `EXCEPTIONS`; Signal radius scale 6/10/16.

## 6. Autonomous decisions

1. **Map Signal values onto existing role names** (portal colours shift now) — chosen over the adapter verbatim (repaints
   `accent` to watch purple, reshapes `rounded-*`) and over a landing-only palette (duplicate the next change must undo).
   Would change: a logged-in regression at the visual gate → scope the conflicting roles to `.signal-landing`.
2. **Landing CSS in a plain `src/app/landing/landing.css`, every selector under `.signal-landing`, `ui-literals` extended to
   `src/app/**/*.css` minus `globals.css`/`fonts.css`** — rejected utility classes (bracketed values needed) and CSS
   Modules as default (unproven under the `*.css` loader rule). Would change: a build proving modules work there.
3. **Consolidate the 87 prototype literals into ≈25 `--landing-*` tokens** (tints via `color-mix` in `globals.css`) instead of
   one token per literal. Would change: the visual gate showing a visible fidelity loss against the screenshots.
4. **Inline mark (CSS gradient tile + `currentColor` glyph), no `public/mark.svg`, no SVG ids** — a public file is gated by
   the proxy matcher. Would change: a matcher change (out of scope).
5. **No peach token, no `themeColor`** — peach is used only by a status this change does not render; `themeColor` would be
   a `.tsx` hex literal. Would change: the plan rendering a peach status or the owner asking for `theme-color`.
6. **Header CTA „Otwórz aplikację” + smoke marker `href="/login"`** (recommended, not fixed) over keeping „Zaloguj”.
   Would change: the plan preferring zero script churn → „Zaloguj”, both are owner-sanctioned labels.
7. **Beta label „Napisz w sprawie testów ↗”** (screenshots, 19 Nov) over „Napisz do hello@ariom.cloud ↗” (`index.html`,
   18 Nov); the address stays public in the `mailto:` href. Would change: an owner word.
8. **Five phases (impl, tdd, impl, e2e, impl)**, E2E as its own phase so `/10x-e2e` meets a built feature. Would change:
   the plan folding phase 4 into 3.
9. `AskUserQuestion` never called; research delegated to no subagent (the scope was one change folder plus a dozen
   files already narrowed by `change.md`, read directly in the main context).
