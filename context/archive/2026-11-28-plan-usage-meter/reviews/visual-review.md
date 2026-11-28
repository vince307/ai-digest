# Visual review — `plan-usage-meter` row 4.7 (2026-11-28)

Visual gate step of run `2026-11-28-m3`, slice S-01. Subject: the dashboard „Przegląd” card „Zużycie Claude” with the
two plan tiles („Plan: okno 5 h”, „Plan: okno 7 dni”) and the note under them. Capture method, data and file list:
`../screenshots/README.md`. Claude-in-Chrome (preflight browser), visual port 3101 only, standalone build of
`b434727`, engine root seeded by `tests/e2e/support/engine-seed.ts` under the scratchpad, E2E chat fake on.

## Captured (13 frames)

| state | widths × themes |
|---|---|
| unknown (fresh seed, no reading) | 1280, 1000, 400 × dark, light |
| fresh (after one fake chat turn) | 1280, 1000, 400 × dark, light, plus `fresh-400-dark-top` |

Stale: not reachable through the product without waiting 30 min (`PLAN_STALE_MS.five_hour`); covered by the card unit
row only, as the plan says.

## DOM checks (in the page, not from the picture)

- unknown, 1280 dark: both `[data-plan-window]` carry `data-plan-freshness="unknown"`, text „— | brak odczytu”, never
  „0 %”.
- fresh, 1280 dark: `five_hour` `fresh` „42 % | odczyt sprzed <1 min · reset 22:41”; `seven_day` `fresh`
  „17 % | odczyt sprzed <1 min · reset wt 21:41”.
- `document.documentElement.scrollWidth` equals the viewport at 1280, 1000 and 400 (no horizontal scroll); theme class
  `dark`/`light` matched the stored `ai-digest-theme` on every frame.

## Hand-checked number

Stored reading in `<root>/data/plan.db` `readings` after the turn: `five_hour` utilization `0.42`, `resets_at`
`2026-11-28T21:41:44.000Z`, `observed_at` `2026-11-28T20:41:44.607Z`; `seven_day` `0.17`, `resets_at`
`2026-12-01T20:41:44.000Z`.
- Percent: 0.42 × 100 = 42 → „42 %”; 0.17 × 100 = 17 → „17 %”. Match.
- Age: page rendered at `20:41:58.048Z`; 58.048 − 44.607 = 13.4 s < 60 s → „odczyt sprzed <1 min”; below the 30 min
  bound, so `fresh`. Match.
- Reset: 21:41 UTC + 1 h (Warsaw, CET in November) = 22:41 → „reset 22:41”; 2026-12-01 is a Tuesday, 20:41 UTC + 1 h =
  21:41 → „reset wt 21:41”. Match.

## Against the accepted frames and the kit

Compared with `context/archive/2026-11-22-signal-portal/screenshots/gate/overview-1280-dark.png` and
`sidebar-1000-*-overview.png`: the card is the shared `Card` (title row with the rule under it), the plan tiles are the
shared `StatTile` with the same label / large value / muted detail rhythm as the metric strip and the other usage
tiles, panel borders without shadow, tokens only (no literal colour). Layout: 2 columns at 1280 and 1000 (sidebar
visible, card in the main column), one column at 400 (no sidebar beside the card; the top bar itself is above the captured part), note under the tiles in muted small text.
Both themes read cleanly; the „—” of an unknown tile uses the muted value colour like the existing „Brak pomiarów” and
„Brak wywołań” tiles. The kit (`designs/signal/`) has no usage card: the tiles and their copy are DESIGN-GAP 18,
already recorded in `usage-card.tsx` (`PLAN_NOTE`/`PLAN_TILES`) and awaiting the owner's row 4.6.

No interactive element was added by the slice (no focus path, nothing destructive); the card is a `region` named
„Zużycie Claude”, unchanged.

## Discrepancies

None in the plan tiles; no fix commit. One pre-existing observation outside the slice: the „Dziś (czat, notatki,
podglądy)” tile (usage-metering) wraps „1 200 / 1 000 000” onto two lines at 1280 and 1000 px, making that tile taller
than its neighbours (`fresh-1280-*`, `fresh-1000-*`). Recorded as `follow-ups/review-fixes.md` #11, not fixed here.

VISUAL: PASS — plan tiles in states unknown and fresh match the Signal card/tile pattern in both themes at 1280, 1000 and 400 px, no horizontal scroll, the 42 % / 17 %, age and reset times hand-checked against the stored reading
