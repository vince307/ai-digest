# Handoff — `tester-request-form` (slice S-09)

Written by the `/10x-e2e tester-request-form phase 4` step of run 2026-11-30-s09: phase 4 committed (`b4f11d4`), rows 4.1–4.2 ticked, change.md `implemented`. The plan's last phase is done; only [reviewer]/[visual]/[human] rows are open. The spec is serial (one shared sink mailbox) and uses an ASCII note because `mailbox.ts` decodes quoted-printable as latin1.

## 1. State

| | |
|---|---|
| Branch | `feat/tester-request-form` |
| Commits | identity, research, plan, plan review, p1 `0699b06`, p2 `4c5b064`, p3 `0cc625c`, p4 `b4f11d4`, docs sha commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | only non-automated: 1.8, 2.5, 3.5, 4.3 (reviewer/visual), 4.4–4.9 (human) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/tester-request.anon.spec.ts` | TR-E1 (sent line, one mail To hello@ariom.cloud, Reply-To, subject, note), TR-E2 (502 and abort show the error line naming the inbox, no boundary, no mail), TR-E3 (honeypot 202 with no mail, wrong Origin 403, logged-out GET 401) |
| Earlier phases | see git log; route, door, form, ops reader, docs unchanged in this step |

## 3. Verification

- Driver: `e2e`. Lesson „retry-only pass” applied: full suite had no retry and no flaky line.
- Deliberate breaks (all three at once, then each case run alone): `to: address` instead of `TESTER_INBOX` in `src/core/tester/door.ts` turned TR-E1 red (`Expected pattern: /^To: .*hello@ariom.cloud/im`); honeypot check disabled turned TR-E3 red (`expect(mailCount()).toBe(before)` Expected 1, Received 2); `statusFor` mapping 502 to `sent` turned TR-E2 red (`toContainText("hello@ariom.cloud")`). Restored by `git checkout`; tree clean. Meta-check: each break changes the rule (recipient, bot guard, status mapping), not copy.
- Gate: lint OK, format OK, typecheck OK, Vitest 246 files / 4905 tests (no change from p3), build OK, smoke 3100 OK, full E2E 140 passed = baseline 137 + 3, no retry, no flaky. Ports 3100–3103 free after.
- ADAPT: none beyond the two spec fixes above (subject compared without whitespace because the helper's header unfolding inserts a space inside a split multi-byte word).

## 4. Next command

`/10x-impl-review tester-request-form`

## 5. Open

- `[human]` rows 4.4–4.9 (copy, mail text, cap 5/60 min, synchronous send, mailto removed, first real production request). None blocks a later slice.
- `[visual]` 2.5; `[reviewer] (CI at ship)` 1.8, 3.5, 4.3.
- Note: `team-summary-share.spec.ts:39` known flaky, issue #143.
- Follow-ups: `follow-ups/review-fixes.md` #1.

## 6. Autonomous decisions

- Skill gates decided in place: mixed phase none (all browser-level; non-browser aspects have unit tests in `src/core/tester/`), commit message `test(tester-request-form): dowód w przeglądarce (p4)`, stop after the last phase, epilogue status `implemented`. Would change: owner wanting a different spec split.
- TR-E2 routes the POST in the browser (the 502 and abort paths are client-handling proofs); the server's 502 itself is covered by door unit tests.
- Earlier decisions of the plan, plan-review and phases 1–3 stand.
