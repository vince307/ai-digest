# Handoff — `signal-portal` (slice fix:signal-portal)

Written by the `/10x-tdd signal-portal phase 2` step (run `2026-11-22-signal`). Phase 2 is committed; the next step is
Phase 3 (impl, Przegląd). The next agent must not get wrong: every `/items` link goes through `itemsHref`
(`src/app/items/query-links.ts`), the shell keeps ≤ 7 Tab stops before the theme switch (`theme.spec.ts`), and every
phase runs the full E2E in its gate.

## 1. State

| | |
|---|---|
| branch | `feat/signal-portal`, cut from `main` at `b9bfae7` |
| commits | 5 docs commits + `0141de2` (p1) + the P2 commit `test(signal-portal): czyste helpery widoków (p2)` (sha in `plan.md` rows 2.1–2.3) |
| pushed / PR / merged | no / none / no |
| `change.md` status | `in_progress` |
| `## Progress` rows remaining | 24 (`grep -c '^- \[ \]' plan.md`) |
| working tree | clean after the commit (`designs/` excluded, `.claude/` ignored) |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/app/items/query-links.ts`, `query-links.test.ts` | `itemsHref(query, overrides?)` (order q, source, verdict, week, tag, page>1), `activeFilterChips(query, labels)`; 9 rows |
| `src/app/items/pager.tsx` | private `href` removed; calls `itemsHref(query, { page })` |
| `src/lib/youtube-thumbnail.ts`, `youtube-thumbnail.test.ts` | `youtubeThumbnailUrl(id)`, imports nothing; 4 rows |
| `src/app/dashboard/watch-copy.ts`, `watch-copy.test.ts` | `watchHeadline(n)`, `WATCH_EMPTY` (DESIGN-GAP comment); 11 rows |
| `context/changes/signal-portal/plan.md`, `handoff.md` | rows 2.1–2.3 ticked; this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/signal-portal` |
| RED (stub modules returning `""`/`[]`) | 22 failed, first: `AssertionError: expected '' to be 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mq…'`; `expected '' to be '1 materiał wart Twojej uwagi.'` |
| GREEN | 3 files, 24 tests pass |
| `pnpm lint && pnpm format:check` | green |
| typecheck (`next typegen` + `tsc --noEmit`) | green |
| Vitest | 170 files / 3210 tests (baseline P1 167 / 3186, +3 files, +24 tests) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | green |
| full `pnpm exec playwright test` | 90 passed (baseline 90, +0), no flake |
| break (a) swap `week`/`verdict` in `itemsHref` | exact-string rows red (`expected '/items?q=agent&source=%40chan&week=20…' to be '…verdict…'`), restored |
| break (b) drop `post-` refusal | `expected 'https://i.ytimg.com/vi/post-0a1b2c/mq…' to be null` red, restored |
| break (c) treat 12 like 2 | `expected '12 materiały warte…' to be '12 materiałów wartych…'` (12, 13) red, restored |
| meta-check | (a) also covers `Pager`, which calls the same function; the chip hrefs rows go red too, so chips and pager share one proven order. (b) and (c) fail only their own rows |
| ports 3100–3103 | free after |

## 4. Next command

`/10x-implement signal-portal phase 3`

## 5. Open

- Manual rows (human checklist): 1.5 `[visual]`, 1.6 `[human]` (F2 `#6f6585`), 3.4 `[visual]`, 3.5 `[human]`, 4.4 `[visual]`,
  4.5 `[human]`, 5.4 `[visual]`, 6.6 `[human]`; `[reviewer]` 2.4, 5.5, 5.6, 6.5.
- Row 2.4 (reviewer): `query-links.ts` imports `VERDICT_LABELS` from `@/components/ui/verdict-badge` (tsx, per the plan's
  `VERDICT_LABELS` contract) plus `formatWeekLabel` and the `ItemQuery` type from `src/core`; no client leaf imports it yet.
- Known risk: `theme.spec.ts` ≤ 10 Tabs; shell has 7.
- DESIGN-GAPs: `WATCH_EMPTY` now in code; production-only `ManualRun`/`UsageCard` panels, processing-state filter
  options and „Na początek” still planned later.
- Still `[human]` from signal-landing: `context/foundation/autonomous-run.md` § 6 names the 2026-11-14 board.
- No lessons file in the foundation folder; none applied.

## 6. Autonomous decisions

1. Phase kept `Driver: tdd` (no implementation existed). Stubs first so RED was an assertion, not a missing module.
   Would change: nothing.
2. `itemsHref` merges `{...query, ...overrides}` and treats `page <= 1` as absent; chips reset the page by override
   `page: 1`. Would change: a caller needing page kept on chip removal.
3. Chip `source` label map is `labels.source?: Record<string,string>` (key to option label); P4 builds it from the
   filter options. Would change: P4 finding another shape cheaper.
4. Earlier decisions (P1 handoff items 1–6 and `plan.md` `## Autonomous decisions`) stand.
