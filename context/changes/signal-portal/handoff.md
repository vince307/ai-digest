# Handoff — `signal-portal` (slice fix:signal-portal)

Written by the `/10x-implement signal-portal phase 3` step (run `2026-11-22-signal`). Phase 3 (Przegląd) is committed
(`91de546`); the next step is Phase 4 (Materiały). The next agent must not get wrong: every `/items` link goes through
`itemsHref`, the shell keeps ≤ 7 Tab stops, chips live outside the `search` form with no `h2`, and every phase runs the
full E2E in its gate.

## 1. State

| | |
|---|---|
| branch | `feat/signal-portal` |
| commits | docs commits + p1 `0141de2` + p2 `843336d` + p3 `91de546` (`feat(signal-portal): Przegląd (p3)`) |
| pushed / PR / merged | no / none / no |
| `change.md` status | `in_progress` |
| `## Progress` rows remaining | 22 (`grep -c '^- \[ \]' plan.md`) |
| working tree | clean after the follow-up handoff edit is committed or left as the only change (plan.md SHA suffix + this file) |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/app/dashboard/watch-feature.tsx` | `WatchFeature({watch})`: `signal-feature` block, `p` headline, link to `itemsHref({verdict:"watch",week:"none"})`; neutral `WATCH_EMPTY` line for 0 |
| `src/app/dashboard/metric-strip.tsx` | `MetricStrip`: 2x2 below `nav:`, 4 columns from it, 1 px `gap-px` over `bg-border` |
| `src/app/page.tsx` | strip order Następny digest, Do następnego digestu, Ostatni digest, Aktywne źródła (`StatTile variant="cell"`); mono eyebrow, „Wszystkie materiały ↗” link; runs and queue+sources two columns from `nav:`; ManualRun/UsageCard kept below with a DESIGN-GAP comment |
| `run-summary.tsx`, `queue-sentences.tsx`, `source-row.tsx`, `primitives.tsx`, `icons.tsx` | run lines `divide-y` with right-aligned mono tag; three `VerdictBadge` counters in a separate element above the unchanged sentences; compact source row; `StatTile` cell gets `bg-surface`; `SparklesIcon` |
| `screenshots/after/overview-{1280,400}-{dark,light}.png` | P3 after-shots (e2e seed data, port 3101 run via a throwaway spec, removed) |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/signal-portal` |
| lint, format:check, typecheck | green |
| Vitest | 170 files / 3210 tests (P2 170 / 3210, delta +0) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | green |
| full `pnpm exec playwright test` | 90 passed (baseline 90, +0), no flake |
| break | `VerdictBadge` inserted between the first and second term of the first queue sentence: `run-and-source-status.spec.ts:67` red (`Expected substring: "9 nowych / 1 warto obejrzeć / …"`, received `9 nowych / Warto obejrzeć / 1 warto obejrzeć …`), restored by `git checkout` |
| meta-check | the spec uses `toContainText` on the real `main`, so only a break inside the sentence proves it (counters prepended in the same element stay green); the break proves the sentence in the rendered page |
| ports 3100–3103 | free after |

## 4. Next command

`/10x-implement signal-portal phase 4`

## 5. Open

- Manual rows: 1.5 `[visual]`, 1.6 `[human]`, 3.4 `[visual]`, 3.5 `[human]` (0-watch line, „Aktywne źródła”), 4.4 `[visual]`, 4.5 `[human]`,
  5.4 `[visual]`, 6.6 `[human]`; `[reviewer]` 2.4, 5.5, 5.6, 6.5.
- Visual comparison of Przegląd done by the implementer at 1280/400 dark+light against overview-dark/light: layout matches
  (gradient block, strip, lines, counters); the package's „Na początek” block and slogan h1 are deliberately absent.
- DESIGN-GAPs: `WATCH_EMPTY`; ManualRun/UsageCard panels have no Signal layout; processing-state filter options and „Na początek” later.
- Still `[human]` from signal-landing: `autonomous-run.md` § 6 names the 2026-11-14 board.
- No lessons file in the foundation folder; none applied.

## 6. Autonomous decisions

1. Phase driver `impl` as planned. Metric strip made with `gap-px` over `bg-border` and `StatTile` cell `bg-surface`
   (rejected `divide-x/y`: a stray left border on the 3rd cell in 2x2). Would change: owner wants hairlines via borders.
2. „Wszystkie materiały ↗” added as the secondary page-head link (plan allowed it); no spec collides with it.
3. Queue counters are `VerdictBadge` + number in a separate element (no extra aria-label). Would change: a11y review wants a combined name.
4. Earlier decisions (P1/P2 handoff items and `plan.md` `## Autonomous decisions`) stand.
