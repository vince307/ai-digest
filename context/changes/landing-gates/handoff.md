# Handoff — `landing-gates` (slice fix:landing-gates)

Written by `/10x-tdd landing-gates phase 1` (run `2026-11-23-audit-fixes-2`). Phase 1 is committed (`bdd1799`) after the full
local gate incl. E2E. The next agent must not drop the Phase 4 spec updates (`signal-portal-thumbnail`, `items-thumbnail`,
`offline-fixture`) or the fixture switch from abort to a fixed SVG (see plan „E2E thumbnails”).

## 1. State

| | |
|---|---|
| Branch | `feat/landing-gates`, cut from `main` at `b78b981` |
| Commits | 4 docs commits + `bdd1799` (`test(landing-gates): newsletter bez formularza i strażnik fontów (p1)`) + this handoff/Progress commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 36 (`grep -c '^- \[ \]' plan.md`): 1.1–1.4 ticked with `bdd1799`; 1.5 `[visual]` left |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/landing/newsletter.tsx` | `<form>` is `<div className="newsletter-form">`; no `name=`; button `type="button"`; `{" "}` before the second `<br />`; comment updated |
| `src/app/landing/landing.css` | the two `form` rules retargeted to `.newsletter-form` |
| `src/app/landing/newsletter.test.ts` | new: `Newsletter` render rows (no `<form`, no ` name=`, no submit, fieldset disabled, space before `<br/>`) |
| `src/app/fonts.test.ts` | new: every `url("/fonts/…")` of `fonts.css` in `manifest.json` and on disk, non-empty parse |
| `src/app/landing/landing-css.test.ts` | `unscopedSelectors` refuses sibling combinators on the scope (`SIBLING`) and `@font-face`/`@property`; 3 new rows |
| `context/changes/landing-gates/plan.md` | rows 1.1–1.4 ticked |
| `context/changes/landing-gates/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub not needed, module exists) `vitest run src/app/landing/newsletter.test.ts` | 4 failed on today's markup, first: `AssertionError: expected '<section class="newsletter wrap" id="…' not to contain '<form'`; also ` name=` match, `type="submit"`, and `developera\. <br\/>` |
| RED landing-css (guard code temporarily removed from the test file) | `AssertionError: expected [] to deeply equal [ '.signal-landing ~ .x' ]` and `expected [] to deeply equal [ '@font-face' ]` |
| fonts rows | green on first run: today's tree is correct (a guard, not a bug); red only by the deliberate break (b) |
| GREEN | after the markup/CSS change all pass; REFACTOR: prettier reflowed `newsletter.tsx` (space now inline before `<br />`), re-run green |
| Deliberate break (a) `name="email"` back on the input | red: `names no field…` `AssertionError: expected '<section…' not to match / name=/`; restored |
| Deliberate break (b) `inter-latin-wght-normal.woff2` -> `…normalX.woff2` in `fonts.css` | red: `inter-latin-wght-normalX.woff2 missing from public/fonts/manifest.json`; restored. Meta-check: reads the real `fonts.css`, manifest and directory, so it proves a real rename is caught; the on-disk half is covered by the same row but not separately broken |
| `landing-imports`, `landing-css`, `scripts/ui-literals` tests | green, no exception added |
| `pnpm lint && pnpm format:check` | OK (after `prettier --write` on 2 files) |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` (sandbox off) | 193 files / 3575 tests (baseline 191 / 3558, +2 files, +17 tests) |
| `pnpm build` | OK |
| `scripts/portal-local.sh smoke 3100` | all PASS, `portal-local: ok` |
| `pnpm exec playwright test` (3102/3103 free first) | 112 passed (baseline 112); ports 3100–3103 free afterwards |

## 4. Next command

`/10x-implement landing-gates phase 2`

## 5. Open

- Manual rows: 1.5 `[visual]` newsletter section light/dark at 1280 and ~400 px (structure only changed, a `div` for a `form`
  with the same CSS; the space at <=540 px is the one intended difference); 5.7 `[human]` post-ship reinstall of `deploy/`
  (runbook § 15, outside Friday 05:00–09:15 Warsaw); 5.8 `[human]` first `portal_landing=ok`; reviewer rows 2.6, 2.7, 3.5,
  4.6, 5.6, 6.8, 6.9.
- Engine image affected by P1 (`newsletter.tsx`, `landing.css`): the phase gate did not build it; impl-review does.
- Two archived follow-ups fired and are done here (newsletter space at <=540 px; CSS scoping guard gaps): note them in the
  Phase 6 follow-up sweep as closed.
- Known risks: `plan.md` `## Known risks (plan-review)` and `## Open Risks & Assumptions`.
- DESIGN-GAPs: none added.

## 6. Autonomous decisions

- **Commit set**: only the five planned paths (stage by path); stop after phase 1. Would change: none.
- **Commit message**: `test(landing-gates): … (p1)` in Polish, proposed form accepted (tests plus a small markup change).
- **Skill steps taken directly from the plan** (no AskUserQuestion, no clipboard hand-off): driver stays `tdd`, the
  implementation did not pre-exist, so no `tdd -> impl` redirect.
- **Fonts rows green at first run**: kept as a guard (the plan says test-first, but today's fonts are correct); the red is
  the deliberate break. Would change: a reviewer wanting a fixture-based red row.
- **Sibling rule scope**: the refusal matches a `~`/`+` directly after the scope only; a sibling combinator deeper inside a
  scoped selector (`.signal-landing .a + .b`) is allowed and has a row. Would change: a need to forbid any sibling combinator.
