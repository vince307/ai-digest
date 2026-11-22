# Handoff — `signal-portal` (slice fix:signal-portal)

Written by the `/10x-impl-review signal-portal` step (run `2026-11-22-signal`). Verdict APPROVED, `MERGE: CLEAR`; `change.md` is `impl_reviewed`.
The next agent must not get wrong: the full E2E suite is 96 (baseline 90 + 1 `items-thumbnail` + 5 `signal-portal`), and a single
`settings.anon.spec.ts` mail-count failure is a parallel-worker race (F5), not this change — re-run once.

## 1. State

| | |
|---|---|
| branch | `feat/signal-portal`, cut from `main` at `b9bfae7` |
| commits | `bd2edcd`…`08791d0` (docs + p1–p6) + `b185faa` `fix(signal-portal): poprawki z przeglądu implementacji` + this docs commit `docs(signal-portal): przegląd implementacji` |
| pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 9: 1.5, 1.6, 3.4, 3.5, 4.4, 4.5, 5.4, 5.6, 6.6 |
| working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/signal-portal/reviews/impl-review.md` | the review report (6 phases, 0 critical / 2 warnings / 4 observations, ends `MERGE: CLEAR — …`) |
| `AGENTS.md` | F4: the top bar applies „below 800 px” (`b185faa`) |
| `tests/e2e/signal-portal.spec.ts` | F2: `signal-portal-chips` waits on `not.toHaveURL(/tag=/)` before checking `verdict=watch` (`b185faa`) |
| `context/changes/signal-portal/follow-ups/review-fixes.md` | two new entries with `Trigger:` (F1 i.ytimg.com in other specs, F5 settings-gate mail race) (`b185faa`) |
| `context/changes/signal-portal/plan.md` | Progress 2.4, 5.5, 6.5 ticked |
| `context/changes/signal-portal/change.md` | status `impl_reviewed` |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/signal-portal` |
| `pnpm lint && pnpm format:check` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 170 files / 3214 tests = baseline 167/3185 + 3 files / +29 tests |
| `pnpm build` | exit 0 |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| full `pnpm exec playwright test` | run 1: 95 passed + 1 failed (`settings.anon.spec.ts` mail count 1→2, F5); re-run: 96 passed = 90 + 1 + 5 |
| `pnpm exec playwright test tests/e2e/signal-portal.spec.ts` after `b185faa` | 7 passed (5 + engine-seed + setup) |
| break tdd (P2 a) | `itemsHref` week before verdict → `query-links.test.ts` 4 rows red; restored, 9/9 green, `git diff` empty |
| break e2e (P6 c) | tag chip href from `{ ...query, verdict: null }` in `activeFilterChips` → `signal-portal-chips` red (`toHaveCount(1)`, received 0); restored, `git diff` empty. Meta-check: the URL assertion right after the click passed on the old URL → F2 fixed |
| protected paths | `git diff --name-only b9bfae7...HEAD -- src/core src/proxy.ts 'src/**/actions.ts' src/app/api` empty; no migration |
| lazy-image probe (Chromium, scratch script) | an off-screen `loading="lazy"` img: `complete=false`, so `ThumbImage`'s ref check does not hide it at hydration |
| ci-local logs `.ci-local/62b79bf917797edb596c838d3ceee75476dbc99b/` | `gate.log`: `Test Files  167 passed (167)`, `Tests  3181 passed \| 4 skipped (3185)`, `├ ◐ /items`; `image.log`: `PASS: portal / renders the landing`, `PASS: portal /items redirects to /login` |
| ports 3100–3103 | free after |

## 4. Next command

visual gate (orchestrator), then /10x-archive signal-portal

## 5. Open

- Manual rows (checklist): 1.5 `[visual]` shell widths; 1.6 `[human]` F2 `#6f6585`; 3.4 `[visual]` Przegląd; 3.5 `[human]` 0-watch line + „Aktywne źródła”;
  4.4 `[visual]` Materiały; 4.5 `[human]` thumbnails; 5.4 `[visual]` detail + chat; 6.6 `[human]` portal look;
  5.6 `[reviewer] (CI at ship)` — jobs `gate` and `image` on the ship sha.
- Follow-ups (`follow-ups/review-fixes.md`): F1 other specs reach `i.ytimg.com` (no route); F5 `settings.anon.spec.ts` mail count race; earlier: no-JS items page
  (`ItemList` streamed into `#S:0`; `Filters` doc comment overstates), settings layouts, radius scale, processing-state filters, O1 tablist, profile § 6, thumbnails off.
- Observations accepted: `ThumbImage` client leaf beyond the P5 budget (orchestrator addition 5.8); planned files changed only by inheritance.
- Lessons file: none in the foundation folder.

## 6. Autonomous decisions

1. Triage taken now (skill's „Triage findings now”), no questions: F2 and F4 fixed (cheap, one line each); F1 deferred (a shared fixture across many specs is not a review-sized edit; no assertion depends on it); F5 deferred (pre-existing, unrelated). Would change: F1 producing a red run offline → fix before ship.
2. One full-suite re-run for the `settings.anon.spec.ts` failure (step prompt: known-flake rule extended to this race after reading the log: the proxy answered 303, no action ran). Would change: a second failure → BLOCKED.
3. `[reviewer]` 6.5 ticked although two locators are not role-based: the `alt=""` image has no role and its link is `aria-hidden`; both commented. Would change: a rule reading forbidding any exception.
4. Scope Discipline PASS despite `ThumbImage`: recorded as Progress 5.8 by the orchestrator, seam checked.
