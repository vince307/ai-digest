# Handoff — `tester-request-form` (slice S-09)

Written by the `/10x-tdd tester-request-form phase 1` step of run 2026-11-30-s09: phase 1 committed (`0699b06`), rows 1.1–1.7 ticked. The next agent must not get wrong: the send is **synchronous**, the `public-form.ts` slot initialiser fills missing kinds (done), note control characters are **refused** (done), and `smtpStage`/`smtpCommand` now live in `src/core/mail/smtp.ts` (newsletter `operations.ts` imports them).

## 1. State

| | |
|---|---|
| Branch | `feat/tester-request-form` |
| Commits | identity, research, plan, plan review, phase 1 `0699b06`, a docs sha commit if present |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is NOT set by this step (left as `plan_reviewed`; orchestrator or next step may flip it) |
| `## Progress` rows remaining | 20 (phase 1 rows 1.1–1.7 `[x]`, 1.8 `[reviewer]` open) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/portal/public-form.ts` | per-kind `{ ms, cap }` table, `tester` 60 min / 5, slot initialiser fills missing kinds |
| `src/core/mail/smtp.ts` | `smtpStage`, `smtpCommand`, `SmtpStage`, `replyTo?` on `MailTransport.sendMail` |
| `src/core/mail/tester-mail.ts` | `TESTER_INBOX`, `composeTesterMail` (DESIGN-GAP 3 copy) |
| `src/core/tester/door.ts` | `handleTesterRequest`, `BODY_CAP`, `NOTE_MAX` |
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh` | fault ERE gains `tester_request=(failed|uncertain)` |
| tests | `public-form.test.ts`, `smtp.test.ts`, `tester-mail.test.ts`, `tester/door.test.ts`, seam rows in `journal-seam.test.ts`, `journal-emitters-scan.test.ts` |

## 3. Verification

- Driver: `tdd` kept; no redirect (implementation absent). Stubs (wrong values) added first to get assertion REDs.
- RED (assertions): `smtpStage` `expected 'other' to be 'mail'`; `composeTesterMail` `expected '' to be 'AI Digest — zgłoszenie do testów'`; window `windowAllows tester ... expected true to be false`; door `expected 500 to be 202`; seam `portal: tester_request=failed smtp=550 stage=rcpt | Error EENVELOPE: expected false to be true`.
- GREEN: new files + newsletter suites (187 tests) green; full suite green.
- Deliberate breaks, each red then restored: cap 6 (window row `expected true to be false`, door 429 row `expected 202 to be 429`); address in `accepted` detail (`expected 'portal: tester_request=accepted to=le…' not to contain 'leak.probe'`); `uncertain` answered 502 (`expected 502 to be 202`); ERE without `uncertain` (emitters scan and seam rows red). Meta-check: the ERE break is caught by the fixture-driven rows, and the wrapper copy is tied to the fixture by `ai-digest-run.test.ts` byte equality (passes in the full run), so a drift of only one copy goes red too.
- Gate: lint OK, format OK, typecheck OK, Vitest 245 files / 4865 tests = baseline 243 / 4838 + 2 files / + 27 tests, build OK, smoke 3100 OK, shellcheck rc 0. E2E skipped (`Full e2e in phase gate: no`). No retry-only pass.
- Lint warning (unused eslint-disable) fixed before the commit; lint re-run clean (full Vitest was run before that one-line comment removal).

## 4. Next command

`/10x-implement tester-request-form phase 2`

## 5. Open

- `[human]` Progress rows (Phase 4 Manual): 4.4 copy DESIGN-GAP 1+2 (`src/lib/tester-request.ts` `TESTER_COPY`),
  4.5 DESIGN-GAP 3 (`src/core/mail/tester-mail.ts` `composeTesterMail`), 4.6 cap 5/60 min (`src/core/portal/public-form.ts`
  window table), 4.7 synchronous send (`src/core/tester/door.ts` `handleTesterRequest`), 4.8 mailto removed
  (`src/app/landing/newsletter.tsx` `Newsletter`), 4.9 first real request in production. None blocks a later slice.
- `[visual]` row 2.5: states via fulfilled `POST /api/tester-request` (plan `## Known risks`, review F6).
- `[reviewer] (CI at ship)` rows 1.8, 3.5, 4.3.
- Server side: `deploy/ops/ad-ops-root` `cmd_runs` and `deploy/systemd/ai-digest-run.sh` fault ERE → authorised reinstall at ship.
- Follow-ups: `2026-11-29-newsletter-signup` #1 re-armed in phase 3 into `follow-ups/review-fixes.md`;
  `2026-11-17-portal-landing-page` #4 done in phase 2 (`gate.ts` Prettier).

## 6. Autonomous decisions

- Skill gates decided in place: commit the planned set only, stop after phase 1, commit message `feat(...)` (production code dominates). Would change: owner wanting `test(...)`.
- Added `smtpCommand` export beside `smtpStage` (the classifier needs the command; `operations.ts` also uses it for the RCPT rule), a small addition to the plan's contract.
- Door logs `uncertain` with `smtp=` when a code exists; plan did not forbid it.
- Earlier decisions of the plan-review step stand (synchronous send, note refusal, cap 5/h, phase shape).
