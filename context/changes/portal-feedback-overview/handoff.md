# Handoff — `portal-feedback-overview` (slice S-04)

Written by the `/10x-e2e` Phase 5 step of run 2026-11-28-m3: Phase 5 committed `35943bd` (`tests/e2e/portal-feedback.spec.ts`, 4 cases, new project `feedback` in `playwright.config.ts`), gate green. All plan phases are done; only manual rows remain.
The next agent must not get wrong: `/10x-impl-review` runs the whole slice; the `[human]`/`[visual]`/`[reviewer]` rows are not agent-closable here.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-feedback-overview`, cut from `main` at `f032a26` |
| Commits | docs x4, `22bc711` p1, `411a617` p2, `1380061` p3, `e1cc938` p4, `35943bd` p5, docs postęp/handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | manual only: 1.6, 1.7, 3.6, 3.7, 4.6-4.8, 5.4-5.6 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `tests/e2e/portal-feedback.spec.ts` | PF-E1 latest result wins and a refusal stays in its card; PF-E2 toast gone after 4000 + 1500 ms (`page.clock`, plan-review F3), live region stays attached; PF-E3 a refusal is still shown after `runFor(10000)`; PF-E4 overview „Źródła z problemem” lists failing/empty/never, not the steady source, link to `/sources`. Every save writes the value the form already shows, so nothing is restored |
| `playwright.config.ts` | new project `feedback` (after `guests`; `chromium` testIgnore gained the spec); `webServer` untouched |
| `context/changes/portal-feedback-overview/plan.md` | rows 5.1-5.3 ticked |

## 3. Verification

| command | result |
|---|---|
| lint, format:check, typegen + tsc, build, smoke 3100 | pass |
| `vitest run` | 227 files / 4229 tests (unchanged by this phase) |
| `playwright test` full | 124 passed (baseline 120, +4) |
| Deliberate breaks (spec run alone with `--no-deps`, each restored by `git checkout src`) | PF-E2 red: `SUCCESS_MS = 1e9` leaves „Zapisano filtry…” where `toHaveText("")` is expected. PF-E3 red: `expiryOf` returns `SUCCESS_MS` for every tone, the refusal vanishes (`Received ""`). PF-E4 red: `problemSources` without the `state !== "ok"` filter, the steady source is listed (`toHaveCount(0)` got 1). PF-E1 red: `start` no longer clears and a refusal no longer replaces an ok message, the refusal is swallowed (`Received ""`) |
| Meta-check | breaking only `start` left PF-E1 green, because `settle` also replaces the message; the rule has two implementations of "latest wins" and PF-E1 needs both broken, so it proves the observable rule, not one branch. The first `SUCCESS_MS` break left PF-E3 green (an error then expires after 1e9 ms), so PF-E3 was broken on the tone check itself |
| ports 3102/3103 | free after the runs |

ADAPT: plan did not name a project; `portal-feedback.spec.ts` writes `/settings`, so it gets its own last project `feedback` (like `settings`, `usage`).

## 4. Next command

`/10x-impl-review portal-feedback-overview`

## 5. Open

- Manual rows (human checklist): 1.6 `[human]` DESIGN-GAP 1 (title „Źródła z problemem”, link „Wszystkie źródła →”,
  cap 5, tile sentence); 1.7 `[visual]` overview states; 3.6 `[human]` DESIGN-GAP 2/3 (toast name, placement, no
  close control, refusals inline); 3.7 `[visual]` settings states; 4.6 `[reviewer]` seam sweep (done in code, reviewer
  confirms); 4.7 `[visual]` sources/guests/share toasts, toast not covering the form at 400 px; 4.8 `[human]` what stays
  out of the rule; 5.4 `[human]` VoiceOver; 5.5, 5.6 `[reviewer] (CI at ship)`.
- DESIGN-GAPs: 1 `src/app/dashboard/problem-sources.tsx` `ProblemSources`; 2 `src/components/reading-desk/action-message.tsx`
  `ActionToast`; 3 resolved (refusals inline), `[human]` 3.6.
- Follow-ups recorded in `follow-ups/review-fixes.md`: #9 partial, #11, portal-sources #8, filters #14 closed; ConfirmDelete in-dialog error and share status line left open (trigger: row 4.8).
- Manual rows 5.4 `[human]` VoiceOver, 5.5/5.6 `[reviewer] (CI at ship)` (expected e2e 124).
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

