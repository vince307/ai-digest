# Handoff — `portal-landing-page` (slice fix:portal-landing-page)

Written by the visual-gate step, final pre-merge state set by the ship step (archive + ship): 12 screenshots,
`VISUAL: PASS`, no code change since `bb75a49`. The next agent must not get wrong: rows 2.8 and 2.9 are `[human]` and stay open through ship;
2.12 is checked on the ship sha's `ci-local` image log.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-landing-page`, cut from `main` at `2f44d88` |
| Commits | Phases 1-3 (`9f44e45`, `c4918f9`, `d7a19e8`) + docs, fix `bb75a49`, impl review `e876368`, this visual-gate commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-17-landing-obs-s07-s08/run-log.md |
| `change.md` status | `archived` (ship step) |
| `## Progress` rows remaining | 3: 2.8 [human], 2.9 [human], 2.12 [reviewer] (CI at ship) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-landing-page/reviews/visual-review.md` | visual review, ends with the `VISUAL:` line |
| `context/changes/portal-landing-page/screenshots/README.md` | index: state · desktop · mobile · how reached |
| `context/changes/portal-landing-page/screenshots/0{1-landing,2-login-frame,3-signed-in-dashboard}-{light,dark}-{desktop,mobile}.png` | 12 shots |
| `context/changes/portal-landing-page/plan.md` | row 2.13 ticked |
| `context/changes/portal-landing-page/handoff.md` | this file |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `pnpm build` | OK (for the capture) |
| `scripts/portal-local.sh serve 3101` + sink 3102, scratchpad root seeded by `engine-seed.ts` | served; stopped after, ports 3100-3103 free |
| Playwright capture (12 shots) | `html` class = theme on each, `scrollWidth` = viewport on each; landing text has no seeded string, no „Przegląd”/„Wyloguj”; CTA `href="/login"`; click → `/login` both themes; signed-in `/` shows „Przegląd”, no landing link |
| Claude-in-Chrome | landing dark rendered; „Zaloguj” click → `/login` „Wróć do czytelni” |
| Contrast (computed) | light 16.92 / 6.28 / 5.62, dark 14.93 / 7.33 / 8.82 (text / muted / CTA) |
| Keyboard | first Tab focuses „Zaloguj” (`outline 2px solid`), Enter → `/login` |
| `vitest run scripts/ui-literals.test.ts src/app/landing` | 2 files / 3 tests green |
| Full local gate | not re-run: no product change in this step (last full green at `bb75a49`, impl-review: Vitest baseline 114/2441 +2/+15, E2E 51 +4) |

## 4. Next command

`none — shipped`

## 5. Open

- [human] 2.8 `context/foundation/prd-v2.md` FR-001 and § Access Control Changes amendment via `/10x-prd`.
- [human] 2.9 owner accepts the landing copy/layout (DESIGN-GAP in `src/app/landing/page.tsx` `LandingPage`) from `screenshots/01-landing-*`; observations in `reviews/visual-review.md` (no theme switch, card `max-w-lg` vs login `max-w-sm`, muted `text-small` step text).
- [reviewer] (CI at ship) 2.12: `scripts/ci-local.sh --log <ship sha> image` must show `PASS: portal /login renders the login screen`, `PASS: portal / renders the landing`, `PASS: portal /items redirects to /login`, `ALL PASSED`.
- Follow-ups `follow-ups/review-fixes.md` #1-#4 (PRD, `LANDING_HEADER` mark, `stack-assessment.md`, `gate.ts` Prettier).
- F6 (impl review): a raw RSC request with a bad `_rsc` hash to `/` gets 307 `/landing?_rsc`; real client navigation verified 200.

## 6. Autonomous decisions

1. Committed PNGs from Playwright, Chrome used for a live look and the CTA click. Rejected: Chrome-only capture — its screenshot tool does not write the committed files and a desktop window does not reach 400 px (same choice as the accepted `chat-share-obs-fixes` gate). Would change: a Chrome tool that saves exact-viewport PNGs.
2. Landing compared with the `/login` frame and `theme-values.md` tokens, not a board frame (none exists). Would change: an owner landing frame (row 2.9).
3. Card width `max-w-lg` vs login `max-w-sm` judged intentional (more copy), not a discrepancy; recorded as an owner observation. Would change: the owner asking for the login width.
4. Full local gate not re-run: this step changed only docs and screenshots. Would change: any fix commit.
5. Sink on 3102 (the E2E port, free during the step) beside the visual port 3101, as the precedent gate did. Would change: an E2E run in parallel.
6. No lesson applied (`lessons.md` absent).
