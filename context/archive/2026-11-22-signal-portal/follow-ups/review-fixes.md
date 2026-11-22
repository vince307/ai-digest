# Follow-ups — signal-portal

## /sources, /settings and prompt layouts in the Signal package
Trigger: signal-portal-settings
`/sources`, `/settings` (index, forms, prompt editor) were only inherited through tokens and shared primitives; their own layouts from the package (source cards, settings index and sections, prompt versions) are not drawn here.

## Full radius scale
Trigger: signal-portal-settings
`--radius-lg` stays as it is; remap it to 16 px if the settings change wants the package's full 6/10/16 scale.

## Processing-state filter options and „Na początek”
Trigger: owner asks, or a read-model change
`src/app/items/filters.tsx` has no filter for the processing state (W kolejce, Brak transkryptu) and no „Na początek” control; the package draws them, the read model does not offer them.

## Preview tablist semantics (O1 of signal-landing)
Trigger: the next change that edits `src/app/landing/product-preview.tsx`
Move the „3 wybrane materiały” span out of the `role="tablist"` element and give the tabpanel `tabIndex={0}`.

## Autonomous-run profile still names the 2026-11-14 board
Trigger: [human] next `/10x-autonomous-run --setup`
`context/foundation/autonomous-run.md` § 6 names the board as the design source; a foundation document, changed by the setup interview.

## Thumbnails off
Trigger: owner word
The browser requests `i.ytimg.com` (no referrer) for each video row. If the owner refuses third-party requests, `ItemThumb` becomes icon-only (drop `ThumbImage`).

## The items page needs JavaScript to show its list (found by phase 6)
Trigger: owner word, or the next change to `src/app/items/page.tsx`
`ItemList` sits behind `Suspense` with `connection()`, so React streams it into a `<div hidden id="S:0">` that only the inline swap script reveals: with JavaScript off the whole filter form and list stay hidden (the HTML is there). AGENTS.md and `filter-toggle.tsx` say the GET form works without JavaScript; this holds for the server markup only. `tests/e2e/signal-portal.spec.ts` therefore asserts the raw response (toggle `aria-expanded="true"`, no fold class), not a no-JS page. Fix is a design choice (a `<noscript>` style un-hiding `#S:0`, or dropping the claim).


## E2E specs other than signal-portal reach i.ytimg.com (found by impl review)
Trigger: the next change that edits `tests/e2e/` or `playwright.config.ts`
Every spec that opens `/items` without routing `https://i.ytimg.com/**` (`items.spec.ts` apart from `items-thumbnail`, `seed.spec.ts`, `item-page.spec.ts`, …) now makes real thumbnail requests from the test browser. Assertions do not depend on them (a failed image hides itself, `ThumbImage`), but the suite is no longer offline-only. Fix: one shared fixture (or a `beforeEach` per spec) that aborts the host, as `signal-portal.spec.ts` does; `items-thumbnail` registers its own route later, so it still wins.

## settings-gate mail count races with parallel workers (seen in impl review)
Trigger: the next change that edits `tests/e2e/settings.anon.spec.ts` or `tests/e2e/support/mailbox.ts`
`settings-gate: an anonymous Server Action POST to /settings sends no test mail` compares `mailCount()` before/after while other workers' tests write to the same sink (Expected 1, Received 2 once in the review's first full run; green on the re-run, 96/96). The proxy answered 303 to `/login?next=`, so no action ran. Fix: count only mails to the test's own marker, or run that test serially.
