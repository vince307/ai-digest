# Handoff — `tester-request-form` (slice S-09)

Written by the `/10x-impl-review tester-request-form` step of run 2026-11-30-s09: full-plan review APPROVED, `MERGE: CLEAR`; one warning (docs said `uncertain` is not counted in `faults=`) fixed in `4aa43ea`. Next is the visual gate of the landing `.beta-contact` block (row 2.5); the sent/limit/error states must be captured by fulfilling `POST /api/tester-request` on the page, never by a real SMTP host (plan „Known risks”).

## 1. State

| | |
|---|---|
| Branch | `feat/tester-request-form` (cut from `main` at `a2257af`) |
| Commits | identity … p4 `b4f11d4`, docs sha commits, fix `4aa43ea`, this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 10: 1.8, 3.5, 4.3 (`[reviewer] (CI at ship)`), 2.5 (`[visual]`), 4.4–4.9 (`[human]`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/tester-request-form/reviews/impl-review.md` | full-plan review (phases 1–4), abuse-resistance review, findings F1–F4, `MERGE: CLEAR` |
| `deploy/README.md`, `AGENTS.md` | F1: `tester_request=failed` and `=uncertain` both count in `faults=` (commit `4aa43ea`) |
| `context/changes/tester-request-form/follow-ups/review-fixes.md` | #2 added (F3: duplicated door helpers) with `Trigger:` |
| `context/changes/tester-request-form/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 246 files / 4905 tests = baseline 243 / 4838 + 3 files / +67 tests |
| doc-reading Vitest files after F1 (`ad-ops`, `prod-reinstall-local`, `caddy`, `ci-local`) | 4 / 477 passed |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | OK / OK (rebuilt clean after the E2E break) |
| `pnpm exec playwright test` | 140 passed = baseline 137 + 3, no flaky, no retry (lesson „retry-only pass” applied; #143 not needed) |
| `git diff --name-only a2257af...HEAD -- src/core/db` | empty: no migration |

Deliberate breaks: tester cap 5→6 in `public-form.ts` `TABLE` → `public-form.test.ts` and `door.test.ts` 429 row red, restored; honeypot read from `fields.web_site` in `handleTesterRequest` → TR-E3 red (`Expected: 2 Received: 3`), restored and rebuilt. Meta-check: both change the rule, not copy; the E2E break is observed through the sink. CI log lines of the `[reviewer]` rows seen: `ALL PASSED`, `PASS: systemd units installed and verified` (ops-check a2257af…), `  137 passed (3.0m)` (e2e 38f29e7…). Ports 3100–3103 free.

## 4. Next command

`visual gate`

## 5. Open

- `[visual]` 2.5: landing `.beta-contact` block (`src/app/landing/tester-form.tsx` `TesterForm`), states idle/sending/sent/invalid/limit/error/no-JS, 1280 px and ~400 px.
- `[reviewer] (CI at ship)` 1.8, 3.5, 4.3: the merge sha's ci-local ops-check and e2e logs (e2e must read 140 passed).
- `[human]` 4.4–4.9: copy (`src/lib/tester-request.ts` `TESTER_COPY`), mail (`src/core/mail/tester-mail.ts` `composeTesterMail`), cap 5/60 min (`public-form.ts` `TABLE`; F4: a failed send also spends a slot), synchronous send, mailto removed, first real production request. None blocks a later slice.
- Follow-ups: `follow-ups/review-fixes.md` #1 (readBoundedBody copies, Trigger S-08), #2 (door helpers, Trigger next edit of either door).
- Known flaky `team-summary-share.spec.ts:39`, issue #143 (not seen in this run).

## 6. Autonomous decisions

- Triage in place (contract rule 1): F1 fixed (cheap docs); F2 accepted (the plan's premise was wrong: `newsletter-form.tsx` does not report through `@/lib/client-error` either; the door journals server failures); F3 deferred to follow-up #2 (touches the newsletter door, outside this slice's edits); F4 accepted (planned). Would change: the owner wanting client-side reporting of a network failure on the landing forms.
- Skill continuation question („Triage now / later / Done”) decided as „Triage now”, done in place.
