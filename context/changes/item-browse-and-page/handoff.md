# Handoff — `item-browse-and-page` (slice S-03)

Written by the visual-gate step of run `2026-11-13-obsfix3-s02`; final pre-merge state written by the archive + ship step (archived to `context/archive/2026-11-13-item-browse-and-page/`). The visual gate ran on `/items` and `/items/[id]` in every row-5.8 state at 1280 and 400 px: `VISUAL: PASS`, with two kit discrepancies fixed in `8f4b4f1` (filter order, source link in the player slot); impl-review `MERGE: CLEAR`. Two things a later reader must not get wrong:
- `[human]` rows 5.9–5.11 and 6.7 stay open: they hold the owner questions Q1–Q6 in `reviews/visual-review.md`. Do not tick them.
- `[reviewer]` 6.6 is checked by the ship step, on the full-sha `ci-local` logs of the PR head (`docs(item-browse-and-page): dowody z CI`). The fix commit `8f4b4f1` is part of that head.

## 1. State

| | |
|---|---|
| Branch | `feat/item-browse-and-page` (cut from `main` at `5427696`) |
| Commits | p1–p6 `94b76bf`, `8a3b2ba`, `23e1c49`, `5a6d4b9`, `aa834b9`, `b549aba`; review fixes `e2bae37`; impl-review docs `68da536`; visual fix `8f4b4f1`; visual review `b5777e9`; this handoff commit and `chore(archive): close item-browse-and-page` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in `context/runs/2026-11-13-obsfix3-s02/run-log.md` |
| `change.md` status | `archived` (folder `context/archive/2026-11-13-item-browse-and-page/`) |
| `## Progress` rows remaining | 6.6 `[reviewer] (CI at ship)` — ticked by the ship step from the ci-local logs; 5.9–5.11, 6.7 `[human]` (post-run checklist, not a blocker) |
| Working tree | clean |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/filters.tsx` | `Filters`: „Tag” now comes before „Tydzień” (DESIGN.md § Items list), V1 |
| `src/app/items/[id]/item-detail.tsx` | `ItemDetailView`: the source link sits in the kit's player slot under the title and verdict, V2 |
| `context/changes/item-browse-and-page/reviews/visual-review.md` | Setup, findings V1–V7, the judgement against the kit, the hand-checked numbers, the suites, owner questions Q1–Q6, the VISUAL line |
| `context/changes/item-browse-and-page/screenshots/` | 42 portal PNGs and 10 kit PNGs, plus a `README.md` table: state, desktop, mobile, how each was reached |
| `context/changes/item-browse-and-page/plan.md` | Row 5.8 `[visual]` ticked `— 8f4b4f1` |
| `context/changes/item-browse-and-page/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK (after the fix) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 79 files / 1738 tests (slice baseline 79 / 1738; main baseline 73 / 1686: +6 / +52) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | `portal-local: ok`; 3100 free |
| `pnpm exec playwright test` (cold; 3102 and 3103 free before) | 20 passed (baseline 20); 3102 and 3103 free after |
| Visual capture (Playwright, 3101; Chrome live check) | 42 portal shots, every one at `scrollWidth` 1280 or 400; 404 status observed; disclosure opened by Enter; focus outline `solid 2px rgb(213, 172, 115) 3px` |
| Hand-check | „11 materiałów” = 5 base videos + 6 `SEED_ITEMS`; „Bez werdyktu” 5; weeks 45 · 2026 and 41 · 2025; pager ⌈71/50⌉ = 2 (arithmetic in visual-review) |
| Deliberate break | none for V1/V2. They move markup and no test asserts order or position; the role- and name-based specs stayed green (decision 3) |
| Ports / processes | the sink on 3104, the portal on 3101, the kit on 3102 and the lock script were all stopped; ports 3100–3104 free; the Chrome tab was closed |

## 4. Next command

`none — shipped`

## 5. Open

- [ ] 5.9 [human] DESIGN-GAP copy 1–8 (Q1 list copy and placement, Q2 detail copy), together with S-02 row 5.10.
- [ ] 5.10 [human] Deviations: Q3 „Wyloguj” off-screen at 400 px (the `TopNav` nav row scrolls sideways, as in the kit), Q4 doubled rules (`Body` before `<details>`, `Pager` after the last row), Q5 the deviation list plus the removed source shown by its raw channel id.
- [ ] 5.11 [human] Q6: server timing of `/items` and one `/items/<id>`, cold and warm, each under 1 s.
- [ ] 6.6 [reviewer] at ship, on the PR head's full-sha `ci-local` logs. 6.7 [human] test-plan refresh.
- Observations V5–V7 (`visual-review.md`): search and count placement compared with the DESIGN.md wireframe, the five-column wireframe compared with the kit `ItemRow`, the detail title size. None are changed; the owner decides them under Q1.
- No new DESIGN-GAP. Follow-ups #1–#8 are unchanged in `follow-ups/review-fixes.md`.

## 6. Autonomous decisions

1. **Chrome for the live judgement, Playwright for the PNG files.** Chrome-in-Chrome worked (the preselected browser, its own tab). It was used for the login through the UI, the row metrics, the keyboard disclosure, the focus outline and the 404. Playwright wrote the files at the exact 1280 and 400 widths, as in the S-02 worked example. Rejected: Chrome screenshots only, because the window cannot reach 400 px and those screenshots are not saved as repo files. Would change: Chrome gaining exact-width saved captures.
2. **Kit opened as `localhost:3102`.** As `127.0.0.1`, the kit's dev client did not hydrate: the HMR socket was refused, so the sketch's variant select did nothing and four identical frames resulted. Those frames were re-captured. Would change: nothing; the kit's dev-origin rule is outside the repo.
3. **V1/V2 fixed; no deliberate break.** Both fixes move existing markup to where DESIGN.md and the kit sketch put it, and no copy is invented. A break would only prove the absence of an order assertion. Rejected: adding a position-asserting E2E, which would be brittle and out of scope for the gate. Would change: the owner fixing a layout order as a requirement (then a spec).
4. **V3–V7 left as observations, not fixed.** Each follows the kit component or the DESIGN.md text, and changing it would be a redesign or invented layout. They are routed to the owner as Q1/Q3/Q4. Would change: an owner answer to those questions.
5. **Pager reached with a scratchpad seed of 60 extra items through the engine stores.** The E2E seed has 11 items, below `PAGE_SIZE` 50. The extra items are written through engine code into a scratchpad root, never `data/`, which is the same pattern as the seed. Would change: the E2E seed gaining a pager variant.
6. **Busy state through an uncommitted exclusive lock on a scratch copy**, the same way as S-02. It was killed after the capture. Would change: nothing.
7. **Archived with 5 open Progress rows** (archive + ship step): 0 automated, 5 manual — 6.6 is ticked by this ship step from the ci-local logs; the four `[human]` rows (5.9–5.11 owner questions Q1–Q6, 6.7 test-plan refresh) are the owner's post-run checklist, never a merge blocker under profile § 5. Row 1.1 carries its sha `e2bae37` followed by a parenthetical note, so the archive's sha-suffix check flags it; left as it is. No SHA repoint: every cited sha is on this branch and reaches `main` through a merge commit. Would change: an automated row still open.
