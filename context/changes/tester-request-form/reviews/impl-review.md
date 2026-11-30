<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: tester-request-form Implementation Plan

- **Plan**: context/changes/tester-request-form/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-30
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning (fixed), 3 observations

Review range `a2257af...HEAD` (40 files). Autonomous run 2026-11-30-s09: triage decided in place (contract rule 1).
Lesson applied: „Accept a retry-only pass only for a known flaky with an open issue” — the full E2E run had no retry
and no flaky line, so the lesson's exception for `team-summary-share.spec.ts:39` (#143) was not needed.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

## Suites re-run in this step (sandbox disabled)

| Gate | Result | vs baseline (243 files / 4838 tests; e2e 137) |
|---|---|---|
| `pnpm lint && pnpm format:check` | OK | — |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK | — |
| `node_modules/.bin/vitest run --passWithNoTests` | 246 files / 4905 tests passed | +3 files (door, tester-mail, tester-request) / +67 tests |
| doc-reading tests after F1 (`ad-ops`, `prod-reinstall-local`, `caddy`, `ci-local`) | 4 files / 477 tests passed | — |
| `pnpm build` | OK | — |
| `scripts/portal-local.sh smoke 3100` | OK (9 PASS lines) | — |
| `pnpm exec playwright test` | 140 passed (2.2m), no flaky, no retry | 137 + 3 (TR-E1…TR-E3) |

Deliberate breaks re-executed:
- tdd phase 1: `TABLE.tester.cap` 5 → 6 in `src/core/portal/public-form.ts` → `public-form.test.ts` „allows 5 per 60 minutes, refuses the 6th…” (`expected true to be false`) and `door.test.ts` „answers 429 for the 6th accepted request…” (`expected 202 to be 429`) red; restored by `git checkout`. Meta-check: the break changes the rule (cap), not copy; the door test proves the door consults the window, not only the module.
- e2e phase 4: honeypot read from a non-existent field in `handleTesterRequest` (`honeypotFilled(fields.web_site)`) → TR-E3 red (`Expected: 2 Received: 3`, a mail reached the sink), TR-E1/E2 green; restored, rebuilt clean. Meta-check: proves the spec observes the server's bot guard through the sink, not a client-side filter. (A first attempt with `false &&` failed the build's lint, not the spec, and was discarded.)

Migration check: `git diff --name-only a2257af...HEAD -- src/core/db` is empty — no migration, as planned.
Hook check: no `.claude/` path in the diff; no commit message mentions `--no-verify`; hooks unchanged.

## Abuse-resistance review (public, unauthenticated, sends mail)

- Proxy: `testerRequestOpen` is exact `pathname === "/api/tester-request" && method === "POST"`; `proxy.test.ts` rows for GET/HEAD/PUT/DELETE, trailing slash, child and plural neighbour → 401; E2E TR-E3 GET → 401. PASS.
- Order in `handleTesterRequest`: content type (415) → `readBoundedBody(4096)` streaming cap (413) → JSON object with string `email` (400) → config (503, before origin, as the newsletter) → `originAllowed(required: true)` (403; CSRF posture identical to the sign-up: no cookie used, JSON content type forces a preflight cross-origin) → honeypot (202, no send, no window slot) → consent → `normaliseGuestAddress` → note → `windowAllows("tester")` → send. Refusals never spend the window; only a request that passed every check spends a slot. PASS.
- Rate window: 5 accepted / 60 min / process. A client forging `Origin` (non-browser) can spend the 5 slots and block real visitors for an hour — documented accepted risk (plan Open Risks; `[human]` row 4.6), visible as `tester_request=capped`. Not more exhaustible than intended.
- Header injection: subject constant; recipient `TESTER_INBOX` server constant (never from the client, TR-E1 proves `To:`); the only visitor value in a header is `replyTo` = `normaliseGuestAddress` output (`parseRecipients` refuses CR/LF/NUL before splitting, exactly one address, `isSingleAddress`, ≤ 254). PASS.
- Note: CRLF/CR normalised to LF, any other C0 or DEL refused (400 `reason=note`), ≤ 500 after trim; appears only in the body. HTML part escapes `& < > " '` for address and note (`composeTesterMail` `escapeHtml`). PASS.
- Journal: every `testerLog` detail is a fixed word; `error` tails go through `describeDbError` (name + code, never the message); `door.test.ts` leak row asserts no address, local part or note text in any line; `ad-ops-root` cuts free text. PASS.
- No redirect (JSON/empty answers only), every answer `Cache-Control: private, no-store`. PASS.

## Findings

### F1 — Runbook and AGENTS.md said `uncertain` does not count in `faults=`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/README.md § 16 „Prośba o dostęp do testów”; AGENTS.md tester-request bullet
- **Detail**: The plan (Desired End State, phase 1 item 5) and the code (`PORTAL_ERROR_EREs.fault`, the wrapper's `faults=` copy, `journal-emitters-scan.test.ts` `TEMPLATES` with `counted: true`) count both `tester_request=failed` and `=uncertain`; both docs written in phase 3 said only `failed` counts. An operator reading the runbook would misread a `faults=` rise caused by lost SMTP replies.
- **Fix**: Both sentences now say `failed` and `uncertain` count (the rest do not).
- **Decision**: FIXED (commit `4aa43ea`)

### F2 — Plan said the form reports failures through `@/lib/client-error` „like the newsletter form”; neither form does

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/app/landing/tester-form.tsx `TesterForm`
- **Detail**: `src/app/landing/newsletter-form.tsx` has no `reportClientError` call (only `landing/error.tsx` reports); `TesterForm` mirrors the real newsletter form. The plan's premise was wrong, the implementation follows the existing pattern; a server-side failure is already journalled by the door (`tester_request=failed|uncertain`), so only a browser-side network failure is unseen.
- **Fix**: None now; recorded.
- **Decision**: ACCEPTED (matches the existing pattern; the door's own line covers the server side)

### F3 — Small door helpers duplicated between the two public doors

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/tester/door.ts `NO_STORE`, `JSON_TYPE`, `answer`, `accepted`; src/core/newsletter/door.ts same names
- **Detail**: Four tiny helpers are copied verbatim. The plan moved the stage classifier (`smtpStage`) to one place but not these. Harmless today; a third form would copy them again.
- **Fix**: Move into `src/core/portal/public-form.ts`.
- **Decision**: DEFERRED — `follow-ups/review-fixes.md` #2 with a `Trigger:` line (touches the newsletter door, outside this slice's planned edits)

### F4 — Window slot spent before the send; a failed send still consumes it

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/tester/door.ts `handleTesterRequest` (`windowAllows("tester", …)` before `sendMail`)
- **Detail**: Intended (plan Key Discoveries: bounds retries against a broken relay); five 502s close the form for an hour. Recorded so the owner's cap decision (row 4.6) sees it.
- **Fix**: None.
- **Decision**: ACCEPTED (planned behaviour)

## Success criteria

- Automated rows 1.1–1.7, 2.1–2.4, 3.1–3.4, 4.1–4.2: re-verified by the full suites above; every ticked row has a commit sha and the matching test exists.
- `[reviewer] (CI at ship)` rows 1.8, 3.5, 4.3 left open for the ship step; each names its ci-local job and a line I saw: `ALL PASSED` and `PASS: systemd units installed and verified` in `scripts/ci-local.sh --log a2257af53c4c98ff50053f86a398a7acc72dc3cd ops-check`, `  137 passed (3.0m)` in `scripts/ci-local.sh --log 38f29e7f1c4ba76cbefd760bc68ac3cfbf7a65b4 e2e` (the merge sha's e2e must read 140).
- `[visual]` 2.5 open for the visual gate; `[human]` 4.4–4.9 open for the owner.

MERGE: CLEAR — no open critical, every automated criterion re-verified green (Vitest 246/4905, E2E 140 = 137 + 3, no flaky), the one warning fixed.
