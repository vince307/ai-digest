# Handoff — `owner-login-link` (slice S-01)

Written by the visual-gate step of run 2026-11-13-obsfix-s01: every [visual] state of row 3.7 is captured at 1280 and
400 px, three real discrepancies are fixed in `456b286` (kit `Button` focus ring invisible and animated; dead-link state
showing a useless „Zaloguj”), and the review ends `VISUAL: PASS`. What the next agent must not get wrong: the `Button`
copy now deliberately differs from `designs/src/components/ui/button.tsx` (header comment, `change.md` kit deviation) —
do not "re-sync" it with the kit.

## 1. State

| | |
|---|---|
| Branch | `feat/owner-login-link`, cut from `main` at `bd96735` |
| Commits | p1 `88a82ad` … p6 `0a755fc`, epilogue `4b67ed2`, impl-review fix `f7b2acd`, review docs `3b58027`, visual fix `456b286`, visual docs `0773f40`, this pre-ship docs commit, then `chore(archive): close owner-login-link` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in `context/runs/2026-11-13-obsfix-s01/run-log.md` (ship step; this copy is the final pre-merge state) |
| `change.md` status | `archived` (ship step, `/10x-archive`) |
| `## Progress` rows remaining | 7 (`grep -c '^- \[ \]' plan.md`): 3.8 [human], 5.10/5.11 [reviewer, CI at ship], 5.12-5.15 [human] |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/components/ui/button.tsx` | `buttonVariants` gains `focus-visible:outline-solid focus-visible:transition-none`; header names the kit deviation (`456b286`) |
| `src/app/login/verify/confirm-form.tsx` | `ConfirmForm`: `confirmable` hides the confirm text and button when the link is invalid (`456b286`) |
| `context/changes/owner-login-link/reviews/visual-review.md` | the visual review (setup, findings V1-V4, judgement, verification, `VISUAL:` line) |
| `context/changes/owner-login-link/screenshots/*.png`, `screenshots/README.md` | 27 portal shots + 6 kit frames; table state → desktop/mobile file → how reached |
| `context/changes/owner-login-link/plan.md` | row 3.7 ticked |
| `context/changes/owner-login-link/change.md` | § Design kit binding: kit deviation note for the `Button` |

## 3. Verification

Baseline main `bd96735`: 58 files / 1364 tests, e2e 1. All observed in this step, after `456b286`.

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit --pretty false` | OK |
| `vitest run --passWithNoTests` | 62 / 1442 (+4 / +78; unchanged by the fix) |
| `pnpm build` | exit 0 |
| `scripts/portal-local.sh smoke 3100` | 4 PASS + `portal-local: ok` |
| `pnpm exec playwright test` (cold, 3102/3103 free before and after) | 5 passed (baseline 1, +4) |
| Visual capture (`serve 3101`, sink 3104, scratchpad roots) | 33 PNG, every mobile shot `scrollWidth=400`; „not configured” left the sink count unchanged |

Red before the fix (observed, then fixed): Chrome on `/login` after Tab — `:focus-visible` true, computed outline `rgb(213, 172, 115) none 2px`; built CSS `.outline-none{--tw-outline-style:none;…}`, `.focus-visible\:outline-2:focus-visible{outline-style:var(--tw-outline-style)…}`. After `outline-solid` only, Playwright right after Tab: `rgb(28, 26, 23) solid 2px`, 600 ms later `rgb(213, 172, 115) solid 2px` (the transition). After both: the accent ring in the shot taken right after Tab. Used link before the fix: confirm text and „Zaloguj” rendered above the error. Meta-check: the first attempt (`outline-hidden`) was checked in the built CSS and also sets `--tw-outline-style:none`, so it was replaced — the CSS, not the class name, decided. No new automated test pins the two class changes (styling); the E2E dead-link case still passes because it clicks „Zaloguj” before the state appears.

## 4. Next command

none — shipped

## 5. Open

- [human] 3.8: accept or replace the DESIGN-GAP 1-6 copy incl. the login mail (screens and mail in `screenshots/`); 5.12 deviations (a)-(f); 5.13 server steps (§ 16); 5.14 live proof incl. the Server Actions Origin check behind Caddy (F5); 5.15 test-stack/test-plan refresh.
- [reviewer] (CI at ship) 5.10 (`image` job lines + three regexes) and 5.11 (`gate`, `ops-check`).
- Kit defect for the designer: `designs/src/components/ui/button.tsx` `buttonVariants` has the same invisible/animated focus ring (`change.md` kit deviation); `designs/` stays read-only for the run.
- Observation V4 (`src/app/page.tsx`): after the confirm redirect the first Tab lands on `<body>`; not changed.
- Follow-ups `follow-ups/review-fixes.md` items 6 (`src/core/portal/login.ts` `open`, `Trigger: S-02`) and 7 (`src/proxy.ts` `config.matcher`, E2E dot-segment case).
- ARTIFACT GAP: the worked example named by the step prompt (`context/archive/2026-11-12-portal-walking-skeleton/reviews/visual-review.md`, `screenshots/README.md`) does not exist — F-01 moved its visual row to the maintainer; the format here follows `visual-gate.md` § Output.

## 6. Autonomous decisions

1. **Capture tool.** Chosen: Claude-in-Chrome for the live judgement (focus, computed styles, kit comparison) and Playwright (`@playwright/test` Chromium, scratchpad script) for the PNG files. Rejected: Chrome screenshots as the files — `resize_window 1280` gave a 1512 px viewport and cannot reach 400 px (profile § 9 has no mobile trick), and its shots are scaled JPEGs. Would change: a Chrome extension that sets exact viewports.
2. **Kit frames from a scratchpad copy of `designs/`** (`npm ci` there). Rejected: `npm ci` inside `designs/` (writes into the read-only kit). Would change: `designs/node_modules` already present.
3. **V1/V2 fixed in our copy of the kit `Button`**, not left as a gap: DESIGN.md states the focus rule, so the copy obeys the contract over the kit's own code. Chosen: add `focus-visible:outline-solid` + `focus-visible:transition-none` (two classes, kit structure kept). Rejected: dropping `outline-none`/`transition-colors` (larger drift from the kit), `outline-hidden` (same `--tw-outline-style:none` in the built CSS). Would change: the designer fixing the kit differently — then re-copy.
4. **V3 fixed**: plan row 3.7 names one shared state for expired/used/invalid; a button that cannot succeed is a dead end. Would change: owner preferring a retry button there (row 3.8).
5. **V4 not fixed**: standard focus behaviour after a soft navigation; moving focus programmatically would be new behaviour without a kit pattern. Would change: an accessibility rule in the kit for post-navigation focus.
6. **Pending state reached by delaying the Server Action POST 2.5 s in Playwright** (network only, product untouched). Would change: none.
7. **One logout shot (desktop)**: the mobile result is the idle login view already captured (`01-login-idle-mobile.png`); each login costs one of three link requests per 15 min. Would change: none.
8. **Archive with 7 open Manual rows (ship step).** Chosen: `Continue archiving (Recommended)` — the pending rows are 0 automated, 7 manual: [human] 3.8, 5.12-5.15 are the post-run checklist of the owner (PR section „dla właściciela produktu”), and [reviewer] 5.10/5.11 are ticked from the CI logs at ship in the archived plan. Rejected: Resume implementation (nothing automated is open). Would change: an automated row left open.
9. **Triggers restated in the roadmap Backlog Handoff (ship step)**: S-02 carries follow-ups 1 (engine DB read-only + mount) and 6 (one `portal.db` handle per process); S-03 inherits item 1 when it reads engine data. Would change: none.
