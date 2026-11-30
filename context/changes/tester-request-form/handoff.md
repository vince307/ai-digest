# Handoff — `tester-request-form` (slice S-09)

Written by the `/10x-implement tester-request-form phase 3` step of run 2026-11-30-s09: phase 3 committed (`0cc625c`), rows 3.1–3.4 ticked. The next agent must not get wrong: the tester form is a second form on the landing (scope locators to `.newsletter-form` / `.beta-contact`), `BETA_HREF`/mailto are gone, and the ops reader, docs and seam sweep are done; only the browser proof (phase 4) is left.

## 1. State

| | |
|---|---|
| Branch | `feat/tester-request-form` |
| Commits | identity, research, plan, plan review, phase 1 `0699b06`, phase 2 `4c5b064`, phase 3 `0cc625c`, docs sha commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (not flipped by this step) |
| `## Progress` rows remaining | 12 (1.1–1.7, 2.1–2.4, 3.1–3.4 `[x]`; 1.8, 2.5, 3.5 and Phase 4 open) |
| Working tree | clean after the docs commit |

## 2. Artifacts


| Path | What it is |
|---|---|
| `src/app/api/tester-request/route.ts` | `POST` shell: `connection()` then `handleTesterRequest` (no `after()`) |
| `src/core/portal/gate.ts`, `src/proxy.ts` | `testerRequestOpen` (exact `POST /api/tester-request`), proxy passes it beside `newsletterOpen`; `gate.ts` Prettier-formatted (follow-up `2026-11-17-portal-landing-page` #4 done) |
| `src/lib/tester-request.ts` (+ test) | client-safe copy `TESTER_COPY` (DESIGN-GAP 1, 2), `testerBody`, `statusFor`, `NOTE_MAX` |
| `src/app/landing/tester-form.tsx`, `newsletter.tsx`, `landing.css` | the client leaf in the `.beta-contact` block, mailto removed, `.tester-form` styles from `--landing-*` tokens |
| tests | `gate.test.ts`, `proxy.test.ts`, `role-guard-scan.test.ts` (`OPEN_ROUTES`), `landing-imports.test.ts` (`ALLOWED`), `newsletter.test.ts` (tester rows), `tests/e2e/signal-landing.anon.spec.ts` (checkbox/honeypot locators scoped, beta case rewritten) |
| `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops.test.ts` | `cmd_runs` ERE gains `tester_request=`; row „keeps the tester_request word…” |
| `deploy/README.md` § 16, `AGENTS.md` | tester-request section and bullet, mailto sentence replaced, open pair and `ssh ad-ops runs` word list |
| `context/changes/tester-request-form/follow-ups/review-fixes.md` | #1 `readBoundedBody` copies re-armed (Trigger: S-08 or an edit of the four owner routes) |

## 3. Verification

- Driver: `impl`. Lesson „retry-only pass” applied (no retries seen).
- Deliberate break: `tester_request=` removed from the `cmd_runs` ERE: exactly one row red (`keeps the tester_request word, cuts its free text and never prints an address`, 324 of 325 passed), restored. Meta-check: the other 324 ops rows stayed green, so the break hits only the new word's keep-list; the row also asserts a free-text tail is cut and no address leaks. (An earlier sed attempt failed on macOS flags, broke nothing, but its `git checkout` reverted my unstaged edit once; redone and staged first.)
- Seam sweep greps (no stale hit): `stageOf|SmtpStage` in `src` (one classifier `smtpStage` in `src/core/mail/smtp.ts`, newsletter re-exports the type); `NOTE_MAX` (door and the client-safe mirror, `tester-request.test.ts` asserts they are equal); `BETA_HREF|S-09 later|mailto` in `src tests deploy scripts AGENTS.md` (only comments and „no mailto” assertions). Findings: none to fix.
- Gate: lint OK, format OK, typecheck OK, Vitest 246 files / 4905 tests = baseline 243 / 4838 + 3 files / + 67 tests (p1 +2/+27, p2 +1/+39, p3 +0/+1), build OK, smoke 3100 OK, shellcheck (command from AGENTS.md) exit 0, installer container test `ALL PASSED`. Full e2e skipped (`Full e2e in phase gate: no`).

## 4. Next command

`/10x-e2e tester-request-form phase 4`

## 5. Open

- Note: `tests/e2e/team-summary-share.spec.ts:39` (Stop race) is the known flaky with open GitHub issue #143; a retry-only pass is accepted for it only with that issue named (lessons.md).
- `[human]` rows (Phase 4 Manual): 4.4 copy DESIGN-GAP 1+2 (`src/lib/tester-request.ts` `TESTER_COPY`), 4.5 DESIGN-GAP 3 (`composeTesterMail`), 4.6 cap 5/60 min, 4.7 synchronous send, 4.8 mailto removed, 4.9 first real request in production. None blocks a later slice.
- `[visual]` row 2.5: not mine.
- `[reviewer] (CI at ship)` rows 1.8, 3.5, 4.3. `deploy/ops/ad-ops-root` reaches the server only by the authorised reinstall at ship.
- Follow-ups: `follow-ups/review-fixes.md` #1 (`readBoundedBody`, re-armed).

## 6. Autonomous decisions

- Skill gates decided in place: implement in context, commit the planned set only, stop after phase 3, message `feat(tester-request-form): czytnik ops, dokumentacja i przegląd szwów (p3)`. Would change: owner wanting docs split from the ops row.
- Runbook paragraph placed as its own `### Prośba o dostęp do testów` subsection of § 16 after the newsletter one (plan said „§ 16 word list”). Would change: owner preferring it inside the newsletter subsection.
- Earlier decisions of the plan, plan-review and phases 1–2 stand (client form does not call `reportClientError`; copy DESIGN-GAP 1/2 ours; `secondary` button).
