# Visual review — `audit-m3-fixes` row 5.8 (2026-11-29)

Visual gate step of run `2026-11-29-audit-fixes`. Subject: the two plan tiles of the dashboard card „Zużycie Claude”
(`src/app/dashboard/usage-card.tsx` `PlanTiles`/`planDetail`, over `src/core/status/plan.ts` `readPlanStatus`) after
phase 5 (OB-354: a store that cannot be read says so, `data-plan-store` on each tile wrapper). Capture method, root
and file list: `../screenshots/README.md`. Claude-in-Chrome (preflight browser, own tab, closed at the end), visual
port 3101 only, SMTP sink on 3103, standalone build of the branch at `893f7a4`, one scratch engine root under the
session scratchpad (never `data/`).

## Captured (21 frames)

| state | tiles read from the DOM (`data-plan-window : freshness : store`, detail) | frames |
|---|---|---|
| none | `five_hour:unknown:none` „brak odczytu”, `seven_day:unknown:none` „brak odczytu” | 1280 dark/light, 400 dark/light |
| ok, fresh | `five_hour:fresh:ok` 42 % „odczyt sprzed <1 min · reset 23:14”, `seven_day:fresh:ok` 17 % „odczyt sprzed <1 min · reset śr 22:14” | 1280 dark/light, 400 dark/light (+ top of card) |
| ok, stale + fresh | `five_hour:stale:ok` 42 % „nieaktualny odczyt sprzed 30 min · reset 23:14”, `seven_day:fresh:ok` 17 % „odczyt sprzed 30 min · reset śr 22:14” | 1280 dark/light, 400 dark/light |
| busy | both `unknown:busy`, value „—”, detail „Silnik pracuje” | 1280 dark/light, 400 dark/light |
| unavailable | both `unknown:unavailable`, value „—”, detail „Niedostępne” | 1280 dark/light, 400 dark/light |

`documentElement.scrollWidth` equalled the frame width (1280 or 400) on every load; nothing overflows at 400 (the
stale detail wraps to a second line inside the tile, as the accepted fresh frames' long details do).

## What the frames show

- **Layout.** Unchanged from the accepted `2026-11-28-plan-usage-meter` frames (`fresh-1280-dark.png`,
  `unknown-1280-*.png`, `fresh-400-*.png`): two `StatTile`s side by side under the usage row at 1280, stacked at 400,
  the note „Odczyt pochodzi z ostatniego wywołania Claude…” under them, the same card, tokens and type. The only
  differences from those frames are the new store words and the shell's „Goście” nav entry and the Friday-edition
  manual-run sentence of later slices (not this change).
- **none** keeps „brak odczytu” (the E2E first case of `plan-reading.spec.ts`), with the usage tile „Brak pomiarów”
  above (usage store absent too).
- **busy / unavailable** now say why there is no reading: „Silnik pracuje” / „Niedostępne” — the same words as the
  usage tile's `PLACEHOLDER` for those states, value „—”, muted. Before this change both read „brak odczytu”.
- **stale** is muted (the value in `--text-muted`), with „nieaktualny odczyt sprzed …”; the fresh 7-day tile beside it
  keeps the full-strength value. Both themes keep the muted/strong contrast legible.
- **Journal**: one deduped line per state per process — `portal: plan_db=busy | SQLITE_BUSY` (seven page loads while
  the lock was held gave one line) and `portal: plan_db=unavailable | SQLITE_NOTADB`; `none` logs nothing (by design).
  After the lock holder stopped, the next load read the store again (`fresh:ok`): a busy open is not cached.
- No focusable element in the tiles; nothing to check for keyboard order or dialog focus.

## Hand-checked numbers

Stored rows (`sqlite3 -readonly …/plan.db`): `five_hour|0.42|2026-11-29T22:14:48.000Z|2026-11-29T21:14:48.912Z|chat`,
`seven_day|0.17|2026-12-02T21:14:48.000Z|2026-11-29T21:14:48.912Z|chat`.

- Percent: `formatPercent(0.42)` → 0.42 × 100 = **42 %**; tile shows 42 %. 0.17 → **17 %**; tile shows 17 %. Match.
- Reset: 22:14:48Z + 1 h (Warsaw is UTC+1 on 29 Nov) = **23:14**; tile „reset 23:14”. 2026-12-02 21:14:48Z + 1 h =
  Wednesday 22:14 → **„śr 22:14”**; tile „reset śr 22:14”. Match.
- Age and freshness at the stale capture (page at 21:45:23.37Z): 21:45:23.37 − 21:14:48.91 = 30 min 34.5 s =
  1 834 458 ms; `formatAge` floors to **30 min**; 1 834 458 > `PLAN_STALE_MS.five_hour` 1 800 000 → **stale**; the 7-day
  bound 6 h = 21 600 000 ms > 1 834 458 → **fresh**. Tiles: „nieaktualny odczyt sprzed 30 min” and „odczyt sprzed 30 min”,
  `data-plan-freshness` stale / fresh. Match.

## Against the kit and the accepted frames

The board has no usage card (DESIGN-GAP 18 of `usage-metering`/`plan-usage-meter`, copy awaiting the owner). Compared
against the accepted `2026-11-28-plan-usage-meter/screenshots` frames (fresh and unknown, both themes, 1280/1000/400)
and the card pattern of the accepted `2026-11-22-signal-portal` gate shots: same `Card`, `StatTile`, spacing, tokens.
The new details reuse the card's existing words, no new copy, no new token, no literal colour.

## Discrepancies

None; no code changed in this step. Observations (not defects):

1. The plan row asked for „a held write lock”: in WAL mode a plain `BEGIN IMMEDIATE` never blocks a reader, so busy was
   reached with an exclusive-locking-mode transaction (`PRAGMA locking_mode=EXCLUSIVE; BEGIN EXCLUSIVE`), which needs
   every other connection closed first — hence the portal restart before the holder took the lock. Nothing was
   written; the holder was stopped (rolled back).
2. The busy/unavailable copy reuses the usage tile's placeholders; it is still part of DESIGN-GAP 18's proposed copy
   (owner acceptance tracked by the plan-usage-meter `[human]` row, not this change).
3. Seen, as the plan's out-of-scope table asks (`2026-11-28-plan-usage-meter` #11): at 1280 the „Dziś (czat, notatki,
   podglądy)” tile still breaks „1 200 / 1 000 000” over two lines (`fresh-1280-*`, `stale-1280-*`); at 400 it fits on
   one. Cosmetic, a different tile, unchanged by this change; left for that follow-up.

VISUAL: PASS — plan tiles none/fresh/stale-beside-fresh/busy/unavailable in both themes at 1280 and 400 (21 frames), `data-plan-store` and freshness read per load, percent, reset clock and the 30-min stale bound hand-checked against the stored reading, one deduped `plan_db=busy|unavailable` journal line each, layout identical to the accepted plan-usage-meter frames, no overflow, tokens only
