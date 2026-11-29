# Handoff — `portal-feedback-overview` (slice S-04)

Written by the `/10x-implement` Phase 3 step of run 2026-11-28-m3: Phase 3 (provider, toast, settings forms) committed `1380061`, gate green. Phases 1-2 are `22bc711`, `411a617`.
The next agent must not get wrong: `start()` runs in the submit event (`onSubmit`/`onClick`), `settle()` on the action path after the await
(`settled(msg, action)` / `settledFail(msg, fail)` inside `guardAction(`), the toast sits after `<main>` with `pointer-events-none`.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-feedback-overview`, cut from `main` at `f032a26` |
| Commits | docs x4, `22bc711` p1, `411a617` p2, `1380061` feat p3, docs postęp/handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 18; manual rows 1.6, 1.7, 3.6, 3.7 open |
| Working tree | clean after the docs commit |

## Progress` rows remaining | 23; manual rows 1.6, 1.7 open |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/components/reading-desk/action-message.tsx` | new client: `ActionMessageProvider` (reducer, one expiry timer, `ResetOnNavigation` in its own Suspense), `ActionToast` (role=status, name „Wynik akcji”, always mounted, DESIGN-GAP 2/3), `useActionMessage(source)` -> `{start, settle, inline, focusRef}`, `useRestoreFocus(handle, pending)` |
| `src/components/reading-desk/app-shell.tsx` | wraps the shell in the provider; toast lands after `<main>` |
| `src/app/settings/settle.ts` | `settled`/`settledFail`: wrap an action/onFail so the result goes to `settle` (first arg of `useActionState` stays `guardAction(`) |
| `src/app/settings/{form-message,filters-form,model-form,pool-form,prompt-editor,version-list,recipients-form}.tsx` | `FormMessage` takes the inline message; forms call `start` in `onSubmit`; ok -> toast, refusal inline |
| `src/app/shell/action-toast.test.ts` | renders real `AppShell` (logout mocked): one empty region after `</main>` for owner and guest |
| `src/app/globals.css`, `AGENTS.md` | `--shadow-toast` (light, dark, `@theme inline`), sentence updated |
| `tests/e2e/support/toast.ts`, `settings.spec.ts`, `usage.spec.ts` | `toast(page)`; 10 success reads moved |
| `plan.md` | Progress 3.1-3.5 with `1380061` |

## DESIGN-GAPs` note |
| `src/lib/action-message.ts` + `.test.ts` | new: `reduceMessage`, `expiryOf`, `toastText`, `inlineFor`, `SUCCESS_MS` 5000, 10 tests |
| `plan.md` | Progress 1.1–1.5 with `22bc711`, 2.1–2.4 with `411a617` |

## 3. Verification

| command | result |
|---|---|
| lint, format:check, typegen + tsc, build, smoke 3100 | pass |
| `vitest run` (sandbox disabled, last run after final edit) | 226 files / 4226 tests (baseline 225/4223, +1 file, +3) |
| `playwright test` full | 120 passed (baseline 120; no new spec in this phase) |
| Deliberate break | `ActionToast text=""` (toast never filled): `settings-filters` red at `expect(toast(page)).toContainText("Zapisano filtry.")` (timeout 5 s) while the refusal assertion before it stayed green; restored by `git checkout`. Meta-check: it proves the success path goes through the toast only; the inline switch itself is not broken by it |
| ports 3100-3103 | empty |

ADAPT: plan `useActionMessage(source, pending?)` -> `useRestoreFocus(handle, pending)` separate hook (the action needs `settle` before `useActionState` returns `pending`: circular). ADAPT: `usePathname` reset moved to `ResetOnNavigation` inside `<Suspense fallback={null}>` (Cache Components build error otherwise). ADAPT: recipients save/reset keep their two sources and share one status line (`saveMsg.inline ?? resetMsg.inline`); `FormMessage` lost its `text` prop (the sentence is settled). `action-skew.spec.ts` needed no change (stale stays a card notice). A stray `src/.next` and `src/tsconfig.json` (typegen run from `src/`) were moved out of the tree to the scratchpad.

## 4. Next command

`/10x-implement portal-feedback-overview phase 4`

## 5. Open

- Manual rows (human checklist): 1.6 `[human]` DESIGN-GAP 1 (title „Źródła z problemem”, link „Wszystkie źródła →”,
  cap 5, tile sentence); 1.7 `[visual]` overview states; 3.6 `[human]` DESIGN-GAP 2/3 (toast name, placement, no
  close control, refusals inline); 3.7 `[visual]` settings states; 4.6 `[reviewer]` seam sweep; 4.7 `[visual]`
  sources/guests/share toasts; 4.8 `[human]` what stays out of the rule; 5.4 `[human]` VoiceOver; 5.5, 5.6
  `[reviewer] (CI at ship)` e2e and gate.
- DESIGN-GAPs: 1 `src/app/dashboard/problem-sources.tsx` `ProblemSources`; 2 `src/components/reading-desk/action-message.tsx`
  `ActionToast`; 3 resolved (refusals inline), `[human]` 3.6.
- Plan-review F1–F6 fixed in plan.md; `## Known risks` lists the 5 s window, `page.clock` scope and the Suspense fallbacks.
- Phase 4 note: the hook exposes `start`/`settle`/`inline`; leaves with their own `useActionState` follow the settings pattern (`settled`/`settledFail` live in `src/app/settings/settle.ts`; generalise or copy). `RowButton` is keyed, so `settle` must run on the action path.
- Risk: a moved success assertion with a slow step between click and read can miss the 5 s window (Phase 3/4 re-check).
- Follow-ups to record in Phase 4 (`follow-ups/review-fixes.md`): `2026-11-23-portal-client-errors` #9 (partial) and #11,
  `2026-11-16-portal-sources` #8, `2026-11-17-filters-prompts-model` #14 (closed in code).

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
