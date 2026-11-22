# Handoff — `signal-landing` (slice non-roadmap, `fix:signal-landing`)

Final pre-merge state, written by the archive + PR step of run `2026-11-22-signal` (after the visual gate: `VISUAL: PASS`, 45 screenshots). The change is archived and shipped as a PR; CI, merge, deploy and verify are the orchestrator's and are recorded in `context/runs/2026-11-22-signal/run-log.md`. F2 (dark input border 2.87:1) and the colour shift are shown, not decided: rows 1.6 and 3.6 stay `[human]` for the owner (post-merge checklist, listed in the PR).

## 1. State

| | |
|---|---|
| Branch | `feat/signal-landing`, cut from `main` at `89b3b8e` |
| Commits | phases `79e6d9e`, `49ac9bb`, `0413cc7`, `acc283b`, `65f1fdd`; review fix `dde1be9`; docs commits incl. `e9580d4`; plus this `docs(signal-landing): bramka wizualna` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-22-signal/run-log.md |
| `change.md` status | `impl_reviewed` → `archived` by `/10x-archive` right after this commit |
| Progress rows remaining | 3 (`grep -c '^- \[ \]' plan.md`): 1.6 `[human]`, 3.6 `[human]`, 4.5 `[reviewer] (CI at ship)` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/signal-landing/reviews/visual-review.md` | section-by-section comparison with the package, before/after colour table, F2 measurement, ends `VISUAL: PASS — …` |
| `context/changes/signal-landing/screenshots/README.md` | every file, state and how it was reached (before/, after/, landing/) |
| `context/changes/signal-landing/screenshots/landing/*.png` | 34 logged-out shots, 1440 and 390 (full page, hero, 3 tabs, topics, workflow, questions, newsletter, contact, footer, 3 focus states, reduced motion, stored light/dark) |
| `context/changes/signal-landing/screenshots/after/*.png` | 11 logged-in shots: overview/items/settings × light/dark at 1280, overview light/dark at 400, two F2 input crops, `/login` after leaving the landing |
| `context/changes/signal-landing/plan.md` | rows 1.5 and 3.5 ticked |
| `context/changes/signal-landing/follow-ups/review-fixes.md` | two new entries (landing rule leaking into `/login` after client nav; newsletter `<br>` run-together at ≤540 px) |
| `context/changes/signal-landing/handoff.md` | this file |

## 3. Verification

Observed in this step on `e9580d4`.

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/signal-landing` |
| `pnpm build` | exit 0, `├ ◐ /landing` |
| Capture | scratch root (`tests/e2e/support/engine-seed.ts`, under the scratchpad, never `data/`), sink on 3102, `scripts/portal-local.sh serve 3101`, Playwright (repo `@playwright/test` Chromium), login through the UI; 45 PNGs, every one with no horizontal scroll |
| Landing checks | tabs `aria-selected` per click, ArrowRight moves selection; focus rings on skip link, nav link, tab; reduced motion: `scroll-behavior: auto`, 0 transitions/animations; stored `light` → landing colours identical to `dark`; newsletter fieldset and input disabled; contact `mailto:` href exact |
| Before/after | same layout, colour only (light accent `#6b4fd8` → `#7250ad`, sidebar `#fff` → `rgb(250,248,252)`, dark surface `rgb(22,24,36)` → `rgb(20,21,31)`) |
| F2 | dark `--input` `#655b77` on `#14151f` = 2.87:1 (before 3.48:1); light 3.43:1 — not changed (owner's call) |
| lint / typecheck / unit / smoke / E2E | not run: no code changed in this step (docs and PNGs only); last observed green in the impl-review step (inherited, unverified here) |
| Ports 3100–3103 | free after (servers killed, `lsof` empty) |

## 4. Next command

none — shipped

## 5. Open

- [ ] 1.6 `[human]` owner accepts the logged-in colour shift (`reviews/visual-review.md` § Logged-in views; `screenshots/before/` vs `screenshots/after/`).
- [ ] 3.6 `[human]` owner accepts the landing copy: „Zaloguj” (design „Otwórz aplikację”), beta label, „Wkrótce” note (DESIGN-GAP in `src/app/landing/newsletter.tsx` `Newsletter`), static examples.
- [ ] 4.5 `[reviewer] (CI at ship)` `scripts/ci-local.sh --log <ship sha> gate` → `Test Files  167 passed (167)` and `├ ◐ /landing`; `… image` → `PASS: portal / renders the landing`.
- F2 owner decision: `src/app/globals.css` `.dark` `--border-strong` keep `#655b77` (2.87:1) or lighten (`#6f6585` = 3.35:1); shots `screenshots/after/f2-input-*.png`.
- Follow-ups in `follow-ups/review-fixes.md`: new „Landing canvas rule leaks into /login after client navigation” (`globals.css` `html:has(.signal-landing)`, Trigger signal-portal) and „Newsletter text runs together at ≤540 px”; still open O1 tablist span, O2 guard gaps, Phase 4 entries.
- Sandbox notes: tsx (seed, sink), Playwright, servers and `lsof` need the sandbox disabled.

## 6. Autonomous decisions

1. **Playwright, not Claude-in-Chrome.** The step prompt makes Chrome optional; Playwright gives committed, reproducible files and in-page computed checks. Would change: a state only a real browser window can show.
2. **No code fix.** Every difference from the package is an owner decision (CTA label, disabled newsletter + note) or faithful to the package (footer 8/7 px mono, the mobile `<br>` glitch). Would change: the owner wanting the package glitch fixed now.
3. **O4 recorded, not fixed.** Measured: the hidden landing keeps `html:has(.signal-landing)` matching on `/login` after client nav, but nothing is visible (login paints its own canvas). The fix changes navigation or relies on React's hiding style; left to `signal-portal`. Would change: a visible artefact (dark overscroll, dark native control) on a light `/login`.
4. **F2 shown, not changed** (step prompt). Would change: the owner choosing a lighter value.
5. **Sink on 3102** (the E2E port, idle during this step) so the portal stays on 3101; E2E not running meanwhile. Would change: a concurrent E2E run.
6. **Rows 1.5 and 3.5 ticked** — every state each names was captured and verified; `[human]` rows left open.
