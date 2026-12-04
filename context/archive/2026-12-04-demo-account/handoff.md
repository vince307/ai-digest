# Handoff — `demo-account` (slice S-10)

Final pre-merge state written by the ship step (archive) of run `2026-12-04-audit-batch`; before it, the visual-gate step: 47 frames captured with Claude-in-Chrome on the visual port with `PORTAL_DEMO=1`, two layout defects fixed in `0de66abb`, `VISUAL: PASS`, rows 3.9, 4.8, 5.8 ticked. Do not get wrong: the door still ships closed (`PORTAL_DEMO` unset); the remaining open rows are [human] and `(CI at ship)` only, and the expected suite counts are unchanged by the fix (CSS and class names only).

## 1. State

| | |
|---|---|
| Branch | `feat/demo-account`, cut from `main` at `ce38697` |
| Commits | docs commits, p1 `01861bd2` … p6 `4b8194b7`, review fix `2b39d6b0`, review docs `d3ddd5bb`, visual fix `0de66abb` `fix(demo-account): układ bloku demo na landingu i paska demo`, then this docs commit `docs(demo-account): bramka wizualna` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-12-04-audit-batch/run-log.md |
| `change.md` status | `archived` (stamped by `/10x-archive` in the ship step) |
| Progress rows remaining | `grep -c '^- \[ \]' plan.md` = 8: [human] 5.9, 5.13, 5.14, 5.15; `(CI at ship)` 1.8, 5.11, 5.12, 6.5. Ticked here: [visual] 3.9, 4.8, 5.8 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/landing/landing.css` `.signal-landing .demo-entry .demo-block > div` | new `flex: 1 1 320px`: the intro shrinks, the demo form sits on the right at 1280 like the tester form (was wrapped under the intro) |
| `src/components/reading-desk/demo-strip.tsx` `DemoStrip` | description span `ml-auto` (kit: description on the right, as the component's own header says) |
| `src/components/reading-desk/demo-sample.tsx` `DemoSample` | form `font-sans`: the sample button and its status line no longer inherit the strip's mono |
| `context/changes/demo-account/reviews/visual-review.md` | the review: fixes, what the frames show, observations, private-value check, focus, hand-checked numbers, kit comparison, VISUAL line |
| `context/changes/demo-account/screenshots/*.png`, `screenshots/README.md` | 47 frames (2 before-fix) and the capture method / state table |
| `context/changes/demo-account/plan.md` | rows 3.9, 4.8, 5.8 ticked with notes |
| `context/changes/demo-account/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| Visual capture (Claude-in-Chrome, `scripts/portal-local.sh serve 3101`, sink 3103, seeded scratch root) | 47 frames, 1280 and 400, dark and light (landing dark-only by design); `scrollWidth` = frame width on every frame |
| Private-value scan (demo cookie, HTML + RSC of `/`, `/sources`, `/settings`, `/guests`, `/items`, `/items/e2eVidClaim01`) | 200 each, strip present, no planted recipient, no prompt-body marker, no owner address, no „równowartość ceny API”; rendered text of each frame: no `$`/`USD`/`zzdemo`/`@e2e.invalid` |
| Sample mails in the sink | 4 × `[Próbka] AI Digest W49 · wtorek — 1 warto obejrzeć`, each to its contact only, no `List-Unsubscribe`, no „Bez transkryptu”, demo footer |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` (after `0de66abb`) | clean |
| `vitest run` (sandbox off) | 267 files / 5372 tests = baseline 251 / 5122 + 16 / +250 (unchanged by this step: CSS and classes only) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| `CI=true pnpm exec playwright test` (full) | 153 passed, no retry = baseline 142 + 11 (unchanged) |
| Deliberate break | none: the fixes are layout only, nothing a test protects; the evidence is the before/after frame pair (`before-fix-*` vs `landing-demo-idle-1280-dark`, `demo-dashboard-1280-dark`) |
| Leftovers | portal 3101 and sink 3103 stopped, Chrome tab closed; scratch root only under the session scratchpad (its `demo.db` restored after the „niedostępne” frame) |

## 4. Next command

none — shipped

## 5. Open

- [human] 5.9 (copy DESIGN-GAP 1–12 incl. the `uncertain` sample line and the `[human-review]` decisions), 5.13 (post-ship daily journal), 5.14 (consent text, `PORTAL_DEMO=1`), 5.15 (backup decision).
- `(CI at ship)` rows 1.8 (`image`, `^PASS: demo track in the image$`), 5.11 (`ops-check`, `ALL PASSED`), 5.12 (`gate`, `Test Files  267 passed`), 6.5 (`e2e`, 153). A retry-only pass of `team-summary-share.spec.ts:39` is the known flaky of issue #143.
- Visual observations for the owner (in `reviews/visual-review.md`, no change made): the „Kontakty demo” unavailable body reuses the engine copy (`src/app/guests/demo-contacts.tsx`, DESIGN-GAP 11); the strip sits below the page heading on `/`, `/sources`, `/settings`, `/guests` (plan-review F1 placement); a stopped relay shows the sample as „uncertain” (`src/core/mail/smtp.ts` `isCertainlyUndelivered`, `ESOCKET` not certain).
- Follow-ups unchanged in `follow-ups/review-fixes.md` (#5–#8 with triggers).

## 6. Autonomous decisions

1. **Two layout fixes made, the strip placement left.** Fixed: the landing demo form wrapping under its intro (the sibling tester block and the kit put the form on the right) and the strip's description/button font (the component's own contract and the kit's `.demo-strip`). Left: the strip below the heading on four pages, because moving it means restructuring the static shells the plan kept on purpose (plan-review F1). Would change: the owner asking for the kit's top placement.
2. **Sample „sending” and certain „failed” not captured, row 5.8 still ticked** with that note. „sending” settles faster than a frame against the local sink; a certain refusal needs a relay that refuses the contact's address, which would also refuse its login link. Both lines are code-reviewed. Would change: a slow-relay test seam.
3. **„uncertain” captured instead of „error”** by stopping the sink; the classifier's choice (`ESOCKET` = possibly delivered) is the shared conservative rule, recorded as an observation, not changed. Would change: the owner wanting an outage to read as „failed” (it would also change `send`).
4. **Global cap reached through the product** (six real demo logins, five samples), not by writing the store; the empty list and the 0 tile through `pnpm run demo remove` (the CLI twin of the dialog), the „niedostępne” state by replacing the scratch root's `demo.db` with a non-SQLite file and restarting the portal (the newsletter gate's method), restored afterwards.
5. **No deliberate break for the fix**: it changes layout only; the before/after frames are the evidence. Would change: a layout test harness for the landing.
6. **Archived with 8 open rows (ship step).** `/10x-archive` warned about 4 `(CI at ship)` rows (1.8, 5.11, 5.12, 6.5) and 4 `[human]` rows (5.9, 5.13, 5.14, 5.15); chosen: archive, because the `(CI at ship)` rows are ticked from the ship CI logs in the archived plan and the `[human]` rows are a post-run checklist, not a blocker (contract rule 2a, profile § 11 `RUN_HUMAN_CHECKPOINTS=end`). SHA-repoint offer: declined, Progress unchanged. Would change: a `(CI at ship)` row the CI log disproves (then BLOCKED).
