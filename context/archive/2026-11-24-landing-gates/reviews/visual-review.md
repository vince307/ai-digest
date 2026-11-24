# Visual review — `landing-gates` row 1.5 (2026-11-24)

Gate step of run `2026-11-23-audit-fixes-2`. Question: after `<form>` became `div.newsletter-form` the landing newsletter section must look identical to main. Capture and method: `../screenshots/README.md`. Playwright, port 3101 only, main built from `main` sources, worktree not used (the sandbox cannot write `.git`, nothing to remove).

## Pairs compared (6 distinct, each also in light = dark)

| Pair | Result |
|---|---|
| newsletter 1280 dark / light | pixel-identical (difference bbox `None`) |
| newsletter 400 dark / light | one difference: paragraph line 2 (see below) |
| full landing 1280 dark | pixel-identical |
| full landing 400 dark | one difference: the same paragraph |

## Discrepancy found and fixed

First pass: at 1280 the consent text („Chcę otrzymywać newsletter…”) was 11 px on the branch, 10 px on main (computed style), the section 1.6 px taller. Cause: the label rule moved from `.signal-landing form label` to `.signal-landing .newsletter-form label` (specificity 0,3,1 over `.consent` 0,2,0). Fixed in `791d1e2` with `label:not(.consent)` (the first label stays 11 px, the consent label keeps its own 10 px, 11 px under 540 px as on main). Local gate after: lint, format, typegen + tsc, Vitest 201 files / 3660 tests, build, smoke 3100 all green; Playwright not re-run (a selector in one CSS rule; the anon landing spec asserts no styling). Re-captured: 1280 pairs identical.

## Accepted difference (intended, tested)

At 400 px main shows „developera.Konkretne” (the `<br />` is `display: none` under 540 px and the copy had no space before it); the branch has „developera. Konkretne” (`newsletter.tsx`, pinned by `newsletter.test.ts` „keeps the space before the line break…”). The desktop rendering is unchanged (the `<br />` still breaks the line). The design frame (`designs/signal/screenshots/landing-desktop.jpg`) shows two sentences with a space; this is a fix of a typo, not a layout change.

## Against the design source

`designs/signal/screenshots/landing-desktop.jpg` newsletter block: eyebrow „ZOSTAŃ W OBIEGU”, gradient second headline line, two-line lead, label + input + primary button, consent checkbox, left-ruled note, „EARLY ACCESS” beta strip with the outline button — all present in the same arrangement on the branch and on main. No keyboard path change: the controls are disabled (`fieldset disabled`), nothing destructive.

## Numbers

No numeric view. The one measured quantity: computed `font-size` of the consent label, branch 11 px before the fix, 10 px after, main 10 px (desktop); 11 px on all three at 400.

VISUAL: PASS — newsletter section and full landing match main at 1280 in both themes pixel for pixel after one fix (consent label size); the only remaining difference is an intended, tested missing-space fix in the lead paragraph at 400 px
