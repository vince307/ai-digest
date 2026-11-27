# Handoff — `digest-always-one-pick` (slice fix:digest-always-one-pick)

Written by the `/10x-tdd` step, Phase 1, of run `2026-11-27-one-pick`: Phase 1 committed as `ded2f50`. Phase 2 must not get
wrong: the subject suffix pattern is anchored to the summary line (`^\d+ nowych · …`), never a bare
`· wybór automatyczny: n$`; the summary line now already ends ` · wybór automatyczny: 1` on a pick week (render.ts).

## 1. State

| | |
|---|---|
| Branch | `feat/digest-always-one-pick`, cut from `main` at `74b8780` |
| Commits | `ded2f50` feat Phase 1 (p1) plus this docs commit (sha rows + handoff) on top of the 4 earlier docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (DESIGN-GAP bullet added under `## Portal and design`) |
| `## Progress` rows remaining | 11 (`grep -c '^- \[ \]' plan.md`): 1.5 reviewer, Phase 2 rows |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/digest/auto-pick.ts` | `autoPick(entries)`: pure ranking (whats_new, highlights, complete text, publishedAt, id code-unit) over readable entries; none when a readable watch/skim exists |
| `src/core/digest/auto-pick.test.ts` | 18 rows: pool, condition, no-pick weeks, each key level, order independence |
| `src/core/digest/render.ts` | `RenderCounts.autoPick`, section `## ⭐ Wybór automatyczny` first, pick removed from „⏭ Pomiń”, summary-line suffix, picked post meta without the verdict word, DESIGN-GAP comment |
| `src/core/digest/render.test.ts` | `renderDigest automatic pick` describe (6 rows); golden counts gain `autoPick: 0` |
| `context/changes/digest-always-one-pick/change.md` | DESIGN-GAP bullet (copy, row 2.8) |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub `autoPick` returning `null`) | `AssertionError: expected undefined to be 'b' // Object.is equality` (auto-pick.test.ts, 12 failed); render.test.ts before impl: `AssertionError: expected undefined to be 1 // Object.is equality` and `expected '# AI Digest — tydzień 46 …' to contain '2 nowych · 0 warto obejrzeć · 0 przejrzeć · 2 pomiń · wybór automatyczny: 1\n'` (8 failed) (observed) |
| GREEN | `vitest run src/core/digest`: 65 passed (observed) |
| Break 1 (drop `readable` filter, BSD sed, `diff` confirmed the change) | red: auto-pick „never picks an unreadable skip entry”, „no-transcript, summary-failed and unreadable-only weeks”, plus two existing render edge rows. Meta-check: the render rows go red because an unreadable entry reaches `fullEntry`, which is the intended guard; restored (observed) |
| Break 2 (invert whats_new/key comparison) | red: 10 rows incl. „whats_new count decides first”; restored (observed) |
| Break 3 (skip the Pomiń removal) | red: `renders the pick first, as a full entry, removed from Pomiń` only (1 failed); restored (observed) |
| `pnpm lint && pnpm format:check` | OK (observed) |
| `next typegen` + `tsc --noEmit` | OK after fixing a test typing error (observed) |
| `vitest run --passWithNoTests` | 207 files / 3963 tests: baseline 206 / 3938 + 1 file / + 25 tests, all pass (observed) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` (observed) |
| E2E | skipped: phase says `Full e2e in phase gate: no` |
| Claude calls / data/ | 0 / untouched |

## 4. Next command

`/10x-tdd digest-always-one-pick phase 2`

## 5. Open

- Manual rows: 1.5 [reviewer] sample digest reads well; 2.8 [human] Polish copy (section, line, subject, suffix); 2.9 [human]
  ranking; 2.10 [human] PRD FR-009 departure. Reviewer rows 2.6, 2.7 (CI at ship).
- Known risks (plan `## Known risks`) F4 (pick line beside unreadable items), F5 (AGENTS.md Deploy-disabled clause, Phase 2).
- Phase 2 reminder: `ai-digest-run.test.ts` fixture lines and `run-build-digest.test.ts` expected lines gain ` auto_pick=`.
- Follow-ups at archive: portal pick mark; model-score hybrid (c).

## 6. Autonomous decisions

- **Skill prompts decided in place**: commit the planned set only, stop after Phase 1, no clipboard hand-off. Would change: none.
- **Driver stays `tdd`**: no implementation existed; no mixed phase, no inline scaffolding.
- **RED via a `return null` stub** (a `throw` gave non-assertion failures): quoted assertions above.
- **`fullEntry` got a `picked` flag** (drops the post's `POST_VERDICT` word) instead of a second renderer. Would change: owner wanting the stored verdict word shown (row 2.8).
- **Pick pool uses the summary's own verdict** (same as `verdictOf` for readable entries), so render and `autoPick` agree.
