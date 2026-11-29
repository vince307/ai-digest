# portal-feedback-overview Implementation Plan

## Overview

Slice S-04 of M-3 (`context/foundation/roadmap.md` `### S-04`, PRD v4 FR-017 and FR-018). Two owner-visible
portal changes with no engine, store or ops part:

1. **FR-017** — „Przegląd” stops listing every source in its right column. The two-column row holds „Ostatnie
   przebiegi” and „Kolejka” (the kit's `overview()` `two-col`), and one full-width card below it lists only the sources
   with a problem (`failed | empty | never`) or says „Wszystkie działają poprawnie”, always with a link to `/sources`.
2. **FR-018** — one message rule across the portal: after any user action only the result of the last action is
   shown; a new action clears the old message at once; a success goes to one page toast, is announced at once
   (`role="status"`) and disappears after 5 s; a refusal or error stays inline in its form until the next action.

Research: `context/changes/portal-feedback-overview/research.md` (13 action-result sites, E2E readers, the hybrid
recommendation, layout, token). Identity and scope decisions: `change.md` § Autonomous decisions. No `lessons.md`
exists in the foundation folder (nothing to apply).

## Current State Analysis

- `src/app/dashboard/dashboard-view.tsx` `DashboardView`: `grid items-start gap-4 nav:grid-cols-2`, left
  `RunSummary`, right `QueueSentences` + `src/app/dashboard/source-list.tsx` `SourceList` (`Card title="Źródła"
  id="sources"`, every `SourceState` as a compact `SourceRow`). N sources make the right column grow and leave an
  empty area under the left card (FR-017 „Było”). `SourcesTile` already counts `failed`+`empty` („N z błędem”) and
  `never` („N bez sprawdzenia”), else „wszystkie OK”. `SourceList` has no other user.
- No shared message state exists. Every `useActionState` keeps its own result; `src/app/settings/form-message.tsx`
  `FormMessage` renders it in a card-scoped `role="status"` region until the same form answers again (FR-018
  „Było”). 13 client files hold an action result (research § 1).
- `src/lib/guard-action.ts` `guardAction` / `callGuarded` produce the failure states (`stale` | `failed`); they stay
  unchanged — the success timer and „latest wins” need a new piece beside them.
- `src/components/reading-desk/app-shell.tsx` `AppShell` is a server component rendered by every signed-in page and by
  the 404 screens; the login screens render outside it (they are out of the rule anyway, change.md decision 2).
- Vitest runs in `environment: "node"` with no DOM (`vitest.config.ts`), so client behaviour (timers, focus, live
  region updates) is proven by a pure reducer in `src/lib/` plus Playwright; shell component render tests live under
  `src/app/shell/` (pattern `src/app/shell/nav-role.test.ts`).
- E2E: success texts are asserted inside card-scoped status regions in `settings.spec.ts`, `usage.spec.ts`,
  `team-summary-share.spec.ts`; the dashboard `region "Źródła"` in `run-and-source-status.spec.ts` and
  `portal-sources.spec.ts` lists the OK source `SEED_SOURCES.steady`. Baseline: unit 224 files / 4208 tests, e2e 120
  (contract; `scripts/ci-local.sh --log 7d30bfaaa2fbcfbcdee13d73c582df47f8b0ad5c e2e` shows `120 passed (2.6m)`).

## Desired End State

- On `/` with the engine readable: the metric strip, then a two-column row `RunSummary` + `QueueSentences` (equal
  height, no empty area), then a full-width card „Źródła z problemem” with the link „Wszystkie źródła →” (`/sources`),
  listing at most 5 problem sources ordered `failed`, `empty`, `never` (then the store order), a muted „i N więcej”
  line when more exist, or the one sentence „Wszystkie działają poprawnie”. `SourcesTile` says „Wszystkie działają
  poprawnie” in its all-OK state. Engine `busy|unavailable`: `RunSummary` + `EngineState` card, no problem card.
- Every portal action result follows `src/lib/action-message.ts`: start clears the page message; a settled `ok` shows
  in the toast `role="status"` named „Wynik akcji” for 5000 ms; `warning|error|stale` shows inline in the acting form's
  existing region until the next action on the page starts; a result of an action superseded by a later start is
  dropped. Focus never moves to the toast; a submit button that dropped focus to `<body>` gets it back.
- Verify: Vitest (reducer, dashboard view, toast render), the moved E2E assertions, and the new spec
  `tests/e2e/portal-feedback.spec.ts` (latest wins across two cards, success gone after 5 s by `page.clock`, refusal
  stays until the next action, overview problem-only list and link).

### Key Discoveries:

- `src/app/dashboard/dashboard-view.tsx` `SourcesTile` — the problem predicate already in use (`failed|empty|never`).
- `src/components/reading-desk/primitives.tsx` `Card` — `aside` prop gives the header link slot; `title`+`id` give the
  region its accessible name through `aria-labelledby`.
- Playwright `getByRole(..., { name })` is a case-insensitive substring match: `{ name: "Źródła" }` would match
  „Źródła z problemem” on `/`; the `/sources` specs (`action-skew`, `signal-portal-settings`, `portal-sources` `list`)
  are not affected because the new card is not on `/sources`.
- The new always-mounted toast adds one `role="status"` to every signed-in page. Unscoped `page.getByRole("status")`
  without a filter exists only on the login screens (`auth.setup.ts`, `portal-boundary.anon.spec.ts`,
  `guest-access.spec.ts` login reply), which are outside `AppShell`; `seed.spec.ts` filters by text. No strict-mode
  collision, but every moved assertion uses `name: "Wynik akcji"`.
- `designs/signal/dist/app/app.js` `toast()` (one region, `clearTimeout` + restart, 4500 ms) and `app.css` `#toast`
  (`box-shadow: var(--shadow)`, same two values as `src/app/globals.css` `--shadow-dialog`).
- `tests/e2e/support/engine-seed.ts` records `source_health` for steady, failing and empty only, so `removable` and
  `never` are `never` rows: 4 problem rows before the removal in `portal-sources.spec.ts`, under the cap of 5.

## What We're NOT Doing

- No store, migration, journal word, wrapper, `ad-ops-root` or `deploy/` change; no reinstall.
- Live progress lines stay out of the rule: the chat/share/preview stream status, the manual-run run line
  (`aria-label="Ręczny przebieg"`), the items count, the `RunSummary` status card, the share „sent/uncertain” blocks
  (state of the stored row) and the share draft autosave line (background state, see Autonomous decisions).
- Login screens (`/login`, `/login/verify`) keep their replies (outside `AppShell`, change.md decision 2).
- `ConfirmDelete` keeps its in-dialog error; a confirmed delete only clears the page message (no new success copy).
- No close control on the toast (it holds successes only, which time out).
- No change to `guardAction`'s failure contract, to any Server Action, or to any existing result sentence.
- `usage-card.tsx` and the nav are not edited (follow-ups `2026-11-28-plan-usage-meter` #11, `2026-11-28-guest-access`
  #4/#7 stay unfired). #11's trigger also says „a dashboard UI pass”: this slice changes the row above the usage card,
  not the card; the tile wrap is cosmetic and S-03 `guest-chat-pool` edits `usage-card.tsx` anyway (plan-review F5).
- `src/core/status/sources.ts` YAML mapping and `logEvent` dedup leftovers (`2026-11-16-portal-sources` #11) stay open.

## Implementation Approach

Ship the overview first (independent, smallest, own specs). Then lead the message rule by a pure reducer test-first
(no DOM in Vitest), mount the provider and toast with the settings forms (the densest surface and its specs), then
move every other surface and close the docs with a seam sweep. The browser proof of FR-017/FR-018 comes last, over the
finished surfaces. Each phase moves the E2E assertions that read its code, so each phase's full E2E stays green.

## Critical Implementation Details

- **State sequencing (latest wins).** „Last action” means the latest **started** action: `start` returns a token, a
  `settle` whose token is older than the latest start is dropped. Starting any action clears the toast and every
  inline refusal at once. Expiry carries the message id, so an old timer never clears a newer message.
- **Live region.** The toast element stays mounted on every `AppShell` page and is emptied, never `hidden` (a hidden
  region leaves the accessibility tree and the next text is not announced). `aria-atomic="true"`, no focus.
- **Navigation.** The provider resets on a pathname change (`usePathname`), so a message never follows the owner to
  another page.
- **Focus (follow-up `2026-11-23-portal-client-errors` #11).** The hook remembers `document.activeElement` at `start`;
  after the settled result has committed (an effect on the form's `pending` turning `false`, never inside `settle`,
  where the button is still `disabled`), if focus sits on `<body>` and the remembered element is still connected and
  enabled, it is focused again.
- **Timing of `start` and `settle` (plan-review F1).** `start()` runs in the submit event — the form's `onSubmit` or
  the button's `onClick`, before `formAction`/`startTransition` — never inside the function `useActionState` runs: a
  state update made synchronously inside that action is a transition update and is held until the action finishes, so
  the old message would stay on screen while the new action is pending, and a repeated identical success would never
  be re-announced (the region text would not change). It also keeps the first argument of every `useActionState` a
  literal `guardAction(` (`src/app/guard-action-scan.test.ts`). `settle()` runs on the action path after the await —
  inside the function `guardAction` wraps (its result) and inside `guardAction`'s `onFail` (`stale`/`failed`) — not from
  an effect on the returned state: a leaf that unmounts in the same commit (`guests/guest-actions.tsx` `RowButton` is
  keyed by its action, so „Wyłącz” is replaced by „Włącz” when the row re-renders) would never run that effect. The
  token is a provider `useRef` counter: `start()` returns `++counter.current` and dispatches `{ type: "start", token }`
  (a reducer dispatch cannot return a value).

## Phase 1: Overview with problem sources only

Driver: impl
Driver why: a server-rendered layout and copy change over the existing `SourceState`, not a test-led logic change.
Full e2e in phase gate: yes

### Overview

FR-017. Rendered UI: `/`. New UI component: one (`problem-sources.tsx`); `source-list.tsx` is removed.

### Changes Required:

#### 1. The problem-sources card

**File**: `src/app/dashboard/problem-sources.tsx` (new), `src/app/dashboard/source-list.tsx` (deleted)

**Intent**: show only what needs attention, never growing with the number of healthy sources.

**Contract**: `ProblemSources({ sources }: { sources: SourceState[] })`, server component. `Card title="Źródła z
problemem" id="problem-sources"` with `aside` = link „Wszystkie źródła →” `href="/sources"` (kit header-link style of
„Otwórz archiwum →”). Problem = `state !== "ok"`; order `failed`, `empty`, `never`, ties in input order; first 5 as
`SourceRow` (`layout` compact, as today); more than 5 → muted `<p>` „i N więcej” under the list; none → one `<p>`
with `CheckIcon` and „Wszystkie działają poprawnie” (kit copy). A `// DESIGN-GAP 1` comment names the title, link text
and cap as proposals. Export the pure selector `problemSources(sources, cap = 5) → { shown, more }` for the unit test.

#### 2. Layout and tile

**File**: `src/app/dashboard/dashboard-view.tsx`

**Intent**: the kit's `two-col` row with no empty area, and the kit's all-OK sentence.

**Contract**: row grid `mt-4 grid gap-4 nav:grid-cols-2` (default stretch, no `items-start`) holding `RunSummary` and
`QueueSentences` (engine ok) or the `EngineState` card (busy|unavailable); below it, engine ok only, a full-width
`mt-4` block with `ProblemSources`, before „Ręczny przebieg”. `SourcesTile` all-OK detail text „Wszystkie działają
poprawnie” (icon unchanged).

#### 3. Tests and specs

**File**: `src/app/dashboard/dashboard-view.test.ts`, `tests/e2e/run-and-source-status.spec.ts`,
`tests/e2e/portal-sources.spec.ts`

**Contract**: unit rows — no OK source rendered; order and cap (7 problem sources → 5 rows + „i 2 więcej”); all-OK
sentence + link `/sources`; busy/unavailable render no „Źródła z problemem”; tile sentence. `run-and-source-status`:
region `{ name: "Źródła z problemem" }`, steady row count 0, failing/empty/never rows as today, link „Wszystkie źródła”
has `href="/sources"`. `portal-sources` dashboard block: the same region, steady count 0, removable count 0 after the
removal; follow-up `2026-11-16-portal-sources` #8 F6: the „Anuluj” case counts requests carrying the `next-action`
header and expects 0 (so the case fails as an assertion, not a timeout).

### Success Criteria:

#### Automated Verification:

- `dashboard-view.test.ts`: problem-only rows, order failed/empty/never, cap 5 with „i N więcej”, all-OK sentence and `/sources` link, no card when the engine is busy or unavailable, tile all-OK sentence
- `pnpm exec playwright test tests/e2e/run-and-source-status.spec.ts tests/e2e/portal-sources.spec.ts` green with the new region, steady absent, the link, and the „Anuluj” POST count 0
- `scripts/ui-literals.test.ts` green; `grep -rn "SourceList\|source-list" src` empty
- Deliberate break (render every source, `ok` included, in `ProblemSources`) turns the unit row and the `run-and-source-status` steady-absent assertion red, restored; meta-check recorded
- Gate: lint, typecheck, Vitest baseline 224/4208 + delta, build, smoke 3100, full E2E 120 + 0

#### Manual Verification:

- [human] Owner accepts DESIGN-GAP 1: title „Źródła z problemem”, link „Wszystkie źródła →”, cap 5 with „i N więcej”, the card full width under the two-column row, and the tile sentence „Wszystkie działają poprawnie”
- [visual] `/` with problem sources (seed: failing, empty, never), all OK, more than 5 problems, and engine unavailable, both themes, 1280 and 400 px (plus 1000 px), against `designs/signal/screenshots/overview-dark.jpg` / `overview-light.jpg`: no empty area beside or under the two-column row

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Message rule core

Driver: tdd
Driver why: the reducer is absent and pure rows (latest start wins, expiry by id, tone policy) can fail first.
Full e2e in phase gate: no

### Overview

FR-018 logic, client-safe, no React, no `src/core`.

### Changes Required:

#### 1. Reducer and policy

**File**: `src/lib/action-message.ts` (new), `src/lib/action-message.test.ts` (new)

**Intent**: one definition of „only the last action's result, success for 5 s, errors stay”.

**Contract**:

```ts
export type MessageTone = "ok" | "warning" | "error";
export type ActionMessage = { id: number; source: string; tone: MessageTone; text: string; code?: string };
export type MessageState = { current: ActionMessage | null; latestStart: number; seq: number };
export type MessageEvent =
  | { type: "start"; source: string; token: number } // token from the provider's ref counter; becomes latestStart
  | { type: "settle"; token: number; source: string; tone: MessageTone; text: string; code?: string }
  | { type: "expire"; id: number }
  | { type: "reset" };
export const SUCCESS_MS = 5000;
export const initialMessageState: MessageState;
export function reduceMessage(state: MessageState, event: MessageEvent): MessageState;
export function expiryOf(message: ActionMessage): number | null; // ok → SUCCESS_MS, else null
export function toastText(state: MessageState): string;          // current.text when tone ok, else ""
export function inlineFor(state: MessageState, source: string): ActionMessage | null; // non-ok of that source
```

Rules: `start` clears `current` and sets `latestStart` to its token; `settle` with `token < latestStart` is ignored, else replaces
`current` with a new `id`; `expire` clears only the matching `id`; `reset` returns the initial state; a `code: "stale"`
settle is `tone: "error"`.

### Success Criteria:

#### Automated Verification:

- `action-message.test.ts`: start clears; settle replaces; superseded settle dropped; expire by id only (an old id leaves a newer message); ok expires at 5000, warning/error/stale never; `toastText` only for ok; `inlineFor` only for the same source and non-ok; reset
- `src/lib/client-safe` import rule holds: the file imports nothing from `src/core` (existing `usage-imports.test.ts`-style grep row added to `action-message.test.ts`)
- Deliberate break (accept a superseded settle; expire ignoring the id) turns the matching rows red, restored; meta-check recorded
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: Provider, toast and the settings forms

Driver: impl
Driver why: wiring a client provider, the toast and six existing forms over the finished reducer; behaviour shows only in a rendered page.
Full e2e in phase gate: yes

### Overview

Rendered UI: the shell of every signed-in page, `/settings`. New UI components: two (provider, toast) plus one hook.

### Changes Required:

#### 1. Provider, hook and toast

**File**: `src/components/reading-desk/action-message.tsx` (new, `"use client"`), `src/components/reading-desk/app-shell.tsx`,
`src/app/shell/action-toast.test.ts` (new)

**Intent**: one message state per page, one toast, one hook every form calls.

**Contract**: `ActionMessageProvider({ children })` holds `reduceMessage` in `useReducer`, schedules `expire(id)` after
`expiryOf` (clearing the previous timer), resets on `usePathname()` change, and renders `ActionToast` after `children`.
`ActionToast`: always-mounted `div role="status" aria-live="polite" aria-atomic="true" aria-label="Wynik akcji"`
(DESIGN-GAP 2), rendered as a sibling **after `<main>`**, never inside it (`items.spec.ts` and `signal-portal.spec.ts`
read `getByRole("main").getByRole("status")` in strict mode), `pointer-events-none` (it holds no control, so it never
intercepts a click on a button under it), fixed bottom-right from `nav` up and bottom full-width inside the 16 px gutter below it, `bg-surface-raised
border-strong rounded-md text-small shadow-toast`, visible box only when `toastText` is non-empty; tokens only.
`useActionMessage(source: string, pending?: boolean)` → `{ start(): void; settle(result: { tone; text; code? } | null): void;
inline: ActionMessage | null }`; `start` (called in the submit event) takes the token from the provider's ref counter
and records it and the active element in hook refs; `settle` (called on the action path after the await) dispatches
with the recorded token; the focus restore runs in an effect when `pending` turns `false` — all per Critical
Implementation Details. Outside a provider the hook falls back to „show own result inline” (today's
behaviour) so a lone render never throws. `AppShell` wraps its body in the provider. Render test: the toast region with
its name exists in `renderToString(<AppShell role="owner">…)` output, is empty and sits outside `<main>` (if `AppShell`
cannot be imported under Vitest's node environment because of its `logout` Server Action import, render
`ActionMessageProvider` directly and prove the placement by a source scan of `app-shell.tsx`; record as ADAPT).

#### 2. Token

**File**: `src/app/globals.css`, `AGENTS.md` § Phase 2 web app

**Contract**: `--shadow-toast` in `:root, .light` and `.dark` with the values of `--shadow-dialog`, published in
`@theme inline` (`shadow-toast`); the AGENTS.md sentence becomes „`--shadow-dialog` belongs to dialogs only and
`--shadow-toast` to the action toast (panels carry no shadow)”.

#### 3. Settings forms

**File**: `src/app/settings/form-message.tsx`, `filters-form.tsx`, `model-form.tsx`, `pool-form.tsx`,
`prompt-editor.tsx`, `version-list.tsx`, `recipients-form.tsx`

**Intent**: every settings result goes through the rule; refusals keep their place and selectors.

**Contract**: each `useActionState` gets a source id (`settings:filters`, `settings:model`, `settings:pool`,
`settings:prompt-save`, `settings:prompt-reset`, `settings:restore`, `settings:recipients-save`,
`settings:recipients-reset`, `settings:test-mail`); the form's `onSubmit` (or the submitting button's `onClick`, e.g.
the prompt editor's reset form, which already has an `onSubmit`) calls `start()`; the function passed to `guardAction`
calls `settle()` after its await with the tone and the existing sentence (`formText(code)` or the card's `text`, e.g.
`recipientsText`), and the `onFail` (`settingsFail`) result is settled the same way, so the first argument stays
`guardAction(`. `FormMessage` takes the hook's `inline` instead of the raw state: the region
stays mounted and empty for an `ok`, shows `warning|error` text, and `code: "stale"` still renders `StalePageNotice`.
`data-test-mail-status` stays on the test-mail region. Follow-up `2026-11-17-filters-prompts-model` #14 is marked
closed in code (controlled `FiltersForm`).

#### 4. Specs

**File**: `tests/e2e/support/toast.ts` (new: `toast(page) = page.getByRole("status", { name: "Wynik akcji" })`),
`tests/e2e/settings.spec.ts`, `tests/e2e/usage.spec.ts`

**Contract**: each success assertion (research § 6: „Zapisano filtry.” ×2, „Zapisano nową wersję promptu.”,
„Przywrócono wybraną wersję”, „Przywrócono domyślny prompt.”, „Zapisano.” ×2, „Przywrócono adres z serwera.”,
„Przekazano do wysyłki”, „Zapisano pulę.”) reads `toast(page)`; refusal assertions stay card-scoped. Each moved
assertion is re-checked for a slow step between its click and the read (5 s window); where one exists, the read moves
before the slow step.

### Success Criteria:

#### Automated Verification:

- `action-toast.test.ts`: the toast region named „Wynik akcji” renders once, empty, inside `AppShell` for owner and guest
- Existing settings unit tests green; `scripts/ui-literals.test.ts` green (no literal, no bracketed value in the toast); `src/app/guard-action-scan.test.ts` green
- `pnpm exec playwright test tests/e2e/settings.spec.ts tests/e2e/usage.spec.ts tests/e2e/action-skew.spec.ts` green with successes read from the toast and refusals and the stale prompt still card-scoped
- Deliberate break (`FormMessage` showing an `ok` inline again, toast never filled) turns the moved `settings.spec.ts` success assertion red, restored; meta-check recorded
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E 120 + 0

#### Manual Verification:

- [human] Owner accepts DESIGN-GAP 2: the toast name „Wynik akcji”, bottom-right at 1280 px and full width at the bottom at 400 px, no close control, and refusals staying inline (DESIGN-GAP 3; the kit toasts refusals too)
- [visual] `/settings` after a filters save (toast shown), a filters refusal (inline, toast empty), a stale action (notice), and a recipients refusal with the address list, both themes, 1280 and 400 px (plus 1000 px), against the accepted `context/archive/2026-11-22-signal-portal-settings/screenshots/gate/` shots

**Implementation Note**: phase commit only on the local gate.

---

## Phase 4: Every other surface, docs and the seam sweep

Driver: impl
Driver why: applying the finished hook to existing client leaves and moving their spec reads; no new logic to lead by a test.
Full e2e in phase gate: yes

### Overview

Rendered UI: `/sources`, `/guests`, `/`, `/items/[id]/share`, the chat pane. No new UI component.

### Changes Required:

#### 1. Sources, guests, dashboard, confirm dialog

**File**: `src/app/sources/add-source-form.tsx`, `src/app/sources/messages.ts`, `src/components/reading-desk/confirm-delete.tsx`,
`src/app/guests/invite-form.tsx`, `src/app/guests/guest-actions.tsx`, `src/app/dashboard/manual-run.tsx`

**Contract**: `AddSourceForm` source `sources:add` (ok → toast with the first `messageLines` line; refusal lines and
warnings inline as today; stale notice unchanged); `CODE.stale` in `messages.ts` removed if no reader remains
(follow-up `2026-11-23-portal-client-errors` #9, partial). `ConfirmDelete` calls `start()` of source `delete` when the
destructive button is pressed (the page message clears) and `settle(null)` on success; its in-dialog error and focus
logic stay. `InviteForm` source `guests:invite`; `RowButton` source `guests:<op>:<id>` (one per row button; success →
toast, refusal inline; the settle on the action path is what keeps a disable/enable success visible although the
keyed button unmounts when the row re-renders). `ManualRun` refusal under source `manual:start` (stays inline, clears on any later start; `start()` in the
button's `onClick` before `startTransition`, `settle()` after `callGuarded`); the run line is untouched.

#### 2. Share composer and thread picker

**File**: `src/app/items/[id]/share/share-composer.tsx`, `src/app/items/[id]/chat/thread-picker.tsx`

**Contract**: the composer's copy results („Skopiowano Markdown.”, „Skopiowano dla Slacka.”) go through source
`share:copy` (ok → toast; a clipboard failure inline); the draft autosave line and the stream end text stay in the
composer status line; `problem`, `send_lost` and the sent blocks unchanged; the send action calls `start()` so a
previous toast clears. `ThreadPicker` rename/delete errors through source `chat:thread` (inline, clear on next start).

#### 3. Specs

**File**: `tests/e2e/team-summary-share.spec.ts`, `tests/e2e/guest-access.spec.ts`

**Contract**: „Skopiowano Markdown.” and „Skopiowano dla Slacka.” read `toast(page)`; „Szkic zapisany.” stays in
`composer(page).getByRole("status")`; `guest-access` „Zaproszenie wysłane.” reads `toast(page)`.

#### 4. Docs and the seam sweep

**File**: `AGENTS.md`, `context/changes/portal-feedback-overview/change.md`,
`context/changes/portal-feedback-overview/follow-ups/review-fixes.md` (new)

**Contract**: AGENTS.md: the dashboard sentence names `problem-sources.tsx` (problem-only card, link to `/sources`),
and one bullet „Action messages” naming `src/lib/action-message.ts`, `src/components/reading-desk/action-message.tsx`
(`ActionMessageProvider`, `useActionMessage`, `ActionToast` „Wynik akcji”), the rule (ok → toast 5 s, refusals inline,
start clears, latest start wins), what is out of the rule, and `tests/e2e/support/toast.ts`. `change.md` § Portal,
design and copy lists every proposed string (DESIGN-GAPs 1–3). Follow-ups file: one status line per follow-up this
slice fired or closed (`2026-11-23-portal-client-errors` #9 partial and #11, `2026-11-16-portal-sources` #8,
`2026-11-17-filters-prompts-model` #14), each with a `Trigger:` line for what stays open. Sweep: one toast, one reducer,
no second success timer, no leftover per-form success render, no stale comment naming `SourceList` or „wszystkie OK”.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/team-summary-share.spec.ts tests/e2e/guest-access.spec.ts tests/e2e/portal-sources.spec.ts tests/e2e/manual-run.spec.ts tests/e2e/action-skew.spec.ts` green
- Existing unit tests of the touched leaves green; `src/app/dashboard/manual-imports.test.ts` and `usage-imports.test.ts` green (no `src/core` in the client files)
- Seam sweep greps: `setTimeout` for a message only in `action-message.tsx`; `grep -rn "SourceList\|wszystkie OK" src` empty; `grep -rln "useActionMessage" src/app src/components` lists every rule site of research § 1 except the out-of-rule ones
- Deliberate break (`InviteForm` settling its `ok` inline instead of through the hook) turns the moved `guest-access.spec.ts` „Zaproszenie wysłane.” toast assertion red, restored; meta-check recorded (the old page-scoped filter would have stayed green: the move to `toast(page)` is what makes the break visible)
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E 120 + 0

#### Manual Verification:

- [reviewer] Seam sweep: duplicated helpers, stale comments, the AGENTS.md dashboard sentence and the „Action messages” bullet match the code; follow-ups file written
- [visual] `/sources` add success (toast) and refusal (inline), `/guests` invite success and a row action, the share page copy toast, both themes, 1280 and 400 px: the toast never covers the composer's buttons or the form it answers at 400 px
- [human] Owner confirms what stays out of the one rule (PRD FR-018 „jedna zasada w całym portalu”): the login replies, the chat/share/preview stream lines, the manual-run run line, the share draft autosave line and the share sent block

**Implementation Note**: phase commit only on the local gate.

---

## Phase 5: Browser proof of the message rule and the overview

Driver: e2e
Driver why: the risk exists only in a rendered page (live region, timer, cross-form clearing, layout) and Phases 1–4 build the feature.
Full e2e in phase gate: yes

### Overview

No test-plan risk id covers it (`context/foundation/test-plan.md` § 2 lists engine risks #1–#7); the cases carry the
slice ids `portal-feedback PF-E1…PF-E4`. Modelled on `tests/e2e/settings.spec.ts` and `run-and-source-status.spec.ts`.

### Changes Required:

#### 1. Spec

**File**: `tests/e2e/portal-feedback.spec.ts` (new; project `chromium`)

**Contract**: PF-E1 latest wins: on `/settings` a pool save shows „Zapisano pulę.” in the toast, then a filters refusal
(out of range) empties the toast and shows the refusal in the filters card, then a model save clears the filters
refusal and fills the toast. PF-E2 timing: with `page.clock.install()` before `page.goto` a filters save shows the toast text, after
`clock.runFor(4000)` it is still there, after a further `runFor(1500)` the toast has no text and the region is still in
the DOM (`toBeAttached`). The installed clock also ticks in real time, so a 4900/200 split around the 5000 ms boundary
would flake by the real time an assertion takes (plan-review F3); the margins tolerate up to ~1 s of it. PF-E3 an error stays: a filters refusal is still visible after `runFor(10000)`. PF-E4 overview:
`/` shows region „Źródła z problemem” without `SEED_SOURCES.steady`, with failing/empty/never rows, and the link
„Wszystkie źródła” navigates to `/sources`. Each case restores the settings it changed (pattern of `settings.spec.ts`).

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/portal-feedback.spec.ts` green (the 4 PF cases passed; the run also counts the `engine-seed` and `setup` projects)
- Deliberate break (`SUCCESS_MS` set to `Infinity`-like never-expire, then start no longer clearing inline) turns PF-E2 and PF-E1 red, restored; quoted in handoff §3 before the spec is committed
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E 120 + 4

#### Manual Verification:

- [human] With a screen reader (VoiceOver), a settings save is announced once at once and the toast does not take focus; a refusal is announced in its card
- [reviewer] (CI at ship) ci-local e2e: the whole suite green with the new spec — line `120 passed (2.6m)` seen in `scripts/ci-local.sh --log 7d30bfaaa2fbcfbcdee13d73c582df47f8b0ad5c e2e` (regex `^\s+[0-9]+ passed`), expected 124
- [reviewer] (CI at ship) ci-local gate: Vitest green — line `Tests  4204 passed | 4 skipped (4208)` seen in `scripts/ci-local.sh --log 7d30bfaaa2fbcfbcdee13d73c582df47f8b0ad5c gate` (regex `Tests .*[0-9]+ passed`), expected 4233 (4229 before the visual-gate fix `a004af5`, +4 `toastCoversAnchor` rows)

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Phase 1: `src/app/dashboard/dashboard-view.test.ts` (selector, order, cap, all-OK, degraded engine).
- Phase 2: `src/lib/action-message.test.ts` (the whole rule).
- Phase 3: `src/app/shell/action-toast.test.ts` (region present and empty); existing settings tests.

### Integration Tests:

- E2E per phase: the moved assertions (Phases 1, 3, 4) and `tests/e2e/portal-feedback.spec.ts` (Phase 5).

### Manual Testing Steps:

1. On `/settings` save the pool, then submit a filters value out of range: the toast empties, the refusal appears in the filters card.
2. Wait 5 s after a save: the toast is gone; the refusal stays.
3. On `/` with one failing source: only that source is listed, „Wszystkie źródła →” opens `/sources`.

## Performance Considerations

None: one reducer per page, one timer at most.

## Migration Notes

None: client state and a server view only; rollback to the previous image is a plain image swap.

## Autonomous decisions

- **Hybrid rule: success in one toast, refusals inline** `[human-review]` (research recommendation; change.md decision
  5 leaned to the kit's single toast for everything). Rejected: everything in the toast (PRD keeps errors → permanent
  corner overlay at 400 px; field-bound lists lose their field; more spec churn); per-form success regions (the kit
  binds `#toast`). `[human]` row 3.6. Would change it: the owner wanting refusals in the toast too — renderer switch only.
- **„Last action” = latest started action** (an older action's late result is dropped). Rejected: latest settled
  (an earlier, slower action could overwrite the result of the one the user did last). Would change it: the owner
  wanting every error kept even when superseded.
- **Success visible 5000 ms** (PRD „ok. 5 s”; kit 4500 ms). Would change it: the owner picking the kit timing.
- **Share draft autosave stays out of the rule** `[human-review]` (departs from change.md decision 2, which listed „the share
  draft/send result”; with the login replies and stream lines it narrows PRD FR-018 „jedna zasada w całym portalu”,
  `[human]` row 4.8). Why: autosave is not a user action; a toast on every autosave would clear the user's last real
  result. The send result is the stored row's state (research § 1). Copy results are in. Would change it: the owner
  wanting „Szkic zapisany.” as a toast.
- **Overview problem = `failed | empty | never`, order failed, empty, never, cap 5 with „i N więcej”** (change.md
  decision 3; PRD silent on a cap). `[human]` row 1.6. Would change it: the owner's cap or calling `never` noise.
- **Tile adopts the kit sentence „Wszystkie działają poprawnie”** (kit copy bound; no reader of „wszystkie OK”).
  Would change it: the sentence wrapping in the tile at 1280 px (visual row 1.7) → keep the short form in the tile only.
- **New token `--shadow-toast`** rather than a second use of `--shadow-dialog` (AGENTS.md: dialog shadow belongs to
  dialogs). Would change it: the owner merging both into one „raised” token.
- **Provider in `AppShell`, reset on pathname; hook falls back to inline-only outside a provider.** Rejected: a provider
  in the root layout (would reach the login screens, which are out of the rule). Would change it: a signed-in page
  rendered without `AppShell`.
- **`start` in the submit event, `settle` on the action path, focus in a post-commit effect** (plan-review F1).
  Rejected: `start` inside the action (held by the transition, breaks the `guardAction(` scan) and `settle` from an
  effect on the returned state (lost when the keyed `RowButton` unmounts). Would change it: React committing
  in-action updates at once (it does not in 19.3).
- **Follow-up #9 only partly: `sources/messages.ts` `CODE.stale` removed, `thread-picker.tsx` sentence untouched**
  (its shorter announce is read by `action-skew.spec.ts` chat case). Would change it: the owner's wording decision.

## Known risks

- A moved success assertion with a slow step between click and read can miss the 5 s window (Phases 3/4 re-check each
  one; Playwright's default `expect` timeout is also 5 s, but the window starts at settle, not at the click).
- `page.clock` in PF-E2/PF-E3 fakes `setTimeout` for the whole page (Next router included); if the page misbehaves
  under it, scope the install to just before the save and record the change in handoff §3.
- The provider's pathname reset and the Suspense fallbacks (`items/page.tsx`, `items/[id]/page.tsx` render a
  `role={null}` `AppShell` as fallback): fallback and content are never in the DOM together, so one toast exists at a
  time; a fallback-to-content swap remounts the provider (no message can exist yet on a page still loading).

## References

- Research: `context/changes/portal-feedback-overview/research.md`
- Identity and scope: `context/changes/portal-feedback-overview/change.md`
- PRD: `context/foundation/prd-v4.md` FR-017, FR-018
- Kit (read-only): `designs/signal/dist/app/app.js` `toast()`, `overview()`; `dist/app/app.css` `#toast`
- Format example: `context/archive/2026-11-28-guest-access/plan.md`
- Similar implementation: `src/app/settings/form-message.tsx` `FormMessage`; `src/lib/guard-action.ts` `guardAction`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Overview with problem sources only

#### Automated

- [x] 1.1 dashboard-view.test.ts: problem-only rows, order, cap 5 with „i N więcej”, all-OK sentence and link, no card on a degraded engine, tile sentence — 22bc711
- [x] 1.2 run-and-source-status and portal-sources specs green with the new region, steady absent, the link, „Anuluj” POST count 0 — 22bc711
- [x] 1.3 ui-literals green; no SourceList left in src — 22bc711
- [x] 1.4 Deliberate break (OK sources rendered) red then restored, meta-check recorded — 22bc711
- [x] 1.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E 120 + 0 — 22bc711

#### Manual

- [x] 1.6 [human] Owner accepts DESIGN-GAP 1 (title, link, cap, placement, tile sentence) — decyzja właściciela 2026-11-29: DESIGN-GAP 1 przyjęty bez zmian (H-114)
- [x] 1.7 [visual] `/` with problems, all OK, more than 5, engine unavailable; both themes, 1280 and 400 px (plus 1000 px); no empty area — visual gate (reviews/visual-review.md)

### Phase 2: Message rule core

#### Automated

- [x] 2.1 action-message.test.ts: start clears, settle replaces, superseded settle dropped, expire by id, ok 5000 only, toastText, inlineFor, reset — 411a617
- [x] 2.2 action-message.ts imports nothing from src/core — 411a617
- [x] 2.3 Deliberate breaks (superseded settle accepted, expire ignoring id) red then restored, meta-check recorded — 411a617
- [x] 2.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 411a617

### Phase 3: Provider, toast and the settings forms

#### Automated

- [x] 3.1 action-toast.test.ts: one empty toast region „Wynik akcji” inside AppShell for owner and guest — 1380061
- [x] 3.2 Settings unit tests, ui-literals and guard-action scan green — 1380061
- [x] 3.3 settings, usage and action-skew specs green with successes in the toast and refusals card-scoped — 1380061
- [x] 3.4 Deliberate break (ok shown inline, toast never filled) red then restored, meta-check recorded — 1380061
- [x] 3.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E 120 + 0 — 1380061

#### Manual

- [x] 3.6 [human] Owner accepts DESIGN-GAP 2 and 3 (toast name, placement at 1280 and 400 px, no close control, refusals inline) — decyzja właściciela 2026-11-29: DESIGN-GAP 2 i 3 przyjęte: jeden komunikat „Wynik akcji”, bez przycisku zamknięcia, odmowy w formularzu (H-116)
- [x] 3.7 [visual] `/settings` toast, inline refusal, stale notice, recipients refusal list; both themes, 1280 and 400 px (plus 1000 px) — visual gate (reviews/visual-review.md)

### Phase 4: Every other surface, docs and the seam sweep

#### Automated

- [x] 4.1 team-summary-share, guest-access, portal-sources, manual-run and action-skew specs green — e1cc938
- [x] 4.2 Touched leaves' unit tests and the client import scans green — e1cc938
- [x] 4.3 Seam sweep greps: one message timer, no SourceList or „wszystkie OK”, every rule site uses useActionMessage — e1cc938
- [x] 4.4 Deliberate break (InviteForm ok inline) red then restored, meta-check recorded — e1cc938
- [x] 4.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E 120 + 0 — e1cc938

#### Manual

- [x] 4.6 [reviewer] Seam sweep: duplicated helpers, stale comments, AGENTS.md dashboard sentence and Action messages bullet; follow-ups file written — impl-review (reviews/impl-review.md)
- [x] 4.7 [visual] `/sources`, `/guests`, share page toasts and refusals; both themes, 1280 and 400 px; toast never covers the answering form at 400 px — visual gate, fix a004af5 (reviews/visual-review.md)
- [x] 4.8 [human] Owner confirms what stays out of the one rule (login replies, stream lines, manual-run run line, share autosave and sent block) — decyzja właściciela 2026-11-29: wyjątki od jednej zasady przyjęte: odpowiedzi logowania, linie strumieni, linia ręcznego przebiegu, autozapis i blok wysłania (H-122)

### Phase 5: Browser proof of the message rule and the overview

#### Automated

- [x] 5.1 portal-feedback.spec.ts green (4 passed) — 35943bd
- [x] 5.2 Deliberate break (never-expire, start not clearing inline) red then restored, quoted in handoff §3 — 35943bd
- [x] 5.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E 120 + 4 — 35943bd

#### Manual

- [ ] 5.4 [human] VoiceOver: a save announced once at once, focus not moved; a refusal announced in its card
- [x] 5.5 [reviewer] (CI at ship) ci-local e2e whole suite green, regex `^\s+[0-9]+ passed` (seen `120 passed (2.6m)` in the 7d30bfa e2e log), expected 124; seen `124 passed (2.6m)` — CI ci-local@5aff188
- [x] 5.6 [reviewer] (CI at ship) ci-local gate Vitest green, regex `Tests .*[0-9]+ passed` (seen in the 7d30bfa gate log), expected 4233 (4229 before the visual-gate fix `a004af5`, +4 `toastCoversAnchor` rows); seen `Tests  4229 passed | 4 skipped (4233)`, 227 files — CI ci-local@5aff188
