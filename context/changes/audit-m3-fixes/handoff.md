# Handoff — `audit-m3-fixes` (slice fix:audit-m3-fixes)

Written by the `/10x-tdd audit-m3-fixes phase 6` step of run `2026-11-29-audit-fixes`. All six code phases are committed (phase 6 = `52628f2`); the slice is ready for `/10x-impl-review`. Do not tick the `[reviewer]`/`[visual]`/`[human]` rows; the five `FRIDAY_SENTENCE` proposals are DESIGN-GAP until the owner accepts them (row 6.12).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-m3-fixes` (cut from `main` at `a6743ad`) |
| Commits | `10dd205` (p1), `a886c0f` (p2), `ec885a7` (p3), `bf7cdcb` (p4), `c63f7fc` (p5), `52628f2` (p6), docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (not touched by this step) |
| Progress rows remaining | automated all ticked (6.1-6.7 with `52628f2`); open: phase 1 1.6-1.8, phase 5 5.8 [visual] 5.9 [reviewer], phase 6 6.8-6.12 ([reviewer] x4, [human] 6.12) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/digest/edition.ts` | `orphanedEditions(week, rows, files)` (no rows and `<week>-2.md` present = 1; a lone `-5.md` = 0) |
| `src/core/digest/files.ts` | `digestFiles(root)`, the one lister of `digest/` for the three commands |
| `src/core/run-build-digest.ts`, `run-send.ts`, `run-check-sent.ts` | `by=week orphaned=<n>` suffix + exit 1 on the sent-week line; #9: `sentByTheWeekRow` filter on the `older` loop; #10: `since` = later of the edition and week `previousBuiltAt` |
| `deploy/systemd/ai-digest-run.sh` | `friday_alerts`: `edition-orphaned`, `send-not-built`, `send-error`, `edition-uncertain`; `mode_friday`: `build-failed` |
| `deploy/engine-line-fixtures.ts` | `FRIDAY_OUTCOME_EREs`, `FRIDAY_OUTCOME_LINES` (current and previous image) |
| `src/core/run-notify-failure.ts` | `FRIDAY_SENTENCE` exported, five new DESIGN-GAP sentences |
| tests | `edition.test.ts` (`orphanedEditions`), `run-build-digest.test.ts`/`run-send.test.ts`/`run-check-sent.test.ts` (orphan, #9, #10 describes), `ai-digest-run.test.ts` ("Friday outcome reasons" incl. the equality test), `run-notify-failure.test.ts`, `editions-rollback.test.ts` (changed expectation, see §6) |
| `AGENTS.md`, `deploy/README.md` | seam sweep: one AGENTS bullet "Observability words (`audit-m3-fixes`…)", daily line now thirteen fields, README §§ 7, 15, 16 |
| `context/changes/audit-m3-fixes/follow-ups/review-fixes.md` | closed #6/#9/#10 and the re-armed follow-ups |
| `context/changes/audit-m3-fixes/plan.md` | rows 6.1-6.7 ticked with `52628f2` |

## 3. Verification

- RED (assertions): `edition.test.ts` `AssertionError: expected +0 to be 1` (stub returned 0); `run-build-digest`/`run-send`/`run-check-sent` orphan rows `expected [ Array(1) ] to deeply equal [ Array(1) ]` / `expected [ Array(2) ] to include 'send: week=2026-W46 already sent at 2…'`, #9 `expected 'send: recipients=env count=1\nsend: w…' not to contain '2026-W45'`, #10 `expected '# AI Digest — tydzień 46 · wtorek (6–…' to contain '…(8–10 listopada 2026)'`; wrapper `expected '' to be 'send-not-built'` (and the four siblings), `expected '' to be 'build-failed'`. Scaffolding only: the `orphanedEditions` stub and the fixture constants.
- GREEN: `vitest run` (sandbox off) 243 files / 4837 tests (baseline after p5 243/4808, +29 tests, +0 files; `files.ts` has no own test, covered through the three commands). lint, format:check, next typegen + tsc, `pnpm build`, `smoke 3100` OK. E2E skipped (`Full e2e in phase gate: no`).
- Shell: shellcheck (koalaman v0.11.0, Docker) no output; installer container test `ALL PASSED`.
- Deliberate breaks (all restored, suite green afterwards): (1) `-5.md` counted as orphaned -> `edition.test.ts` "is 0 when … only a Friday file" red; (2) `edition-orphaned` dropped from `FRIDAY_SENTENCE` -> the equality test (`expected [ 'build-failed', …(8) ] to deeply equal [ 'build-failed', …(7) ]`) and the sentence row red; (3) ` edition=<label>` tolerance removed from the `send-not-built` grep -> "send-not-built on the current image's line" and "the script spells the outcome EREs verbatim" red, the previous-image row stayed green. Meta-check: break 1 is caught only by the pure unit (the command tests use a week-file-only legacy case, not a `-5.md` file); break 2 proves the equality test, not only the sentence row; break 3 proves the fixture of the current image and the verbatim-ERE test, not a lucky match.
- Seam sweep greps (word: AGENTS.md count / deploy/README.md count): `newsletter_db=busy` 1/1, `reason=no_store` 1/1, `stage=` 1/1, `door_failed` 1/1, `editions_db=` 1/2, `portal_plan_db` 1/1, `plan-db` 1/2, `guests-db` 1/2, `newsletter-db` 1/2, `editions-db` 1/2, `guests-lost` 1/1, `newsletter-lost` 1/1, `guests-configured` 1/1, `newsletter-configured` 1/1, `guests_db=error op=` 1/1, `plan_db=unparsed` 1/1, `plan_events` 1/1, `plan_unparsed` 1/1, `max_output_tokens` 1/1, `orphaned` 1/2, `build-failed` 1/1, `send-not-built` 1/1, `send-error` 1/1, `edition-uncertain` 1/1, `edition-orphaned` 1/2, `journal-emitters-scan` 1/1. Duplicated helpers: none left (the three `digestFiles` copies were merged into `src/core/digest/files.ts`; the engine's raw `stage=<command>` in `failureLine` and the newsletter `stageOf` share no code, listed in follow-ups). Stale comments: the `runBuildDigest` and `runCheckSent` exit-code docs updated.
- Not run: E2E (phase says no), 6.8-6.12 (reviewer/human).

## 4. Next command

`/10x-impl-review audit-m3-fixes`

## 5. Open

- `[human]` rows: 1.7 threshold 1 for `door_failed=`; 1.8 SMTP classification by `err.command`; 6.12 the five `FRIDAY_SENTENCE` proposals.
- `[reviewer]` 1.6, 5.9, 6.8-6.11 (ci-local e2e/ops-check at ship, post-ship `ssh ad-ops runs` reads); `[visual]` 5.8.
- Flaky `tests/e2e/team-summary-share.spec.ts:39` (issue #143, lesson: not accepted as retry-only pass without the issue named in the row).
- `plan_events` counts events that called `onPlan`, not every `rate_limit_event` (informational).
- The check-sent orphan branch covers `check-sent` and `--previous` (the legacy slot-5 reading); a `--tuesday` check of an orphaned week prints `not built` as before.

## 6. Autonomous decisions

- Phase 6: mixed phase not needed for the testable part; the seam sweep (AGENTS.md, README, follow-ups file) was done inline, `Driver: tdd` kept. Commit message `feat(...)` (production code dominates), docs follow-up for shas/handoff.
- `by=week orphaned=<n>` is emitted only on the "already sent" branch of build/send/check (sent week with no edition rows and a `-2.md` file), exit 1, as the plan's contract says; an unsent week with a stray `-2.md` is left alone.
- `src/core/editions-rollback.test.ts` "editions.db deleted after a sent Tuesday" asserted the old silent line and exit 0; it now asserts the orphan suffix and exit 1 for `build-digest` and `send`: that is the intended behaviour change of OB-376, not a regression. `[human-review]`: a rollback to the previous image of such a week still prints the plain line (the previous image does not know the word).
- `orphanedEditions` takes `files: string[]` (names in `digest/`) and `rows: {week}[]`; the shared lister lives in `src/core/digest/files.ts`.
- `FRIDAY_SENTENCE` exported so the equality test can read the keys; `stamp-failed` needed no exclusion entry because it is not a literal `check_fail` in the two bodies (comment in the test says why).
- Stub of `orphanedEditions` (returns 0) was the only production scaffolding before RED; the wrapper greps were added only after the RED wrapper rows.
