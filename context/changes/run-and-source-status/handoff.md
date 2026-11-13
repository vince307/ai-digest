# Handoff — `run-and-source-status` (slice S-02), phase 6 done

Written by the `/10x-e2e phase 6` step of run `2026-11-13-obsfix3-s02`. Phase 6 (the dashboard E2E, risk `dashboard-matches-engine`) is committed as `15202c1`; rows 6.1–6.4 ticked, 6.5 `[reviewer]` and 6.6 `[human]` left. This was the last phase: `change.md` status is `implemented`. Next is the implementation review.

## 1. State

| | |
|---|---|
| Branch | `feat/run-and-source-status` |
| Commits | earlier steps, `15202c1` (P6 specs), the epilogue commit, plus this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 15 (all `[visual]`/`[human]`/`[reviewer]`, plus scope row 5.7) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/run-and-source-status.spec.ts` | project `chromium`, two tests `dashboard-matches-engine: …`: run lines („Dzienny” Błąd + reason token, „Piątkowy” Zakończono, „Kontrola” Błąd), source rows (OK, Błąd + reason, Brak wpisów, Jeszcze nie sprawdzono), navigation `responseEnd` < 1000 ms; and the digest counts line plus both waiting numbers equal to the engine's stores |
| `tests/e2e/run-and-source-status.anon.spec.ts` | project `anon`: `GET /` is a 307 to `/login`, the login page is shown, neither raw body nor HTML holds any seeded name or reason |
| `tests/e2e/support/engine-expected.ts` | TEST-ONLY tsx helper: opens the seeded DB through `openReadOnly` and prints watch/skim/skip/withoutVerdict/waitingVideos/waitingForSummary from `createDigestStore().eligible`, `heldTotal`, `waitingVideos(now)`, `waitingForSummary()` (Playwright cannot load `import.meta`) |
| `context/changes/run-and-source-status/plan.md`, `change.md` | rows 6.1–6.4 ticked with `15202c1`; status `implemented` |

## 3. Verification

| Command | Result |
|---|---|
| New specs alone (cold) | 5 passed (seed, setup, 3 new) |
| `pnpm exec playwright test` (full, cold, sandbox off) | 11 passed = baseline 8 + 3; ports 3102 and 3103 free after |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | clean |
| full `vitest run` | 73 files, 1686 passed |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | ok; 3100 free after |
| Break 1: `readEngineStatus` maps `problem === "empty"` to state `ok` | source-state test red (`toContainText("Brak wpisów")` on the hollow-feed row); the counts and anon tests stayed green; restored (git shows `src` clean) |
| Break 2: `waiting.videos` = `waitingVideos(now).length + 1` | counts test red (page shows „3 czeka na transkrypt”, expected 2); the other two stayed green; restored |
| Break 3: `/` added to the proxy `OPEN_PATHS` and `requireSession()` removed from `page.tsx` | anon test red (`expect(raw.status()).toBe(307)`, received 200); run with `--no-deps` on a seeded temp dir, because the same break also turns `setup` red (it expects `/login`), which would hide the anon result; restored |
| Meta-check | each break turned only its own test red; break 2 is a count off by one, not the plan's "no `now` argument" (the seed's videos do not differ with `now`), same query rule; break 3 needs both removals (either alone is covered by the other layer) |
| Cleanup | specs are read-only, create no data |

## 4. Next command

`/10x-impl-review run-and-source-status`

## 5. Open

- 5.7 (scope row, see P5 handoff: seam-sweep files outside the plan's list), 5.9 `[visual]`, 5.10 and 5.11 `[human]`, 5.12 `[reviewer]`, 6.5 `[reviewer]`, 6.6 `[human]` (test-plan.md and test-stack.md § E2E refresh; add `engine-seed` project and the `engine-expected.ts` helper), plus earlier reviewer/human rows.
- The busy and unavailable dashboard states are not reachable through the seed (no E2E for them).
- Follow-ups: `context/changes/run-and-source-status/follow-ups/review-fixes.md`.

## 6. Autonomous decisions

1. **Browser-level only**: the counts are verified in the browser against the engine's stores; the non-browser aspects (store-equality of every number, `runOutcome`) are covered by `src/core/status/*.test.ts`.
2. **Expected numbers through a tsx helper** instead of importing engine code into the spec. Rejected: literals copied from the seed (they would not follow the store rules). Would change: the package becoming `type: module`.
3. **Two tests in the authenticated spec** (state words and speed; counts) so a break in one rule does not hide in the other; anon spec is one test.
4. **Break 3 run with `--no-deps`** (see §3). Would change: a seeded root shared between projects.
5. **Epilogue**: `change.md` set to `implemented` with rows still open, as the run prompt orders.
