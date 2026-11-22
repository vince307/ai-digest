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

