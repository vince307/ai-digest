# Visual review — `two-weekly-editions` row 4.8 (2026-11-29)

Visual gate step of run `2026-11-28-m3`, slice S-06. Subject: the dashboard „Przegląd” — tiles „Następny digest” and
„Ostatni digest” and the card „Ostatnie przebiegi” — across the edition states. Capture method, roots and file list:
`../screenshots/README.md`. Claude-in-Chrome (preflight browser), visual port 3101 only, SMTP sink on 3103, standalone
build of the branch at `9e7214d`, states reached through the engine CLI on temporary roots (never `data/`).

## Captured (19 frames)

| state | widths × themes |
|---|---|
| store absent → legacy `W47`, next Friday | 1280 × dark, light; 1000 dark; 400 × dark, light |
| Tuesday timer off (production default): last `W48 · pt` unsent, next Friday | 1280 × dark, light; 1000 dark; 400 × dark, light |
| Tuesday on: last `W48 · wt` sent, next Tuesday, „Wtorkowy” row | 1280 × dark, light; 1000 dark; 400 × dark, light |
| Tuesday on: last `W48 · pt` unsent after a sent Tuesday, next Tuesday | 1280 × dark, light; 400 × dark, light |

## What each frame shows (read from the DOM and the picture)

- „Następny digest”: `pt, 4 gru` + `piątek 06:00 · pobieranie codziennie o 05:00` with no slot-2 edition (absent and
  timer-off states); `wt, 1 gru` + `wtorek 06:00 · pobieranie codziennie o 05:00` once `editions.db` holds a Tuesday
  edition (both Tuesday-on states).
- „Ostatni digest”: `W47` (week row, no edition claim) when the store is absent; `W48 · pt` / `W48 · wt` for editions
  (`SLOT_SHORT` of `src/core/digest/edition.ts`); detail `niewysłany` with the warning icon, or `wysłany 29 lis, 07:52`
  with the check icon for the sent Tuesday edition. After the Friday build the tile moves to the newer `W48 · pt`
  (unsent), as `dashboard.test.ts` pins.
- „Ostatnie przebiegi”: „Wtorkowy · Zakończono · 24 lis, 06:10” appears between „Dzienny” and „Piątkowy” only on root B
  (a Tuesday-slot `friday` record exists); root A lists Dzienny / Piątkowy / Kontrola as before. „Piątkowy” keeps the
  seeded 20 lis record and its stale warning, never the Tuesday one.
- Layout: `scrollWidth` = frame width on all 19 frames (no horizontal overflow at 400 px). At 400 px the tile grid is
  2 × 2 like the accepted `2026-11-22-signal-portal` `overview-400-*` frames; `W48 · pt` / `W48 · wt` fit the half-width
  cell on one line. At 1000 px the sent detail wraps to two lines inside its cell, as other details do. Tokens unchanged
  (the `·` is text; success/warning icons use the existing `text-success` / `text-warning`).

## Hand-checked values

- Next edition date: now = Sun 2026-11-29 07:54 CET (`TZ=Europe/Warsaw date`). Tuesday on → next slot is Tue 2026-12-01
  06:00 Warsaw (Mon 30 skipped; Tue is 2 days later) → `wt, 1 gru`; Tuesday off → Fri 2026-12-04 06:00 → `pt, 4 gru`.
  Both match the frames.
- Sent time: `sqlite3 -readonly <root B>/data/editions.db "select label,slot,built_at,sent_at from editions"` →
  `2026-W48-2|2|…|2026-11-29T06:52:49.266Z` and `2026-W48-5|5|…|` (empty). 06:52 UTC + 1 h (CET) = 07:52 →
  `wysłany 29 lis, 07:52`. Match; the Friday edition is unsent → `niewysłany`. Match.
- „Wtorkowy” time: `--started 1795496400` = Tue 2026-11-24 05:00 UTC, `--ended` +600 s = 05:10 UTC = 06:10 CET →
  `24 lis, 06:10`. Match.
- Edition label: `build-digest` printed `edition=2026-W48-2` / `edition=2026-W48-5`; ISO week of 2026-11-29 is W48
  (Mon 23 – Sun 29 Nov) → `W48 · wt` / `W48 · pt`. Match.

## Against the kit and the accepted frames

`designs/signal/screenshots/overview-dark.jpg` and the accepted `2026-11-22-signal-portal` `overview-{1280,400}-*`
frames: same metric strip (four cells, label / large value / detail), same runs card rows (name, status, time, sha).
The kit has no edition concept; the `· wt` / `· pt` suffix, the slot word before the time and the „Wtorkowy” row are
the slice's DESIGN-GAP copy (`dashboard-view.tsx` `editionShort`, `StatTileNext`; `run-summary.tsx` `KINDS`), owned by
`[human]` row 4.13. The kit's detail `06:00 · Europe/Warsaw` was already replaced by the timer copy (DESIGN-GAP 7).

## Discrepancies

None fixed; no code changed in this step. Observations (not defects of this slice):

1. At 400 px the short sha of „Wtorkowy” and „Piątkowy” wraps to its own line, as „Piątkowy” already did in the
   accepted frames; the new row follows the existing pattern.
2. The open QUESTION in the handoff (keep `W48 · pt` / `piątek 06:00 · …` while the Tuesday timer is off, or show the
   slot word only for a week with a Tuesday edition) is visible in the timer-off frames `friday-off-*`; left to the owner.

VISUAL: PASS — store absent (legacy W47), timer off (W48 · pt, next Friday), Tuesday on with W48 · wt sent and with W48 · pt after it (next wt, 1 gru, „Wtorkowy” row) at 1280/400 in both themes plus 1000 dark: values hand-checked against the Warsaw clock and editions.db, no overflow, tiles match the accepted Signal frames
