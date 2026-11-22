# Handoff — `signal-portal-settings` (slice non-roadmap `fix:signal-portal-settings`)

Written by the visual-gate step of run `2026-11-22-signal`. Verdict `VISUAL: PASS`; three real defects fixed on the
branch (32f7e6c, 0d83ce1), 232 gate shots committed. The next agent must not miss that the `cn` fix (32f7e6c) also
shrinks outline/secondary/ghost buttons, tag chips, verdict badges and selects on the views `signal-portal` shipped
(15 → 13 px, their declared size) — shown in `screenshots/gate/cn-glance-*`, for the owner at row 5.6.

## 1. State

| | |
|---|---|
| Branch | `feat/signal-portal-settings`, cut from `main` at `45e7dab` |
| Commits | plan/docs commits, P1 8f85a84, P2 b1b2d07, P3 06b5356, P4 93aaae3, P5 e7b4875, fix 22e4a43, impl-review docs 6a19bd7, this step: fix 32f7e6c (`cn` theme font sizes + prompt blocks `items-start`), fix 0d83ce1 (recipients buttons full width < 540 px), then `docs(signal-portal-settings): bramka wizualna` |
| Pushed / PR / merged | final pre-merge state: archive + push + PR in the ship step; PR/CI/merge/deploy recorded in `context/runs/2026-11-22-signal/run-log.md` |
| `change.md` status | `impl_reviewed` (no separate visual status exists in this repo's chain) |
| Progress rows remaining | 2 (`grep -c '^- \[ \]' plan.md`): 4.5 `[reviewer] (CI at ship)`, 5.6 `[human]` |
| Working tree | clean after the docs commit; ports 3100–3103 free |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/lib/utils.ts` | `cn` uses `extendTailwindMerge` with `THEME_FONT_SIZES` (display, h1, h2, body, small, mono) so `text-small` survives beside a text colour |
| `src/lib/utils.test.ts` | new: size kept beside colour, later size/colour still wins, list equals the `@theme` `--text-*--line-height` names of `globals.css` |
| `src/app/settings/prompt-editor.tsx` | `items-start` on the grid of „Wersje promptu” / „Jak działa podgląd?” |
| `src/app/settings/recipients-form.tsx` | `max-narrow:w-full` on „Przywróć adres z serwera” and „Wyślij mail testowy” |
| `context/changes/signal-portal-settings/reviews/visual-review.md` | the gate report; ends `VISUAL: PASS — …` |
| `context/changes/signal-portal-settings/screenshots/README.md` | every gate file, state, root, how reached |
| `context/changes/signal-portal-settings/screenshots/gate/*.png` | 232 shots (light + dark; 1280/1100/1000/400) |
| `context/changes/signal-portal-settings/plan.md` | Progress 1.5, 2.4, 3.4 `[visual]` ticked with the not-captured notes |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `pnpm lint`, `pnpm format:check` | exit 0 after 32f7e6c; after 0d83ce1 format failed once on `recipients-form.tsx`, fixed with prettier, exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 (both fixes) |
| `node_modules/.bin/vitest run --passWithNoTests` | 172 files / 3226 tests (impl-review 171 / 3223: +1 / +3, `utils.test.ts`), both fixes |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok, `portal-local: ok`, both fixes |
| `pnpm exec playwright test` | 101 passed (baseline on branch 101, +0) after 32f7e6c and again after 0d83ce1 (the second run's tree differed only by prettier line breaks) |
| Deliberate break | `cn` with `extendTailwindMerge({ extend: {} })`: `utils.test.ts` 2 failed / 1 passed (the stylesheet-list test does not depend on the merge, as expected), restored → 3 passed. Meta-check: the break removes exactly the theme sizes, so the red proves the size-beside-colour behaviour, not an import error. The two layout fixes have no unit test; verified by the re-shot frames |
| Measurement | before 32f7e6c on /settings: default buttons 13 px, outline/secondary 15 px, quiet „Usuń” 15 px (computed style); after: every button 13 px |
| Capture | no horizontal scroll in any of 232 shots; theme class matches every name; dialog initial focus „Anuluj”, Escape → row „Usuń”, delete → heading „Źródła”, reset question → „Anuluj” |

## 4. Next command

none — shipped

## 5. Open

- `[reviewer] (CI at ship)` 4.5: `scripts/ci-local.sh --log <ship sha> gate|image` lines per the plan row.
- `[human]` 5.6: owner accepts the look of Źródła, Ustawienia and the prompt editor, the DESIGN-GAP copy, the pill left
  out, and the items shown in `reviews/visual-review.md`: F2 (no reserved height under the editor), F4 (index hover
  `bg-watch-background`), F5 (kicker numbers as plain text), and the shared 13 px type on shipped views (`cn-glance-*`).
- Not captured: empty source list (unreachable: `sources.yaml` needs a channel, `last_channel` refusal), transient
  „Zapisywanie…”, preview paused (`[e2e:limit]` writes the chat-wide pause) — code-reviewed only.
- Observations (no change): stale earlier status lines stay in the prompt card beside newer ones; unavailable sections
  say „Niedostępne” twice (`copy.ts` `UNAVAILABLE_TEXT`).
- Follow-ups 1–6 in `follow-ups/review-fixes.md` unchanged.

## 6. Autonomous decisions

1. **Playwright, not Claude-in-Chrome**: committed files at exact widths and themes, same method as the
   `signal-portal` gate. Would change: the orchestrator requiring Chrome captures.
2. **SMTP sink on 3102 during capture** (port 3101 alone cannot log in); killed after, 3102 free before each E2E run.
   Would change: a profile rule reserving 3102 for E2E only while capturing.
3. **Fixed the `cn` merge globally** rather than a follow-up: it is the root cause of side-by-side 13/15 px buttons in
   this slice's own views, and the package draws one button size; the ripple to shipped views goes the same way (to
   each element's declared size, closer to the package's 12–14 px) and is shown. Rejected: a Button-only merge (same
   ripple to every button, leaves chips/selects wrong); passing `text-small` per call (drops the colour). Would change:
   the owner preferring the 15 px look — then revert 32f7e6c and size the variants explicitly.
4. **Fixed the stretched explanation block and the narrow recipients buttons** (both slice-introduced: the grid and
   the `max-narrow:*:w-full` row are new here). Would change: nothing.
5. **Did not change** the decided differences (list title, label, „Dodaj”, pill, six-entry index, kicker style, hover
   token, F2) — shown for row 5.6. Would change: the owner's answer at 5.6.
6. **Ticked 1.5, 2.4, 3.4** with their unreachable sub-states named in the row (not captured, code-reviewed). Would
   change: an orchestrator rule that a row with any uncaptured state stays open.
7. **`change.md` status left `impl_reviewed`**: no visual status value exists in this repo's history. Would change: a
   status value defined by the skill.
8. `/sources` at 1000 px not shot separately: the 1100 frame already shows the one-column rule (< 1150). Would change:
   the orchestrator wanting the literal width.
