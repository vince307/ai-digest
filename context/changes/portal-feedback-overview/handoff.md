# Handoff — `portal-feedback-overview` (slice S-04)

Written by the visual gate step of run 2026-11-28-m3: 69 frames captured through Claude-in-Chrome, rows 1.7, 3.7, 4.7
ticked, `VISUAL: PASS`. The next agent must not get wrong: the gate found and fixed one real defect (`a004af5`, the
toast covered the button it answered at 400 px, impl-review F9) after impl-review's `MERGE: CLEAR`; the full local gate
was re-run green on that fix, but impl-review has not seen `a004af5` (a small, tested UI change, see §6).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-feedback-overview`, cut from `main` at `f032a26` |
| Commits | `main..HEAD`: docs, p1 `22bc711`, p2 `411a617`, p3 `1380061`, p4 `e1cc938`, p5 `35943bd`, fix `82e4459`, docs, fix `a004af5`, docs commit of this step (`docs(portal-feedback-overview): bramka wizualna`) |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-28-m3/run-log.md |
| `change.md` status | `archived` (ship step, `/10x-archive`) |
| `## Progress` rows remaining | 6, manual only: 1.6, 3.6, 4.8, 5.4 (`[human]`), 5.5, 5.6 (`[reviewer] (CI at ship)`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/lib/action-message.ts` | `toastCoversAnchor(toast, anchor, viewportHeight, inset)`: the placement rule (row 4.7) |
| `src/lib/action-message.test.ts` | four rows for `toastCoversAnchor` |
| `src/components/reading-desk/action-message.tsx` | `ActionMessageProvider` tracks the last pressed/focused control (`pointerdown`/`focusin`), `start` stores it as the anchor; `ActionToast` toggles `data-top` (top placement) in a layout effect |
| `AGENTS.md` | Action messages bullet: the toast moves to the top when it would cover the pressed control |
| `context/changes/portal-feedback-overview/screenshots/*.png`, `README.md` | 69 frames and the table (state · widths · how reached) |
| `context/changes/portal-feedback-overview/reviews/visual-review.md` | the review, ends `VISUAL: PASS — …` |
| `context/changes/portal-feedback-overview/plan.md` | rows 1.7, 3.7, 4.7 ticked |
| `context/changes/portal-feedback-overview/follow-ups/review-fixes.md` | #9 recipients refusal copy, #10 all-OK tile wrap |
| `context/changes/portal-feedback-overview/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| ports 3100–3103 before / after | free / free |
| `pnpm build` (before the gate, again after the fix) | pass |
| `pnpm lint && pnpm format:check` | pass |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | pass |
| `vitest run` (full, sandbox off) | 227 files / 4233 tests (baseline 224 / 4208; previous step 227 / 4229, +4 `toastCoversAnchor` rows) |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| `pnpm exec playwright test` (full; UI touched) | `124 passed (2.0m)` (baseline 120, +4 PF; unchanged from previous step) |
| Break: `toastCoversAnchor` returns `… && false` | two rows red (bottom-edge control, toast already at the top); restored, 14/14 green |
| Meta-check | the break hits only the rows where a cover is expected; the in-browser measurement (toast 680–744 over the button 716–760 before, 16–80 after) proves the wiring, which Vitest cannot (no DOM) |
| Hand-checked value | `source_health` of the scratch root r1 vs the overview rows (failed/empty since 01:15Z = 02:15 Warsaw, reasons, never rows, count 4); r2 cap: 7 problems → 5 rows + „i 2 więcej” |
| Hooks | not bypassed; lint/tsc/vitest hooks ran on the edits |

## 4. Next command

none — shipped

## 5. Open

- Manual rows (human checklist): 1.6 `[human]` DESIGN-GAP 1 (`src/app/dashboard/problem-sources.tsx`
  `ProblemSources`; also the all-OK tile wrap, follow-up #10); 3.6 `[human]` DESIGN-GAP 2/3
  (`src/components/reading-desk/action-message.tsx` `ActionToast`: name, placement incl. the new top flip, no close
  control, refusals inline); 4.8 `[human]` what stays out of the rule; 5.4 `[human]` VoiceOver.
- 5.5, 5.6 `[reviewer] (CI at ship)`: ci-local `e2e` regex `^\s+[0-9]+ passed`, expected 124; ci-local `gate` regex
  `Tests .*[0-9]+ passed`, expected **4233** (was 4229 before `a004af5`).
- Follow-ups in `follow-ups/review-fixes.md`: #9 recipients refusal copy (`src/app/settings/copy.ts`
  `RECIPIENT_TEXT.invalid`), #10 all-OK tile wrap (`dashboard-view.tsx` `SourcesTile`), earlier #1, #5, #6, #7, #8.
- Not captured: a `/sources` success toast (needs internet or a YouTube key); a confirmed removal has no toast by design.
- Risk: at the top placement the toast covers page text above the pressed control for up to 5 s (pointer-events none).

## 6. Autonomous decisions

1. **Fix F9 in this step** rather than leave it to the owner's row 3.6. Chosen: flip to the top only when the bottom
   placement would cover the pressed control (kit placement kept otherwise). Rejected: always top below 800 px (moves
   away from the kit's `#toast` for every message); page padding (does not help a control at the viewport bottom).
   Would change it: the owner choosing a fixed placement in row 3.6. `[human-review]`
2. **Anchor = last `pointerdown`/`focusin` target**, not `document.activeElement` alone: Safari does not focus a
   clicked button. Would change it: a form that starts its action without a pointer or focus event (none today).
3. **No new E2E case for the flip**: Vitest covers the rule, the gate measured the wiring in the browser, and a spec
   would depend on viewport scrolling details. Would change it: a regression report, or impl-review asking for one.
4. **No re-run of impl-review for `a004af5`**: the change is one client component and one pure function with tests,
   and the full gate (incl. 124 E2E) is green. Would change it: the orchestrator's gate requiring impl-review after any
   fix commit.
5. **States reached outside the UI, recorded**: r2's extra feeds come from the seed's fixture `sources.yaml` (a config
   file, not a database); the stale notice by answering the action POST in the iframe's `fetch` with Next's skew reply
   (as `action-skew.spec.ts`); share copy by stubbing `navigator.clipboard.writeText` (the real call waited on a browser
   permission). No database was written by hand. Would change it: a product path to these states.
6. **All-OK tile wrap kept** although the plan named it as the trigger for a short form: the tile row height does not
   change; left to row 1.6 with follow-up #10. Would change it: the owner asking for one line. `[human-review]`
7. **Archived with 6 manual rows open** (ship step): 1.6, 3.6, 4.8, 5.4 are `[human]` rows for the post-run checklist
   (Step 6), not a blocker; 5.5, 5.6 are ticked from the ci-local logs after the push. 0 automated rows were open, so
   „Continue archiving” was the skill's recommended answer. The SHA-repoint offer was declined (no merged PR yet; the
   branch SHAs stay as written). Row 5.6 now expects 4233 tests (`a004af5` added four `toastCoversAnchor` rows).
   Would change it: an automated row left open, or the orchestrator requiring the owner's rows before the archive.
