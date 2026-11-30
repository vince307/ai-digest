# Handoff — `tester-request-form` (slice S-09)

Final pre-merge state written by the ship step of run 2026-11-30-s09 (archive + ship); before it, the visual gate step: row 2.5 captured and ticked, `VISUAL: PASS` with one layout defect fixed in `fa29bab` (a leaked `.beta-contact p { grid-column: 2 }` made the tester form two columns at 1280 px). Next is archive, then ship; the `[reviewer]` CI rows must read the merge sha's ci-local logs (e2e 140 passed).

## 1. State

| | |
|---|---|
| Branch | `feat/tester-request-form` (cut from `main` at `a2257af`) |
| Commits | identity … p4 `b4f11d4`, impl-review fix `4aa43ea`, `dc31aad` impl review, visual fix `fa29bab`, this docs commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-30-s09/run-log.md |
| `change.md` status | `archived` (ship step, `chore(archive): close tester-request-form`) |
| `## Progress` rows remaining | 9: 1.8, 3.5, 4.3 (`[reviewer] (CI at ship)`), 4.4–4.9 (`[human]`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/landing/landing.css` | fix `fa29bab`: `.beta-contact > div > p` (base and 800 px rule) instead of `.beta-contact p`; `.tester-form p` muted |
| `context/changes/tester-request-form/reviews/visual-review.md` | visual review, ends with the VISUAL line |
| `context/changes/tester-request-form/screenshots/*.png`, `screenshots/README.md` | 17 frames (7 states × 1280/400, 2 focus zooms, 1 before-fix frame) and how each was reached |
| `context/changes/tester-request-form/plan.md` | row 2.5 ticked — `fa29bab` |

## 3. Verification

| Command | Result (observed in this step, on `fa29bab`) |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 246 files / 4905 tests = baseline 243 / 4838 + 3 / +67 (unchanged by the fix) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | OK / OK |
| `pnpm exec playwright test` | 140 passed = baseline 137 + 3, no flaky, no retry |
| Visual (Chrome, 3101) | before the fix: `.tester-form` `grid-template-columns: 194.5px 177.5px`, status `grid-column: 2/auto`; after: one column, `scrollWidth` = frame width at 1280 and 400 |

No deliberate break: a CSS selector fix judged by the visual frames (before/after captured); no unit or E2E test can see grid placement (the specs use label/role locators). Ports 3100–3103 free; the Chrome tab closed.

## 4. Next command

none — shipped

## 5. Open

- `[reviewer] (CI at ship)` 1.8, 3.5, 4.3: the merge sha's ci-local ops-check and e2e logs (e2e must read 140 passed).
- `[human]` 4.4–4.9: copy (`src/lib/tester-request.ts` `TESTER_COPY`), mail (`src/core/mail/tester-mail.ts` `composeTesterMail`), cap 5/60 min (`public-form.ts` `TABLE`; a failed send also spends a slot), synchronous send, mailto removed, first real production request. None blocks a later slice. With 4.4 the owner may also judge the 1280 layout: intro centred against the taller form (`landing.css` `.beta-contact` `align-items: center`, kit rule), visual-review observation 1.
- DESIGN-GAPs unchanged (1, 2, 3 in `change.md`); none added.
- Follow-ups: `follow-ups/review-fixes.md` #1 (readBoundedBody copies, Trigger S-08), #2 (door helpers, Trigger next edit of either door).
- Known flaky `team-summary-share.spec.ts:39`, issue #143 (not seen in this run).

## 6. Autonomous decisions

- States needing a door answer other than 503 (sent, invalid, limit, error 1280) were reached by a `fetch` stub inside the page, as plan „Known risks” prescribes; error 400 is the real 503 of the door without SMTP. Rejected: pointing the visual server at the E2E SMTP sink (it gives only sent; limit would need five real mails through the sink and invalid needs the door's config). Would change: a test-only door toggle, or the gate requiring every frame from a real door answer.
- Fixed the leak by scoping the selector (`.beta-contact > div > p`) and keeping the form's lines muted, rather than resetting `grid-column` inside `.tester-form`: the scoped rule says what was meant (the intro paragraph) and keeps the colours unchanged. Would change: the owner moving the intro or form markup.
- Kept the 1280 vertical centring of the intro (kit rule) instead of top-aligning it: the kit does not show a tall form there, so it is part of the DESIGN-GAP 1 judgement left to the owner.
- Archive (ship step): archived despite 9 pending Manual rows (0 automated; `Continue archiving` was the skill's `(Recommended)` label): the `[reviewer] (CI at ship)` rows 1.8, 3.5, 4.3 are ticked from the PR head's ci-local logs in the ship step, the `[human]` rows 4.4–4.9 are a post-run checklist, not a blocker. The SHA-repoint offer was declined (step prompt): the phase SHAs are the run's evidence. Two ticked rows without a trailing SHA (2.5 carries `fa29bab` before its note, 3.3 a deliberate break with no diff) left as they are. Would change: a pending automated row, or the owner asking to hold the archive until 4.4–4.8 are answered.
