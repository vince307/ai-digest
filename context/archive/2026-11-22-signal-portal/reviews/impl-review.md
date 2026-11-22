<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: signal-portal Implementation Plan

- **Plan**: context/changes/signal-portal/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-22
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings, 4 observations

Range reviewed: `git diff b9bfae7...08791d0` (code + docs), then the review's own fix commit `b185faa`.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Suites (observed in this review, sandbox disabled)

| command | result |
|---|---|
| `pnpm lint && pnpm format:check` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` | 170 files / 3214 tests passed = baseline 167/3185 + 3 files / +29 tests (`query-links.test.ts`, `youtube-thumbnail.test.ts`, `watch-copy.test.ts`, plus the `--shadow-dialog` row in `globals-tokens.test.ts`) |
| `pnpm build` | exit 0 |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| full `pnpm exec playwright test` | run 1: 95 passed, 1 failed (`settings.anon.spec.ts` „settings-gate: an anonymous Server Action POST to /settings sends no test mail”, mail count 1 → 2: a parallel worker's mail; the proxy answered the redirect, no action ran) → re-run once: **96 passed** = baseline 90 + 1 (`items.spec.ts` `items-thumbnail`, P5) + 5 (`signal-portal.spec.ts`, P6) |
| `pnpm exec playwright test tests/e2e/signal-portal.spec.ts` after the fix commit | 7 passed (5 + `engine-seed` + `setup`) |
| ports 3100–3103 | free after every run |

Breaks re-executed:
- tdd (P2 a): `itemsHref` with `week` set before `verdict` → `query-links.test.ts` 4 rows red (exact-string, page-1, overrides, chip hrefs); restored, 9/9 green, `git diff` empty.
- e2e (P6 c): the tag chip's href built from `{ ...query, verdict: null }` in `activeFilterChips` → `signal-portal-chips` red (`toHaveCount(1)`, received 0); restored, `git diff` empty. Meta-check: the URL assertion right after the click passed on the pre-navigation URL (see F2); the chip count and the select values carried the proof.

Safety/behaviour checks (all pass):
- `git diff --name-only b9bfae7...HEAD -- src/core src/proxy.ts 'src/**/actions.ts' src/app/api` → empty: no Server Action, route, read model, proxy or auth change. No migration anywhere in the diff; rollback to `b9bfae7` needs no data change.
- Query params: `itemsHref` keeps q, source, verdict, week, tag, page (page > 1) — the pager's former private builder, byte-for-byte order; chips drop only their own key (unit rows + E2E).
- Client components (`filter-toggle.tsx`, `thumb-image.tsx`, `theme-toggle.tsx`, `chat-pane.tsx`, `confirm-delete.tsx`) import nothing from `src/core`; `query-links.ts` is imported only by server modules.
- Thumbnails: `i.ytimg.com` appears only in `src/lib/youtube-thumbnail.ts` (+ test) and the specs' abort routes; `ThumbImage` `<img alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer">`; no other external host in the diff (only the SVG namespace URI). Probe in Chromium: an off-screen `loading="lazy"` image reports `complete=false`, so `ThumbImage`'s ref check does not hide below-the-fold thumbnails at hydration.
- `scripts/ui-literals.test.ts` `EXCEPTIONS` is `[]` and the suite is green; the only new lint suppression is the planned `@next/next/no-img-element` in `ThumbImage`; no `@ts-ignore`, `.skip`, `.only`, `fixme`.
- Theme storage (`theme.ts`, `theme-script.tsx`) untouched; landing: only `landing-header.tsx` (O4, „Zaloguj” a plain `<a href="/login">` with `<span>Zaloguj</span>`).
- No host name, IP or e-mail address added; no `designs/` path under `src/`, `tests/`, `scripts/`; nothing under `designs/` or `.claude/` committed.

## Findings

### F1 — The rest of the E2E suite now reaches i.ytimg.com

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: tests/e2e/items.spec.ts, seed.spec.ts, item-page.spec.ts (every spec opening `/items` without a route)
- **Detail**: `ItemThumb` makes every video row request a thumbnail. `signal-portal.spec.ts` and `items-thumbnail` route the host; the other specs let the test browser fetch it from the internet. No assertion depends on it (`ThumbImage` hides on error), but the suite is no longer offline-only.
- **Fix**: one shared fixture (or per-spec `beforeEach`) aborting `https://i.ytimg.com/**`.
  - Strength: restores the hermetic suite; `items-thumbnail`'s later route still wins.
  - Tradeoff: touches many specs or the shared test setup — outside this review's minimal edit.
  - Confidence: HIGH — the pattern already exists in `signal-portal.spec.ts`.
  - Blind spot: none significant.
- **Decision**: DEFERRED — follow-up „E2E specs other than signal-portal reach i.ytimg.com” in `follow-ups/review-fixes.md` (Trigger: next change editing `tests/e2e/` or `playwright.config.ts`).

### F2 — Chip test checked the URL before the navigation happened

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: tests/e2e/signal-portal.spec.ts — test `signal-portal-chips`
- **Detail**: after clicking „Usuń: <tag>”, `toHaveURL(/verdict=watch/)` came first and passes on the old URL (which also has `verdict=watch`); the re-executed break showed it.
- **Fix**: wait on `not.toHaveURL(/tag=/)` first, then check `verdict=watch`.
- **Decision**: FIXED — `b185faa` (spec re-run: 7 passed).

### F3 — ThumbImage: a client leaf the plan did not budget

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: src/components/reading-desk/thumb-image.tsx `ThumbImage`; src/lib/youtube-thumbnail.ts `isPlaceholderThumbnail`
- **Detail**: the plan said `ItemThumb` has „no client code” and P5 adds 0 components; the orchestrator addition 5.8 added `ThumbImage` (hides on error or YouTube's 120 px placeholder). Seam checked: imports only `react` and the client-safe lib; covered by `items-thumbnail` and the ui-literals scan; AGENTS.md names it; the lazy-image probe above shows no premature hide.
- **Fix**: none needed; documented as Progress 5.8.
- **Decision**: ACCEPTED

### F4 — AGENTS.md said the top bar applies „at 800 px and below”

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: AGENTS.md § Project Structure (`src/app/` entry)
- **Detail**: `--breakpoint-nav: 50rem` is a min-width: at 800 px the sidebar shows; the top bar is below 800 px.
- **Fix**: „below 800 px”.
- **Decision**: FIXED — `b185faa`.

### F5 — settings-gate mail count races with parallel workers

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: tests/e2e/settings.anon.spec.ts — „settings-gate: an anonymous Server Action POST to /settings sends no test mail”
- **Detail**: pre-existing, not touched by this change; failed once (1 → 2 mails) while other workers wrote to the shared sink, green on the re-run.
- **Fix**: count only the test's own marker mails, or run it serially.
- **Decision**: DEFERRED — follow-up in `follow-ups/review-fixes.md`.

### F6 — Planned-but-untouched files and small plan deviations

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/app/items/[id]/summary-view.tsx, chat/composer.tsx, thread-picker.tsx, usage-meter.tsx, src/app/dashboard/source-list.tsx; src/app/landing/landing-header.tsx `LandingHeader`; src/app/items/filters.tsx `Filters` doc comment
- **Detail**: the listed files changed only by inheritance (`Button`, `Textarea`, `SourceRow`), which meets their contracts; the O4 anchor needed no `no-html-link-for-pages` suppression (lint green without it); the `Filters` comment „the page needs no JavaScript” overstates the streamed page (already the follow-up „The items page needs JavaScript to show its list”).
- **Fix**: none now.
- **Decision**: ACCEPTED

## [reviewer] rows

- 2.4 — ticked: `query-links.ts` imports from `src/core` only `formatWeekLabel` and the `ItemQuery` type (plus `VERDICT_LABELS` from `src/components/ui/verdict-badge.tsx`); importers are `filters.tsx`, `filter-chips.tsx`, `pager.tsx`, `watch-feature.tsx` (all server) and its test; `src/lib/youtube-thumbnail.ts` has no import.
- 5.5 — ticked after F4: AGENTS.md § Project Structure names `filter-chips.tsx`, `filter-toggle.tsx`, `query-links.ts`, `watch-feature.tsx`, `metric-strip.tsx`, `watch-copy.ts`, `youtube-thumbnail.ts`, `item-thumb.tsx`, `thumb-image.tsx`, the one icon module, the skip link and the top bar; § Phase 2 web app names `narrow`/`nav`/`wide`, `--radius-sm` 6 px, `--shadow-dialog`, `max-w-reading`, `ItemThumb`/`FilterSelect`; every follow-up entry carries `Trigger:`.
- 6.5 — ticked: role/label/text locators, no `waitForTimeout` (`expect.poll` on a condition), every test aborts or holds `i.ytimg.com`; two non-role locators by necessity (the `alt=""` image and its `aria-hidden` link), each commented.
- 5.6 `(CI at ship)` — left open: names ci-local jobs `gate` and `image`; seen in `.ci-local/62b79bf917797edb596c838d3ceee75476dbc99b/`: `gate.log` ` Test Files  167 passed (167)`, `      Tests  3181 passed | 4 skipped (3185)`, `├ ◐ /items`; `image.log` `PASS: portal / renders the landing`, `PASS: portal /items redirects to /login`.

MERGE: CLEAR — all suites green (96/96 E2E after one known-flake re-run, Vitest 170/3214), no route/action/core/proxy change, no migration, both WARNINGs fixed or queued with a Trigger.
