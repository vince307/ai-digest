# Handoff — `portal-feedback-overview` (slice S-04)

Written by the `/10x-impl-review` step of run 2026-11-28-m3: full-plan review done (`reviews/impl-review.md`, APPROVED,
`MERGE: CLEAR`), five warnings fixed in `82e4459`, every suite re-run green after the fix. The next agent must not get
wrong: the flaky test was `guest-access.spec.ts` GA-E2 (Suspense fallback counted), not a PF case — it is fixed; the
visual gate reads the toast at 400 px against row 4.7 (impl-review F9).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-feedback-overview`, cut from `main` at `f032a26` |
| Commits | `main..HEAD`: docs, p1 `22bc711`, p2 `411a617`, p3 `1380061`, p4 `e1cc938`, p5 `35943bd`, fix `82e4459`, docs commit of this step |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 10, manual only: 1.6, 1.7, 3.6, 3.7, 4.7, 4.8, 5.4 (human/visual), 5.5, 5.6 (`[reviewer] (CI at ship)`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/portal-feedback-overview/reviews/impl-review.md` | the review: F1–F10, verdicts, message-rule checklist, `MERGE: CLEAR` |
| `tests/e2e/guest-access.spec.ts` | GA-E2: wait for the „Materiały” nav link, then count nav links other than the brand (F1) |
| `src/lib/action-message.ts`, `src/lib/action-message.test.ts` | `reduceMessage` `reset` raises `latestStart` (F2); reset row rewritten |
| `src/components/reading-desk/action-message.tsx` | `ActionMessageProvider`: stable `reset` callback for `ResetOnNavigation` |
| `src/app/sources/add-source-form.tsx` | `shown` only when the state is the inline message's result (F3) |
| `tests/e2e/portal-feedback.spec.ts` | PF-E2 `runFor(3000)` + `runFor(2500)` (F4) |
| `src/app/dashboard/manual-run.tsx`, `src/app/items/[id]/chat/thread-picker.tsx` | `useRestoreFocus(msg, pending)` (F5) |
| `AGENTS.md` | `tests/e2e/` bullet names project `feedback` |
| `context/changes/portal-feedback-overview/follow-ups/review-fixes.md` | #2 widened, #6 (F7), #7 (F8), #8 (F1) with `Trigger:` lines |
| `context/changes/portal-feedback-overview/plan.md` | row 4.6 ticked |
| `context/changes/portal-feedback-overview/change.md` | `status: impl_reviewed` |

## 3. Verification

| command | result |
|---|---|
| ports 3100–3103 before | free |
| `pnpm lint && pnpm format:check` | pass (before and after the fix) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | pass (before and after) |
| `vitest run` | 227 files / 4229 tests, before and after (baseline 224 / 4208, +3 files, +21 tests) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | pass, before and after; rebuilt and smoked once more after the last deliberate break |
| `playwright test` full, after the fix | `124 passed (2.0m)` (baseline 120, +4 PF) |
| flake hunt: `playwright test tests/e2e/portal-feedback.spec.ts --reporter=list` (chain of 90) ×3 before the fix | run 1 `90 passed`; runs 2, 3 `1 failed, 7 did not run, 82 passed`, both `[guests] GA-E2` `toHaveCount(1)` `Received: 2` (error context: `link "AI Digest"`, `link "Materiały"`) |
| same command ×3 after the fix | `90 passed` ×3 |
| `--repeat-each=3` on the spec alone | not run: the `feedback` project needs the whole chain (`--no-deps` fails every case: the stored session belongs to the previous run's `portal.db`), so a repeat is a chain run; the 3+3 chained runs stand in |
| Break (tdd, reducer): `settle` never drops a superseded token | `drops a superseded settle` and the reset row red; restored |
| Break (tdd, reducer): `reset` back to `initialMessageState` | the new reset row red (only it); restored |
| Break (impl surface): `problemSources` filter `() => true` | two `dashboard-view.test.ts` rows red (OK sources listed, all-OK sentence); restored |
| Break (PF e2e): `SUCCESS_MS = 1e9`, chained run | `PF-E2` red: `Expected: ""`, `Received: "Zapisano filtry. Obowiązują od następnego pobierania."`; 89 others passed; restored, rebuilt |
| Meta-check | the reducer breaks hit only the rows naming them; the PF-E2 break turns only the timer case red, so it proves the expiry, not a page fault; F1's fix keeps the intent (one nav entry besides the brand) and could no longer read the fallback, which has none |
| Hooks | not bypassed; lint/tsc/vitest hooks ran on edits |
| ports 3100–3103 after | free |

ADAPT (recorded in the review, F6): `useActionMessage(source)` + separate `useRestoreFocus(handle, pending)` instead of
the plan's `useActionMessage(source, pending?)`; `ConfirmDelete` source ids `sources:remove` / `guests:remove:<id>`
instead of `delete`.

## 4. Next command

visual gate (overview card, action toast on settings/sources/guests, inline refusals)

## 5. Open

- Manual rows (human checklist): 1.6 `[human]` DESIGN-GAP 1 (`src/app/dashboard/problem-sources.tsx` `ProblemSources`:
  title, link, cap 5, tile sentence); 1.7 `[visual]` overview states; 3.6 `[human]` DESIGN-GAP 2/3
  (`src/components/reading-desk/action-message.tsx` `ActionToast`: name, placement, no close control, refusals inline);
  3.7 `[visual]` settings states; 4.7 `[visual]` sources/guests/share toasts, toast not hiding the answering form at
  400 px (review F9: click-through is guaranteed, a visual overlap is not measured); 4.8 `[human]` what stays out of the
  rule; 5.4 `[human]` VoiceOver.
- 5.5, 5.6 `[reviewer] (CI at ship)`: ci-local `e2e` regex `^\s+[0-9]+ passed`, expected 124; ci-local `gate` regex
  `Tests .*[0-9]+ passed`, expected 4229.
- Follow-ups in `follow-ups/review-fixes.md`: #6 `useActionMessage` `settle` token read at settle time; #7
  `share-composer.tsx` copy failure behind the status line (Trigger row 4.8); #8 shell-link counts on Suspense
  fallbacks; earlier #1, #5 still open.
- Risk: GA-E2's flake is pre-existing since S-02 (`e87f007`); whether this slice's shell change made it more frequent was
  not measured on main.

## 6. Autonomous decisions

1. **F1 fixed here although pre-existing** (step prompt: a pre-existing flake → follow-up). Chosen: fix the spec in this
   branch and record follow-up #8. Rejected: leave it — it failed 2 of 3 chained runs and would turn the ship's ci-local
   `e2e` job red. Would change it: a flake that needs a product change outside this slice.
2. **Warnings F2–F5 fixed** (cheap, one-line class each). Would change it: a fix needing a contract change of
   `guardAction` or a Server Action.
3. **F7, F8 left as follow-ups**, F9 left to the visual gate. Would change it: a rule form whose submit stays enabled
   while pending (F7), the owner's row 4.8 answer (F8), an overlap seen at the gate (F9).
4. **No hydration gate added to the specs** (F10): React 19 replays a form submitted before hydration and no PF case
   failed in 6 chained runs plus the full suite. Would change it: a PF or settings case failing with an empty toast.
5. **Row 4.6 ticked by this review**; 5.5/5.6 left for ship (their expected counts restated: 124, 4229).
6. **No AskUserQuestion**: the skill's continuation question decided as „triage now, autonomously” (contract rule 1).
