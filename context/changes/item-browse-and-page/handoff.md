# Handoff — `item-browse-and-page` (slice S-03)

Phases 1, 2 and 3 are committed (`94b76bf`, `8a3b2ba`, `23e1c49`). The next agent must not get two things wrong:
- **Row 1.1 stays unticked** (phase 1: classifier/verdict/label cases were never seen red).
- **Phase 4 is `Driver: impl`, full e2e yes.** The list page (`src/app/items/page.tsx`) has no filter form, count or pager yet; `no_match` shows a placeholder (`Brak materiałów dla tych filtrów`, no clear link) to replace in P4.

## 1. State

| | |
|---|---|
| Branch | `feat/item-browse-and-page` (cut from `main` at `5427696`) |
| Commits | `94b76bf` (p1), `8a3b2ba` (p2), plus docs commits and this handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` is not set by this run (unchanged: `plan_reviewed`) |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/page.tsx` | `/items`: TopNav + Suspense + `connection()` + `requireSession()` + `readItemList`; week groups, `ItemRow`s, busy/unavailable via `EngineState` |
| `src/components/reading-desk/{item-row,icons,nav}.tsx/.ts`, `engine-state.tsx` (moved from `src/app/dashboard/`) | kit `ItemRow` (adapted to `ItemView`), inline lucide shapes, `NAV_LINKS` (Przegląd, Materiały) |
| `src/components/ui/{verdict-badge,tag-chip}.tsx` | kit copies |
| `src/core/status/items.ts`, `format.ts` | `ItemView.tldr` added; `formatWarsawDate`, `formatDuration` |
| `tests/e2e/support/{engine-seed,seed-constants}.ts` | seed: `channels.json` (`SEED_CHANNEL_ID` -> `@e2e-steady`), claimed weeks (this and last year), partial post, exhausted failure, old no_captions, removed-source item; `SEED_ITEMS` constants |
| `tests/e2e/items.spec.ts`, `seed.spec.ts`, `portal-boundary.anon.spec.ts` | list spec (P6 extends), nav assertion, anon `/items` case |

Contract for P4: `readItemList` already filters; the page passes `parseItemQuery(await searchParams)`. `weekHeading` and `groups` live in the page file. `sources`, `weeks`, `tags`, `total`, `pages` unused yet.

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, typegen + tsc | OK |
| vitest | 78 files, 1731 tests (no delta; baseline 78 / 1731) |
| `pnpm build`, `portal-local.sh smoke 3100` | OK, port free |
| Full Playwright, cold | 13 passed (baseline 11, +2: `items.spec.ts`, anon `/items`); 3102 and 3103 free after |
| Break 1: `NAV_LINKS` without „Materiały” | seed.spec red: `Expected: "/items"` (attribute of the nav link); restored, `git diff` empty |
| Break 2: `/items` in the proxy `OPEN_PATHS` and `requireSession` removed | anon spec red: `Expected /login?next=%2Fitems`, received `http://127.0.0.1:3102/items`; restored, `cmp` identical |
| Meta-check | Break 2 is caught on the redirect first; the item-title assertion after it would also fail on an open page (the seeded title is rendered). Break 1 tests the link target, not a selector |
| `git grep better-sqlite3\|SELECT src/app src/components`, `"use client"` | none |

## 4. Next command

`/10x-implement item-browse-and-page phase 4`

## 5. Open

- Row 1.1 unticked (phase 1: classifier/verdict/label cases never seen red); rows 1.6, 2.8, 3.7 are `[reviewer]`; manual 5.8 (visual), 5.9 to 5.11, 6.7 (human), 6.6 (reviewer) unchanged.
- DESIGN-GAPs recorded in code comments (not yet in `change.md`): 1 week heading text, 2 waiting row text, 3 „tylko fragment wpisu”, 8 no remote thumbnail / nav entries; new: the kit's row has a one-line takeaway, so `ItemView.tldr` was added (a small P2 contract extension, tests still green).
- Risks carried: the 404 via proxy `itemExists` (P5), VPS cold-cache timing.

## 6. Autonomous decisions

1. **Icons**: the portal has no `lucide-react`; `reading-desk/icons.tsx` holds inline copies (as S-02's `dashboard/icons.tsx`). Rejected: adding the dependency. Would change: the owner allowing it.
2. **`ItemView.tldr` added** for the kit's takeaway line; `no_items` shows „Brak materiałów”, `no_match` a placeholder until P4 (the plan's "none" naming in P3 text is the engine's `no_items`).
3. **Anon `/items` case** added to `portal-boundary.anon.spec.ts` (no existing spec covered `/items`, so break 2 had no target); plus `items.spec.ts` for the row variants.
4. **Manual-confirmation gate, commit message, next-phase prompt** decided in place: committed the planned set only, stopped after phase 3. `tests/e2e/support/mailbox.ts` was reformatted by an unscoped prettier run and restored, not committed.
