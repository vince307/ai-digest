# Handoff — `signal-portal-settings` (slice non-roadmap `fix:signal-portal-settings`)

Written by the `/10x-implement phase 2` step (phase 1 notes kept in §6) of run `2026-11-22-signal`. Phases 1 (tokens, Źródła) and 2 (Ustawienia sections, filters #14) are
implemented and committed; phases 3–5 remain. The next agent must not get this wrong: E2E cannot add a source, so the
focus-after-delete proof lives in `portal-sources.spec.ts` (P5), and `signal-portal-settings.spec.ts` runs in project
`settings` and must write nothing.

## 1. State

| | |
|---|---|
| Branch | `feat/signal-portal-settings`, cut from `main` at `45e7dab`; P1 base commit `0784fdf` |
| Commits | plan commits, P1 8f85a84, P2 b1b2d07 `feat(signal-portal-settings): Sekcje Ustawień (p2)`, docs commits (this handoff, Progress shas) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| Progress rows remaining | 17 of 24: 1.5 and 2.4 `[visual]`, P3–P5 |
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
| lint, format:check, tsc | clean (observed) |
| Vitest | 170 files / 3215 tests (baseline 170 / 3214, +1 from P1; P2 adds none) |
| build, smoke 3100 | ok |
| full `pnpm exec playwright test` | 96 passed (baseline 96, +0, no flake) |
| break (a) filters fields back on `defaultValue` | `settings-filters` red at `toHaveValue("99999")` (Received "180"); restored |
| break (b) footer note with `role="status"` | `settings-filters` red: strict mode violation, region „Filtry” resolved to 2 status elements; restored |
| meta-check | (a) is the real product behaviour of #14 read through the page (React resets an uncontrolled form after its action); (b) proves the one-live-region-per-card hazard is guarded. A first (a) attempt went red in `auth.setup` (login-link throttle right after the full run), so it was discarded and repeated; the valid red is the one above |
| ports 3100-3103 | free after the step |
| Visual | `/settings` 1280 and 400 dark inspected: index column / scroll row, kickers 01-06, footers, „Domyślny” tag, stacked buttons at 400. Not inspected: 1000 px, light, saving/error states |

## 4. Next command

`/10x-implement signal-portal-settings phase 3`

## 5. Open

- `[visual]` rows 1.5 and 2.4 not ticked (reviewer/owner); 2.4 also needs 1000 px, light, error/saving states.
- Shots: `screenshots/after/settings-{1280,400}-{light,dark}.png` (full page), `settings-1000-{light,dark}.png` (viewport only).
- Quirk: `FormFooter` (in `settings/form-message.tsx`) is the shared footer; the recipients reset/test-mail row is not full-width-stacked at 400 beyond `*:w-full` on its forms. P3 prompt cards keep their old bodies (kickers 05/06 already set).
- DESIGN-GAP: package draws three sections, index keeps six (comment in `page.tsx`).
- Manual rows per the plan: 3.4 `[visual]`; 4.4, 4.5, 5.5 `[reviewer]`; 5.6 `[human]`.
- Scratch capture setup lives only in the scratchpad (`vis2/cap.mjs`, seed `tests/e2e/support/engine-seed.ts`, sink 3103, portal 3101).

## 6. Autonomous decisions

1. **Extra `dashboard-*` before shots** (4 PNGs) to prove the dashboard unchanged; the plan asked for 12. Would change: nothing.
2. **Visual capture with a scratch Playwright script** (the repo's `@playwright/test` Chromium, root under the scratchpad seeded by `engine-seed.ts`, sink on 3103, portal on 3101) instead of `visual-capture.mjs`, because that script needs a separate playwright install and its auth is generic. Would change: the profile's script working for the mailed-link login.
3. **`-mt-4` on the list `ul`** so the first row meets the card header rule like the package. Would change: owner wanting the gap.
4. **Two commits** (code, then handoff + shas) because the Progress sha cannot be inside the commit it names; the step prompt's "ONE commit" is read as one code commit.
5. **`quiet-destructive` trigger keeps the visible name „Usuń”** (no aria-label). Would change: a spec needing the source name in the button.
6. (P2) **`FormFooter` helper** in `form-message.tsx` rather than per-form markup (five footers). Would change: nothing.
7. (P2) **Hint texts** read „Sekundy · od … do …” / „Dni · od … do …” followed by the old sentence. Would change: owner wanting the bare package hint.
8. (P2) **Model tag condition** is `source === "image"` (the type's word for the built-in default). Would change: nothing.
9. (P2) **Two commits again** (code, then handoff + shas).
