# Handoff — `item-browse-and-page` (slice S-03)

`/10x-impl-review` ran on all six phases and the slice is `impl_reviewed`, with `MERGE: CLEAR`. Three warnings were fixed in `e2bae37`, and every break the review ran turned red. The next agent must not get two things wrong:
- Row 6.6 `[reviewer]` is checked at ship, on the PR head's full-sha `ci-local` logs; it is not done.
- `[visual]` 5.8 is the orchestrator's visual gate. The filter form now resets on „Wyczyść filtry” (F1), so screenshots taken after clearing show empty selects.

## 1. State

| | |
|---|---|
| Branch | `feat/item-browse-and-page` (cut from `main` at `5427696`) |
| Commits | p1–p6 `94b76bf`, `8a3b2ba`, `23e1c49`, `5a6d4b9`, `aa834b9`, `b549aba`; review fixes `e2bae37`; this docs commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 6 (`grep -c '^- \[ \]' plan.md`): 5.8 visual, 5.9–5.11 human, 6.6 reviewer (CI at ship), 6.7 human |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-browse-and-page/reviews/impl-review.md` | Full review: verdicts, F1–F9, the suites and breaks re-run, the `eligible` parity check, the MERGE line |
| `context/changes/item-browse-and-page/follow-ups/review-fixes.md` | Follow-ups #1–#8, each with a `Trigger:` line (#6–#8 new: duplicated labels, an unreachable transcript sentence, silent `yamlSources`) |
| `src/app/items/filters.tsx` | `Filters` form keyed by the query (F1) |
| `src/proxy.ts` | `pass()` drops a client-sent `x-ai-digest-item-missing` (F2) |
| `src/core/status/verdict.ts` | `readyEntryVerdict`, the one ready-entry verdict rule for the dashboard and `engine-expected.ts` (F3) |
| `tests/e2e/items.spec.ts`, `tests/e2e/item-page.spec.ts` | Form reset after clearing is asserted; spoofed header gets the generic 404 |

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, typegen + tsc | OK (before and after fixes) |
| vitest | 79 files / 1737 tests before the fixes, 79 / 1738 after; baseline 73 / 1686 → +6 files, +52 tests |
| `pnpm build`, `portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| Full Playwright, cold | 20 passed before the fixes and 20 passed after (baseline 11, +9); ports 3100, 3102, 3103 free after |
| `eligible` parity | read by hand, plus a throw-away differential of `main`'s `digests.ts` vs the branch on 15 random databases (boundary timestamps, every state, claims): deep-equal, files deleted |
| Break A (handoff): `itemVerdict` held → `skip` | filter spec red (`Expected value: "e2eVidTrWait"`); restored, `cmp` identical |
| Break: `itemIdFromParam` unchecked (p2 RED) | `expected '../x' to be null`, `item-route` `expected 'pass' to be 'missing'`; restored |
| Breaks for row 1.1 | `classifyPost` cause, `labelFor` fallback, `readyEntryVerdict` branch: each red; restored |
| Breaks for the fixes | form key removed → `Received: "none"`; header not stripped → generic copy missing; both restored, `cmp` identical |
| `validate-rule-files.sh` | PASS (21 files, 222 paths) |

## 4. Next command

`visual gate (orchestrator)`

## 5. Open

- `[visual]` 5.8; `[human]` 5.9 (DESIGN-GAP copy 1–8), 5.10 (deviations incl. F6: page-level fallback 200), 5.11 (VPS timing), 6.7 (test-plan refresh); `[reviewer]` 6.6 at ship.
- Follow-ups #6–#8 (observations, not blocking).

## 6. Autonomous decisions

1. **F1 fixed with a form `key`, not a plain `<a>`**: one edit, keeps the soft navigation, and covers any later query change. Would change: a later client island taking over the form.
2. **F2 fixed in the proxy, rewrite target exempt**: the header stays the proxy's own signal; the exemption keeps the item copy should the rewrite ever re-enter the proxy. Would change: Next documenting that rewrites never re-run the proxy (then the exemption can go).
3. **F3 fixed rather than deferred**: two call sites, and the behaviour is equivalent (the dashboard E2E is green). Would change: nothing.
4. **Row 1.1 ticked with an annotation**: its substance is proven (the parity differential against `main`, mutation red for each case family). The red-first order is recorded as not met. Would change: the orchestrator treating red-first order as binding (then untick it; it would still not block, being a process-history row).
5. **AGENTS.md `status/` bullet extended** (seam the P5 sweep left): validate-rule-files PASS.
6. **Triage decided in place**: no AskUserQuestion; the warnings were fixed and the observations recorded or sent to follow-ups.
