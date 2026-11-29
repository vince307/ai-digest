<!-- PLAN-REVIEW-REPORT -->
# Plan Review: portal-feedback-overview Implementation Plan

- **Plan**: context/changes/portal-feedback-overview/plan.md
- **Mode**: Deep
- **Date**: 2026-11-29
- **Verdict**: REVISE → SOUND after triage (all fixes applied in plan.md)
- **Findings**: 1 critical, 2 warnings, 3 observations

Autonomous step of run 2026-11-28-m3: no AskUserQuestion; every finding triaged by the reviewer (contract rule 1).
No `lessons.md` in the foundation folder (nothing to apply). Claims checked against the code at `23a58cd`.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F2) |
| Blind Spots | FAIL → fixed (F1, F3) |
| Plan Completeness | PASS (observations only) |

## Grounding

Paths 8/8 ✓ (`dashboard-view.tsx`, `source-list.tsx`, `form-message.tsx`, `app-shell.tsx`, `guest-actions.tsx`,
`manual-run.tsx`, `share-composer.tsx`, `guard-action-scan.test.ts`); symbols ✓ (`SourceList` only user
`DashboardView`; `SourcesTile` „wszystkie OK”; `FormMessage` stale switch; `AppShell role: NavRole | null`;
`RowButton` keyed by action; `ManualRun` `startTransition`+`callGuarded`; prompt-editor reset form `onSubmit`);
brief↔plan ✓ (5 phases, same decisions). Progress↔Phase ✓: 5 `### Phase N` blocks, 32 rows, criteria map 1:1
(5+2 / 4 / 5+2 / 5+3 / 3+3), no checkboxes in phase bodies. Drivers ✓ (impl, tdd, impl, impl, e2e; the e2e phase
follows the Phase 4 seam sweep and every feature it proves is built in 1–4). `Full e2e in phase gate` ✓ (yes, no,
yes, yes, yes; Phase 2 is a pure `src/lib` module with no rendered UI). `[reviewer] (CI at ship)` rows ✓: observed
`  120 passed (2.6m)` in `scripts/ci-local.sh --log 7d30bfa… e2e` and `Tests  4204 passed | 4 skipped (4208)` in
the `gate` log (sandbox disabled). E2E selector map ✓ against `tests/e2e/*.ts` (`settings.spec.ts` card-scoped
success reads ×10 incl. `[data-test-mail-status]` „Przekazano do wysyłki”, `usage.spec.ts` pool, `team-summary-share`
copy ×2 via `live` and „Szkic zapisany.” staying, `guest-access` invite; login `page.getByRole("status")` reads are
outside `AppShell`). Follow-ups: no open follow-up's `Trigger:` names M-3 S-04 / `portal-feedback-overview`; the
file-edit triggers (`2026-11-23-portal-client-errors` #9/#11, `2026-11-16-portal-sources` #8,
`2026-11-17-filters-prompts-model` #14) are handled in Phases 1/3/4; `2026-11-28-plan-usage-meter` #11 (F5).
Product decisions vs PRD v4 FR-017/FR-018: hybrid rule satisfies „błąd zostaje” and „sukces znika po ok. 5 s”; the
narrowing of „jedna zasada w całym portalu” (login, streams, autosave, sent block) carries `[human-review]` and row
4.8; problem predicate and cap carry row 1.6; toast placement/name row 3.6. None overturned.

## Findings

### F1 — `start` inside the action is held by the transition; `settle` from an effect is lost on unmount

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details; Phase 2 `MessageEvent`; Phase 3 §1 hook and §3 settings forms; Phase 4 §1
- **Detail**: Phase 3 said „the wrapped action calls `start()` before `guardAction`'s action, and an effect on the
  returned state calls `settle()`”. (a) A state update made synchronously inside the function `useActionState` runs
  is a transition update held until the async action finishes (React 19.3.1), so the old message would stay while the
  new action is pending (FR-018 „nowa akcja od razu zastępuje”), and a repeated identical success („Zapisano filtry.”
  twice) would commit clear+fill in one render, so the live region text never changes and is not re-announced.
  (b) Wrapping the action breaks `src/app/guard-action-scan.test.ts`, which requires the first argument of every
  `useActionState` to start with `guardAction(`. (c) `guests/guest-actions.tsx` `RowButton` is keyed by its action
  (`key={a}`): a „Wyłącz” success re-renders the row with „Włącz”, the old button unmounts in the same commit, and an
  effect-based settle never runs — the success the plan promises in the toast would silently vanish. (d) „`start`
  returns a token” cannot come from a reducer dispatch. (e) Focus restore inside `settle` runs while the button is
  still `disabled={pending}`.
- **Fix (applied)**: `start()` in the submit event (`onSubmit` / `onClick`, before `formAction`/`startTransition`);
  token from a provider `useRef` counter carried in `{ type: "start", token }`; `settle()` on the action path after
  the await, inside the function `guardAction` wraps and in its `onFail`; focus restore in an effect when `pending`
  turns `false`. Written into Critical Implementation Details, Phase 2 contract, Phase 3 §1/§3, Phase 4 §1 (RowButton,
  ManualRun) and Autonomous decisions.
  - Strength: keeps the scan literal, survives keyed unmounts, clears at once, re-announces repeats.
  - Tradeoff: each form gets an `onSubmit` plus a settle line in its action instead of one effect.
  - Confidence: HIGH — the scan regex and `RowButton` key read in code; transition batching is React 19 documented behaviour.
  - Blind spot: a form whose own `onSubmit` calls `preventDefault` would clear without settling (none found).
- **Decision**: FIXED

### F2 — Toast position in the DOM and pointer interception unspecified

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 3 §1 `ActionToast`
- **Detail**: „AppShell wraps its body in the provider … renders `ActionToast` after `children`” left open whether the
  toast lands inside `<main>`. `tests/e2e/items.spec.ts` `listedIds` and `signal-portal.spec.ts` read
  `getByRole("main").getByRole("status")` in strict mode: a toast inside `main` makes both fail with two matches. A
  fixed box over the bottom-right also intercepts clicks on buttons under it for 5 s (user and Playwright).
- **Fix (applied)**: toast is a sibling after `<main>`, `pointer-events-none`; render test asserts it is outside `<main>`.
- **Decision**: FIXED

### F3 — PF-E2 boundary 4900/200 flakes under a ticking clock

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5 §1 PF-E2
- **Detail**: `page.clock.install()` keeps time flowing in real time; the real time spent waiting for the toast text
  plus `runFor(4900)` can pass 5000 ms, failing „still there”.
- **Fix (applied)**: install before `goto`; `runFor(4000)` still shown, a further `runFor(1500)` empty; Known risks names
  the fallback.
- **Decision**: FIXED

### F4 — `AppShell` render test under Vitest node env is unproven

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 §1 render test
- **Detail**: no existing test renders `AppShell` (it imports the `logout` Server Action module); `usePathname` outside
  the router returns null. The test may need to render the provider directly.
- **Fix (applied)**: ADAPT path written into the contract (render the provider, prove placement by a source scan).
- **Decision**: FIXED

### F5 — `2026-11-28-plan-usage-meter` #11 trigger says „a dashboard UI pass”

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: What We're NOT Doing
- **Detail**: the plan deferred #11 only as „not edited”; this slice is arguably a dashboard UI pass.
- **Fix (applied)**: deferral reason recorded (the card is not changed; cosmetic; S-03 edits `usage-card.tsx`).
- **Decision**: FIXED

### F6 — Phase 5 „4 passed” count wording

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 5 Automated Verification
- **Detail**: a single-spec run also counts `engine-seed` and `setup`, so the printed total is not 4.
- **Fix (applied)**: criterion reads „the 4 PF cases passed”.
- **Decision**: FIXED

## Phase shape after review

Unchanged: 5 phases (impl/yes, tdd/no, impl/yes, impl/yes, e2e/yes), 32 Progress rows. Phase 2 is thin but stays
separate because its driver (tdd) differs; Phase 4 is wide but each item is one hook application, within one agent.

VERDICT: PROCEED — approach sound; one critical timing contract (start/settle vs. transition, scan and keyed unmount) and two warnings fixed in plan.md.
