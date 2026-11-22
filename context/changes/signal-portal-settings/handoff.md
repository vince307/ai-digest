# Handoff — `signal-portal-settings` (slice non-roadmap `fix:signal-portal-settings`)

Written by the `/10x-implement phase 4` step of run `2026-11-22-signal`. Phases 1-4 are committed; only the E2E phase 5 remains. Do not let phase 5 add a spec that writes (project `settings` runs `signal-portal-settings.spec.ts` in parallel with `settings.spec.ts`, plan review F2) and import `test`/`expect` from `./support/test`.

## 1. State

| | |
|---|---|
| Branch | `feat/signal-portal-settings`, cut from `main` at `45e7dab` |
| Commits | plan commits, P1 8f85a84, P2 b1b2d07, P3 06b5356, P4 93aaae3 `test(signal-portal-settings): Infrastruktura testów, dokumenty, follow-upy (p4)`, docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| Progress rows remaining | 9 of 25: 1.5, 2.4, 3.4 `[visual]`, 4.4, 4.5 `[reviewer]`, P5 (5.1-5.4 plus 5.5 `[reviewer]`, 5.6 `[human]`) |
| Working tree | clean after the docs commit; ports 3100-3103 free |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/support/test.ts` | new: `test` = base with a `context` fixture aborting `https://i.ytimg.com/**` (`blockedbyclient`), re-exports `expect` |
| `tests/e2e/offline-fixture.spec.ts` | new: one test, a page-started request to the thumbnail host fails `ERR_BLOCKED_BY_CLIENT` |
| 26 files under `tests/e2e/` (24 specs, `auth.setup.ts`, `engine.seed.ts`) | value import swapped to `./support/test` (types stay on `@playwright/test`); `signal-portal.spec.ts` lost its `beforeEach` route |
| `tests/e2e/settings.anon.spec.ts` | `mailCount` and `mailbox` import gone, test retitled „… is redirected to login before any action runs” with a comment on why |
| `tests/e2e/portal-sources.spec.ts` | F6: `next-action` POST collector, `toHaveLength(0)` with the dialog open, right after it hides (before `row.toBeVisible()`) and after the reload |
| `AGENTS.md` | `/sources` and `/settings` sentences, `tests/e2e/` (`support/test.ts`, `offline-fixture.spec.ts`), tokens line gained the six layout tokens; `grep -c "Signal decision of 2026-11-22"` = 1 before and after |
| `follow-ups/review-fixes.md` | new: five entries, each with `Trigger:` |
| `plan.md` | Progress 4.1-4.3 ticked |

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, next typegen + tsc | clean (observed; one lint error, `use` as fixture param, fixed) |
| Vitest | 171 files / 3223 tests (= P3; main baseline 170 / 3214; delta +0 in P4, no src change) |
| build, smoke 3100 | ok |
| targeted specs (offline-fixture, settings.anon, portal-sources, items, signal-portal) | 21 passed (then fixture test fixed, see §6.15) |
| full `pnpm exec playwright test`, run 1 | 97 passed (P3 96, +1 offline fixture), no flake |
| full `pnpm exec playwright test`, run 2 | 97 passed, no flake; the `settings.anon` race did not recur in either run |
| break (a) `context.route` removed in `support/test.ts` | `offline-fixture` red (`waitForEvent("requestfailed")` timeout, no request failed with the client block); restored |
| break (b) `/settings` added to `OPEN_PATHS` in `src/proxy.ts` | `settings.anon` Server Action test red (not 3xx; the Next server logged the Server Reference ID error), the visit test red too; restored |
| break (c) `ConfirmDelete` calls `onConfirm()` when the dialog opens | F6 test red at the first count: „opening the dialog fires no Server Action”, Received length 1 (not a timeout); restored |
| break (d) sweep grep on a scratch copy of `seed.spec.ts` with the old import | 1 hit; real tree 0 hits |
| meta-check | (a)-(c) break the fixture or product code through the browser. Page routes still win over the context route: `signal-portal.spec.ts` (page.route holding thumbnail requests) and the `items.spec.ts` thumbnail test passed with the context route active. (d) proves the grep pattern matches the old import form |
| seam sweep counts | value imports outside `support/test.ts` 0; `beforeEach` in `signal-portal.spec.ts` 0; `mailCount` in `settings.anon.spec.ts` 0; `rounded-lg`/`lg:`/`max-w-lg` in `src/app/settings`, `src/app/sources`, `confirm-delete.tsx` 0; `w-11/12` 0; the `ConfirmDelete` trigger is `quiet-destructive` (the only `variant="destructive"` left is the confirm button inside the dialog, 1); old `11rem`/`15rem` tokens 0; `EXCEPTIONS` empty; `designs/` paths under `src`/`tests` 0; „2026-11-14” in AGENTS.md only in the history clause (line of the UI values rule) |
| Not run | none skipped |

## 4. Next command

`/10x-e2e signal-portal-settings phase 5`

## 5. Open

- `[visual]` rows 1.5, 2.4, 3.4 not ticked (reviewer/owner); 3.4 still needs preview streaming/result/error, empty, default question, unavailable.
- `[reviewer]` 4.4, 4.5, 5.5 and `[human]` 5.6 stay unticked.
- `browser.newContext()` bypasses the fixture (`usage.spec.ts` `afterAll`, `portal-boundary.anon.spec.ts`); neither loads a thumbnail (plan review F7, noted in the `support/test.ts` header and AGENTS.md).
- Follow-ups: `context/changes/signal-portal-settings/follow-ups/review-fixes.md` (pill, F9 sources leftovers, scroll-spy, radius scale closed, `[human]` profile § 6 and `test-stack.md` § E2E naming `support/test.ts`).
- The preview panel keeps a status line (`min-h-5`) under the button, so a little space shows below „Podgląd” when idle.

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

