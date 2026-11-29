<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: audit-m3-fixes

- **Plan**: context/changes/audit-m3-fixes/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-29
- **Verdict**: APPROVED (after the fixes in `8283674`)
- **Findings**: 0 critical, 2 warnings (both fixed), 6 observations

Step `/10x-impl-review audit-m3-fixes` of run `2026-11-29-audit-fixes`, base `a6743ad`, head before the review `a964971`,
review fixes `8283674`. Lesson applied (`lessons.md`, PR #142): a retry-only pass is accepted only for a known flaky
with an open issue. This run of the suite had no retry, so the lesson was not needed.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (two harmless ADAPTs, F3 and F8) |
| Scope Discipline | PASS |
| Safety & Quality | PASS (F1 fixed) |
| Architecture | PASS |
| Pattern Consistency | WARNING (F5: the summarise copy of `AUTH_ERRORS`, follow-up) |
| Success Criteria | PASS |

## Suites I re-ran (contract § Verification) and their numbers against the baseline

The baseline is `a6743ad`: 242 files and 4670 tests (ci-local: 4666 passed and 4 skipped), e2e 137.

| Suite | Before the fixes (`a964971`) | After the fixes (`8283674`) |
|---|---|---|
| `pnpm lint` and `pnpm format:check` | exit 0 | exit 0 |
| `next typegen` and `tsc --noEmit` | exit 0 | exit 0 |
| Vitest (sandbox off) | 243 files, 4837 passed | 243 files, 4838 passed |
| `pnpm build` | exit 0 | exit 0 |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` | `portal-local: ok` |
| `pnpm exec playwright test` (3102 and 3103 free first) | `137 passed (2.4m)`, no flaky and no retry, `team-summary-share.spec.ts:39` passed first time | not re-run (see below) |
| shellcheck v0.11.0 | no output | no output (`ai-digest-run.sh`) |
| installer container test | `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer`, `ALL PASSED` | `ALL PASSED` |

Test counts against the baseline:
- **Files:** 243 − 242 = +1, the new `src/core/portal/journal-emitters-scan.test.ts`.
- **Tests at `a964971`:** 4837 − 4670 = +167. This matches the handoff (4808 after phase 5, plus 29 in phase 6).
- **Tests at `8283674`:** +1 more, the F1 test.
- **E2E:** 137 + 0. Every assertion this change added sits in an existing case.

The E2E suite was not re-run after `8283674` because that commit touched no rendered page or route. It changed only a
shell grep guard, a test, two documents and a doc comment in `login.ts`. Ports 3100, 3102 and 3103 were free at the
end.

Nothing here ran against a real external source:
- The SMTP stages were proven against the in-process `smtp-server` sink.
- The agent adapters were proven with a fake `query`.
- The readiness lines and parsers were proven on fixtures and stub bodies.
- There was no live Claude call, `ANTHROPIC_API_KEY` was never set, and `data/` was never touched.

## Deliberate breaks I re-ran (each went red, then I restored the file)

1. **Phases 1–2: remove `deps.onFault?.(e)` in `src/core/newsletter/operations.ts`.**
   - Result: 4 failures in `src/core/newsletter/`, for example `expected [] to have a length of 1 but got +0`.
   - Meta: the sed also removed the `onFault` call in `signup`, so the break covers both paths of the same callback. The rows fail on a missing callback, not on a log text.
2. **Phases 3–4: add a scratch `src/core/portal/zz-scratch.ts` that emits `portalLog("foo_db=error")`.**
   - Result: `journal-emitters-scan.test.ts` failed with `expected [ Array(1) ] to deeply equal []`.
   - Meta: this proves the walk reads real files, not a fixed list.
3. **Phases 5–6: delete the `BAD_STOP_REASONS` line of `failedSuccess` in `src/core/chat/agent.ts`.**
   - Result: 8 failures across the chat, preview and share tests, for example `expected { kind: 'complete' … } to match object { kind: 'error' … }`.
   - Meta: the shared function is imported by preview and reached by share, so all three twins go red.
4. **TDD RED re-check for phase 6: make `orphanedEditions` return a stub 0.**
   - Result: 5 failures in `edition.test.ts`, `run-build-digest`, `run-send` and `run-check-sent`, including `expected [ Array(2) ] to include 'send: week=2026-W46 already sent at 2…'`.
   - Meta: this is the RED the handoff quotes, so the tests fail without the production code.
5. **New test for F1, before the fix.**
   - Result: `expected 'edition-orphaned,edition-orphaned' to be 'edition-orphaned'`.

## Rollback and deploy order, proven from the code

**Previous image `a6743ad` with the new wrapper, `ad-ops-root` and `prod-verify.sh`:**
- **Readiness keys.** The readiness body lacks the four lines, so `PORTAL_*_DB` start and stay `unknown`. The `<name>-db` arms accept `unknown`, and `portal_lost_store` acts only on `ok`/`absent`. So no reason fires and no stamp is written or read. Tests: `ai-digest-run.test.ts` "a previous image (no lines): unknown, quiet, no stamp" and "unknown never alarms and never touches a stamp".
- **prod-verify.** `prod-verify.sh` gives a notice and exit 0: "unknown (an older image): a notice, exit 0".
- **Friday reasons.** The four non-orphan Friday reasons match only lines the previous image prints on a real failure, which already exited non-zero (fixtures `FRIDAY_OUTCOME_LINES.previous`).
- **H-145 holds.** A week the previous image skips because the week row is sent prints `already sent; nothing added` / `already sent at …; nothing sent`. No reason fires: "a clean sent week and an already-sent line record nothing".
- **Orphan suffix.** `orphaned=` is never printed by that image.

**New image with the old (`a6743ad`) wrapper, `ad-ops-root` and `prod-verify.sh`:**
- **The old `portal_ready` catch-all is not reached.** I read it with `git show a6743ad:…`. Its `*)` arm sits inside the `chat_db|share_db|settings_db|usage_db` outer arm, and the outer `case` has no default. So `plan_db=`, `guests_db=`, `newsletter_db=` and `editions_db=` are ignored and cannot overwrite `usage_db`. `db=*` does not match `plan_db=` either, because the glob is anchored.
- **Summarise line.** The old `SUMMARISE_*` greps are not anchored after `plan=`, so the appended ` plan_events= plan_unparsed=` is harmless.
- **Sign-up failures.** `newsletter_signup=failed … stage=` still matches the old `newsletter_signup=failed( |$)`.
- **Old `cmd_runs`.** It drops the `guests_db=`/`editions_db=` lines until the reinstall. This is visibility only, accepted in the plan's combination table.
- **Old `prod-verify`.** It ignores the new keys.

**Reinstalled parsers with the previous image:** covered by the first block above.

## Owner constraints of 2026-11-29

- `src/core/chat/guards.ts` (`QUIET_WINDOWS`), `scripts/prod-reinstall-local.sh` and `scripts/prod-deploy-local.sh` have no diff.
- **H-090 (neutral login reply).** The `confirmLoginLink` and `requestLinkForAddress` return values are byte-identical; only the log word of a guest-store fault changed.
- **No alarm for a skipped Friday after a rollback.** Shown above.
- **No address in a log line.** Every new tail goes through `describeDbError` (name plus code, never `message`). `stageOf`/`commandOf` read only `code` and `command`. The address-leak row in `door.test.ts` is green.

## Write endpoints

The following have no diff: `src/proxy.ts`, `src/core/portal/gate.ts`, `src/core/portal/public-form.ts`, `src/app/api/newsletter/**`, `src/app/login/**`, `src/app/settings/actions.ts`.
- The open-path rule, the body caps, `Origin` and the token checks are unchanged.
- The door `see()` redirect targets are unchanged, so no open redirect was added.

## Every in-scope audit finding is closed by a test

| Finding | Test |
|---|---|
| OB-345 | `operations.test.ts` "every writer fault reaches onFault before it becomes busy or failed"; `door.test.ts` "a real store fault on unsubscribe and confirm logs newsletter_db=error …"; `ai-digest-run.test.ts` "newsletter-door: one failed unsubscribe is door_failed=1 …" |
| OB-346 | `journal-emitters-scan.test.ts` "every literal failure word is counted by `fault` or is a listed state word" and its template and overlap rows |
| OB-347 (medium, in scope) | `readiness.test.ts` "checkReadiness M-3 store lines (OB-347, F7)"; `ad-ops.test.ts` "the four M-3 store keys follow portal_usage_db …"; `prod-verify.test.ts` "M-3 store keys" |
| OB-353 | `usage-card.test.ts` "UsageCard plan store states"; `status/plan.test.ts` "readPlanStatus logs"; `plan-reading.spec.ts` `data-plan-store` |
| OB-354 | `usage/plan.test.ts` "parsePlanEvent" (unknown shape, invalid date, utilization); `plan-record.test.ts` "logs one deduped plan_db=unparsed line per binding …"; `run-summarise.test.ts` "counts events and unparsed windows on the closing line" |
| OB-359 | `ai-digest-run.test.ts` "ok writes the guests and newsletter stamps; absent after a stamp is guests-lost / newsletter-lost" |
| OB-360 | `login.test.ts` "a guest-store fault in confirm is guests_db=error op=confirm; the owner handle stays …", "a guest logout fault …", "an owner-store fault inside confirm keeps the owner words …" |
| OB-369 | `chat/agent.test.ts` "createChatAgent end of a successful result"; `preview-agent.test.ts` twins; `share.test.ts` "… stop_reason max_tokens … ends generation_failed" |
| OB-376 | `edition.test.ts` "orphanedEditions"; the orphan rows of `run-build-digest`/`run-send`/`run-check-sent`; `ai-digest-run.test.ts` orphan rows, F1 included |
| OB-377 | `ai-digest-run.test.ts` "Friday outcome reasons" `it.each` (current and previous image), "a build exit 2 … build-failed", the sentence-equality test |
| OB-382 | `operations.test.ts` and `door.test.ts` "no root is failed reason=no_root …; an absent file is unknown reason=no_store …" |
| OB-383 | `door.test.ts` "a sender refusal (MAIL FROM 550) is a counted `failed stage=mail` …"; `operations.test.ts` "send classifies the transport error …", "a sender refusal by a real SMTP server …" |

## Findings

### F1 — `edition-orphaned` was recorded twice for one orphaned week

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `friday_alerts`
- **Detail**: `OUT_FILE` is a capture file per step, and `friday_alerts` runs after both `build-digest` and `send`. In an orphaned week both steps print `by=week orphaned=1`, so the wrapper produced `reasons=edition-orphaned,edition-orphaned`. That duplicate token went into `runs.db` and repeated the sentence in the mail. The phase 6 test stubbed only the build output.
- **Fix**: the orphan grep now checks `",$RUN_REASONS,"` first. New test "an orphaned week named by both the build and the send line is one edition-orphaned reason (impl review F1)" (RED, then green).
- **Decision**: FIXED — `8283674`

### F2 — documentation drift on the newsletter and readiness words

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence (seam sweep, row 6.10)
- **Location**: `deploy/README.md` § 16 (newsletter `portal:` words, `/api/health/ready` line order); `AGENTS.md` newsletter bullet, `ssh ad-ops runs` word list, observability bullet
- **Detail**: Five places were stale or wrong:
  - The runbook said only `newsletter_db=error` and `newsletter_signup=failed` enter `faults=`.
  - `busy` was missing from the `newsletter_confirm|unsubscribe` grammar.
  - `stage=` was missing from the `newsletter_signup` grammar in both documents.
  - The readiness line order stopped at `settings_db=`.
  - The AGENTS `cmd_runs` list lacked `guests_db=`, `editions_db=` and the newsletter/guest-admin words, and AGENTS claimed every read pass logs `<store>_db=error` (`withUsageRead` keeps `engine_db=error`).
- **Fix**: I corrected all five spots to the code. The `sessionRole` doc comment in `login.ts` now names `guests_db=error op=session`.
- **Decision**: FIXED — `8283674`

### F3 — a busy guest-store fault logs `guests_db=error`, not the old owner word

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/portal/login.ts `guestsFailed`
- **Detail**: The plan said "busy keeps its current word". The current word was `session_check|login_link|login_confirm|logout db error`, printed for busy and non-busy faults alike, and it was already counted by `fault`. Now a busy guest fault prints `guests_db=error op=<w>`, also counted. The handle is dropped only on a non-busy fault, and the reply and the count are unchanged. The new word names the right store, which is the point of OB-360.
- **Fix**: accept as ADAPT (recorded in handoff §3); AGENTS.md already documents the code.
- **Decision**: ACCEPTED

### F4 — one door store fault is two counted lines

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/newsletter/door.ts `handleDoor`/`onStoreFault`
- **Detail**: A store fault prints `newsletter_db=error` and then `newsletter_<kind>=failed`, so it counts 2 of the `faults` threshold of 3. This is by design: plan Key Discoveries, and the reason the separate `door_failed=` field exists. The runbook now says so (F2).
- **Decision**: ACCEPTED

### F5 — `AUTH_ERRORS` still has a second copy in the summarise adapter

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/summarise/agent.ts `AUTH_ERRORS` vs src/core/chat/agent.ts `AUTH_ERRORS`
- **Detail**: The two sets are equal today (`preview-agent.ts` imports chat's), so they can drift apart later.
- **Fix**: export one set. Queued in `follow-ups/review-fixes.md` with a trigger.
- **Decision**: DEFERRED (follow-up)

### F6 — `plan_events` counts only events that reached `onPlan`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/summarise/agent.ts, src/core/chat/agent.ts (`readings>0 || unparsed>0` guard)
- **Detail**: An event that carries only other window types (for example `seven_day_opus`) is not counted. The field is informational, and this is already noted in handoff §5.
- **Decision**: ACCEPTED

### F7 — no root now answers `failed` (page `error`) for the doors and `removeSubscriber`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/newsletter/operations.ts `withWriter`
- **Detail**: Before, a missing root answered `unknown`/`not_found`. Now it is a counted `failed reason=no_root`, as the plan's contract (OB-382) intends; an absent file still answers `done`/`invalid`. The E2E seed runs with a root, and `newsletter*.anon.spec.ts` is green.
- **Decision**: ACCEPTED

### F8 — the door reasons travel by an `onReason` callback, not the result

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/newsletter/operations.ts `NewsletterDeps.onReason`
- **Detail**: The plan offered `{result, reason?}` only as an example. The operation still logs nothing itself, and the callback mirrors `onFault`. Harmless ADAPT.
- **Decision**: ACCEPTED

## Manual rows

- **[reviewer] 6.10 (seam sweep): done here, ticked.**
  - Duplicated helpers: one SMTP classifier, `stageOf`. `login.ts` parses `command` only for its own fields. `digestFiles` was merged into `src/core/digest/files.ts`. `AUTH_ERRORS` is F5.
  - Stale comments: `sessionRole` was fixed in `8283674`.
  - Documents: AGENTS.md and the runbook match the code for every new word after F2.
  - The follow-ups file is written.
- **[reviewer] (CI at ship) rows stay open.** Each one names its job and the line that will prove it:
  - **1.6, 3.5, 6.9:** `scripts/ci-local.sh --log <sha> ops-check`, lines `^ALL PASSED$`, `^PASS: systemd units installed and verified$`, `^PASS: timers not enabled by the installer$`. All three were seen locally in the installer test above.
  - **4.6:** `… gate`, `Test Files  243 passed (243)`. Expect 4838 tests in all (ci-local may show some of them as skipped).
  - **6.8:** `… e2e`, `137 passed`, no flaky (issue #143 is the only accepted retry).
- **[reviewer] post-ship rows stay open:**
  - **3.6:** `ssh ad-ops status` `portal_*_db=` keys and the check line.
  - **4.7:** the thirteen-field daily line ending ` door_failed=`.
  - **5.9:** the `summarise:` line `plan_events=`/`plan_unparsed=`.
  - **6.11:** `run: mode=friday alert=` with `reasons=`.
- **[visual] 5.8:** the next step (visual gate).
- **[human] 1.7, 1.8, 6.12:** owner rows, open.

MERGE: CLEAR — all suites green (Vitest 243/4838, E2E 137 + 0 with no retry, build, smoke, shellcheck, installer ALL PASSED), no open CRITICAL, both WARNINGs fixed in 8283674, every in-scope audit finding closed by a cited test
