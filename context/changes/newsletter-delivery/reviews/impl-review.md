<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: newsletter-delivery Implementation Plan

- **Plan**: context/changes/newsletter-delivery/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-12-03
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings, 4 observations

Reviewed by `/10x-impl-review` in run `2026-12-02-s08-newsletter-delivery` (autonomous; no interactive triage: every
finding is decided in place below). The diff `git diff main...HEAD` (58 files) was read directly by the reviewer
rather than through two subagents: the risky surface (send loop, store, door, wrapper trigger) is small enough to read
whole, and every hot spot the step prompt names needed first-hand evidence. Lesson applied: „accept a retry-only pass
only for a known flaky with an open issue” (see F1).

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | WARNING |

## Evidence (observed in this step)

| Check | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK (before and after the fixes) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | OK |
| Vitest (sandbox off) | 250 files / 5013 tests passed = baseline 246 / 4951 + 4 files / +62 tests (new files: `newsletter-sends.test.ts`, `list-mail.test.ts`, `deliver.test.ts`, `deliver-smtp.test.ts`) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK (re-run after the comment fixes) |
| E2E run 1 (plain, parallel workers) | 138 passed, 1 failed (`portal-boundary.anon.spec.ts:78`, sink race, F2), 3 did not run (dependents) |
| E2E run 2 (plain) | 99 passed, 1 failed (`team-summary-share.spec.ts:39`, known flaky #143), 42 did not run |
| E2E run 3 (plain) | 137 passed, 1 failed (`tester-request.anon.spec.ts:18`, sink race, F2), 4 did not run |
| E2E run 4 (`CI=true`, one worker = the ci-local mode) | **141 passed + 1 flaky (`action-skew.spec.ts:27`, recurred, issue #155 opened)** = 142 = baseline 140 + 2 (phase 3 GET row + ND-E1) |
| E2E run 5 (`CI=true`, with the deliberate E2E break) | 141 passed, 1 failed = ND-E1 only (the break); `action-skew` passed first time |
| Deliberate break (Vitest) | `deliver.ts` `deliverEdition`: removed the `isConfirmed` `gone` branch → red `an unsubscribe between two mails is honoured`: `expected [ 'zzsub-a@…', …(2) ] to deeply equal [ …(1) ]` (the mail list, not only the word); restored, `git status` clean |
| Deliberate break (E2E) | `list-mail.ts` `composeListMail` headers → `{ "X-Break": api }` → ND-E1 red at `expect(unsubscribe).toMatch(/\/api\/newsletter\/unsubscribe\?token=/)`, received `undefined`, on all three attempts; restored, rebuilt |
| Real CLI run (`pnpm exec tsx src/core/cli.ts newsletter send`, child process, real 5 s pause, in-process `smtp-server`, scratch root under `$TMPDIR`; 5 sign-ups: a,b,c confirmed, d pending, e confirmed then removed) | see below |
| Routes on a served build (3100) | `HEAD /api/newsletter/unsubscribe?token=a%2Fb` → 303 `location: /newsletter/unsubscribe?token=a%2Fb`, `private, no-store`, `no-referrer`; `GET …?token=//evil.example/x` → 303 to the same-origin page with the token encoded (no open redirect); `PUT` → 401; no journal line names a token |
| Hooks | `.claude/settings.json` (10 Oct) and `.claude/hooks/*` (6–7 Nov) untouched; no `--no-verify` trace; every commit of the branch passed through the hooks |

Real run output (scratch root, never a real host, never the production list):

```
== run 1 (b rejected 550)
exit=0
stdout: newsletter: send edition=2026-W49-5 subscribers=3 sent=2 rejected=1 uncertain=0 held=0 gone=0 left=0
received: a (List-Unsubscribe-Post present), c (List-Unsubscribe-Post present, 10 223 ms after a: two 5 s pauses, the rejected b in between)
== run 2 (rerun, healthy server)
exit=0
stdout: newsletter: send edition=2026-W49-5 subscribers=3 sent=0 rejected=0 uncertain=0 held=3 gone=0 left=0
received: []
deliveries: sent / rejected smtp=550 / sent (keys are sha256 prefixes, no address)
== run 3 (fresh root, the reply after DATA lost for a)
exit=1
stdout: newsletter: send edition=2026-W49-5 subscribers=3 sent=0 rejected=0 uncertain=1 held=0 gone=0 left=2 stopped=conn
== run 4 (rerun after the uncertain mail)
exit=0
stdout: newsletter: send edition=2026-W49-5 subscribers=3 sent=2 rejected=0 uncertain=0 held=1 gone=0 left=0
received: b, c   (a, the uncertain one, is never mailed again; its row stays `started`)
```

The pending d and the removed e were never mailed in any run; no stdout/stderr line holds `@` or a token (the
nodemailer 550 carried the address in its text; it never surfaced). `SMTP_PASS` never printed.

Hot spots the step prompt named:

- **No double send**: `begin` is one `INSERT … ON CONFLICT DO NOTHING` on `(edition, subscriber_key)`; `exists` for any
  earlier state → `held`; a lost reply keeps `started` (run 3/4); a `markSent` fault keeps `started`; only a certain
  failure (`isCertainlyUndelivered`) `forget`s the row. The wrapper `lock 600` serialises list runs; even two concurrent
  runs cannot both `begin` one pair.
- **Never unconfirmed/removed/pending**: `confirmedSubscribers` `state = 'confirmed' … LIMIT SUBSCRIBER_CAP`; `isConfirmed`
  re-read before each mail (break above).
- **Owner mail and alarms untouched**: `mode_friday` starts the unit `--no-block` after the `run: mode=<m> alert=` line;
  `WORST`/`RUN_REASONS` unchanged (wrapper tests: Friday and Tuesday, `start_failed`, build exit 2); `runSend` and every
  Friday ERE/sentence unchanged in the diff. The list unit has its own `OnFailure`, and `mode_alert` now lists it.
- **No address in any line**: `deliverEdition` catches every transport/store throw and prints fixed words, ` smtp=<3
  digits>` and at most `describeDbError` (`Name CODE`); the wrapper copies only the ERE-matched counts.
- **Ceiling 50 and 5 s pause**: `SUBSCRIBER_CAP` LIMIT; `LIST_PAUSE_MS` 5000 before every mail after the first attempt
  (10.2 s observed for two gaps); `LIST_DEADLINE_MS` 15 min < step timeout 1200 s.
- **Rollback safety of `newsletter-sends.db`**: `git grep newsletter-sends main -- src` is empty (the previous image has no
  code that opens it); `git diff main` shows no change under `newsletter-migrations`, `editions-migrations`,
  `runs-migrations`, `migrations`, `next.config.ts` or `run-backup.ts`. A populated `newsletter.db` (five rows created
  through the unchanged track, states confirmed/pending/removed) worked with the new readers in the real run; its schema is
  byte-identical to the one the previous image writes, since the track did not change.
- **Open routes**: GET/HEAD only redirect (no store opened, no log line); the one-click POST runs the same size, config
  and Origin checks as the form POST (absent/`null` Origin accepted as before: a mail provider sends none; CSRF posture
  equal to the existing door, the effect is only ever an unsubscribe of the token's own row); `newsletterOpen` adds exactly
  `GET|HEAD /api/newsletter/unsubscribe`, `PUT` stays 401 (served build).

## Findings

### F1 — `action-skew.spec.ts:27` flaked again (second time in this run)

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: tests/e2e/action-skew.spec.ts (test „a skewed prompt save keeps the draft…”)
- **Detail**: The `CI=true` full run passed only with one retry of this test: `toHaveValue(draft)` received the draft with the whole default prompt appended (`fill` landed before `prompt-editor.tsx` set its initial value). It also flaked once in phase 3; it passed first time in the next `CI=true` run. `/settings` is not touched by this slice. Under the lesson a new flaky needs an open issue and the owner's acceptance.
- **Fix**: Issue #155 opened with the cause and the fix direction; follow-up #3 in `follow-ups/review-fixes.md`; owner acceptance asked in handoff §5 (QUESTION).
- **Decision**: ACCEPTED (issue #155; not slice-caused; owner question raised)

### F2 — Anon specs race on the SMTP sink when the suite runs with several workers

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Pattern Consistency
- **Location**: tests/e2e/support/mailbox.ts `waitForLinkAfter`, `waitForRawMailAfter`
- **Detail**: Plain `pnpm exec playwright test` (the profile's gate command, parallel workers) failed twice on „the first mail after a count”: `portal-boundary.anon.spec.ts:78` got NS-E1's sign-up mail, `tester-request.anon.spec.ts:18` got portal-boundary's login mail. All three specs are on `main` unchanged; the slice's own spec runs in its own project. `CI=true` (one worker, the ci-local gate) never showed it. Phase 5 met the same class and moved its own spec out of `anon`; the root cause stays in the helpers.
- **Fix**: Make the helpers filter by recipient (the `mailsTo`/`waitForLinkTo` pattern)
  - Strength: removes the whole class for every anon spec, whatever the worker count.
  - Tradeoff: touches shared E2E support used by several specs outside this slice's scope.
  - Confidence: MED — the two failures read exactly this way in the log.
  - Blind spot: whether other specs rely on „any next mail”.
- **Decision**: DEFERRED to follow-up #4 (`Trigger:` the next slice adding an anon sink spec or any full local run without `CI=true`); out of this slice's scope

### F3 — Stale „five pairs” comments after the sixth door pair

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/proxy.ts (the `newsletterOpen` call comment), tests/e2e/newsletter-door.anon.spec.ts (header), tests/e2e/newsletter-delivery.anon.spec.ts (header said „Project `anon`”)
- **Detail**: The phase 4 seam sweep missed two comments that still said „exactly five method+path pairs”, and the new spec's header named the wrong project.
- **Fix**: Comments updated (six pairs; project `list-delivery`).
- **Decision**: FIXED (commit `fix(newsletter-delivery): …` of this step)

### F4 — A run killed between `begin` and the mail leaves a `started` row that the next run counts as `held`

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/newsletter/deliver.ts `deliverEdition` (pause after `begin`)
- **Detail**: The 5 s `sleep` runs after `begin`; a SIGTERM there (container timeout cannot happen before the 15 min deadline, but a manual stop can) leaves that subscriber without the edition and a rerun reports it as `held`, not `uncertain`. This is the plan's intended safe side (decision 6: never a duplicate) and the killed unit itself alerts the owner.
- **Fix**: none now; if the owner wants the count, a rerun could report old `started` rows as `uncertain`.
- **Decision**: ACCEPTED (plan decision 6)

### F5 — The trigger fires after any `send` step, including a failed owner send

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/systemd/ai-digest-run.sh `mode_friday` (`send_ran`)
- **Detail**: Matches the plan („ran (not skipped)”); the engine then answers `no_edition` (owner edition not `sent_at`) or `held`. A Tuesday edition is 72 h old by Friday, so `stale` keeps an old edition from going out on a failed Friday.
- **Fix**: none.
- **Decision**: ACCEPTED

### F6 — One-click on a misconfigured portal answers the form's 303, not 200

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/newsletter/door.ts `handleDoor` (config check before the one-click branch)
- **Detail**: Seen on the served build without `PORTAL_PUBLIC_URL`: `newsletter_unsubscribe=refused reason=config` and a 303 for a one-click POST. Plan says config checks run first „as today”; production always has the config (readiness alarms otherwise).
- **Fix**: none.
- **Decision**: ACCEPTED

## Rows

- Ticked by this review: 3.6, 4.10, 5.4.
- Left for the ship step, each naming its CI job and line: 1.5 (job `image`, `^PASS: newsletter-sends track in the image$`, emitted by `scripts/image-smoke.sh`), 4.11 (job `ops-check`, `^ALL PASSED$`), 4.12 (job `gate`, `Test Files .*[0-9]+ passed`, expected 250 = 246 + 4), 5.5 (job `e2e`, `^\s+[0-9]+ passed`, expected 142 = 140 + 2, no flaky other than #143/#155 named).
- Left `[human]`: 2.6, 4.7, 4.8, 4.9.

MERGE: CLEAR — no open CRITICAL, every automated criterion met (Vitest 250/5013, E2E 142 under `CI=true` with one retry-only pass of the now-tracked flaky #155), real CLI send proved idempotency, uncertain-never-resent, pending/removed never mailed, 5 s pause and no address; warnings are pre-existing E2E flakes outside the slice, tracked in follow-ups #3/#4.
