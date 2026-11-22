# Screenshots — `signal-portal`

Judgement: `../reviews/visual-review.md`. Package targets (local-only, never committed): `designs/signal/screenshots/`
`overview-dark.jpg`, `overview-light.jpg`, `items-dark.jpg`, `items-mobile.jpg`, `detail-dark.jpg`.

## `before/` (Phase 1, base `b9bfae7`) and `after/` (phase shots, Phases 1–5)

Taken by the implement steps; `before/`: overview, items, item, settings × 1280/400 × light/dark (16 files); `after/`:
the same views plus detail/chat at 1100, items chips and filters-open, overview 700/1000, shell home (38 files).

## `gate/` (visual gate, 2026-11-22, 116 files)

Playwright (repo `@playwright/test` Chromium, headless; scratch script not committed) against the standalone build on
port 3101, SMTP sink on 3102, login through the UI (link read from the sink). Theme set through `localStorage`
`ai-digest-theme` before load. Viewports: `1280` = 1280×900, `400` = 400×860, `1000`/`700`/`1100` = that width × 900.
`-full` = `fullPage: true` (content below the fold only; the sticky sidebar is drawn where the stitch put it — not a
layout defect). Roots (scratch, under `$TMPDIR`): **pop** = E2E seed + one long-title watch video through the engine
stores; **empty** = seed `empty` variant; **broken** = `empty` with an unreadable `ai-digest.db`. `i.ytimg.com` aborted
unless the name says `thumbs` (local stand-in image). Every file: no horizontal scroll; theme class as named.
Frames `sidebar-*` and `detail-1100-*` are from `6afe7d7` (after the fix); all others from `da26430` (the fix changes
nothing at 1280 or 400: the eyebrow is hidden and the toggle label is sr-only below 800 px, and at 224 px nothing wrapped).

| State | Files (× `light`, `dark`) | Root · how reached |
|---|---|---|
| Przegląd, watch block | `overview-1280-*`, `overview-400-*`, `-full` of each | pop · `/` |
| Watch link → list | `items-watch-from-overview-1280-dark` | pop · click the block's link |
| Przegląd, 0 watch | `overview-empty-1280-*`, `overview-empty-400-*` | empty · `/` |
| Przegląd, unavailable | `overview-broken-1280-*`, `overview-broken-400-*` | broken · `/` |
| Materiały, unfiltered (thumb failed → icon, blog row, long title, state lines) | `items-1280-*`, `items-400-*`, `-full` of each | pop · `/items` |
| Thumbnails served | `items-1280-*-thumbs`, `items-400-*-thumbs` | pop · `/items`, stand-in image |
| Filters unfolded at 400 | `items-400-*-filters-open` | pop · click „Filtry” |
| Chips (two filters) | `items-1280-*-chips`, `items-400-*-chips` | pop · `/items?verdict=watch&tag=agenty-e2e` |
| Empty result | `items-1280-*-empty-result`, `items-400-*-empty-result` | pop · `/items?q=zzzbrakwynikow` |
| Empty archive | `items-empty-1280-*`, `items-empty-400-*` | empty · `/items` |
| Items unavailable | `items-broken-1280-*`, `items-broken-400-*` | broken · `/items` |
| Detail | `detail-1280-*`, `detail-400-*`, `-full` of each, `detail-1100-*` | pop · `/items/e2eVidClaim01` |
| Transcript open | `detail-transcript-open-1280-*`, `detail-transcript-open-400-*` | pop · click „Transkrypcja” |
| Chat saved thread | `chat-saved-1280-*`, `chat-saved-400-*` | pop · `/items/e2eVidNoCap01` |
| Chat idle (no thread) | `chat-idle-1280-*`, `chat-idle-400-*` | pop · `/items/vgLongTitle01` (first visit per theme/width) |
| Chat generating | `chat-generating-1280-*`, `chat-generating-400-*` | pop · „Wyślij”, shot 1.2 s into the scripted stream |
| Chat answer | `chat-answer-1280-*`, `chat-answer-400-*` | pop · status „Odpowiedź gotowa.” |
| Chat error line | `chat-error-1280-*`, `chat-error-400-*` | pop · question with `[e2e:error]` |
| Chat paused line | `chat-paused-400-dark` (dark only) | pop · question with `[e2e:limit]` |
| Share page glance | `share-1280-*`, `share-400-*` | pop · „Podsumuj i wyślij” |
| Sidebar widths | `sidebar-1280-*`, `sidebar-1000-*`, `sidebar-700-*` (`/items`), same with `-overview` (`/`) | pop |
| Skip link focus | `focus-skip-1280-*`, `focus-skip-400-*` | pop · first Tab on `/` |
| Nav focus ring | `focus-nav-1280-*`, `focus-nav-400-*` (brand link), `focus-nav-link-1280-*` („Materiały”) | pop · Tab |
| F2 input border | `f2-input-*` (crop of the filter panel) | pop · `/items` |
| F2 dialog border + initial focus | `f2-confirm-delete-*` | pop · `/sources`, „Usuń” on the first row (not confirmed; Escape) |
| Sources, settings glance | `sources-1280-*`, `settings-1280-*` | pop |
