<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: newsletter-delivery-audit-fixes

- **Plan**: context/changes/newsletter-delivery-audit-fixes/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-03
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

## Evidence (re-run by this review, not inherited)

| Check | Result |
|---|---|
| lint + format:check + typegen + tsc | OK |
| Vitest (sandbox disabled) | 250 files / 5041 passed; baseline 250 / 5013 → **+0 files, +28 tests** (p1+p2+p3 rows; 5041 − 5013 = 28) |
| build, smoke 3100 | OK (`portal-local: ok`) |
| E2E `CI=true pnpm exec playwright test`, run 1 | 1 failed, 42 did not run, 99 passed: `team-summary-share.spec.ts:39` „Generowanie zatrzymane.” never shown (the Stop click landed after the fake answer completed), all 3 attempts. Known flaky **#143** (open issue, „Stop po zakończeniu odpowiedzi”); no chat/share file is in this diff |
| E2E `CI=true`, run 2 | **142 passed (2.7m)**, no `flaky` line; baseline 142 + delta 0. `action-skew.spec.ts` (#155 wait) passed in both runs |
| Deliberate break 1 (door) | `handleDoor` one-click always `answer(200)` → `door.test.ts` 2 failed: `AssertionError: expected 200 to be 503` (busy and failed rows); restored, 51/51 green. Meta: red on the status, not only on the line |
| Deliberate break 2 (wrapper) | `mode_newsletter` `result=none` guard replaced by `:` → `ai-digest-run.test.ts` 1 failed: `expected 'run: mode=newsletter app_tag=…' to contain 'run: mode=newsletter result=none\n'`; restored (no diff) |
| Migrations | `git diff --name-only efd5874...HEAD \| grep -i migration` → nothing; `deliveries.state` already exists |
| Hooks | `.claude/settings.json` and `.claude/hooks/*` mtimes predate the branch (2026-10-10 / 2026-11-07); no bypass |
| Real CLI run | temp root `…/scratchpad/realrun/root` (never `data/`): edition `2026-W49-2` rendered by the real `renderDigest` with both owner sections (`## ⚠️ Bez transkryptu`, `## ⚠️ Źródła z błędami`, markers REVIEWMARK/SRCMARK), one confirmed subscriber; `tsx src/core/cli.ts newsletter send` against an in-process `smtp-server` (STARTTLS, self-signed) → exit 0, `newsletter: send edition=2026-W49-2 subscribers=1 sent=1 rejected=0 uncertain=0 held=0 gone=0 left=0`, 1 mail. Delivered mail: `List-Unsubscribe: <https://digest.example.test/api/newsletter/unsubscribe?token=…>`, `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, subject `AI Digest W49 · wtorek — 1 …`; text part = header, summary line, „🎯 Warto obejrzeć” item, footer „Dostajesz ten mail, bo … Wypisz się jednym kliknięciem: https://digest.example.test/newsletter/unsubscribe?token=…”; „Bez transkryptu”, „Źródła z błędami”, REVIEWMARK, SRCMARK absent from the whole raw message |
| Forced store fault, one-click | real `handleDoor("unsubscribe")` with the real store, `data/newsletter.db` = non-SQLite bytes, `POST …/unsubscribe?token=…` body `List-Unsubscribe=One-Click` → **503**, `cache-control: private, no-store`, no `Location`; journal `portal: newsletter_db=error \| SqliteError SQLITE_NOTADB`, `portal: newsletter_unsubscribe=failed via=one_click`; healthy store + unknown token → 200, `newsletter_unsubscribe=unknown via=one_click`; no token and no `@` in any line |
| Write endpoint posture | route `POST /api/newsletter/unsubscribe` unchanged (`connection()` then `handleDoor`); open pair unchanged (`gate.ts` not in diff); validation order (type, size, config, origin, one-click field) unchanged; 503 carries no `Location` (no redirect at all); the form branch keeps its relative 303 |
| Rollback safety | old wrapper's anchored `NEWSLETTER_SEND_ERE` (efd5874) does not match the new `newsletter: send held …` line and still matches the unchanged counts line (deliver rows assert it); new wrapper + old image: the old image prints the same counts/skipped/refused lines; `ad-ops-root` `cmd_runs` keeps `newsletter_unsubscribe=` by prefix and `run: mode=newsletter` by mode tail; daily EREs: `newsletter_unsubscribe=failed via=one_click`, `=busy via=one_click`, `=failed reason=no_root via=page` match `doorFailed`; `=refused reason=origin cause=mismatch` (no `via=` on refusals) still matches `originMismatch`; old image's `notify-failure` drops the unknown `newsletter-start` key (plan rollout row) |

## Findings

### F1 — Stale „one-click answers 200” in a route comment and two docs

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `src/app/api/newsletter/unsubscribe/route.ts` (`POST` header comment), `deploy/README.md` § 16 open-paths bullet, `AGENTS.md` `src/app/` bullet (`newsletterOpen` sentence)
- **Detail**: phase 2 made the one-click answer 503 on `busy|failed`; the phase 3 seam sweep grepped other words and left three places saying the one-click „answers 200”.
- **Fix**: name the 503 in all three.
- **Decision**: FIXED in the impl-review fix commit.

### F2 — `newsletter-start` missing from AGENTS.md's Friday/Tuesday reasons list

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `AGENTS.md` Observability bullet („Friday and Tuesday run reasons … The five sentences …”)
- **Detail**: plan phase 3 change 2 names „the Friday/Tuesday reasons list” in AGENTS.md; p3 added `newsletter-start` to the `deploy/` bullet and the `newsletter send` line but not to the list that enumerates `FRIDAY_SENTENCE` keys.
- **Fix**: add `newsletter-start` to the list, „five” → „six” sentences.
- **Decision**: FIXED in the impl-review fix commit.

### F3 — Known flaky #143 recurred in the first CI=true run

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: `tests/e2e/team-summary-share.spec.ts` „team-summary-share: no entry link before a complete answer…”
- **Detail**: run 1 failed it on all 3 attempts (Stop after the fake answer completed); run 2 green 142/142 without retries. Open issue #143, untouched by this diff (lesson: a known flaky with an open issue). Ship's ci-local e2e row 2.10 still expects no `flaky` line.
- **Fix**: none here; #143 stays the place for it.
- **Decision**: RECORDED.

### F4 — List-mail rows use hand fixtures, not `renderDigest` output

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/core/mail/list-mail.test.ts` describe „composeListMail owner-only sections”
- **Detail**: row 3.1 says „a Markdown rendered by `renderDigest`”; the rows build Markdown by hand from the same title constants. The real run above used `renderDigest` output and proved the strip end to end, so the gap is covered.
- **Fix**: none.
- **Decision**: RECORDED.

### F5 — An item heading equal to an owner title would be cut

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/core/mail/list-mail.ts` `stripOwnerSections`
- **Detail**: the strip matches exact `## <title>` lines; item titles render as `### …` or `- […](…)`, so a collision needs a level-2 heading, which only `section()` produces. Already noted in the p3 handoff §5.
- **Fix**: none.
- **Decision**: RECORDED.

## Reviewer rows

- 2.9 ticked: `git diff efd5874...HEAD -- tests/e2e/action-skew.spec.ts` is +5 lines, the hydration wait only (comment + `toPass` block); no assertion, timeout or retry setting changed.
- 3.7 ticked after F1/F2: seam sweep re-done (`never touches`, `outcome never`, `Error("read")`, one-click `200`, title literals): only the three stale „200” texts and the reasons list, fixed.
- 1.9, 2.10, 3.8 stay open for ship: ops-check `^ALL PASSED$` (`scripts/ci-local.sh --log <sha> ops-check`), e2e `^\s+[0-9]+ passed` = 142 with no `flaky` line (`… e2e`), gate `Test Files .*[0-9]+ passed` = 250 (`… gate`).

MERGE: CLEAR — no open CRITICAL, every automated criterion re-run green (Vitest +28, E2E 142 on the CI=true rerun; the run-1 red is known flaky #143), the real list send and the forced one-click store fault behave as planned, and both warnings are fixed.
