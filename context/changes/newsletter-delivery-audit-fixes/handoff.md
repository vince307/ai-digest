# Handoff — `newsletter-delivery-audit-fixes` (slice fix:newsletter-delivery-audit-fixes)

Written by the `/10x-research` step. Research is complete: every open question of the `/10x-new` handoff is answered
with evidence, #155 is in (reproduced 2/8, fixed 16/16 with a test-only hydration wait), and four phases are proposed.
The next agent must not change the field sequence of the `newsletter: send edition=…` counts line: the old wrapper's
anchored `NEWSLETTER_SEND_ERE` would stop matching; the `held` split goes on a separate line.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery-audit-fixes`, cut from `main` at `efd5874` |
| Commits | 2 on top of `efd5874`: change identity, `docs(newsletter-delivery-audit-fixes): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (the temporary spec edit was reverted with `git checkout` before writing) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/newsletter-delivery-audit-fixes/research.md` | Research: OB-419 (no check question needed), reorder and key test, OB-420/421/422/423/425 shapes, H-328 strip point, #155 reproduction and fix, rollout matrix for Friday 2026-12-04, four proposed phases |
| `context/changes/newsletter-delivery-audit-fixes/change.md` | Frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/newsletter-delivery-audit-fixes/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-delivery-audit-fixes` |
| `CI=true pnpm exec playwright test tests/e2e/action-skew.spec.ts --repeat-each=8 --retries=0` (unchanged spec, sandbox disabled) | 26 passed, **2 failed** — both „a skewed prompt save keeps the draft…”, `toHaveValue(draft)` received draft + default prompt (deliberate observation of the flaky, #155) |
| same spec `:27` with a temporary hydration wait (`toPass` over a probe fill until „niezapisane zmiany”), `--repeat-each=16` | 20 passed (16 + setup projects), 0 failed; edit reverted with `git checkout -- tests/e2e/action-skew.spec.ts`, `git status` clean |
| Ports 3102/3103 after the runs | free (`lsof -ti` empty) |
| Unit / lint / typecheck / build | not run: docs-only step, no code changed (baseline on main per contract: unit 250 files / 5013 tests, e2e 142) |

Meta-check of the #155 evidence: the red run proves the failure mode (fill before hydration overwritten/merged by
React's initial value); the green run proves the wait, but 16 repeats is a sample, not a proof — impl-review's `CI=true`
full suite and ci-local stay the gate (lessons.md: a retry-only pass is accepted only for a known flaky with an issue).

## 4. Next command

`/10x-plan newsletter-delivery-audit-fixes`

## 5. Open

- Proposed phases (research § Proposed phases): 1 wrapper alarm + run-line words (OB-419, OB-423; tdd; no UI/route);
  2 delivery state words (OB-421, OB-422, OB-425; tdd; no migration); 3 one-click 503 + `via=` (OB-420; tdd; route
  behaviour, full e2e yes); 4 list mail strip (H-328; tdd) + `action-skew.spec.ts` hydration wait (#155, test-only; full
  e2e yes). Phases 2 and 3 may merge.
- DESIGN-GAP copy for a `[human]` row: `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["newsletter-start"]` (proposal
  text in research.md § OB-419). Optional, recommended none: a clause in `INTRO["ai-digest-newsletter.service"]` for the
  `result=none` guard; a one-click mention in `DOOR_FAILED_CLAUSE`.
- `[human-review]` carried: the S-08 decision „list outcome never touches the Friday alert” is reversed by OB-419 (H-335
  read as consent; PRD v4 FR-025 allows an extra alarm, it forbids only blocking the owner's mail or alarms).
- Friday 2026-12-04: reinstall and deploy refuse Friday 05:00–09:15 and 15 min before 03:30/05:00/09:15; this chain will
  most likely ship after 09:15 Friday. At 0 confirmed subscribers every wrapper × image combination prints
  `skipped reason=no_subscribers`, exit 0 — harmless; no rollout ordering needed if the counts-line rule holds.
- Deferred: OB-424 → this change's `follow-ups/review-fixes.md` with `Trigger:` the first `rejected=` above 0 in a
  `run: mode=newsletter` line, or the owner's answer (the plan writes it).
- Follow-up `2026-11-30-tester-request-form` #2 fires on the `door.ts` edit and is already met (`door.ts` imports
  `JSON_TYPE`, `accepted`, `answer` from `src/core/portal/public-form.ts`); the plan closes it with that evidence.
- `Refs: #155` belongs in the commit body of the phase that edits `tests/e2e/action-skew.spec.ts`.
- Gap (not blocking): the provider behaviour on a one-click `503` (Gmail/Outlook) was not checked; RFC 8058 does not
  forbid it.

## 6. Autonomous decisions

1. **#155 in scope, test-only.** Chosen: a deterministic hydration wait (probe fill + client-only „niezapisane zmiany”,
   the idiom of `tests/e2e/signal-portal-settings.spec.ts`), no product change in `prompt-editor.tsx`. Rejected: leaving
   it under #155 (the cause is simple and reproduced) and a `waitForTimeout`/retry bump. Would change: the flaky
   recurring in impl-review's `CI=true` run with the wait in place.
2. **OB-419 needs no check question.** The unit has no `Condition*=` and only weak `Wants=`; after a 0-return
   `start --no-block` every failure reaches `OnFailure=`. Would change: a future `Condition*=`/`Requires=` on the unit,
   or live evidence of a queued job vanishing silently.
3. **Counts line stays byte-compatible; `held` split on its own line** (`newsletter: send held edition= sent= rejected=
   started=`). Rejected: extending the counts line (breaks the old wrapper's anchored ERE and the rollback matrix).
   Would change: the owner accepting a lost run line during a mixed wrapper/image window.
4. **`via=` only on the unsubscribe result line, after `reason=`.** Keeps `originMismatch`, `doorFailed` and `fault` EREs
   matching unchanged. Would change: a reader that needs `via=` on refusals.
5. **H-328 strip in `composeListMail`, titles exported from `render.ts`.** Rejected: a render option (the list reads the
   stored file, not the database; a second file would be new state). Would change: the owner wanting a different list
   body (then a render-time variant).
6. **Four phases, not 5–6.** The fix is small; padding would make thin phases. Would change: the plan finding the
   wrapper phase too large for one gate (then split OB-423 out).
