# Handoff — `signal-landing` (slice non-roadmap, `fix:signal-landing`)

Written by the `/10x-new` step of run `2026-11-22-signal`. The change folder and its identity (`change.md`, status
`new`) exist; nothing is researched, planned or implemented. The next agent must not take the package's Tailwind adapter
verbatim: it redefines `--accent`/`--muted` and the radius scale, which would repaint the logged-in portal (see
`change.md` § Package claims).

## 1. State

| | |
|---|---|
| Branch | `feat/signal-landing`, cut from `main` at `89b3b8e` |
| Commits | 1 on top of `89b3b8e`: `docs(signal-landing): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| Progress rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below were staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/signal-landing/change.md` | identity, scope (a) tokens + (b) landing, owner decisions, claim / repo now / correction table, the tests asserting landing copy, migration (none), security, docs to update, follow-ups with takes, phase cut, autonomous decisions |
| `context/changes/signal-landing/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/signal-landing` |
| `shasum` diff `public/fonts/*` vs `designs/signal/dist/fonts/*` | empty: byte-identical (8 woff2, 3 licences, manifest) |
| `diff src/app/fonts.css designs/signal/dist/fonts.css` | identical |
| `grep -rln -i landing tests/e2e src scripts deploy` + reading each hit | tests listed in `change.md` § Tests that assert current landing copy/selectors |
| `grep 'Trigger:' context/archive/*/follow-ups/review-fixes.md` (landing/theme/UI) | listed in `change.md` § Open follow-ups |
| Gate (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research signal-landing`

## 5. Open

- Research questions: where the landing CSS lives (`globals.css` `@layer components` under `.signal-landing` vs a
  landing CSS file + `scripts/ui-literals.test.ts` extended to `.css`); how `landing-imports.test.ts` `violations`
  allows relative imports inside `src/app/landing/` (and a CSS import) without weakening the transitive ban; token
  mapping table Signal → existing names (keep `--accent` = lavender, `--muted`, Tailwind radius scale); `>Zaloguj<`
  node kept for `scripts/portal-local.sh` / `scripts/image-smoke.sh` vs changing them with `scripts/portal-local.test.ts`;
  beta button label (HTML „Napisz do hello@ariom.cloud” vs screenshot „Napisz w sprawie testów”); dark landing under a
  stored `light` (`@custom-variant dark` ignores `.dark` under `html.light`; body background).
- E2E to update in the phase that changes the h1/link: `tests/e2e/portal-landing.anon.spec.ts`, `tests/e2e/auth.setup.ts`,
  `tests/e2e/run-and-source-status.anon.spec.ts`, `tests/e2e/portal-boundary.anon.spec.ts` (heading „AI Digest” level 1,
  `main` link „Zaloguj”).
- `[human]`: `context/foundation/autonomous-run.md` § 6 still names the 2026-11-14 board as the design source
  (skill-owned; `/10x-autonomous-run --setup` or owner edit). Owner acceptance of the landing at the visual gate.
- Follow-ups: none new; existing ones and their takes in `change.md` § Open follow-ups (none fires for this change;
  the Materiały token follow-ups go to `signal-portal`).

## 6. Autonomous decisions

1. Next step `/10x-research` instead of the skill's default `/10x-plan` — fixed by the step prompt; would change: nothing.
2. Logged-in portal „same or better”: provisionally map Signal values onto the existing role names, keep `--accent`,
   `--muted` and the radius scale; rejected the adapter verbatim (regression) and a landing-only palette copy
   (duplication). Would change: a logged-in visual regression at the gate → scope the conflicting roles to
   `.signal-landing` and leave them to `signal-portal`.
3. No font files added (byte-identical already); would change: a needed glyph range or weight outside what is shipped.
4. Login link relative `/login`, not the package's absolute production URL (no host names in the repo).
5. Newsletter: no client code at all (disabled fieldset + „wkrótce”); would change: the newsletter backend slice.
6. `AskUserQuestion` never called; the skill's clipboard copy skipped (unattended run).
