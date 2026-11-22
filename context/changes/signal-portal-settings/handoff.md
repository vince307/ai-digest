# Handoff — `signal-portal-settings` (slice non-roadmap `fix:signal-portal-settings`)

Written by the `/10x-implement phase 3` step of run `2026-11-22-signal`. Phases 1-3 (tokens and Źródła, Ustawienia sections,
prompt editor) are implemented and committed; phases 4 and 5 remain. Notes of P1/P2 are kept in §6.

## 1. State

| | |
|---|---|
| Branch | `feat/signal-portal-settings`, cut from `main` at `45e7dab` |
| Commits | plan commits, P1 8f85a84, P2 b1b2d07, P3 06b5356 `feat(signal-portal-settings): Edytor promptów (p3)`, docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| Progress rows remaining | 12 of 25: 1.5, 2.4, 3.4 `[visual]`, P4, P5 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/lib/group-digits.ts`, `.test.ts` | `groupDigits(n)`: from 10 000 a U+00A0 every three digits (8 rows) |
| `src/app/settings/prompt-editor.tsx` | editor bar (`label`), fixed-sizing 300 px mono textarea, counter row with „Cofnij zmiany” / „Zapisz prompt”, two `<details>` („Wersje promptu” + count chip, „Jak działa podgląd?”), `PreviewPane` directly under |
| `src/app/settings/preview-pane.tsx` | panel „Sprawdź na materiale” (`rounded-md bg-surface-raised`), 2-column selects from `narrow:`, result `wide:grid-cols-2` on `border-strong` |
| `src/app/settings/page.tsx` | „Wbudowany” tag on prompt cards when `activeId === "default"`; index `nav` gets `nav:max-h-dvh nav:overflow-y-auto` |
| `tests/e2e/settings.spec.ts` | `openVersions` helper, still-open assertion after a restore |
| `screenshots/after/prompt-{films,posts}-{clean,dirty,undo,versions-open,explain-open,overlimit}-{1280,400}-{dark,light}.png`, `settings-sticky-index-1280-{dark,light}.png` | P3 captures (card element shots) |

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, tsc | clean (observed) |
| Vitest | 171 files / 3223 tests (P2 170 / 3215, +1 file, +8 rows; main baseline 170 / 3214) |
| build, smoke 3100 | ok |
| full `pnpm exec playwright test` | 96 passed (baseline 96, +0, no flake) |
| break (a) first `openVersions` removed | `settings-prompt-versions` red: `toHaveCount(1)` Received 0; restored |
| break (b) „ · niezapisane zmiany” dropped | same test red on `toContainText` (marker missing); restored |
| break (c) `groupDigits` returns `String(n)` | 4 rows red (10000, 32000, 123456, 1000000); restored |
| meta-check | (a) proves the `<details>` is closed in the rendered page (open by default would stay green); (b) proves the restyle kept the asserted dirty marker; (c) proves rows test grouping, not only the type. After restore `settings.spec` + `settings.anon` 56 passed |
| ports 3100-3103 | free after the step |
| Visual | 1280 and 400 dark (and light) card shots compared to `prompts-dark.jpg`: clean, dirty with counter, undo, versions collapsed and expanded, explanation, over limit, preview idle. Not inspected: preview streaming/result/error, empty text, default question, versions after restore, unavailable state |

## 4. Next command

`/10x-implement signal-portal-settings phase 4`

## 5. Open

- `[visual]` rows 1.5, 2.4, 3.4 not ticked (reviewer/owner); 3.4 still needs preview streaming/result/error, empty, default question, unavailable.
- Manual rows: 4.4, 4.5, 5.5 `[reviewer]`; 5.6 `[human]`.
- The preview panel keeps a status line (`min-h-5`) under the button, so a little space shows below „Podgląd” when idle.
- Scratch capture lives only in the scratchpad (`vis-p3/cap3.mjs`, engine seed, sink 3103, portal 3101); it was stopped.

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
10. (P3) **Sticky index** (orchestrator addition, row 3.5): the `nav` already had `nav:sticky nav:top-6`; added `nav:max-h-dvh nav:overflow-y-auto` (its own height and scroll). Verified at 1280 by scrolling to the page end: nav box y=24, all six links visible (`settings-sticky-index-1280-*.png`); ≤800 px horizontal nav unchanged. Would change: owner wanting a different offset.
11. (P3) **Editor height**: `field-sizing-fixed min-h-editor resize-y` (the `Textarea` default `field-sizing-content` would grow with the prompt; the package scrolls inside 300 px). Would change: owner preferring auto-grow.
12. (P3) **Form messages** under the editor have no min height (`className="text-small"`), and the reset-button row is `empty:hidden`, to avoid a 100 px gap under the counter. Would change: layout shift on a message being unwanted.
13. (P3) **Version count chip** shows `view.versions.length`; the explanation `details` carries the old paragraph; the `h3` „Wersje”/„Podgląd” went. Would change: nothing.
14. (P3) **Two commits** (code 06b5356, then docs with shas), as in P1/P2.
