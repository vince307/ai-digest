# Screenshots — `signal-portal-settings`

Judgement: `../reviews/visual-review.md`. Package targets (local-only, never committed): `designs/signal/screenshots/`
`sources-dark.jpg`, `settings-dark.jpg`, `settings-mobile.jpg`, `prompts-dark.jpg`.

## `before/` (Phase 1, base `45e7dab`) and `after/` (phase shots, Phases 1–3)

Taken by the implement steps. `before/` (16): dashboard, prompts, settings, sources × 1280/400 × light/dark. `after/`
(76): the same views plus sources 1100 and the dialog, settings 1000 and the sticky index, and the prompt editor per
prompt (`films`/`posts`) clean, dirty, undo, over the limit, versions open, explanation open × 1280/400 × light/dark.

## `gate/` (visual gate, 2026-11-23, 232 files)

Playwright (repo `@playwright/test` Chromium, headless; scratch script not committed) against the standalone build on
port 3101, SMTP sink on 3102, login through the UI. Theme through `localStorage` `ai-digest-theme`. Viewports: `1280` =
1280×900, `1100`/`1000` = that width × 900, `400` = 400×860. `-full` = `fullPage: true` (content below the fold only).
Card shots are element screenshots of the named card. Roots (scratch, under `$TMPDIR`, never `data/`): **pop** = E2E
seed, fresh per theme; **broken** = pop with unreadable `ai-digest.db` and `settings.db`; **key** = pop with a
placeholder `YOUTUBE_API_KEY`. Every file: no horizontal scroll; theme class as named. Build: `32f7e6c`; the recipients
card and `settings-400-*` re-shot on `0d83ce1` (third fix) (see the review).

Every row below exists as `-light` and `-dark`; widths as listed.

| State | Files | Root · how reached |
|---|---|---|
| Źródła page | `sources-{1280,1100,400}-*`, `sources-{1280,400}-*-full` | pop · `/sources` |
| Add card idle, key missing (callout) | `sources-add-idle-{1280,400}-*` | pop |
| Add card idle with a key (no callout) | `sources-add-idle-withkey-{1280,400}-*` | key |
| Add error (not a source) | `sources-add-error-{1280,400}-*` | pop · „to nie jest adres” + „Dodaj” |
| Add refused, no YouTube key | `sources-add-nokey-error-{1280,400}-*` | pop · „@e2e-new” + „Dodaj” |
| Delete dialog, focus „Anuluj” | `sources-dialog-{1280,400}-*` | pop · „Usuń” on @e2e-steady |
| After Escape (focus back on „Usuń”) | `sources-dialog-escaped-{1280,400}-*` | pop · Escape |
| After a delete (focus on „Źródła”) | `sources-after-delete-{1280,400}-*` | pop · „Usuń bezpowrotnie” (gone-soon, then fresh) |
| State unknown | `sources-unknown-{1280,400}-*` | broken · `/sources` |
| Dashboard „Źródła” card | `dashboard-sources-{1280,400}-*` | pop · `/` (compare `before/dashboard-*`) |
| Ustawienia top | `settings-{1280,1000,400}-*`, `settings-{1280,400}-*-full` | pop · `/settings` |
| Sticky index at page end | `settings-sticky-1280-*` | pop · scrolled to the bottom |
| Index hover / keyboard focus | `settings-index-hover-1280-*`, `settings-index-focus-1280-*` | pop · hover „Filtry”; Tab to „Filtry” |
| Index row scrolled at 400 | `settings-index-scrolled-400-*` | pop · row scrolled to its end |
| Recipients none / invalid / saved / test mail sent / partial | `settings-recipients-{none,invalid,saved,testmail-sent,testmail-partial}-{1280,400}-*` | pop · the card's forms; partial = `rejected@e2e.invalid` refused by the sink |
| Filters idle / refused / saved | `settings-filters-{idle,refused,saved}-{1280,400}-*` | pop · 99999 with browser validation off, then 180 |
| Model idle („Domyślny”) / saved | `settings-model-{idle,saved}-{1280,400}-*` | pop · claude-opus-5-5 saved |
| Pool idle / refused / saved | `settings-pool-{idle,refused,saved}-{1280,400}-*` | pop · 1 (validation off), then 200000 |
| Sections unavailable | `settings-unavailable-{1280,400}-*`, `-full` | broken |
| Prompt clean / dirty / undo / near limit / over limit / empty / explanation open / versions open | `prompt-{films,posts}-{clean,dirty,undo,near-limit,over-limit,empty,explain-open,versions-open}-{1280,400}-*` | pop · editor fills (31 950 and 32 500 chars) |
| Prompt saved, versions collapsed, after restore | `prompt-films-{saved,versions-collapsed,versions-after-restore}-{1280,400}-*` | pop · two saves, „Przywróć” on version 1 |
| „Przywróć domyślny” question (focus „Anuluj”) | `prompt-films-default-question-{1280,400}-*` | pop · dirty editor + „Przywróć domyślny” |
| Preview idle / streaming / result / error | `prompt-films-preview-{idle,streaming,result,error}-{1280,400}-*` | pop · „Podgląd” (scripted fake); error = `[e2e:error]` in the prompt |
| Type-size fix on shipped views | `cn-glance-{overview,items,detail}-{1280,400}-*` | pop · `/`, `/items`, `/items/e2eVidClaim01` |
