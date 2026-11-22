# Handoff — `signal-portal-settings` (slice non-roadmap `fix:signal-portal-settings`)

Written by the `/10x-e2e phase 5` step of run `2026-11-22-signal`. Phases 1-5 are committed; only review and owner rows remain.

## 1. State

| | |
|---|---|
| Branch | `feat/signal-portal-settings`, cut from `main` at `45e7dab` |
| Commits | plan commits, P1 8f85a84, P2 b1b2d07, P3 06b5356, P4 93aaae3, P5 e7b4875 `test(signal-portal-settings): E2E Źródła, Ustawienia i edytor promptu (p5)`, docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| Progress rows remaining | 6 of 25: 1.5, 2.4, 3.4 `[visual]`, 4.4, 4.5, 5.5 `[reviewer]`, 5.6 `[human]` (4.5 and 5.5 reviewer, 4.4 reviewer) |
| Working tree | clean after the docs commit; ports 3100-3103 free |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/signal-portal-settings.spec.ts` | new, 4 tests, write-free, runs in project `settings` (unanchored `testMatch`): sources-layout (1280 side by side, 1100 stacked, 400 no overflow), delete-dialog (names the source, archive note, „Anuluj” focused, cancel posts no Server Action), index (400 px one row, the list scrolls, page does not; 1280 index left of first section), editor (dirty, „Cofnij zmiany” client-only restore, versions `details` closed) |
| `tests/e2e/portal-sources.spec.ts` | confirmed-removal test gained `getByRole("heading", { name: "Źródła", level: 2 })).toBeFocused()` after the dialog hides |
| `plan.md` | Progress 5.1-5.4 ticked |

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, next typegen + tsc | clean (observed) |
| Vitest | 171 files / 3223 tests (baseline 170 / 3214; delta +0 in P5) |
| build, smoke 3100 | ok |
| full `pnpm exec playwright test` | 101 passed (P4 97 + 4 new), no flake, ports free after |
| break (a) `wide:grid-cols-sources` -> `lg:` in `sources/page.tsx` | sources-layout red (1100 px add card y 149 < 546); restored |
| break (b) index `ul` `flex-wrap` instead of `overflow-x-auto whitespace-nowrap` | index red („every index link is on one row”, 2 vs 1); restored |
| break (c) `afterDelete` removed from `RemoveSource` | `portal-sources` confirmed-removal red at `toBeFocused()` (inactive); restored |
| break (d) „Cofnij zmiany” `onClick` a no-op | editor red (`toHaveValue` after undo); restored |
| break (e) versions `<details open>` | editor red (`open` true, expected false); restored |
| meta-check | every break edits product code read through the rendered page; (c) shows the focus lands on the heading after the dialog closes (close vs unmount order settled in the browser) |
| Not run | none skipped |

## 4. Next command

`/10x-impl-review signal-portal-settings`

## 5. Open

- `[visual]` rows 1.5, 2.4, 3.4 not ticked; 3.4 still needs preview streaming/result/error, empty, default question, unavailable.
- `[reviewer]` 4.4, 4.5, 5.5 and `[human]` 5.6 stay unticked.
- `browser.newContext()` bypasses the fixture (`usage.spec.ts` `afterAll`, `portal-boundary.anon.spec.ts`); neither loads a thumbnail.
- Follow-ups: `follow-ups/review-fixes.md`.
- The preview panel keeps a status line (`min-h-5`) under the button.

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
15. (P4) **Fixture self-test asserts `toContain("net::ERR_BLOCKED_BY_CLIENT")`**: Chromium reports `net::ERR_BLOCKED_BY_CLIENT.Inspector` for `abort("blockedbyclient")`. Would change: a Playwright upgrade changing the suffix (the test then needs the prefix only, as now).
16. (P4) **Value/type import split** in the swap: `import { expect, test } from "./support/test"` plus `import type {…} from "@playwright/test"` (type imports stay on the package, per the plan). Fixture param named `provide`, not `use` (eslint react-hooks/rules-of-hooks flags `use`).
17. (P4) **`prettier --write tests/e2e` was run once and its unrelated reformatting reverted** (`manual-pickup.ts`, `portal-readiness.anon.spec.ts`, `manual-run.spec.ts`, `run-and-source-status.spec.ts` re-swapped by hand); `tests/` is outside `format:check`. Would change: nothing.
18. (P4) **Two commits** (code 93aaae3, then docs with shas and handoff), as in P1-P3.
19. (P5) **Index scroll assertion targets the inner `list`** (the `ul` is the scroller, not the `nav`). Would change: the overflow moving to the nav.
20. (P5) **Delete dialog title asserted by `toContainText(SEED_SOURCES.steady)`** on the level-2 heading (the row label is not known to the spec). Would change: a label that omits the handle.
21. (P5) **Two commits** (code e7b4875, then docs with shas and handoff), as in P1-P4.
