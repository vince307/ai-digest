# Handoff — `audit-165-newsletter-demo-fixes` (slice fix:audit-165-newsletter-demo-fixes)

Written by the `/10x-tdd phase 2` step of run `2026-12-06-audit-165-fixes`: phase 2 committed as `ee4ce156`. `newsletter check` now reads a partly delivered list as `result=partial reason=left|started` (exit 1) and the 09:15 check alarms `newsletter-partial`.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-165-newsletter-demo-fixes` |
| Commits | phase 1 `b2c0d80b`, phase 2 `ee4ce156`, plus this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | phase 1: 1.7–1.9 (human/reviewer); phase 2: 2.9, 2.10 (human); phases 3–4 untouched |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/newsletter.ts`, `newsletter-sends.ts` | `confirmedTokensAtOrBefore`, `deliveryStates` (read-only helpers) |
| `src/core/newsletter/check.ts` | key comparison by `subscriberKey`; `partial` with `left` then `started` |
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh` | `NEWSLETTER_CHECK_ERE` copy with `partial`; `check_fail newsletter-partial` |
| `src/core/run-notify-failure.ts` | `CHECK_SENTENCE["newsletter-partial"]`, rewritten newsletter INTRO (DESIGN-GAP) |
| `src/core/portal/journal-emitters-scan.test.ts` | `newsletter_sends_db=error` TEMPLATES row + STATE_WORDS reason (follow-up #8) |
| `deploy/README.md` § 15 | check paragraph: `partial`, reasons, what to do |
| tests | `newsletter.test.ts`, `newsletter-sends.test.ts`, `check.test.ts`, `run-newsletter.test.ts`, `ai-digest-run.test.ts`, `run-notify-failure.test.ts` |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, stubs returning `[]`/empty Map) | 10 failed, e.g. `check.test.ts`: `AssertionError: expected +0 to be 1` (partial left), `deliveryStates`: `expected [] to deeply equal [ [ …(2) ], [ …(2) ] ]`, wrapper: `expected 'run: mode=check app_tag=…' to contain 'run: mode=check newsletter_check=part…'` |
| GREEN | 831 tests in the 11 touched files |
| Break 1: `rows < confirmed` instead of keys | red: the unsubscribed-since row (a stand-in row hides the missing one), 1 failed; proves key comparison |
| Break 2: `started` treated as finished | red: the `reason=started` row |
| Break 3: `partial` dropped from the wrapper ERE copy | red: `partial` row and ERE-equality row |
| Break 4: `check_fail newsletter-partial` removed | red: the `partial` wrapper row and the CHECK_SENTENCE literal-word test |
| lint / format / typecheck | OK |
| Vitest | baseline 267 files / 5372 tests at `f185e03`; phase 1 5379; now 267 / 5389 (+17 vs baseline) |
| install-ops.test.sh / shellcheck | ALL PASSED / clean |
| build / smoke 3100 | OK / OK |
| E2E | skipped (`Full e2e in phase gate: no`) |

## 4. Next command

`/10x-tdd audit-165-newsletter-demo-fixes phase 3`

## 5. Open

- `[human]` rows 1.7, 1.8, 2.9, 2.10; `[reviewer]` 1.9.
- `ARTIFACT GAP`: none.

## 6. Autonomous decisions

1. Gate prompts decided in place; committed the planned set only, stopped after phase 2. Driver stays `tdd`.
2. First RED used stubs for the two new store reads (wrong values) so failures are assertions, not missing exports.
3. Existing test „confirmed subscribers and delivery rows: ok” (2 expected, 1 row) encoded the old behaviour; rewritten to 2 rows (ok) and the 1-row case now expects `partial`.
4. A background vitest run that timed out while sed-based breaks failed (BSD sed) was killed; breaks redone with python and the files verified restored.
