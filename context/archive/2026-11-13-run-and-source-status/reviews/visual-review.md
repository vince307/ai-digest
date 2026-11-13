# Visual review — `run-and-source-status` (S-02), 2026-11-13

Step: visual gate of run 2026-11-13-obsfix3-s02, per `.claude/skills/10x-autonomous-run/references/visual-gate.md`.
Scope: plan row 5.9 — the dashboard `/` in every state at 1280 px and 400 px (profile § 9) plus the anonymous redirect,
against the kit frame `Dashboard` (`designs/docs/SCREENS.md` § Dashboard, `screen-gallery.tsx` `Dashboard`).
Screenshots and the state → file → width table: `../screenshots/README.md`.

## Setup

- Portal: `pnpm build` + `scripts/portal-local.sh serve 3101`, restarted per state, with `AI_DIGEST_ROOT` = one
  scratchpad portal root (so the session in its `portal.db` survives restarts) and `AI_DIGEST_ENGINE_ROOT` = one
  scratchpad engine root per state, seeded by `tests/e2e/support/engine-seed.ts` (populated and `empty`); mail and
  portal names point at the test-only sink `tests/e2e/support/smtp-sink.ts` on 3104 (`NODE_TLS_REJECT_UNAUTHORIZED=0`
  as in `playwright.config.ts`). No real SMTP, no `data/`, no `.env` value read.
- Kit: a scratchpad copy of `designs/` (`npm ci`, `npm run dev -- -p 3102`), stopped before the E2E suite needed 3102.
- Tools: Claude-in-Chrome (the preselected browser, own tab, closed at the end) for the live judgement — login through
  the UI, keyboard focus and computed outline, focus order, row heights, the kit sketch's DOM; Playwright for the PNG
  files at the exact widths (decision 1).

## Findings

| # | What | Where | Severity | Outcome |
|---|---|---|---|---|
| V1 | The counts sentence differed from the kit sketch: numbers in IBM Plex Mono (slashed zero) joined by „ · ”, where the kit writes `<strong>` numbers in the body face joined by a muted „ / ” (`12 nowych / 3 warto obejrzeć / …`). DESIGN.md reserves mono for code, timestamps and token labels | `src/app/dashboard/num.tsx` `Num`, `src/app/dashboard/queue-sentences.tsx` `QueueSentences` | real | fixed `b546139`: `Num` = bold tabular body face; the counts sentence uses the kit's muted „ / ”; the waiting sentence keeps „ · ” (plan DESIGN-GAP 4); E2E `dashboard-matches-engine` counts assertion updated (break: old separator → red, restored → green) |
| V2 | „06:00” after the Friday date was a mono span inside the display heading („06 : 00” in a second face); the kit sets the whole line in the display face | `src/app/page.tsx` `Dashboard` | real (minor) | fixed `b546139`: `tabular-nums` only |
| V3 | The focus outline on the active nav link „Przegląd” is clipped at top and bottom by the nav row's `overflow-x-auto` (the link is the full 69 px row height); left and right edges and the accent underline stay visible. The kit's `TopNav` has the same classes | `src/components/reading-desk/top-nav.tsx` (copied kit) | observation | not changed: focus is still visible (`08-focus-*`), the copy follows the kit; an inset outline would deviate from DESIGN.md's 3 px offset |
| V4 | Two parallel rules 32 px apart below the run list (the list's last `border-b`, then the counts block's `border-t`), most visible at 400 px | `src/app/dashboard/run-summary.tsx` `RunLine`, `QueueSentences` | observation | not changed: both rules belong to their blocks as planned (48 px rows with a rule between, counts in `border-y`); for the owner with row 5.10 |
| V5 | Each run line shows the English mode word in mono after the Polish kind („Dzienny daily”) | `RunLine` | observation | not changed: kept by impl-review decision 1 (handoff of that step); DESIGN-GAP 1 copy is the owner's (row 5.10) |

## Judgement against the kit and the plan

- **Layout**: matches the kit Dashboard: `h1` „Przegląd”, two text columns at ≥ 768 px („Następny digest” left,
  runs right), stacked below; counts in one `border-y py-4` block, no cards or KPI tiles; sources as 48 px rows (all
  four measured `h=48` in Chrome) with a rule between. The kit's job buttons and run log are S-08, not this slice.
- **Copy**: Polish throughout; DESIGN-GAP copy 1–8 exactly as plan P5 chose it (read from the DOM: „Dzienny / Piątkowy
  / Kontrola”, „Zakończono / Błąd”, „Powód: transcripts-failed”, „Krok: transcripts (exit 1)”, „pominięto:
  build-digest”, „OK / Błąd / Brak wpisów / Jeszcze nie sprawdzono”, „Brak zapisanych przebiegów”, „Stan jest
  niedostępny”, „Silnik właśnie pracuje”, „Nic nie czeka.”, „Europe/Warsaw · pobieranie codziennie o 05:00 (wg
  harmonogramu)”). Acceptance stays with the owner (row 5.10).
- **States in words**: every run result and source state carries its word next to the icon; icons are
  `aria-hidden`; no red/green colouring (DESIGN.md Don't #6).
- **Dates**: Europe/Warsaw — seed times now−7000 s, now−86 300 s, now−590 s rendered as 13 lis 21:04, 12 lis 23:03,
  13 lis 22:51 for a run at about 23:01 Warsaw (CET, UTC+1); „Następny digest” = Piątek, 20 listopada · 06:00 on
  Friday 13 November after 06:00 — the next Friday.
- **Focus / keyboard**: tab order mark → „Przegląd” → „Wyloguj”; both show the 2 px accent outline at 3 px offset
  (Chrome computed `solid 2px rgb(213, 172, 115) 3px`; V3 for the clipping); „Wyloguj” is 44 px high; nothing
  destructive takes initial focus.
- **400 px**: `scrollWidth=400` in every state; the nav fits (no scroll needed with one link); run lines and source rows
  wrap inside the column.
- **Anonymous**: GET `/` without a session lands on `/login` (200) at both widths; no engine text in the page.
- **Busy and unavailable**: both rendered as the kit's `EmptyState` without destructive colour; busy keeps the run
  list (only `ai-digest.db` was locked), unavailable shows the no-run text too (no `runs.db` in that root). Nothing was
  created in the unavailable root (`sources.yaml` only after the run).
- **Loading**: the PPR shell's `LoadingState` („Wczytywanie…”, static blocks, no shimmer) is visible for the 1 s busy
  timeout.

## Hand-checked number

„2 czeka na transkrypt” (populated seed). Rule (`transcripts.waitingVideos`): accepted videos with no transcript row,
or `blocked`/`error` under 3 attempts, or `no_captions` younger than 48 h. Seed rows read from a scratch copy of the
engine DB: `e2eVidTrWait` (no row) + `e2eVidBlockd` (`blocked`, attempts 1 < 3) = **2**; `e2eVidWatch1`,
`e2eVidSkim01`, `e2eVidSumWt1` are `ok` → 2 ✓. Also „1 czeka na streszczenie” = `e2eVidSumWt1` (`ok`, no summary) ✓,
and the counts reconcile: 1 warto obejrzeć + 1 przejrzeć + 0 pomiń + 3 bez werdyktu (the three held videos) = 5 nowych ✓.

## Verification after the fix (`b546139`, observed in this step)

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 73 files / 1686 tests (baseline `c1409ce` 66 / 1609: +7 / +77, unchanged by the fix) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | 5 PASS + `portal-local: ok`; 3100 free |
| `pnpm exec playwright test` | 11 passed (baseline 7, +4); 3102/3103 free |
| Break: counts sentence back to „ · ” | `dashboard-matches-engine` counts test red (`Expected substring: "5 nowych / 1 warto obejrzeć …"`), restored, 4 passed |
| Screenshots | all 19 portal PNG re-captured from the fixed build (kit PNGs unchanged) |

VISUAL: PASS — all row-5.9 states (data, sources, waiting counts, no runs, unavailable, busy, loading) plus the anonymous redirect and focus captured at 1280 and 400 px against the kit Dashboard frame; two real discrepancies in the counts sentence and the schedule time fixed in `b546139`; DESIGN-GAP copy acceptance stays with the owner (row 5.10)
