# Screenshots — `item-browse-and-page` visual gate (2026-11-14)

Captured by Playwright (headless Chromium from the repo's `@playwright/test`, a scratchpad script outside the repo)
against the standalone build `scripts/portal-local.sh serve 3101` at `8f4b4f1` (the visual fix), with
`AI_DIGEST_ROOT` = one scratchpad portal root (its `portal.db` holds the session) and `AI_DIGEST_ENGINE_ROOT` = a
scratchpad engine root per state: `populated` and `empty` seeded by `tests/e2e/support/engine-seed.ts`; `pager` = the
populated seed plus 60 summarised videos added through the engine stores (a scratchpad script, so 71 items, two pages);
`unavailable` = `sources.yaml` only, no `data/`; `busy` = a copy of `populated` whose `ai-digest.db` a node script held
with `locking_mode=EXCLUSIVE` + `BEGIN EXCLUSIVE` (never committed, killed after). Login once through the real UI with
the link read from the test-only sink `tests/e2e/support/smtp-sink.ts` on 3104; no real SMTP, no `data/`, no `.env`.
Desktop 1280×900, mobile 400×812, viewport-sized (no `fullPage`). Every mobile shot measured `scrollWidth=400` and
every desktop shot `1280` (no horizontal page scroll). The portal is dark-only.
Kit frames: the `#items` / `#item-detail` sections of `/styleguide/screens` from a scratchpad copy of `designs/`
(`npm run dev -- -p 3102`, opened as `localhost`, stopped before the E2E suite ran), variant picked with the sketch's
own „Przykładowy stan detalu” select.

| State (plan row 5.8) | Desktop | Mobile | How reached |
|---|---|---|---|
| (a) List unfiltered: filters, count, „Jeszcze nie w digeście” group, all row variants (ready, waiting, summary failed, no transcript, partial post) | `01-list-populated-desktop.png` | `01-list-populated-mobile.png` | populated seed, `/items` |
| (a) Week headings „Tydzień 45 · 2026”, „Tydzień 41 · 2025”, removed source, „Pomiń” | `02-list-weeks-desktop.png` | `02-list-weeks-mobile.png` | same page scrolled to the week groups |
| (d) Filter „Bez werdyktu” | `03-list-bez-werdyktu-desktop.png` | `03-list-bez-werdyktu-mobile.png` | `/items?verdict=none` |
| Filters applied (verdict + tag), selects keep their values | `04-list-filtered-desktop.png` | `04-list-filtered-mobile.png` | `/items?verdict=watch&tag=agenty-e2e` (1 materiał) |
| (b) No match | `05-list-no-match-desktop.png` | `05-list-no-match-mobile.png` | `/items?q=nic-takiego-nie-ma` |
| (c) No items | `06-list-no-items-desktop.png` | `06-list-no-items-mobile.png` | `empty` seed |
| (e) Detail, ready video, transcript closed (verdict, reason, source link, sections, highlight link, tags) | `07-detail-video-desktop.png` | `07-detail-video-mobile.png` | `/items/e2eVidClaim01` |
| (e) Detail, transcript open | `08-detail-video-transcript-open-desktop.png` | `08-detail-video-transcript-open-mobile.png` | focus „Transkrypcja”, Enter (keyboard) |
| (f) Detail, partial post | `09-detail-partial-post-desktop.png`, `09-detail-partial-post-text-open-desktop.png` | `09-detail-partial-post-mobile.png`, `09-detail-partial-post-text-open-mobile.png` | `/items/post-e2e00000000000a1`, „Treść artykułu” opened: „tylko fragment wpisu” |
| (g) Detail, no transcript | `10-detail-no-transcript-desktop.png` | `10-detail-no-transcript-mobile.png` | `/items/e2eVidNoCap01` (`no_captions`, 9 days old) |
| (h) Detail, summary failure (3 attempts) | `11-detail-summary-failed-desktop.png` | `11-detail-summary-failed-mobile.png` | `/items/e2eVidFailed1` |
| Detail, waiting | `12-detail-waiting-desktop.png` | `12-detail-waiting-mobile.png` | `/items/e2eVidTrWait` (no transcript row yet) |
| (i) Not found, HTTP 404 | `13-detail-not-found-desktop.png` | `13-detail-not-found-mobile.png` | `/items/doesNotExist1` (status 404 observed) |
| Keyboard focus on the first row (Tab ×12) | `14-list-focus-row-desktop.png` | `14-list-focus-row-mobile.png` | fresh `/items`, Tab ×12 lands on the first row's thumbnail link |
| Engine unavailable, list and detail | `15-list-unavailable-*.png`, `15-detail-unavailable-*.png` | same, `-mobile` | `unavailable` root |
| Engine busy, list and detail | `16-list-busy-*.png`, `16-detail-busy-*.png` | same, `-mobile` | `busy` root under the lock |
| Pager, page 1 („Strona 1 z 2”, „Starsze”) and page 2 („Nowsze”) | `17-list-pager-page1-desktop.png`, `17-list-pager-page2-desktop.png` | `17-list-pager-page1-mobile.png`, `17-list-pager-page2-mobile.png` | `pager` root, scrolled to the bottom |
| Kit: Items list rows | `kit-items-list-desktop.png` | `kit-items-list-mobile.png` | kit `#items` |
| Kit: detail video / blog / no transcript / summary failed | `kit-item-detail-{video,blog,no-transcript,summary-failed}-desktop.png` | same, `-mobile` | kit `#item-detail`, sketch select |
