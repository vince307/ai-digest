# Handoff — `item-browse-and-page` (slice S-03)

All six phases are committed (`94b76bf`, `8a3b2ba`, `23e1c49`, `5a6d4b9`, `aa834b9`, `b549aba`); change status is `implemented`. The next agent must not get two things wrong:
- **Row 1.1 stays unticked** (phase 1: classifier/verdict/label cases never seen red).
- **Product finding for impl-review**: „Wyczyść filtry” is a soft navigation and the uncontrolled `<select>` and search input keep their last values (the list is cleared, the form is not); the E2E works around it with a fresh `page.goto("/items")`.

## 1. State

| | |
|---|---|
| Branch | `feat/item-browse-and-page` (cut from `main` at `5427696`) |
| Commits | `94b76bf` (p1), `8a3b2ba` (p2), `23e1c49` (p3), `5a6d4b9` (p4), `aa834b9` (p5), `b549aba` (p6), plus docs commits and this handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 13 (`grep -c '^- \[ \]' plan.md`): 1.1, five `[reviewer]`, 5.8 visual, 5.9 to 5.11 human, 6.5, 6.6 reviewer, 6.7 human |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/items.spec.ts` | list tests: `items-browse-matches-engine: ids, count and week groups equal the engine's read model, quickly`; `…: each filter narrows to the engine's ids and „Wyczyść filtry” restores the list` (plus the p3 `items-list` test) |
| `tests/e2e/item-page.spec.ts` | `…: a ready video shows its summary, verdict, source link and a closed transcript that opens`; `…: a partial post says it is only a fragment and an item without transcript shows its state`; `…: an unknown or malformed id answers 404 with the item copy, a seeded id 200` |
| `tests/e2e/items.anon.spec.ts` | `items-only-after-login: /items and an item page redirect to login and disclose no item` (307 to login for `/items`, a seeded id and an unknown id, same target for the last two, no title in the body) |
| `tests/e2e/support/items-expected.ts` | TEST-ONLY tsx helper: `readItemList` / `readItem` results for the seeded root as JSON |

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, typegen + tsc | OK |
| vitest | 79 files, 1737 tests (no change from the phase 5 baseline) |
| `pnpm build`, `portal-local.sh smoke 3100` | OK |
| Full Playwright, cold (ports 3100 to 3103 free before and after) | 20 passed (baseline 14, +6: 2 list, 3 item page, 1 anon) |
| Break A: `itemVerdict` returns `skip` for a held item | filter test red only (first attempt with expected ids from the read model alone stayed green, because the helper runs the same broken code; fixed by anchoring that waiting, exhausted and no-captions ids are in the „Bez werdyktu” set); restored, `cmp` identical |
| Break B: list read drops the last page row | ids/count test and filter test red (both read the whole list; first attempt stayed green until the spec compared the row count with the count line); restored, `cmp` identical |
| Break C: `requireSession` removed from `/items` and the item page, `/items*` open in the proxy | anon test red only; restored, `cmp` identical |
| Break D: the proxy 404 branch disabled | the 404 test red only (status 200 for unknown and malformed ids); restored, `cmp` identical |
| Meta-check | Breaks A and B are only caught because the spec anchors on facts outside the read model (verdict set membership, count line vs rows); a purely helper-derived expectation is blind to a bug that lives in the read model itself. Break B turns two tests red because dropping a row is visible to both list tests |
| Full e2e in phase gate | yes, run |

## 4. Next command

`/10x-impl-review item-browse-and-page`

## 5. Open

- Row 1.1 unticked; `[reviewer]` rows 1.6, 2.8, 3.7, 4.5, 5.12, 6.5, 6.6; `[visual]` 5.8; `[human]` 5.9 to 5.11 and 6.7 (test-plan refresh with `/10x-test-plan --refresh`).
- Finding above (stale filter form after „Wyczyść filtry”); no E2E asserts the form values after clearing.
- DESIGN-GAPs 1 to 8 recorded in `change.md`, owner acceptance pending (5.9 / 5.10).
- Carried risks: VPS cold-cache timing (5.11); the `x-ai-digest-item-missing` header could be sent by a client to see the item copy on a 404 (cosmetic).

## 6. Autonomous decisions

1. **Specs placed as the plan says** (`items.spec.ts` extended, `item-page.spec.ts`, `items.anon.spec.ts`); one more test than the plan's minimum for the item page (partial post and no-transcript separate from the ready video).
2. **Expected values from the engine's read model plus independent anchors**, because break A and B were green on the first run; anchors added before the commit (literal seed ids in the „Bez werdyktu” set, row count equal to the count line).
3. **Stale form after clearing** worked around in the spec (fresh `goto`) and recorded as a finding instead of fixing product code in an E2E phase.
4. **Manual gate, commit message, next-phase prompt** decided in place: planned set only committed, stopped after the last phase; epilogue is the change status plus the plan ticks (6.1 to 6.4 with `b549aba`).
