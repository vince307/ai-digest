# Visual review — `signal-landing` (2026-11-22)

Gate step of run `2026-11-22-signal`, per `.claude/skills/10x-autonomous-run/references/visual-gate.md`. Capture:
Playwright (the repo's `@playwright/test` Chromium) against the standalone build of `e9580d4` on the visual port 3101,
scratch engine root seeded by `tests/e2e/support/engine-seed.ts`, SMTP sink on 3102, login through the UI. Claude-in-Chrome
not used (optional for this step; Playwright gives committed files). 45 PNGs: 34 under `screenshots/landing/`, 11 under
`screenshots/after/` (list and how each was reached: `screenshots/README.md`). No code changed in this step.

## Landing vs the package (`designs/signal/screenshots/landing-desktop.jpg`, `landing-mobile.jpg`)

The full-page shots are the same height as the package at 1440 (3160 px both) and 37 px taller at 390 (4329 vs 4292,
the longer „Wkrótce” note). Section by section:

| Section | 1440 | 390 | Difference vs package |
|---|---|---|---|
| Header | brand + BETA, nav „Jak to działa” / „Zajrzyj do środka”, right CTA | brand, CTA; nav hidden (as package) | CTA reads „Zaloguj ↗” instead of „Otwórz aplikację ↗” (owner decision, row 3.6); nav links sit ~10 px wider apart than the package frame — within rendering noise of the self-hosted fonts |
| Hero | headline with gradient „konkretów.”, lead, primary + text link, note, orbit art with five labels and caption | art hidden, buttons wrap | none visible |
| Preview | window bar, sidebar, heading W47 / 2026, insight banner, tabs, article + chat column, caption | sidebar hidden, chat below article | none; each tab swaps article, chat and tags (Claude Code 18 min / MCP 6 min czytania / Agenci 24 min) — the package shows only tab 1 |
| Topics band | five topics with slashes | wraps to two lines | none |
| Workflow | eyebrow, two-line heading, side note, three steps with visuals | one column | none |
| Questions | „Przeczytaj. Dopytaj. Zrób z tego użytek.”, three tilted cards | cards below copy | none |
| Newsletter | heading with gradient line, email field, „Zapisz mnie”, consent | stacked, full-width button | form is disabled (button and field dimmed, `fieldset[disabled]`), and the package's one-line „Podgląd projektu — zapisy nie są jeszcze uruchomione.” is our two-line „Wkrótce — zapisy na newsletter jeszcze nie działają. Formularz niczego nie wysyła ani nie zapisuje.” with an accent rule (owner decision + DESIGN-GAP, row 3.6) |
| Beta contact | EARLY ACCESS badge, heading, „Napisz w sprawie testów ↗” | stacked, full-width button | none; `href` is the owner-approved `mailto:` (checked) |
| Footer | brand, „Mniej kart. Więcej pomysłów.”, „PROJEKT SIGNAL / 2026” | middle span hidden (as package) | none |

Checks recorded by the capture (computed in the page, not eyeballed):

- No horizontal scroll in any of the 45 shots (`scrollWidth <= innerWidth`).
- Each tab click sets `aria-selected="true"` on that tab; ArrowRight from the focused first tab moves focus and selection to „MCP”.
- Focus visible: skip link (2 px solid outline, the link slides into view), „Jak to działa” nav link (accent ring), the „Claude Code” tab (2 px solid `rgb(192,169,255)`). Tab order at 1440: skip → brand → two nav links → Zaloguj → hero CTA → „Zobacz przykład” → selected tab → „Zajrzyj do przykładowej rozmowy” → beta contact → footer brand (the disabled form is skipped, correctly).
- Reduced motion: `html` `scroll-behavior: auto`, 0 elements with a transition, 0 with an animation (default motion: `smooth`, 3 transitioned elements).
- Stored `light`: `<html class="light">`, yet body/landing background `rgb(12,13,19)`, text `rgb(240,238,248)` — identical to stored `dark`; shots 14 look the same.
- Footer mono text: 8 px at 1440, 7 px at 390 — exactly the package's `footer .mono{font-size:8px}` / `7px` (impl-review O6: faithful; small but decorative, no change).

Observations (none blocks; recorded in `follow-ups/review-fixes.md`):

1. **O4, now measured.** Next 16 keeps the left page mounted and hidden (`<div class="dark signal-landing" style="display: none !important">`) after the client navigation „Zaloguj” → `/login`, so `html:has(.signal-landing)` in `src/app/globals.css` keeps matching there: `/login` gets `html`/`body` background `rgb(12,13,19)`, `color-scheme: dark` and `scroll-behavior: smooth` even with stored `light`. Nothing of it shows: the login screen paints its own full-height light canvas (`after/login-after-landing-nav-light.png`), it has no native scrollbar or form control besides one button, and the scroll-to-top landed at `scrollY 0`. Not fixed here (the honest fix — a selector that ignores a hidden landing, or a plain `<a>` for „Zaloguj” — is a behaviour change better made with the portal restyle); a direct load of `/login` is unaffected.
2. **Newsletter copy run-together at 390** — „developera.Konkretne materiały.” has no space because `.newsletter-inner p br` is hidden at ≤540 px. The package screenshot has the same glitch (its CSS hides the `<br>` too), so it is faithful, not a port error. Fix is a space before the `<br>` in `src/app/landing/newsletter.tsx` `Newsletter`.
3. **O1 (tablist span)** — visually identical to the package; arrow keys work. Moving the span stays a follow-up (layout change).

## Logged-in views: before (`cfd6017`) vs after (`e9580d4`)

Same seed, same 1280 × 900 viewport; layout, radius, spacing and copy are unchanged in all six pairs (pixel diff: no
area of strong change except the seeded timestamps, which move with the seed time). What changed is colour only:

| Where | Before | After |
|---|---|---|
| Light accent (logo tile, primary buttons) | `rgb(107,79,216)` `#6b4fd8` | `rgb(114,80,173)` `#7250ad` — visibly a duller, warmer violet |
| Light sidebar background | `#ffffff` | `rgb(250,248,252)` — faint lavender tint |
| Light borders (sidebar edge) | `rgb(226,225,236)` | `rgb(222,217,231)` — slightly purple |
| Light canvas | `rgb(244,244,248)` | `rgb(245,243,248)` — same to the eye |
| Dark surface / cards | `rgb(22,24,36)` | `rgb(20,21,31)` |
| Dark accent | `rgb(185,166,255)` | `rgb(192,169,255)` |

Light accent on white stays readable (`#7250ad` on `#fff` = 6.06:1). `/items` and `/settings` show the same shifts; at
400 px (`after/overview-*-400.png`) the top bar, nav row and stat tiles render as before with the new tones. This is
the change row 1.6 asks the owner to accept.

## F2 — dark input border (shown, not changed)

`after/f2-input-dark.png` vs `after/f2-input-light.png` (the „Odbiorcy” field on `/settings`). Computed: dark
`--input` = `--border-strong` = `#655b77` on the card `#14151f` → **2.87:1** (3.06:1 on the canvas `#0c0d13`); before it
was `#686d8a` on `#161824` = 3.48:1; light `#91869f` on `#ffffff` = 3.43:1. Visually the dark field outline is still
findable but faint — a thin muted-violet line that reads more as a hint than an edge, noticeably softer than the
before shot's grey-blue outline. Below WCAG 1.4.11 (3:1). The package value was kept; `#6f6585` would give 3.35:1.
Owner's call (follow-up „Dark border-strong contrast”).

## Fixes made

None — no discrepancy against the package that the port caused. Differences are owner decisions (CTA label, disabled
newsletter and its note) or faithful copies of the package (footer size, mobile `<br>` glitch).

VISUAL: PASS — landing matches the Signal package section by section at 1440 and 390 (only the owner-decided CTA label and disabled newsletter note differ), focus, tabs, reduced motion and stored-light all verified; logged-in views change colour only, with F2 (dark input border 2.87:1) shown for the owner
