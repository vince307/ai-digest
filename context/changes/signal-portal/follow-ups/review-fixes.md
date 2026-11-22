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
