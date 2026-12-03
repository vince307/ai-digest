# Handoff — `newsletter-delivery` (slice S-08)

Written by `/10x-impl-review newsletter-delivery` (full-plan review, `MERGE: CLEAR`); final pre-merge state written by the ship step before `/10x-archive` (change archived). The
next agent must not get wrong: the ci-local e2e row (5.5) expects 142 and may show a retry-only pass only for the two
tracked flakies (#143 `team-summary-share.spec.ts:39`, #155 `action-skew.spec.ts:27`); a plain parallel local run can
also fail on the pre-existing anon sink race (follow-up #4) — judge the e2e from the `CI=true` ci-local job.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery`, cut from `main` at `fbd0e48` |
| Commits | phases `bed5984` `99e7c9e` `edd8b70` `6d4be31` `2c4e67c`; review fix `d9c6191`; impl review `cb8139f`; archive commit `chore(archive): close newsletter-delivery` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-12-02-s08-newsletter-delivery/run-log.md |
| `change.md` status | `archived` (folder `context/archive/2026-12-02-newsletter-delivery/`) |
| Progress rows left | 8 (`grep -c '^- \[ \]' plan.md`): 1.5, 4.11, 4.12, 5.5 `[reviewer] (CI at ship)`; 2.6, 4.7, 4.8, 4.9 `[human]` |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/newsletter-delivery/reviews/impl-review.md` | the review: 0 critical, 2 warnings, 4 observations, evidence table, real CLI run output, `MERGE: CLEAR` |
| `src/proxy.ts`, `tests/e2e/newsletter-door.anon.spec.ts`, `tests/e2e/newsletter-delivery.anon.spec.ts` | F3: stale „five pairs” comments and the wrong project name in a header (commit `d9c6191`) |
| `context/changes/newsletter-delivery/plan.md` | rows 3.6, 4.10, 5.4 ticked with evidence |
| `context/changes/newsletter-delivery/change.md` | `status: impl_reviewed` |
| `context/changes/newsletter-delivery/follow-ups/review-fixes.md` | #3 `action-skew` flaky (issue #155), #4 anon sink race in `tests/e2e/support/mailbox.ts` |
| GitHub issue #155 | flaky `action-skew.spec.ts:27`, cause and fix direction |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `pnpm lint && pnpm format:check` | OK (before and after the fix) |
| typegen + `tsc --noEmit` | OK |
| Vitest (sandbox off) | 250 files / 5013 tests = baseline 246 / 4951 + 4 files / +62 |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK (re-run after the fix) |
| `CI=true pnpm exec playwright test` | 141 passed + 1 flaky (`action-skew.spec.ts:27`, recurred → issue #155) = 142 = 140 + 2 |
| plain `pnpm exec playwright test` ×3 | not green: `portal-boundary.anon.spec.ts:78` and `tester-request.anon.spec.ts:18` (anon sink race, pre-existing, F2) and `team-summary-share.spec.ts:39` (#143) |
| Break (Vitest) | `deliverEdition` without the `isConfirmed`/`gone` branch → red on the mail list (3 vs 2 mails); restored |
| Break (E2E) | `composeListMail` headers → `{ "X-Break": api }` → ND-E1 red at the `List-Unsubscribe` assertion (received undefined), all retries; restored and rebuilt |
| Real `newsletter send` CLI ×4 against in-process `smtp-server` on scratch roots | run 1 `sent=2 rejected=1` (pending and removed never mailed; 10.2 s across two pauses), run 2 `held=3` 0 mails, run 3 lost reply `uncertain=1 stopped=conn` exit 1, run 4 `sent=2 held=1` (the uncertain one never re-sent); no `@`/token in any line |
| Served build 3100 | HEAD/GET → relative 303 to the page with the token re-encoded, no-store, no-referrer; `//evil…` token stays same-origin; PUT 401 |
| Hook bypass | none (`.claude/settings.json`, hooks untouched; commits went through hooks) |

## 4. Next command

none — shipped

## 5. Open

- QUESTION: Do you accept `tests/e2e/action-skew.spec.ts:27` as a known flaky under issue #155 (it passed only on retry in impl-review's `CI=true` run and once in phase 3; `/settings` untouched by this slice)? — `tests/e2e/action-skew.spec.ts` test „a skewed prompt save keeps the draft…” — blocks: none
- Ship rows: 1.5 (job `image`, `^PASS: newsletter-sends track in the image$`), 4.11 (job `ops-check`, `^ALL PASSED$`), 4.12 (job `gate`, `Test Files .*[0-9]+ passed`, expect 250), 5.5 (job `e2e`, expect 142; a retry-only pass acceptable only for #143/#155).
- `[human]` checklist: 2.6 footer copy DESIGN-GAP 1 (`composeListMail`) and decisions 3, 5, 6; 4.7 failure intro DESIGN-GAP 3 (`INTRO["ai-digest-newsletter.service"]`) and decisions 1, 2; 4.8 people backup before the first real list send (H-221); 4.9 post-ship journal and inbox check.
- Reinstall: `deploy/` changed; after the deploy run `scripts/prod-reinstall-local.sh <sha>`, otherwise the old wrapper never starts the list unit. Once reinstalled, the next Friday/Tuesday run mails real confirmed subscribers.
- Follow-ups: `follow-ups/review-fixes.md` #1 `readBoundedBody` copies, #2 quiet-window re-arm, #3 `action-skew` flaky (#155), #4 anon sink race (`waitForLinkAfter`, `waitForRawMailAfter`).

## 6. Autonomous decisions

1. Reviewed the diff directly instead of two subagents (the skill's Step 2): the risky surface is small and the step prompt asked for first-hand evidence on each hot spot. Would change: a larger diff.
2. Judged the E2E by the `CI=true` run (one worker, the ci-local gate mode) after three plain runs failed on pre-existing races; recorded the plain-run failures (F2) instead of hiding them. Would change: the plain-run failures reproducing under `CI=true`.
3. Opened issue #155 for the recurring `action-skew` flaky (lesson: a flaky is „known” only with an open issue) and raised owner acceptance as a QUESTION, `blocks: none`, because the slice does not touch `/settings`. Would change: the owner rejecting it → fix follow-up #3 before ship.
4. F2 deferred (shared E2E support outside scope) with a `Trigger:`; F3 fixed; F4–F6 accepted per plan decisions. Would change: none.
5. Triage done in place (no interactive questions); the skill's continuation choice = „Done”. Would change: none.
6. Ship step, `/10x-archive`: archived despite 8 pending rows (4 `[reviewer] (CI at ship)` ticked from the ci-local logs after the push; 4 `[human]` rows 2.6, 4.7, 4.8, 4.9 = post-run checklist, none blocks a slice) and 3 reviewer rows without a sha (3.6, 4.10, 5.4: evidence rows, no diff). SHA repoint declined: the phase shas are the run's evidence and `--merge` keeps them reachable. Would change: a squash merge.
7. Ship step: roadmap S-08 set `done`, `## Done` entry added, Backlog Handoff row rewritten; no slice lists S-08 as a prerequisite, so no dependent „Ready for /10x-plan” changes. Triggers restated: reinstall of `deploy/` after the deploy (else the old wrapper never starts the list unit; after it the Friday and Tuesday runs start the list send automatically, first one Friday 2026-12-04); follow-ups #1–#4. Would change: none.
