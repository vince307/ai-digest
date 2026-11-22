# Handoff — `signal-portal` (slice fix:signal-portal)

Written by the visual-gate step (run `2026-11-22-signal`); §1 and §4 updated by the archive + PR step (final pre-merge state). Verdict `VISUAL: PASS`; one real defect fixed (`6afe7d7`,
sidebar labels wrapping at 190 px). The next agent must not get wrong: the five open rows are owner/CI rows, not
work — `/10x-archive` carries them; full E2E is 96 (baseline 90 + 6).

## 1. State

| | |
|---|---|
| branch | `feat/signal-portal`, cut from `main` at `b9bfae7` |
| commits | `bd2edcd`…`da26430` (docs, p1–p6, review fixes, impl-review) + `6afe7d7` `fix(signal-portal): etykiety paska bocznego w jednej linii przy 190 px` + this docs commit `docs(signal-portal): bramka wizualna` |
| pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-22-signal/run-log.md |
| `change.md` status | `impl_reviewed` (unchanged by this step) |
| `## Progress` rows remaining | 5: 1.6, 3.5, 4.5, 6.6 `[human]`; 5.6 `[reviewer] (CI at ship)` |
| working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/components/reading-desk/app-shell.tsx` | `AppShell`: `whitespace-nowrap` on the „TWOJA PRZESTRZEŃ” eyebrow (`6afe7d7`) |
| `src/components/reading-desk/theme-toggle.tsx` | `ThemeToggle`: `nav:whitespace-nowrap` on both labels (`not-sr-only` resets white-space) (`6afe7d7`) |
| `context/changes/signal-portal/reviews/visual-review.md` | the gate judgement, ends `VISUAL: PASS — …` |
| `context/changes/signal-portal/screenshots/gate/*.png` | 116 gate shots |
| `context/changes/signal-portal/screenshots/README.md` | every file of `before/`, `after/`, `gate/` and how each gate state was reached |
| `context/changes/signal-portal/plan.md` | Progress 1.5, 3.4, 4.4, 5.4 ticked (3.4 busy and 4.4 loading noted as not captured) |
| `context/changes/signal-portal/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/signal-portal` |
| `pnpm lint && pnpm format:check` (after the fix) | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 170 files / 3214 tests = baseline 167/3185 + 3/+29 (no new tests: CSS-only fix) |
| `pnpm build` | exit 0 |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| `pnpm exec playwright test` (full, after the fix) | 96 passed (baseline 90 + 6), first run, no flake |
| capture checks (116 shots) | `scrollWidth <= clientWidth` in all; `<html>` class = file theme in all |
| sidebar after fix (1000 px) | eyebrow height 16 px line, right edge 173 in the 190 px column; toggle label one line, right 167 |
| watch number | block 2 = queue counter 2 = `/items?verdict=watch&week=none` 2 articles (3 watch − 1 claimed in W46) |
| deliberate break | none: the fix is two whitespace utilities; the before-state shots (`sidebar-1000-*` from `da26430`, kept in the scratchpad only) are the red, the `6afe7d7` shots the green |
| ports 3100–3103 | free after |

## 4. Next command

none — shipped

## 5. Open

- Manual rows (owner checklist): 1.6 `[human]` F2 `.dark --border-strong #6f6585` (dialog border measured `rgb(111,101,133)`, `gate/f2-*`);
  3.5 `[human]` 0-watch line + „Aktywne źródła” (`gate/overview-empty-*`); 4.5 `[human]` thumbnails from `i.ytimg.com` (`gate/items-*-thumbs`);
  6.6 `[human]` portal look (`gate/`, both themes, 1280 and 400); 5.6 `[reviewer] (CI at ship)` — jobs `gate` and `image` on the ship sha.
- Not captured: engine busy placeholder (needs a write lock on the live DB; same `EngineState` as the captured unavailable state) and the `/items` loading state.
- Observation: the detail h1 (`ItemDetail`) at display size makes a 160-character title 7 lines tall at 1280 — owner/next-change question, no follow-up filed.
- Follow-ups unchanged (`follow-ups/review-fixes.md`): F1 i.ytimg.com in other specs, F5 settings mail race, no-JS items page, settings layouts, radius scale, processing-state filters, O1 tablist, profile § 6, thumbnails off.
- Lessons file: none in the foundation folder.

## 6. Autonomous decisions

1. Playwright, not Claude-in-Chrome (step prompt: optional): committed, repeatable files and computed checks. Would change: a state only a real Chrome shows.
2. Long-title item added to the scratch root through the engine stores (as `engine-seed.ts` does), not through the product: the product has no way to create items without the network. Would change: a rule forbidding any store write even in a scratch root.
3. Unavailable state by overwriting the scratch root's `ai-digest.db` with text (scratch copy only, never `data/`). Would change: none — `data/` untouched.
4. Rows 3.4 and 4.4 ticked with their uncaptured sub-states named in the row (busy, loading) instead of left open: every other listed state captured; busy shares the captured `EngineState` component. Would change: the orchestrator reading a tick as requiring every sub-state.
5. Sidebar wrap fixed (real defect at 800–1149 px, not an owner decision); the long detail h1 left as an observation (follows from decision 4, dropped slogan h1). Would change: owner asking for a smaller item title.
6. Login reused the saved session for the last capture pass: the portal's global login-link throttle refused a third link in a short window (`login_link result=throttled`) — product behaviour, not a defect.
7. Archive step: `/10x-archive` warned 5 Progress items pending (0 automated, 5 manual: 1.6, 3.5, 4.5, 6.6 `[human]`, 5.6 `[reviewer] (CI at ship)`) and 7 ticked manual rows without a sha suffix (visual/reviewer rows, no diff of their own). Chosen: Continue archiving (Recommended for manual-only), no SHA repoint (every cited sha is on this branch). The four `[human]` rows are the owner's post-merge checklist (listed in the PR's „Dla właściciela”); 5.6 is settled by the orchestrator's `ci-local` run on the ship sha (logs `gate`, `image`). Roadmap lookup: no item with Change ID `signal-portal` (non-roadmap change), left untouched. Would change: an open automated row, or an owner word to hold the archive.
