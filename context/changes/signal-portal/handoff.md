# Handoff — `signal-portal` (slice fix:signal-portal)

Written by the `/10x-implement signal-portal phase 1` step (run `2026-11-22-signal`). Phase 1 is committed
(`0141de2`); the next step is Phase 2 (tdd). The next agent must not get wrong: every phase runs the full E2E in its
gate, and the shell must keep ≤ 7 Tab stops before the theme switch (`theme.spec.ts`).

## 1. State

| | |
|---|---|
| branch | `feat/signal-portal`, cut from `main` at `b9bfae7` |
| commits | 4 docs commits + `0141de2` `feat(signal-portal): fundament i powłoka Signal (p1)` (+ a docs follow-up for this handoff) |
| pushed / PR / merged | no / none / no |
| `change.md` status | `in_progress` |
| `## Progress` rows remaining | 28 (`grep -c '^- \[ \]' plan.md`) |
| working tree | clean after the docs commit (`designs/` excluded, `.claude/` ignored) |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/app/globals.css`, `globals-tokens.test.ts` | `--radius-sm` 6px, `--shadow-dialog` (both themes), breakpoints `narrow`/`nav`/`wide`, sidebar 224 + `--spacing-sidebar-narrow` 190, `--nav-active` = watch tint / accent text, F2 `.dark --border-strong #6f6585`; new parity row |
| `src/components/ui/{button,input,textarea,tag-chip,verdict-badge}.tsx` | Signal look; `VERDICT_LABELS` exported and used by `items/filters.tsx` |
| `src/components/reading-desk/{primitives,confirm-delete,brand-mark,icons,source-row,theme-toggle,app-shell}.tsx` | `Card` (no shadow, header row), `StatTile variant="cell"`, `EmptyState headingLevel`, `max-w-reading`; dialog `shadow-dialog`; gradient brand tile; one icon module (`CheckIcon`, `XCircleIcon` added); shell = 224/190 sidebar, top bar below 800 px, skip link, `<main id="main">` |
| `src/app/dashboard/icons.tsx` | deleted; importers `page.tsx`, `run-summary.tsx`, `source-row.tsx` moved |
| `src/app/icon.svg`, `src/app/landing/landing-header.tsx` | Signal favicon; „Zaloguj” is a plain `<a href="/login">` (the planned eslint disable was an unused directive, so left out) |
| `scripts/ui-literals.test.ts` | `app-shell.tsx` entry and `primitives.tsx` `max-w-[68ch]` entry removed |
| `context/changes/signal-portal/screenshots/before/` (16), `after/` (16 + `overview-1000-dark`, `overview-700-dark`) | before shots taken on base `4afabdf` before any edit; after shots from the P1 build |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/signal-portal` |
| before shots | 16 PNGs, port 3101, scratch root under the scratchpad (engine-seed), own SMTP sink on 3104; servers stopped |
| `pnpm lint && pnpm format:check` | green |
| typecheck (`next typegen` + `tsc --noEmit`) | green |
| Vitest | 167 files / 3186 tests (baseline 167 / 3185, +1: `--shadow-dialog` row) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | green, `>Zaloguj<` still served |
| full `pnpm exec playwright test` | 90 passed (baseline 90, +0), no flake |
| deliberate break (a) | `max-w-[68ch]` back in `EmptyState`: `ui-literals` red (`primitives.tsx:100: max-w-[68ch]`), restored, green |
| deliberate break (b) | `--shadow-dialog` removed from `.dark`: both token rows red, restored, green |
| meta-check | (a) is red because no exception remains for `primitives.tsx` — it proves the exception really left; (b) reads the real `globals.css`, not a copy |
| ports 3100–3104 | free after |

## 4. Next command

`/10x-tdd signal-portal phase 2`

## 5. Open

- Manual rows (human checklist): 1.5 `[visual]` (sidebar at 1280/1000/700 and 400 px, skip link focus, F2 border,
  `/sources` `/settings` glance — implementer compared the shell at 1280 dark, 700 dark, 400 light and `/settings` 1280
  dark to the package screenshots: matches; the skip link and the F2 border were not looked at by eye); 1.6 `[human]`
  owner accepts F2 `#6f6585`; 3.5, 4.5, 6.6 `[human]`; `[visual]` 3.4, 4.4, 5.4; `[reviewer]` 2.4, 5.5, 5.6, 6.5.
- Known risk: `theme.spec.ts` reaches the switch in ≤ 10 Tabs; the shell now has 7 (skip link, brand, 4 links, switch).
- The active-link marker is hidden below 800 px (`max-nav:before:hidden`); the package keeps it only in the sidebar.
- Still `[human]` from signal-landing: `context/foundation/autonomous-run.md` § 6 names the 2026-11-14 board.
- DESIGN-GAPs planned for later phases: `WATCH_EMPTY`, production-only `ManualRun`/`UsageCard` panels, processing-state
  filter options and „Na początek”.
- No lessons file in the foundation folder; none applied.

## 6. Autonomous decisions

1. Before shots on the item page use `e2eVidClaim01` (the seeded claimed item; the chat thread is on another item).
   Would change: the visual gate wanting the saved chat thread in the shot.
2. Own capture script (scratchpad, `@playwright/test` chromium) instead of `visual-capture.mjs`: the auth flow needs
   the SMTP sink mailbox. Would change: nothing.
3. Dropped the planned `eslint-disable @next/next/no-html-link-for-pages` on the landing „Zaloguj”: the rule does not
   fire for an App Router path, the directive was reported as unused.
4. Card header row is the `h2` itself with negative margins (`-mx-5 -mt-5 border-b`), keeping every `Card` caller
   unchanged. Would change: a caller needing another padding.
5. Mobile top bar hides the nav icons and the active marker (package does the same for icons).
6. Plan decisions of the review stay as recorded in `plan.md` `## Autonomous decisions` and the earlier handoff.
