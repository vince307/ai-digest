# Handoff — `tester-request-form` (slice S-09)

Written by the `/10x-implement tester-request-form phase 2` step of run 2026-11-30-s09: phase 2 committed (`4c5b064`), rows 2.1–2.4 ticked. The next agent must not get wrong: the tester form is a second form on the landing (scope locators to `.newsletter-form` / `.beta-contact`), `BETA_HREF`/mailto are gone, and the full e2e had one unexplained team-summary-share failure (see §3).

## 1. State

| | |
|---|---|
| Branch | `feat/tester-request-form` |
| Commits | identity, research, plan, plan review, phase 1 `0699b06`, phase 2 `4c5b064`, docs sha commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (not flipped by this step) |
| `## Progress` rows remaining | 16 (rows 1.1–1.7 and 2.1–2.4 `[x]`; 1.8 `[reviewer]`, 2.5 `[visual]` open) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/api/tester-request/route.ts` | `POST` shell: `connection()` then `handleTesterRequest` (no `after()`) |
| `src/core/portal/gate.ts`, `src/proxy.ts` | `testerRequestOpen` (exact `POST /api/tester-request`), proxy passes it beside `newsletterOpen`; `gate.ts` Prettier-formatted (follow-up `2026-11-17-portal-landing-page` #4 done) |
| `src/lib/tester-request.ts` (+ test) | client-safe copy `TESTER_COPY` (DESIGN-GAP 1, 2), `testerBody`, `statusFor`, `NOTE_MAX` |
| `src/app/landing/tester-form.tsx`, `newsletter.tsx`, `landing.css` | the client leaf in the `.beta-contact` block, mailto removed, `.tester-form` styles from `--landing-*` tokens |
| tests | `gate.test.ts`, `proxy.test.ts`, `role-guard-scan.test.ts` (`OPEN_ROUTES`), `landing-imports.test.ts` (`ALLOWED`), `newsletter.test.ts` (tester rows), `tests/e2e/signal-landing.anon.spec.ts` (checkbox/honeypot locators scoped, beta case rewritten) |

## 3. Verification

- Driver: `impl`. Lesson „retry-only pass” applied.
- Deliberate breaks, each red then restored: `startsWith` in `testerRequestOpen` (gate rows `keeps the gate for the neighbour /api/tester-request/x…` and proxy rows `POST /api/tester-request/ is 401: expected 200 to be 401`); `core/tester/door` import in the leaf (`landing imports … expected [ …(2) ] to deeply equal []`); honeypot `aria-hidden` dropped (`expected '<div class="hp">' to contain 'aria-hidden="true"'`); gate predicate `return false` (`expected 401 to be 200`, `expected false to be true`). Meta-check: the prefix break is caught by both the unit and the proxy rows (two layers); the core-import break lists two violations (the import and the module it pulls in), so it proves the guard walks the leaf's graph; the markup row reads the real rendered node.
- Gate: lint OK, format OK, typecheck OK, Vitest 246 files / 4904 tests = baseline 243 / 4838 + 3 files / + 66 tests (phase 1 gave +2 / +27, phase 2 +1 / +39), build OK, smoke 3100 OK. Full e2e: final run on the committed tree `137 passed` = baseline + 0, no retry, no flaky line.
- E2E history, disclosed: run 1 failed on `signal-landing` honeypot locator (two `input[name=website]` now; scoped to `.newsletter-form`); run 2 failed `team-summary-share.spec.ts:39` on all 3 attempts (the Stop case: the answer was already complete, so the „Podsumuj i wyślij” link existed; timing race of the fake stream, unrelated to the landing); that spec passed alone twice (60 passed), a clean stash of the tree passed 137, and the last full run on this tree passed 137 with no retries. Not a retry-only pass, but a failure seen on this tree that I could not tie to the diff: treat as a pre-existing timing flake of the S-05 spec (the lesson names it) — no issue number exists.
- `ui-literals` and `landing-css` rows green (in the full Vitest run). shellcheck not run (no `deploy/` change; phase says `deploy/` affected: no).

## 4. Next command

`/10x-implement tester-request-form phase 3`

## 5. Open

- QUESTION: `team-summary-share.spec.ts:39` (Stop race) failed on all retries in one full run of this phase and is not tied to an issue — `tests/e2e/team-summary-share.spec.ts` stop case — blocks: none
- `[human]` rows (Phase 4 Manual): 4.4 copy DESIGN-GAP 1+2 (`src/lib/tester-request.ts` `TESTER_COPY`; labels „Adres do odpowiedzi”, „Kilka słów o sobie (opcjonalnie)”, button „Wyślij prośbę”), 4.5 DESIGN-GAP 3 (`composeTesterMail`), 4.6 cap 5/60 min, 4.7 synchronous send, 4.8 mailto removed (done here, `src/app/landing/newsletter.tsx`), 4.9 first real request in production. None blocks a later slice.
- `[visual]` row 2.5: states via fulfilled `POST /api/tester-request` (plan `## Known risks`); not mine.
- `[reviewer] (CI at ship)` rows 1.8, 3.5, 4.3.
- Follow-ups: `2026-11-29-newsletter-signup` #1 re-armed in phase 3; `2026-11-17-portal-landing-page` #4 done here.

## 6. Autonomous decisions

- Skill gates decided in place: commit the planned set only, stop after phase 2, commit message `feat(tester-request-form): otwarta trasa, bramka i formularz na landingu (p2)`. Would change: owner wanting a split commit.
- The tester form does not call `reportClientError`: no suitable `CLIENT_ERROR_KINDS` word exists and the newsletter form it mirrors does not report either (the plan's „like the newsletter form” read that way). Would change: a `kind` added to `src/lib/client-error.ts`.
- Copy (DESIGN-GAP 1/2) is ours: address label „Adres do odpowiedzi” (must not contain „Twój adres e-mail”), submit „Wyślij prośbę” (must not match /Zapisz mnie/), consent says the address is used only to reply and is not a newsletter sign-up.
- The submit uses the `secondary` button style (the block's old link did); the status line has `role="status"`.
- Earlier decisions of the plan and plan-review steps stand.
