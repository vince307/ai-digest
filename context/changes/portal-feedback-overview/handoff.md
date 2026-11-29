# Handoff — `portal-feedback-overview` (slice S-04)

Written by the `/10x-implement` Phase 4 step of run 2026-11-28-m3: Phase 4 (every other surface, docs, seam sweep) committed `e1cc938`, gate green. Phases 1-3 are `22bc711`, `411a617`, `1380061`.
The next agent must not get wrong: Phase 5 is `/10x-e2e` only (new `portal-feedback.spec.ts`, 4 tests); `page.clock` fakes `setTimeout` for the whole page, scope it just before the save if the page misbehaves (plan Known risks).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-feedback-overview`, cut from `main` at `f032a26` |
| Commits | docs x4, `22bc711` p1, `411a617` p2, `1380061` p3, `e1cc938` p4, docs postęp/handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | Phase 4 manual 4.6-4.8, Phase 5 all; manual rows 1.6, 1.7, 3.6, 3.7 open |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/lib/settle-action.ts` (+ test, 3 cases) | `settledBy`/`settledFailBy`: generic wrappers that settle a form result on the action path; `src/app/settings/settle.ts` now delegates |
| `src/lib/action-message.ts` | gained `MESSAGE_TONE` (colour classes, replaces four copies) |
| `src/app/sources/add-source-form.tsx`, `messages.ts`, `remove-source.tsx` | source `sources:add` (ok -> toast, refusals/warnings inline), `CODE.stale` removed (`messageLines` answers none for stale), `sources:remove` |
| `src/app/guests/invite-form.tsx`, `guest-actions.tsx` | `guests:invite`, `guests:<op>:<id>` per row button, `guests:remove:<id>` |
| `src/components/reading-desk/confirm-delete.tsx` | required `source` prop; `start()` on press, `settle(null)` on success |
| `src/app/dashboard/manual-run.tsx`, `items/[id]/chat/thread-picker.tsx`, `items/[id]/share/share-composer.tsx` | `manual:start`, `chat:thread` inline; `share:copy` toast + inline clipboard failure |
| `tests/e2e/team-summary-share.spec.ts`, `guest-access.spec.ts` | copy and invite reads moved to `toast(page)`; GA-E5 asserts „Gość wyłączony.”/„Gość włączony.” |
| `AGENTS.md`, `change.md`, `follow-ups/review-fixes.md` | dashboard sentence, „Action messages” bullet, proposed strings, 5 follow-up dispositions |

## 3. Verification

| command | result |
|---|---|
| lint, format:check, typegen + tsc, build, smoke 3100 | pass |
| `vitest run` (sandbox disabled, last run after final edit) | 227 files / 4229 tests (baseline 226/4226, +1 file, +3) |
| `playwright test` full | 120 passed (baseline 120; no new spec) |
| Deliberate break | `RowButton` and its `onFail` no longer settle: `guest-access` GA-E5 red at `expect(toast(page)).toHaveText("Gość wyłączony.")` (timeout 5 s); restored. Meta-check: the row assertion „wyłączony” stayed satisfiable without the settle, and the old page-scoped status filter would not have seen it; the toast read is what proves the result is settled before the keyed button unmounts. The plan's InviteForm break is covered by the same mechanism (`settledBy`) |
| Seam sweeps | one message timer (`action-message.tsx`; the other `setTimeout`s are share preview/autosave); no `SourceList`/„wszystkie OK” in `src`; 13 files use `useActionMessage` |
| ports 3100-3103 | empty |

ADAPT: ConfirmDelete's plan `settle(null)` is a no-op by contract (a deletion has no sentence); kept for the sequence. ADAPT: sources `CODE` typed `Exclude<..., "stale">`.

## 4. Next command

`/10x-e2e portal-feedback-overview phase 5`

## 5. Open

- Manual rows (human checklist): 1.6 `[human]` DESIGN-GAP 1 (title „Źródła z problemem”, link „Wszystkie źródła →”,
  cap 5, tile sentence); 1.7 `[visual]` overview states; 3.6 `[human]` DESIGN-GAP 2/3 (toast name, placement, no
  close control, refusals inline); 3.7 `[visual]` settings states; 4.6 `[reviewer]` seam sweep (done in code, reviewer
  confirms); 4.7 `[visual]` sources/guests/share toasts, toast not covering the form at 400 px; 4.8 `[human]` what stays
  out of the rule; 5.4 `[human]` VoiceOver; 5.5, 5.6 `[reviewer] (CI at ship)`.
- DESIGN-GAPs: 1 `src/app/dashboard/problem-sources.tsx` `ProblemSources`; 2 `src/components/reading-desk/action-message.tsx`
  `ActionToast`; 3 resolved (refusals inline), `[human]` 3.6.
- Follow-ups recorded in `follow-ups/review-fixes.md`: #9 partial, #11, portal-sources #8, filters #14 closed; ConfirmDelete in-dialog error and share status line left open (trigger: row 4.8).
- Risk: a moved success assertion with a slow step between click and read can miss the 5 s window (none seen in the full suite).

## 6. Autonomous decisions

1. **Hybrid rule** (success → toast, refusal inline) `[human-review]`. Rejected: everything in the toast (kit), per-form
   success regions. Would change it: the owner wanting refusals toasted — renderer switch only.
2. **„Last action” = latest started**; a superseded late result is dropped. Would change it: the owner wanting every error kept.
3. **5000 ms** (PRD over the kit's 4500). Would change it: the owner picking the kit timing.
4. **Share autosave, login replies, stream lines, manual-run run line, share sent block out of the rule** `[human-review]`
   (narrows PRD FR-018 „jedna zasada w całym portalu”; departs from change.md decision 2 for autosave), `[human]` row 4.8.
   Would change it: the owner wanting any of them under the timer.
5. **Problem = failed|empty|never, order by severity, cap 5** (PRD silent on a cap), `[human]` 1.6. Would change it: the owner's cap.
6. **Tile adopts „Wszystkie działają poprawnie”**. Would change it: wrapping in the tile at 1280 px.
7. **`--shadow-toast`** new token. Would change it: the owner merging shadows into one token.
8. **Provider in `AppShell`, reset on pathname, hook inline-only fallback outside a provider.** Would change it: a signed-in page without `AppShell`.
9. **5 coarse phases**, the step prompt's shape; overview first because it is independent; seam sweep in Phase 4 (last impl). Would change it: plan-review finding Phase 4 too wide for one agent.
10. **No AskUserQuestion**: complexity MEDIUM judged from research; every skill question decided from the artifacts (contract rule 1).
11. **Plan review triaged without asking** (contract rule 1): F1 fixed by moving `start` to the submit event and
    `settle` to the action path. Rejected: `useOptimistic`/`flushSync` inside the action (more machinery, still inside
    the scan's literal). Would change it: React committing in-action updates at once.
12. **5 phases kept**: Phase 2 thin but its driver (tdd) differs from Phase 3; Phase 4 wide but uniform. Would change
    it: the Phase 4 agent running out of context — split the share/thread-picker part off.
13. **Phase 2 gate decisions**: no manual confirmation gate, commit set = the two new files; driver stayed `tdd` (no redirect). Would change it: nothing.
14. **Phase 3 decisions**: no manual gate (rows 3.6/3.7 stay open for human/visual); toast classes `nav:max-w-dialog` (existing `--container-dialog`, no new token beyond `--shadow-toast`); focus restore as its own hook; test-mail partial/refusals stay inline. Would change it: the owner wanting the toast wider.
15. **Phase 4 decisions**: no manual gate (rows 4.6-4.8 stay for reviewer/visual/human). Generic `src/lib/settle-action.ts` (`settledBy`/`settledFailBy`); `src/app/settings/settle.ts` delegates to it (one helper). `MESSAGE_TONE` moved to `src/lib/action-message.ts` (was copied in four files). `ConfirmDelete` got a required `source` prop; it calls `start()` on the destructive press and `settle(null)` on success (a deletion has no sentence; in-dialog errors stay). `AddSourceForm` shows the inline lines only while `msg.inline` is set (refusals and warnings with their extra lines). Thread picker errors, manual-run refusal: inline via the hook. Share composer copy results: source `share:copy` (success toast, clipboard failure in the composer status line); send calls `start()`. GA-E5 also asserts the toast for „Wyłącz”/„Włącz” (it proves the keyed `RowButton` settles before it unmounts). Would change it: the owner wanting the share copy line kept inline.

