# Screenshots — `run-and-source-status` visual gate (2026-11-13)

Captured by Playwright (headless Chromium from the repo's `@playwright/test`, a scratchpad script outside the repo)
against the standalone build `scripts/portal-local.sh serve 3101` at `b546139` (the visual fix), with
`AI_DIGEST_ROOT` = a scratchpad portal root (its `portal.db` holds the session) and `AI_DIGEST_ENGINE_ROOT` = a
scratchpad engine root per state, seeded by `tests/e2e/support/engine-seed.ts` (populated / `empty`). Login once
through the real UI with the link read from the test-only sink `tests/e2e/support/smtp-sink.ts` on 3104; no real
SMTP, no `data/`, no `.env`. Desktop 1280×900, mobile 400×812, viewport-sized (no `fullPage`). Every mobile shot
measured `scrollWidth=400` (no horizontal scroll). The portal is dark-only (`<html class="dark">`).
Kit frames: the `#dashboard` section of `/styleguide/screens` from a scratchpad copy of `designs/`
(`npm run dev -- -p 3102`, stopped before the E2E suite ran).

| State (plan row 5.9) | Desktop | Mobile | How reached |
|---|---|---|---|
| (a)+(c) Data present: three run kinds, „Błąd” with reason and steps, counts and waiting sentences | `01-populated-desktop.png` | `01-populated-mobile.png`, `02-populated-middle-mobile.png` | populated seed (3 `record-run` rows: daily `alert=yes`, Friday ok, check exit 1) |
| (b) Sources: OK, failing, „Brak wpisów”, never checked | `02-populated-sources-desktop.png` | `02-populated-sources-mobile.png` | same page scrolled to the bottom |
| (d) No run recorded | `03-no-runs-desktop.png` | `03-no-runs-mobile.png` | `empty` seed (migrated DB, YAML, no `runs.db`) |
| (e) Engine data unavailable | `04-unavailable-desktop.png` | `04-unavailable-mobile.png` | engine root with `sources.yaml` and no `data/` (nothing was created there) |
| (f) Busy | `05-busy-desktop.png` | `05-busy-mobile.png` | a scratchpad copy of the populated root, its `ai-digest.db` held by a node script (`locking_mode=EXCLUSIVE` + `BEGIN EXCLUSIVE` + an insert, never committed; killed after) |
| (g) Loading fallback | `06-loading-desktop.png` | `06-loading-mobile.png` | same lock: the read waits for its 1 s busy timeout while the streamed shell shows „Wczytywanie…”; captured before the web fonts loaded |
| Anonymous `/` | `07-anon-redirect-desktop.png` | `07-anon-redirect-mobile.png` | a context without the session: GET `/` lands on `/login` |
| Keyboard focus on „Przegląd” | `08-focus-nav-desktop.png` | `08-focus-nav-mobile.png` | fresh load, Tab ×2 |
| Keyboard focus on „Wyloguj” | `09-focus-logout-desktop.png` | `09-focus-logout-mobile.png` | Tab ×3 |
| Kit: Dashboard sketch | `kit-dashboard-desktop.png` | `kit-dashboard-mobile.png` | kit `#dashboard` section |
