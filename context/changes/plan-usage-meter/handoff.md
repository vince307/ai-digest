# Handoff — `plan-usage-meter` (slice S-01)

Written by the `/10x-e2e` step (phase 5) of run `2026-11-28-m3`. All five phases are committed (`cc55698`, `0cbef4b`, `4920abc`, `c4388f2`, `64ad644`); only `[reviewer]`/`[human]`/`[visual]` rows remain.
The next agent must not change any existing card selector or text (`usage.spec.ts` UM-E4, `run-and-source-status.spec.ts`); the plan tiles are found by `data-plan-window` / `data-plan-freshness`.

## 1. State

| | |
|---|---|
| Branch | `feat/plan-usage-meter`, cut from `main` at `1eecf49` |
| Commits | phase 1 `cc55698`, phase 2 `0cbef4b`, phase 3 `4920abc`, phase 4 `c4388f2`, phase 5 `64ad644`, plus handoff/Progress commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 8 open (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `tests/e2e/plan-reading.spec.ts` | PU-E1 (no reading: both plan tiles `unknown`, „brak odczytu”, never „0 %”), PU-E2 (one fake chat turn on `claimedThisYear`, new thread: 5 h „42 %”, 7 d „17 %”, both `fresh`, „odczyt sprzed”); serial |
| `playwright.config.ts` | project `plan-reading` (after `setup`, owner state); `chromium` ignores the spec and depends on the project |
| `AGENTS.md` | `tests/e2e/` bullet names the project |

## 3. Verification

| command | result |
|---|---|
| `pnpm exec playwright test tests/e2e/plan-reading.spec.ts` | 2 passed (plus engine-seed and setup); first run failed (fill before the new thread rendered), fixed by waiting for „Ten wątek jest jeszcze pusty.” |
| Deliberate break: `onPlan: plan.onPlan` removed from the agent call in `src/core/chat/turn.ts` | PU-E2 red (`data-plan-freshness` expected `fresh`, received `unknown`), PU-E1 stays green; restored by `git checkout`. Meta-check: the break removes the capture rule itself, so red proves the chat-to-card path |
| Full E2E (`pnpm exec playwright test`) | 115 passed (baseline 113 + 2); item-chat, usage, share specs unaffected by the extra thread |
| eslint on spec and config | OK; prettier flags `playwright.config.ts`, as before this change (outside `format:check`) |
| lint/typecheck/Vitest/build/smoke | not re-run: this phase changes only a spec, the Playwright config and AGENTS.md; the full E2E run rebuilt the app |

Driver `e2e`; no `ADAPT:`. Ports 3102/3103 free at the end.

## 4. Next command

`/10x-impl-review plan-usage-meter`

## 5. Open

- `[human]` rows: 4.6 copy acceptance; 5.5 first nightly ` plan=` above 0 in production — blocks: S-03; 5.6 freshness bounds — blocks: S-03. `[visual]` 4.7 dashboard card (both themes, 1280/400/1000 px; fresh needs one fake chat turn, unknown is the fresh seed).
- `[reviewer]` 1.6 image smoke line, 3.8 ops-check at ship, 4.8 seam sweep (done by this step, needs the reviewer's tick).
- `[human-review]` decisions in `plan.md` `## Autonomous decisions`.
- DESIGN-GAP: plan tiles, details and note on `UsageCard` (comment in `usage-card.tsx`, change.md bullet), awaiting row 4.6.
- Phase 3 edited `deploy/ops/ad-ops-root`: the reinstall happens at ship via DEPLOY_CMD. Phase 5 edits `playwright.config.ts`.

## 6. Autonomous decisions

1. **Gate prompts decided** (contract rule 1): commit the planned set only, stop after phase 3. Would change: a human in the loop.
2. **`recordPlan` dep** added to `TurnDeps` (shared by share) and the preview deps, signature of `recordPlanReadings`, mirroring `recordUsage`. Would change: nothing.
3. **Plan event placement**: the fake yields the `allowed` plan event before the `allowed_warning` one on `[e2e:warning]`, so the existing warning row now looks for the status among events instead of the first event. Would change: nothing.
4. **Rows 3.1–3.7 ticked in the second commit** with the phase sha (amend forbidden); 3.8 is `[reviewer]`.
5. **Phase 4 gate prompts decided**: commit the planned set only, stop after phase 4. Would change: a human in the loop.
6. **`formatPercent` uses a no-break space** (`23 %`) like `formatTokens`, so server and browser text match. Would change: the owner wants a plain space.
7. **7 d reset shows the Polish short weekday** through a small map in `warsaw-clock.ts` (no locale data). Would change: a different abbreviation set.
8. **Plan tiles sit below the three usage tiles** (above the per-source list), and below the placeholder tile in the placeholder branch. Would change: the owner's layout preference at the visual gate.
9. **Phase 5 gate prompts decided**: stop after phase 5; item `claimedThisYear` used for the turn (`claimedLastYear` has no chat pane). Would change: a human in the loop.
