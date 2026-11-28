# Handoff — `plan-usage-meter` (slice S-01)

Written by the `/10x-impl-review` step of run `2026-11-28-m3`. The review is APPROVED with `MERGE: CLEAR`; one stale-text warning fixed in `a0541e8`; what remains are the visual gate, the CI-at-ship rows and the owner's rows.
The next agent must not change any existing card selector or text (`usage.spec.ts` UM-E4, `run-and-source-status.spec.ts`); the plan tiles are found by `data-plan-window` / `data-plan-freshness`. The fresh state needs one fake chat turn; the stale state cannot be reached in the browser (unit row only).

## 1. State

| | |
|---|---|
| Branch | `feat/plan-usage-meter`, cut from `main` at `1eecf49` |
| Commits | phases `cc55698`, `0cbef4b`, `4920abc`, `c4388f2`, `64ad644`; review fix `a0541e8`; plus docs/Progress commits and this step's `docs(plan-usage-meter): przegląd implementacji` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 7 open (`grep -c '^- \[ \]' plan.md`): 1.6, 3.8, 5.4 `[reviewer] (CI at ship)`; 4.6, 5.5, 5.6 `[human]`; 4.7 `[visual]` |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/plan-usage-meter/reviews/impl-review.md` | the review: suites, breaks, migration/rollback proof, live call, F1–F5, `MERGE: CLEAR` |
| `next.config.ts` | F1: comment above `outputFileTracingIncludes` („name every track and the prompts”) |
| `AGENTS.md` | F1: „Plan reading” bullet label „S-01 of M-3” instead of „phase 1 of S-01” |
| `context/changes/plan-usage-meter/plan.md` | Progress row 4.8 ticked (`a0541e8`) |
| `context/changes/plan-usage-meter/change.md` | `status: impl_reviewed` |
| `context/changes/plan-usage-meter/follow-ups/review-fixes.md` | #10: two rate-limit events per live call, `Trigger:` S-03 |

## 3. Verification

| command | result |
|---|---|
| `pnpm lint && pnpm format:check` | OK (baseline OK) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 211 files / 4029 tests passed = baseline 207 + 4 new test files |
| `pnpm build` | OK |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| `pnpm exec playwright test` | 115 passed = baseline 113 + 2 |
| shellcheck (AGENTS.md command, Docker) | rc 0, includes `deploy/ops/ad-ops-root` |
| Break 1: `planReadingsOf` `unifiedWindows` branch disabled | `usage/plan.test.ts` 3 red, restored; meta-check: removes the production branch the fixture rows need |
| Break 2: `onPlan: plan.onPlan` dropped in `src/core/chat/turn.ts` | PU-E2 red (`fresh` expected, `unknown` received), PU-E1 green, restored; spec green again on a rebuilt app |
| Migration proof (temp file, branch code) | reader `none` without creating; create 2 rows; re-open idempotent, `user_version` 1; 0001 re-applied no-op; `user_version` 2 → reader `unavailable`, writer refuses |
| Rollback proof (`git archive 1eecf49` in scratchpad) | main's readiness/engine/usage/runs readers byte-identical with and without `data/plan.db`; main's `backup` exit 0, snapshot without `plan.db` |
| Live call: one `summarise 1v7ldJiyH-Y` on a temp absolute root, copied DB, local login, no `ANTHROPIC_API_KEY` | `plan.db`: `five_hour 0.37/0.38`, `seven_day 0.33`, `origin=unified`; `pnpm run usage`: `state=fresh utilization=38 … source=summarise` |
| after `a0541e8`: lint, tsc, `plan-reading.spec.ts`, smoke 3100 | OK, 4 passed, `portal-local: ok`; ports 3100–3103 empty |

## 4. Next command

`visual gate (dashboard plan tiles)`

## 5. Open

- `[visual]` 4.7: card „Zużycie Claude” with the plan tiles, fresh (one fake chat turn) and unknown (fresh seed), both themes, 1280/400/1000 px.
- `[reviewer] (CI at ship)` 1.6 (`image`, `^PASS: plan track in the image$`), 3.8 (`ops-check`, `^ALL PASSED$`), 5.4 (`e2e`, `^\s+[0-9]+ passed`, expect 115).
- `[human]` 4.6 copy acceptance; 5.5 first nightly ` plan=` above 0 in production — blocks: S-03; 5.6 freshness bounds (`src/core/usage/plan.ts` `PLAN_STALE_MS`) — blocks: S-03.
- `[human-review]` decisions in `plan.md` `## Autonomous decisions` (not backed up; freshness bounds).
- DESIGN-GAP: plan tiles, details and note in `src/app/dashboard/usage-card.tsx` `PLAN_NOTE`/`PLAN_TILES`, awaiting row 4.6.
- Follow-ups: `follow-ups/review-fixes.md` #3 (usage API fallback), #4, #10 (two events per call; S-03 must not read ` plan=` as calls).
- `deploy/ops/ad-ops-root` changed: the ship's reinstall carries it.

## 6. Autonomous decisions

1. **Drift and pattern pass done inline, not by the skill's two subagents**: the diff fits one reading and every claim had to be observed here anyway. Would change: a larger diff.
2. **Skill continuation prompt („Triage now / later / Done”) decided as triage now**: CRITICAL none; WARNING F1 fixed (cheap); observations recorded. Would change: a human in the loop.
3. **Live call made with an explicit id** (`summarise 1v7ldJiyH-Y`, shortest transcript of the copied DB) to cap it at one call; the id path prints no closing line, so ` plan=` is proved by unit rows and the stored rows by the live call. Would change: a batch with one waiting item.
4. **F2 (two events per call) recorded, not fixed**: the code counts rows by design and the latest reading wins. Would change: S-03 needing a per-call count.
