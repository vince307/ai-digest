# Handoff — `signal-portal` (slice fix:signal-portal)

Written by the `/10x-implement signal-portal phase 4` step (run `2026-11-22-signal`). Phase 4 (Materiały) is committed
(`aa951ce`); the next step is Phase 5 (item detail, chat, docs, seam sweep). The next agent must not get wrong: every `/items` link goes through
`itemsHref`, the shell keeps ≤ 7 Tab stops, chips live outside the `search` form with no `h2`, and every phase runs the
full E2E in its gate; the AppShell nav is now an outer full-height column with a sticky `h-dvh` inner div.

## 1. State

| | |
|---|---|
| branch | `feat/signal-portal` |
| commits | docs commits + p1 `0141de2` + p2 `843336d` + p3 `91de546` + p4 `aa951ce` (`feat(signal-portal): Materiały (p4)`) |
| pushed / PR / merged | no / none / no |
| `change.md` status | `in_progress` |
| `## Progress` rows remaining | 18 (`grep -c '^- \[ \]' plan.md`) |
| working tree | clean after the follow-up handoff edit is committed or left as the only change (plan.md SHA suffix + this file) |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/components/reading-desk/item-thumb.tsx` | `ItemThumb({id,kind})`: 76x48 box, kind icon, plain `<img>` (`no-referrer`, lazy, saturate-35 -> 100 on row hover) for videos |
| `src/components/reading-desk/item-row.tsx` | Signal row: aria-hidden thumb link first, title, tldr clamp (1 line, 2 at <=540) or state line, meta, tags, verdict right |
| `src/app/items/filters.tsx`, `filter-toggle.tsx` (client), `filter-chips.tsx` | one bordered panel: `search` form (search field + „Filtry” toggle + fields), chips as `ul aria-label="Zastosowane filtry"` outside the form, no `h2`; week groups wrapped in a bordered panel in `page.tsx` |
| `src/components/reading-desk/app-shell.tsx` | nav element = full-height column, inner `nav:sticky nav:top-0 nav:h-dvh nav:overflow-y-auto` content (orchestrator addition) |
| `icons.tsx` | `SearchIcon`, `XIcon`; `scripts/ui-literals.test.ts` lost the four item-row entries |
| `screenshots/after/items-{1280,400}-{dark,light}.png`, `-chips.png`, `items-400-*-filters-open.png`, `shell-1280-*-home.png` | P4 after-shots (e2e seed, port 3101, throwaway spec removed) |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/signal-portal` |
| lint, format:check, typecheck | green |
| Vitest | 170 files / 3210 tests (P3 170 / 3210, delta +0) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | green |
| full `pnpm exec playwright test` | 90 passed (baseline 90, +0), no flake |
| break | `FilterChips` returns `<h2>Filtry</h2>` instead of `null` when empty: `items.spec.ts:100` red (week-heading comparison, `+ Received 1`), restored by `git checkout` |
| meta-check | the h2 renders on the unfiltered page, the only state where the spec compares headings; an h2 in the non-empty branch would stay green |
| ports 3100-3103 | free after |

## 4. Next command

`/10x-implement signal-portal phase 5`

## 5. Open

- Manual rows: 1.5 `[visual]`, 1.6 `[human]`, 3.4 `[visual]`, 3.5 `[human]`, 4.4 `[visual]`, 4.5 `[human]` (thumbnails from i.ytimg.com),
  5.4 `[visual]`, 6.6 `[human]`; `[reviewer]` 2.4, 5.5, 5.6, 6.5.
- Implementer compared /items at 1280/400 dark (closed, filters open, chips) to items-dark/items-mobile: panel, rows, clamp,
  state lines, chips match. Not shot: empty/error/loading states and long-title overflow beyond the seed's titles (left for the `[visual]` row 4.4).
  Seed video ids are fake, so YouTube answers its grey placeholder over the icon.
- DESIGN-GAPs: the package's „Archiwum” header/eyebrow/„Wyniki: n z n” line and the verdict-pill icons for states (W kolejce, Brak transkryptu) are not drawn;
  state lines keep our text. Processing-state filter options still absent.
- Still `[human]` from signal-landing: `autonomous-run.md` § 6 names the 2026-11-14 board.
- No lessons file in the foundation folder; none applied.

## 6. Autonomous decisions

1. Phase driver `impl` as planned. Metric strip made with `gap-px` over `bg-border` and `StatTile` cell `bg-surface`
   (rejected `divide-x/y`: a stray left border on the 3rd cell in 2x2). Would change: owner wants hairlines via borders.
2. „Wszystkie materiały ↗” added as the secondary page-head link (plan allowed it); no spec collides with it.
3. Queue counters are `VerdictBadge` + number in a separate element (no extra aria-label). Would change: a11y review wants a combined name.
4. Earlier decisions (P1/P2 handoff items and `plan.md` `## Autonomous decisions`) stand.
5. P4: orchestrator addition (sidebar full page height) done by making the `nav` the stretched column and the content a sticky
   `h-dvh` inner div; added as Progress row 4.6, ticked after checking / and /items at 1280. Would change: owner wants the sidebar fixed instead of sticky.
6. P4: filter panel is a plain bordered div; chips shown at every width inside it; `FilterToggle` collapses at <=540 only after mount (default folded).
   Search field is a label-wrapped input with `aria-label="Szukaj w archiwum"`. Thumbnail link hidden from AT (`aria-hidden`, `tabIndex -1`).
