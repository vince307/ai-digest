# Handoff — `signal-portal` (slice fix:signal-portal)

Written by the `/10x-e2e signal-portal phase 6` step (run `2026-11-22-signal`). All six phases are committed; `change.md` is `implemented`. The next
step is the impl review. The next agent must not get wrong: the no-JavaScript claim of the items page is false for the streamed page (see §5), so
phase 6 asserts the server markup, not a no-JS render.

## 1. State

| | |
|---|---|
| branch | `feat/signal-portal` |
| commits | docs + p1 `0141de2` + p2 `843336d` + p3 `91de546` + p4 `aa951ce` + p5 `7a74917` + p6 `0d9b3c8` (`test(signal-portal): E2E portalu Signal (p6)`) + a docs commit with the sha rows and this handoff |
| pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 10 (`grep -c '^- \[ \]' plan.md`: all manual — 1.5, 1.6, 2.4, 3.4, 3.5, 4.4, 4.5, 5.4, 5.5, 5.6, 6.5, 6.6 as tagged) |
| working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `tests/e2e/signal-portal.spec.ts` (new, project `chromium`) | five tests: `signal-portal-shell-400`, `signal-portal-filters-fold`, `signal-portal-chips`, `signal-portal-thumbnail`, `signal-portal-overview-count` |
| `context/changes/signal-portal/follow-ups/review-fixes.md` | new entry: items page needs JavaScript to show its list |
| `plan.md`, `change.md`, `handoff.md` | Progress 6.1–6.4 ticked with the sha, status `implemented` |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/signal-portal` |
| `pnpm exec playwright test tests/e2e/signal-portal.spec.ts` | 5 passed |
| full `pnpm exec playwright test` | 96 passed (baseline 91, +5), no flake |
| lint, format:check, typecheck | green |
| Vitest | 170 files / 3214 tests (= P5) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | green |
| break (a) | `Wyloguj` form `max-nav:hidden` in `app-shell.tsx`: `shell-400` red (`toBeVisible` on button „Wyloguj”, element not found), restored |
| break (b) | `FilterToggle` `folded = !open` and `aria-expanded={open}` (server render collapsed): `filters-fold` red (`aria-expanded="true"` pattern not in the response), restored |
| break (c) | tag chip href built from `{...query, verdict: null}` in `query-links.ts`: `chips` red (`toHaveCount(1)`, received 0), restored |
| break (d) | `ItemThumb` icon line removed: first attempt stayed GREEN (`video.locator("svg").first()` matched another svg in the row); the locator was narrowed to the aria-hidden thumbnail link and the break re-run: `thumbnail` red (icon not found), restored |
| break (e) | `watch-feature.tsx` link `itemsHref({ verdict: "watch" })` (no `week: "none"`): `overview-count` red (`Expected: 1, Received: 2`), restored |
| meta-check | (a)–(d) change product code read through the page. (e): the seed holds one unclaimed watch item and one claimed watch item, so the row does tell the two links apart. The no-JS premise was NOT provable in a browser (see §5); the (b) break proves the server markup only |
| ports 3100-3103 | free after |

## 4. Next command

`/10x-impl-review signal-portal`

## 5. Open

- Manual rows: 1.5 `[visual]`, 1.6 `[human]`, 3.4 `[visual]`, 3.5 `[human]`, 4.4 `[visual]`, 4.5 `[human]`, 5.4 `[visual]`, 6.6 `[human]`;
  `[reviewer]` 2.4, 5.5, 5.6, 6.5.
- FINDING (product, pre-existing): with JavaScript disabled the `/items` filter form and list are inside React's `<div hidden id="S:0">` (`ItemList` behind
  `Suspense` + `connection()` in `src/app/items/page.tsx`), so a no-JS browser shows nothing; the plan's „with JavaScript disabled the fields are visible and the
  form submits” cannot hold, and AGENTS.md/`filter-toggle.tsx` comments overstate it. Follow-up recorded in `follow-ups/review-fixes.md`; the spec asserts the raw response.
- Spec detail: two locators are not role-based by necessity (the decorative `img` with `alt=""`, and its aria-hidden thumbnail link); both are commented.
- Lessons file: none in the foundation folder.

## 6. Autonomous decisions

1. Driver `e2e` as planned; five tests, one per plan risk (budget above the usual 1-3 because the plan lists five).
2. No-JS row: browser no-JS test dropped (it is red on the product, §5); replaced by a raw-response assertion of the server render. Rejected: fixing the product in a test phase, `test.fixme`. Would change: the owner un-hiding `#S:0` for no-JS, then restore the browser test.
3. Thumbnail test holds the image request open (so the `img` stays in the page for its `alt`/`referrerpolicy` attributes), then aborts it and asserts the `img` leaves and the icon stays; every test aborts `i.ytimg.com`.
4. Overview count compares the number in the headline with the list's `status` count after clicking „Zobacz wybór →”.
5. Earlier decisions (P1–P5 handoffs, `plan.md` `## Autonomous decisions`) stand.
