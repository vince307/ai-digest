<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: portal-feedback-overview Implementation Plan

- **Plan**: context/changes/portal-feedback-overview/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-29
- **Verdict**: APPROVED (after the fixes below; NEEDS ATTENTION before them)
- **Findings**: 0 critical, 5 warnings, 5 observations (all five warnings fixed in this step)

Run 2026-11-28-m3, autonomous impl-review step: no AskUserQuestion; every finding triaged by the step prompt's rule
(CRITICAL → fix, WARNING → fix if cheap, else a follow-up with `Trigger:`, OBSERVATION → record). Two read-only
subagents (plan drift; safety and patterns) plus own reading of the diff `main..HEAD` (47 files). No `lessons.md` in the
foundation folder (nothing to apply).

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (three harmless drifts, recorded: F6, `ConfirmDelete` source ids, project `feedback`) |
| Scope Discipline | PASS |
| Safety & Quality | PASS after fixes (F2, F3 were WARNING) |
| Architecture | PASS |
| Pattern Consistency | PASS after fix (F5) |
| Success Criteria | PASS after fix (F1: the E2E suite was flaky, 2 of 3 chained runs red) |

## Suites re-run in this step (baseline: unit 224 files / 4208 tests, e2e 120)

See the handoff §3 for the exact lines. Before the fixes: lint + format:check OK, typegen + tsc OK, Vitest
227 files / 4229 tests (+3 files: `action-message.test.ts`, `settle-action.test.ts`, `action-toast.test.ts`; +21 tests),
build OK, smoke 3100 OK. After the fixes (82e4459): lint + format:check OK, tsc OK, Vitest 227 / 4229 (the reset row
was rewritten, not added), build OK, smoke 3100 OK, full E2E `124 passed` (120 + 4 PF), three more chained PF runs
`90 passed` each.

## Flake hunt

`pnpm exec playwright test tests/e2e/portal-feedback.spec.ts --reporter=list` (with its dependency chain, 90 tests),
three times: run 1 `90 passed`; runs 2 and 3 `1 failed, 7 did not run, 82 passed`, both times
`[guests] guest-access.spec.ts GA-E2` at `expect(nav.getByRole("link")).toHaveCount(1)` — `Received: 2`. The 7 that did
not run are the rest of the serial `guest-access` describe and the `feedback` project behind it. No PF case failed.
`--repeat-each` on the spec alone was not used: the `feedback` project depends on `guests` → `manual` → … → `setup`,
so a repeat repeats the whole chain; three more chained runs after the fix stand in for it (handoff §3).

## Findings

### F1 — GA-E2 counts nav links while the Suspense fallback is still on screen

- **Severity**: ⚠️ WARNING (pre-existing since S-02 `e87f007`; it fails the merge gate's e2e job about 2 in 3 times)
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: tests/e2e/guest-access.spec.ts `GA-E2`
- **Detail**: `/items` renders a Suspense fallback `AppShell role={null}` with the same h1 „Materiały” and no nav links,
  so the nav holds only the brand link „AI Digest” (1 link). The real page holds the brand and „Materiały” (2 links).
  The spec waited for the h1 (true in both states) and then asserted `nav.getByRole("link")` count 1: it passed only when
  it read the fallback, and failed once the content streamed in. The error context of the failing run shows exactly
  `link "AI Digest"` + `link "Materiały"`. Not a PF clock test and not a toast race; this slice's provider in the
  shell may change the streaming timing, which would explain why main's ci-local never caught it (unmeasured on main).
- **Fix**: wait for the „Materiały” nav link first, then count the nav links other than the brand (`filter({ hasNotText:
  "AI Digest" })`, count 1) — the intent „a guest sees only Materiały” kept, the fallback never read.
- **Decision**: FIXED (82e4459)

### F2 — A navigation reset lowered the „latest start” floor

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/action-message.ts `reduceMessage` case `"reset"`
- **Detail**: `reset` returned `initialMessageState` (`latestStart: 0`) while the provider's ref counter keeps counting,
  so a settle still in flight from the previous pathname passed `token < latestStart` and showed on the new page.
  Latent today (each page renders its own `AppShell`, so a route change usually remounts the provider), real if the
  provider ever moves into a layout.
- **Fix**: `reset` keeps `seq` and raises the floor to `latestStart + 1` (an older token is dropped, the next start's
  token is accepted); the unit row „reset clears the message, drops a settle started before it and accepts the next
  start” replaces „reset returns the initial state”. Also `ResetOnNavigation` now gets a stable `useCallback` instead of
  a new arrow per render (its effect no longer re-runs on every provider render).
- **Decision**: FIXED (82e4459)

### F3 — The add-source live region could flash the previous result's lines

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/app/sources/add-source-form.tsx `AddSourceForm` `shown`
- **Detail**: `settledBy` dispatches the settle before the action returns, so for one render `msg.inline` is the new
  message while the `useActionState` `state` is still the previous result; `shown = msg.inline !== null ? state : null`
  then rendered the older lines (an older refusal, or the success lines in success tone) for a frame, and a screen reader
  may announce them.
- **Fix**: `shown` is the state only when its first line is the inline message's text (`text(state) === msg.inline.text`).
- **Decision**: FIXED (82e4459)

### F4 — PF-E2 left about 1 s of margin before the 5 s expiry

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: tests/e2e/portal-feedback.spec.ts `PF-E2`
- **Detail**: `page.clock.install()` without `pauseAt` keeps the fake clock running in real time; the time from the
  settle to the first matching read plus expect's polling adds to `runFor(4000)`, so the „still there” check could land
  near 5 s on a loaded machine (CI one worker, Docker). Green 6/6 here, but the margin was the plan-review F3 bound.
- **Fix**: `runFor(3000)` then `runFor(2500)`: about 2 s before the expiry, 0.5 s of fake time past it (real time only adds).
- **Decision**: FIXED (82e4459)

### F5 — Focus restore missing in two leaves the follow-up called closed

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/dashboard/manual-run.tsx `ManualRun`, src/app/items/[id]/chat/thread-picker.tsx `ThreadPicker`
- **Detail**: both disable the pressed button while `pending` and call `msg.start()` (which records the focused element),
  but neither called `useRestoreFocus`; `follow-ups/review-fixes.md` #2 says #11 is closed for every rule site.
- **Fix**: `useRestoreFocus(msg, pending)` in both (its guards: element connected, enabled, focus on `<body>` — a run that
  keeps the buttons disabled, or a rename that unmounts the field, restores nothing).
- **Decision**: FIXED (82e4459)

### F6 — Hook signature differs from the plan without an ADAPT line

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/components/reading-desk/action-message.tsx `useActionMessage`, `useRestoreFocus`
- **Detail**: plan: `useActionMessage(source, pending?)` with the focus restore inside. Code: `useActionMessage(source)`
  returning `focusRef`, plus `useRestoreFocus(handle, pending)` (pending is known only after `useActionState`, which
  needs the handle first). AGENTS.md describes the code. Also `ConfirmDelete` takes a required `source`
  (`sources:remove`, `guests:remove:<id>`) instead of the plan's `delete` (handoff decision 15).
- **Fix**: recorded here and in the handoff §3 as ADAPT; no code change.
- **Decision**: ACCEPTED

### F7 — The settle reads the hook's token at settle time

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/reading-desk/action-message.tsx `useActionMessage` `settle`
- **Detail**: `api.settle(token.current, …)`: with two queued submits of one form, the first result settles with the
  second token and flashes before the second result. Every rule form disables its submit while pending, so a second
  queued submit needs Enter in a field during pending.
- **Fix**: follow-up (review-fixes.md #6).
- **Decision**: SKIPPED (follow-up)

### F8 — A clipboard failure in the share composer hides behind a later status line

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/app/items/[id]/share/share-composer.tsx `{status || copyMsg.inline?.text}`
- **Detail**: a later autosave or stream `setStatus` replaces the copy failure although it is still the current message;
  `copy()` also empties the autosave line. Inside the out-of-rule boundary the owner decides in row 4.8.
- **Fix**: follow-up (review-fixes.md #7, Trigger row 4.8).
- **Decision**: SKIPPED (follow-up)

### F9 — Below 800 px the toast covers the bottom of the viewport for 5 s

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architecture
- **Location**: src/components/reading-desk/action-message.tsx `ActionToast`
- **Detail**: clicks pass through (`pointer-events-none` is inherited by the inner `<p>`, so it never blocks a control),
  but a control or text at the viewport bottom is hidden for up to 5 s. The visual row 4.7 already asks „the toast never
  covers the composer's buttons or the form it answers at 400 px”.
- **Fix**: left to the visual gate (row 4.7) and the owner's DESIGN-GAP 2 answer (row 3.6).
  - Strength: the gate sees the real screens; a top placement or page padding is a design call.
  - Tradeoff: a visible overlap would only be found at the gate.
  - Confidence: MED — click-through verified in code, overlap not measured.
  - Blind spot: the share composer's bottom buttons at 400 px.
- **Decision**: SKIPPED (visual gate)

### F10 — Clicks before hydration and other spec checks

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: tests/e2e/portal-feedback.spec.ts PF-E1…E3, tests/e2e/settings.spec.ts
- **Detail**: `toBeEditable()` does not prove hydration; React 19 queues a form submission made before hydration and
  replays it, and no PF case failed in 6 chained runs plus the full suite, so no gate is added. No strict-mode collision
  (the toast sits after `<main>`, outside every card region); every `toast(page)` read follows its click with no slow
  step in between; `toHaveText("")` in PF-E1 is read only after the inline refusal is visible. AGENTS.md lacked the new
  project `feedback` (added).
- **Fix**: none beyond the AGENTS.md line.
- **Decision**: ACCEPTED

## Message-rule checklist (step prompt)

| check | result |
|---|---|
| latest started action wins | `reduceMessage` `settle` drops `token < latestStart`; unit row; PF-E1 |
| success toast 5 s | `SUCCESS_MS` 5000, one timer keyed by id in `ActionMessageProvider`; PF-E2 |
| refusals/errors inline until the next action | `expiryOf` null for non-ok, `inlineFor`; PF-E3 |
| focus restored | `useRestoreFocus` in every rule leaf with a disabled-while-pending button (after F5) |
| role=status / alert | toast `role="status" aria-live="polite" aria-atomic="true" aria-label="Wynik akcji"`; inline regions keep their `role="status"` (unchanged design; VoiceOver row 5.4) |
| `guardAction(` first in every useActionState | `src/app/guard-action-scan.test.ts` green; 12 sites read |
| no `src/core` in client files | `usage-imports`/`manual-imports` scans green; every changed `"use client"` file read |
| toast never covers a clickable control | click-through by `pointer-events-none`; visual overlap → F9, row 4.7 |
| guest shell unaffected | `action-toast.test.ts` renders guest; GA-E2 (after F1) green; guest pages have no hook users |

## Progress rows

- 4.6 `[reviewer]` seam sweep: ticked by this review (one reducer, one timer, one settle helper delegated by
  `settings/settle.ts`, `MESSAGE_TONE` merged, no `SourceList`/„wszystkie OK”, AGENTS.md matches after the F10 line,
  follow-ups file written).
- 5.5, 5.6 `[reviewer] (CI at ship)`: stay open for ship. Each names a ci-local job and a regex: `e2e`,
  `^\s+[0-9]+ passed`, expected 124; `gate`, `Tests .*[0-9]+ passed`, expected 4229.

MERGE: CLEAR — every warning fixed and re-verified (full suites green, flaky GA-E2 fixed and green in repeated chained runs); only human, visual and CI-at-ship rows remain.
