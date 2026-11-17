# Handoff — `portal-landing-page` (slice fix:portal-landing-page)

Written by the `/10x-e2e portal-landing-page phase 3` step: Phase 3 is committed (`d7a19e8`), change.md is `implemented`.
The next agent must not get wrong: rows 1.4, 2.5, 2.7-2.13 and 3.4 are not mine; row 2.5 stays open.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-landing-page`, cut from `main` at `2f44d88` |
| Commits | Phase 3 `d7a19e8`, plus the epilogue and this handoff commit, on top of Phases 1-2 |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` (reviewer/human/visual rows open) |
| `## Progress` rows remaining | 1.4, 2.5, 2.7-2.13, 3.4 |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/portal-landing.anon.spec.ts` | 4 anon tests, titles `portal-landing: ...`: landing without engine data + link to login; HEAD / 200 and POST / 307 /login; direct GET /landing 307; stored light theme, no shell controls |

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, typecheck | OK |
| Vitest | 116 files / 2456 tests (unchanged from Phase 2) |
| build, smoke 3100 | OK |
| Full E2E | 55 passed (baseline 51 + Phase 2 +0 + 4 new) |
| Break 1: method check dropped in `landingRewrite` | `HEAD / is open, POST / is redirected to login` red (only it); restored |
| Break 2: `/landing` added to `OPEN_PATHS` in `src/proxy.ts` | `a direct GET of the internal /landing path is not open` red (only it); restored |
| Break 3: `@e2e-failing` added to the landing page | `portal-landing: logged-out / shows the static landing...` red, and the existing `dashboard-matches-engine` anon spec red too; restored |
| Meta-check | tests 2 and 3 go through the built server's proxy, so they prove the shipped boundary, not the unit table |
| Row 2.5 | not ticked: no break of the landing branch itself was run against the anon specs (they depend on `setup`, which goes red first); break 3 is a content break |
| Ports 3100, 3102, 3103 | free after |

## 4. Next command

`/10x-impl-review portal-landing-page`

## 5. Open

- Row 2.5 open (see §3); `[reviewer]` 1.4, 2.7, 2.10, 2.11, 2.12, 3.4; `[human]` 2.8, 2.9; `[visual]` 2.13.
- DESIGN-GAP in `src/app/landing/page.tsx`; `src/core/portal/gate.ts` not Prettier-formatted (outside format:check).

## 6. Autonomous decisions

1. Gate/commit/next-phase prompts decided in place; stopped after the last phase and ran the epilogue (status implemented).
2. Fourth test (theme) kept from the plan's contract; no login link requested, no write.
3. Row 2.5 left open rather than claiming more than observed.
4. No lesson applied (`lessons.md` absent).
