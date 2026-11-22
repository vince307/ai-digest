# Handoff — `signal-portal-settings` (slice non-roadmap `fix:signal-portal-settings`)

Written by the `/10x-implement phase 1` step of run `2026-11-22-signal`. Phase 1 (tokens, shared props, Źródła) is
implemented and committed; phases 2–5 remain. The next agent must not get this wrong: E2E cannot add a source, so the
focus-after-delete proof lives in `portal-sources.spec.ts` (P5), and `signal-portal-settings.spec.ts` runs in project
`settings` and must write nothing.

## 1. State

| | |
|---|---|
| Branch | `feat/signal-portal-settings`, cut from `main` at `45e7dab`; P1 base commit `0784fdf` |
| Commits | plan commits + the P1 commit 8f85a84 `feat(signal-portal-settings): Tokens, shared props and Źródła (p1)` + one docs commit (this handoff, Progress shas) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| Progress rows remaining | 20 of 24 (`grep -c '^- \[ \]' plan.md`): 1.5 `[visual]` and P2–P5 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/globals.css`, `src/app/globals-tokens.test.ts` | six tokens (`--grid-template-columns-sources`, `--container-dialog`, `--spacing-section-index` 10rem, `--spacing-section-index-narrow`, `--spacing-editor` 18.75rem, `--leading-editor`) + one value-row test |
| `src/components/reading-desk/primitives.tsx` | `Card` `kicker`/`aside`/`focusableHeading` (absent = old markup); `SourceAvatar` `size="lg"` |
| `src/components/reading-desk/source-row.tsx` | `layout="list"` (default `compact` unchanged) |
| `src/components/reading-desk/confirm-delete.tsx`, `src/components/ui/button.tsx` | `eyebrow`, `afterDelete` (rAF after `await onConfirm()`, retry once; `onCloseAutoFocus` prevented on success), 440 px dialog, trigger `quiet-destructive` variant |
| `src/app/sources/{page,add-source-form,remove-source}.tsx` | package layout, kicker/description, stacked add form, key callout, archive sentence |
| `context/changes/signal-portal-settings/screenshots/before/` | 16 PNGs (12 planned + 4 `dashboard-*` extra), base `0784fdf` |
| `context/changes/signal-portal-settings/screenshots/after/` | the same views after P1, plus `sources-dialog-*` and `sources-1100-*` |
| `plan.md`, `change.md`, `handoff.md` | Progress 1.1–1.4 ticked, status `implementing`, this file |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint`, `pnpm format:check`, `tsc --noEmit` | clean (observed) |
| Vitest | 170 files / 3215 tests (baseline 170 / 3214, +1: tokens value row) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok, `portal-local: ok` |
| full `pnpm exec playwright test` | 96 passed (baseline 96, +0), no flake seen |
| break (a) `wide:grid-cols-[…]` in `sources/page.tsx` | `scripts/ui-literals.test.ts` red; restored |
| break (b) `--grid-template-columns-sources` deleted | `globals-tokens.test.ts` new row red; restored |
| break (c) trigger text „Skasuj” | `portal-sources.spec.ts` „Anuluj keeps the row…” red on `getByRole("button", { name: "Usuń" })`; restored |
| meta-check | (a)/(b) read the real files, so they prove the code and that the utility depends on the token; (c) proves the spec guards the restyled trigger's name in the rendered page. A wrong `layout="list"` on the dashboard would stay green (texts unchanged): that look is guarded only by the visual row 1.5 |
| dashboard unchanged | before/after `dashboard-*` PNGs differ only in seed timestamps (pixel diff: 1280 box covers the dated text; 400 px an 7x11 px area); the Źródła card markup is identical |
| ports 3100–3103 | free after the step |
| Visual compare | `/sources` 1280 dark vs `designs/signal/screenshots/sources-dark.jpg`: layout, kicker, h1, description, list/add split, state on the right, quiet „Usuń”, callout match; differences: no „✓ N aktywnych źródeł” pill (DESIGN-GAP, follow-up), the package's sample data/„Dane przykładowe” strip, the card title stays „Źródła” (change.md decision 3) and the add card carries production copy |

## 4. Next command

`/10x-implement signal-portal-settings phase 2`

## 5. Open

- Row 1.5 `[visual]` is not ticked (reviewer/owner): not observed here: the focus after a real delete (needs P5's spec; E2E cannot add a source back), add form error state, empty list, light 1100 px was shot but not inspected.
- DESIGN-GAP: pill „✓ N aktywnych źródeł” left out (follow-up in P4); the package's helper line under the field and „Dodaj źródło +” label are not used (spec asserts „Dodaj”).
- Quirk: Prettier reformats `wrap-anywhere` class order; `SourceRow list` rows sit flush against the card border through `-mx-5 -mt-4 -mb-5` on the `ul`.
- P2 first (settings sections); remaining manual rows per the earlier handoff: 2.4, 3.4 `[visual]`; 4.4, 4.5, 5.5 `[reviewer]`; 5.6 `[human]`.
- The before/after helper scripts live in the scratchpad only (login once, reuse storageState: the login-link throttle refuses a second request within a short window).

## 6. Autonomous decisions

1. **Extra `dashboard-*` before shots** (4 PNGs) to prove the dashboard unchanged; the plan asked for 12. Would change: nothing.
2. **Visual capture with a scratch Playwright script** (the repo's `@playwright/test` Chromium, root under the scratchpad seeded by `engine-seed.ts`, sink on 3103, portal on 3101) instead of `visual-capture.mjs`, because that script needs a separate playwright install and its auth is generic. Would change: the profile's script working for the mailed-link login.
3. **`-mt-4` on the list `ul`** so the first row meets the card header rule like the package. Would change: owner wanting the gap.
4. **Two commits** (code, then handoff + shas) because the Progress sha cannot be inside the commit it names; the step prompt's "ONE commit" is read as one code commit.
5. **`quiet-destructive` trigger keeps the visible name „Usuń”** (no aria-label). Would change: a spec needing the source name in the button.
