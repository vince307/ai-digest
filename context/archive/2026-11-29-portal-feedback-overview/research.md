---
date: 2026-11-29T01:27:07+0100
researcher: Claude (autonomous run 2026-11-28-m3, research step)
git_commit: d6d4369b0538501832b6d1eda9453c8f2cc749bf
branch: feat/portal-feedback-overview
repository: ai-digest
topic: "S-04 portal-feedback-overview: problem-only sources on „Przegląd” (FR-017) and one after-action message rule (FR-018)"
tags: [research, portal, dashboard, action-messages, toast, e2e, accessibility]
status: complete
last_updated: 2026-11-29
last_updated_by: Claude (autonomous run 2026-11-28-m3)
---

# Research: S-04 `portal-feedback-overview`

**Date**: 2026-11-29T01:27:07+0100 · **Git Commit**: `d6d4369` · **Branch**: `feat/portal-feedback-overview` · **Repository**: ai-digest

## Research Question

From `change.md` (`## Autonomous decisions`, `## Open follow-ups…`, DESIGN-GAPs 1–3) and handoff §5:
(a) one page toast vs. coordinated per-form regions (decision 5); (b) the full list of action-result sites in
`src/app` and every E2E assertion that reads them; (c) the overview grid of `DashboardView` without an empty area
(FR-017); (d) the toast shadow token vs. `--shadow-dialog`; plus the triggered follow-ups, the schema verdict, and
a phase shape for `/10x-plan`.

## Summary

- **Message sites:** 13 client files hold an action result (table §1); 6 of them render through
  `src/app/settings/form-message.tsx` `FormMessage` (8 `FormMessage` regions in 6 settings components), the rest
  have their own region. No shared store exists: each `useActionState` keeps its own state, so a success line stays
  until the same form answers again — exactly the PRD v4 FR-018 „Było”.
- **Recommendation (answers decision 5, DESIGN-GAPs 2 and 3):** one shared client rule (a pure reducer in
  `src/lib/`, a provider mounted by `AppShell`) with **two renderers**: a **success (`tone: "ok"`) goes to one page
  toast** (the kit's `#toast`, `role="status"`, replaced by the next message, hidden after 5 s), a **refusal or error
  (`tone: "warning" | "error"`, and the stale prompt) stays inline in the form's existing region** until the next
  action on the page clears it. Starting any action clears both. This keeps the kit's toast for what the kit toasts
  most („Zapisano…”, „Dodano…”), keeps PRD v4 FR-018's „błąd zostaje” without a permanent corner overlay at 400 px,
  keeps refusals with lists (invalid addresses, partial test mail, add-source warnings) next to the field, and keeps
  every refusal and stale-notice E2E selector unchanged. Only **success** assertions move (13 assertions in 3 specs, table §6, plus 1 optional in `guest-access.spec.ts`).
- **Overview:** replace `src/app/dashboard/source-list.tsx` `SourceList` in the right column by a full-width
  problem-sources card under the two-column row (the kit's `overview()` places its full-width panel „Na początek”
  there); the two-column row becomes `RunSummary` + `QueueSentences` exactly as the kit's `two-col`. Problem =
  `failed | empty | never` (decision 3, same predicate as `SourcesTile`). 2 specs change (`run-and-source-status`,
  `portal-sources`).
- **Shadow:** the kit's toast uses `var(--shadow)`, whose two values are byte-equal to the repo's `--shadow-dialog`
  (`designs/signal/dist/app/tokens.css` `--shadow`; `src/app/globals.css` `--shadow-dialog`). AGENTS.md says
  „`--shadow-dialog` belongs to dialogs only”; recommend a new role token `--shadow-toast` with the same values in
  `:root, .light` and `.dark`, published in `@theme inline`, and the AGENTS.md sentence extended to the toast.
- **Schema:** no store, migration, journal word, wrapper/`ad-ops-root` parser or `deploy/` change (checked: every
  site below is client state; the Server Actions and their `portal:` lines are untouched). Change.md decision 6 holds.

## Detailed Findings

### 1. Inventory of action-result sites (`src/app`, `src/components`)

Found by `grep` for `role="status"|role="alert"|aria-live` and for `useActionState|guardAction|callGuarded` over
`src/app` and `src/components` (non-test files). „Rule?” is the recommended treatment.

| # | Site (file · symbol) | Action | Rendered today | E2E readers | Rule? |
|---|---|---|---|---|---|
| 1 | `src/app/settings/filters-form.tsx` `FiltersForm` | `saveFiltersAction` via `guardAction(…, settingsFail)` | `FormMessage` in `FormFooter`: `div role="status" aria-live="polite"`, empty until answered; `code: "stale"` → `StalePageNotice` (`role="alert"`) in its place | `settings.spec.ts`: `card.getByRole("status")` „Wartość poza dozwolonym zakresem.” (warning), „Zapisano filtry.” ×2 (ok) | yes |
| 2 | `src/app/settings/model-form.tsx` `ModelForm` | `setModelAction` | `FormMessage` | none found | yes |
| 3 | `src/app/settings/pool-form.tsx` `PoolForm` | `savePoolAction` | `FormMessage` | `usage.spec.ts` `poolCard(page).getByRole("status")` „Zapisano pulę.” (ok) | yes |
| 4 | `src/app/settings/prompt-editor.tsx` `PromptEditor` | `savePromptAction`, `resetPromptAction` (two `useActionState`) | **two** `FormMessage` regions in one card (save, reset) | `settings.spec.ts` `card.getByRole("status").filter({hasText})` „Zapisano nową wersję promptu.”, „Przywrócono domyślny prompt.” (ok); `action-skew.spec.ts` `card.getByText(<stale sentence>)` | yes |
| 5 | `src/app/settings/version-list.tsx` `VersionList` | `restorePromptAction` | `FormMessage` | `settings.spec.ts` „Przywrócono wybraną wersję” (ok, filtered status) | yes |
| 6 | `src/app/settings/recipients-form.tsx` `RecipientsForm` | save, reset, test mail (three `useActionState`; `last` picks save vs reset) | two `FormMessage` (save/reset shared via `shown`; test mail with `data-test-mail-status`) | `settings.spec.ts`: `getByRole("status").first()` „Niepoprawne: nope” (warning), „Zapisano.” ×2, „Przywrócono adres z serwera.” (ok); `[data-test-mail-status]` „Najpierw zapisz adresy” (warning), „Przekazano do wysyłki” (ok: `actions.ts` `sendTestMailAction` `case "sent"` → `tone: "ok"`), partial „Serwer SMTP odrzucił część adresów…” (warning) | yes |
| 7 | `src/app/sources/add-source-form.tsx` `AddSourceForm` | `addSourceAction` | own `div role="status" aria-live="polite"`; `messageLines` (code line + one muted line per warning); stale → `StalePageNotice` inside it | `portal-sources.spec.ts` `message(page)` = `region "Dodaj źródło"` → status, refusals only (warning); no success assertion found | yes |
| 8 | `src/components/reading-desk/confirm-delete.tsx` `ConfirmDelete` (callers `src/app/sources/remove-source.tsx`, `src/app/guests/guest-actions.tsx` `RemoveGuest`) | `removeSourceAction`, `removeGuestAction` | error `p role="alert"` inside the dialog; success: no message, focus to `afterDelete()` target | `portal-sources.spec.ts` focus on heading; `action-skew.spec.ts` stale text in `alertdialog` | partial: a confirmed delete **clears** the page message (FR-018 „nowa akcja zastępuje”); its in-dialog error stays as is (change.md decision 2) |
| 9 | `src/app/guests/invite-form.tsx` `InviteForm` | `inviteGuestAction` | own status region, one `<p>` | `guest-access.spec.ts` `page.getByRole("status").filter({hasText: "Zaproszenie wysłane."})` (ok; page-scoped, so a toast still matches) | yes |
| 10 | `src/app/guests/guest-actions.tsx` `RowButton` (×N per row) | reinvite / disable / enable | **one** status region per row button | `guest-access.spec.ts` clicks „Wyłącz”/„Włącz”, asserts row state, not the message | yes |
| 11 | `src/app/dashboard/manual-run.tsx` `ManualRun` | `startManualRun` via `callGuarded` | `refusal` `p.text-warning` (no role); `stale` → `StalePageNotice`; separate run line `p role="status" aria-label="Ręczny przebieg"` | `manual-run.spec.ts` `other.getByText(REQUEST_REFUSAL_COPY.busy)`; `statusLine(page)` | refusal: yes (error class, stays). Run line: **out** (live progress, decision 2) |
| 12 | `src/app/items/[id]/share/share-composer.tsx` `ShareComposer` | autosave `saveDraftAction`, `copy()` (clipboard, no action), `sendAction`, stream | one `p role="status" aria-live="polite"` mixing stream end text (`onEnd` `endText`), „Szkic zapisany.”/`DRAFT_NOT_SAVED`, „Skopiowano Markdown./dla Slacka.”; `problem` `p#share-problem role="alert"`; `send_lost` `role="alert"`; sent block `div role="status"` from the stored row | `team-summary-share.spec.ts` `composer(page).getByRole("status")` „Szkic zapisany.”; `area.getByRole("status").filter({hasNotText: "Przekazano"})` „Skopiowano…” ×2; `composer.getByRole("alert")` „Niepoprawne adresy…” | copy + autosave results: yes (ok → toast); `problem`, `send_lost`, stale: errors, stay inline; the sent/uncertain blocks are **state of the stored row**, out; stream text: out |
| 13 | `src/app/items/[id]/chat/thread-picker.tsx` `ThreadPicker` | rename/delete thread (`useActionState`) | error `p.text-destructive` (no role); stale → `StalePageNotice` | `action-skew.spec.ts` (chat pane stale) | errors only: stays inline; clears on next action |

Out of the rule (change.md decision 2, confirmed in code): `src/app/items/[id]/chat/chat-pane.tsx` stream status
(„Odpowiedź gotowa.”, read by `item-chat.spec.ts`, `usage.spec.ts`, `plan-reading.spec.ts`,
`team-summary-share.spec.ts`), `src/app/settings/preview-pane.tsx` stream status („Podgląd gotowy…”,
`settings.spec.ts`), `src/app/dashboard/run-summary.tsx` `Card role="status"` („Ostatnie przebiegi”),
`src/app/items/items-view.tsx` count status (`items.spec.ts`, `seed.spec.ts`, `signal-portal.spec.ts`),
`src/app/login/login-form.tsx` and `login/verify/confirm-form.tsx` (`auth.setup.ts`,
`portal-boundary.anon.spec.ts`, `guest-access.spec.ts` lines on the login reply). The login screens render outside
`AppShell`, so a provider in `AppShell` cannot reach them anyway.

`guardAction` (`src/lib/guard-action.ts`) wraps every `useActionState` action (scan `src/app/guard-action-scan.test.ts`);
`callGuarded` / `reportActionFailure` serve the direct calls (manual run, share composer). It is the seam for the
failure path only: it returns the form's own state. The success timer and „latest wins” need the new shared piece;
`guardAction` itself does not change (its `onFail` keeps producing `code: "stale" | "failed"`).

### 2. Accessibility and focus

- Live regions announce reliably only when the region is in the DOM before its text changes. Today's regions are
  mounted empty (`FormMessage`, `AddSourceForm`, `InviteForm`, `RowButton`), which is correct. The kit's toast uses
  `hidden` (`designs/signal/dist/app/app.js` `toast()`); a `hidden` region is removed from the accessibility tree, so
  the repo's toast should stay mounted and hide visually (or by emptying its text), not by `hidden`, to keep PRD v4
  FR-018 „od razu ogłaszany czytnikowi ekranu”.
- Roles: keep inline refusal regions `role="status"` (polite; the user just acted, focus stays at the form) so the
  refusal selectors stay; `role="alert"` stays where it is today (`StalePageNotice`, share `problem`/`send_lost`,
  `ConfirmDelete` error, login errors). The toast is `role="status"` (kit `index.html` `#toast`; DESIGN.md
  § Responsywność „statusy zapisu ogłaszane przez role=status”) with an accessible name for selectors (proposal
  „Wynik akcji”, DESIGN-GAP 2 copy) and `aria-atomic="true"`.
- The toast must not take focus (follow-up `2026-11-23-portal-client-errors` #11). That follow-up **fires** if the
  plan edits the settings submit buttons: the buttons are `disabled={pending}`, so focus drops to `<body>` after any
  answer. The shared hook is the cheap place to fix it: when the action settles and `document.activeElement` is
  `body`, focus the form's submit button again.
- No close control is needed on the toast under the recommendation (it holds successes only, which time out), which
  answers DESIGN-GAP 2's second half; the narrow-screen placement (kit: bottom-right 25 px, `max-width: calc(100% -
  50px)`) still needs a `[human]` acceptance row at 400 px.

### 3. Why not the single toast for everything (change.md decision 5 lean)

- PRD v4 FR-018 keeps errors; a toast that never times out sits in the corner over content until the next action
  (at 400 px it covers the bottom of forms and the composer's buttons). The kit hides refusals after 4.5 s, which the
  PRD rejects (decision 4).
- Several refusals are field-bound and long: recipients `recipientsText(code, invalid)` lists the refused addresses,
  test-mail partial lists rejected addresses, `messageLines` adds warning lines, `StalePageNotice` carries an
  „Odśwież” button. Moving them to a corner detaches them from the field (DESIGN-GAP 3).
- E2E cost: a full toast would move the 13 success assertions plus the refusal ones (`settings.spec.ts` range and
  recipients refusals, test-mail refusals, `portal-sources.spec.ts` `message(page)`) and the stale-notice selectors in
  `action-skew.spec.ts`; the recommendation moves only the success ones.
- Why not per-form regions for successes too: the kit binds `#toast`, and with one toast „only the last success” is
  structural. Rejecting the kit for successes needs a reason the code does not give.
- What would change the answer: the owner wanting refusals in the toast too (kit fidelity) → the reducer is the same,
  only the renderer switch flips.

### 4. Overview (FR-017)

- Today `src/app/dashboard/dashboard-view.tsx` `DashboardView`: `grid items-start gap-4 nav:grid-cols-2` with
  `RunSummary` left and `QueueSentences` + `SourceList` right; `SourceList` (`src/app/dashboard/source-list.tsx`) renders
  every `SourceState` as `SourceRow` inside `Card title="Źródła" id="sources"`. With N sources the right column
  grows and the left leaves an empty area (PRD v4 FR-017 „Było”).
- Kit `designs/signal/dist/app/app.js` `overview()`: `two-col` = „Ostatnie przebiegi” + „Kolejka”; then a full-width
  `section.panel` „Na początek” with a header link „Otwórz archiwum →”; metric „Aktywne źródła” detail „Wszystkie
  działają poprawnie”. The kit has no sources panel on the overview.
- Recommendation: `two-col` = `RunSummary` + `QueueSentences` (as the kit); a new full-width card below it
  (DESIGN-GAP 1: title proposal „Źródła z problemem”, header link „Wszystkie źródła →” to `/sources` in the kit's
  header-link style) listing only `failed | empty | never` sources with the existing `SourceRow` `layout="compact"`;
  all-OK → one sentence „Wszystkie działają poprawnie” (kit copy) plus the link. „Does not grow with the number of
  sources” (FR-017): cap the list (proposal 5 rows, then „i N więcej” in the link line); the PRD is silent on a cap —
  recommend 5, `[human]` acceptance. Keep `id="sources"` only if something links to it: no `href="#sources"` exists in
  `src` (grep), so the card id may change; the card's accessible name must not stay „Źródła” (it would collide with the
  nav link name in `portal-sources.spec.ts` `getByRole("link", { name: "Źródła" }).first()` — a region is not a link,
  but `run-and-source-status.spec.ts` and `portal-sources.spec.ts` read `region "Źródła"` on `/` and both change anyway).
- `SourcesTile` keeps its counts; whether its all-OK detail adopts the kit sentence „Wszystkie działają poprawnie”
  instead of „wszystkie OK” is a plan choice (kit copy is bound; no spec reads „wszystkie OK”: grep over `tests/e2e`).
- Engine `busy|unavailable`: today the right column shows `EngineState`; keep that card in the row and render no
  problem card (no data).

### 5. Shadow token

`src/app/globals.css`: `--shadow-dialog: 0 16px 50px #36234508` (light), `#00000018` (dark); kit
`tokens.css` `--shadow` has the same two values; kit `app.css` `#toast { box-shadow: var(--shadow) }`. Recommend
`--shadow-toast` (same values) so `--shadow-dialog` keeps its single owner; `scripts/ui-literals.test.ts` forbids a
literal in the view. `designs/signal/DESIGN.md` § Hierarchia: „cień rezerwujemy dla dialogu i komunikatu”.

### 6. E2E specs that change (by phase)

| Spec | Lines (by assertion) | Why |
|---|---|---|
| `tests/e2e/settings.spec.ts` | „Zapisano filtry.” ×2, „Zapisano nową wersję promptu.”, „Przywrócono wybraną wersję”, „Przywrócono domyślny prompt.”, „Zapisano.” ×2, „Przywrócono adres z serwera.”, test mail „Przekazano do wysyłki” | success → toast |
| `tests/e2e/usage.spec.ts` | „Zapisano pulę.” | success → toast |
| `tests/e2e/team-summary-share.spec.ts` | „Szkic zapisany.”, „Skopiowano Markdown.”, „Skopiowano dla Slacka.” | success → toast; stream status stays in composer |
| `tests/e2e/guest-access.spec.ts` | „Zaproszenie wysłane.” is page-scoped `getByRole("status").filter` | still matches a toast; tighten to the toast locator for readability (optional) |
| `tests/e2e/run-and-source-status.spec.ts` | `region "Źródła"` lists `SEED_SOURCES.steady` „OK” | OK row leaves the overview; assert it absent and the three problem rows present |
| `tests/e2e/portal-sources.spec.ts` | `page.goto("/")` `region "Źródła"` steady visible / removable gone | steady (OK) is no longer listed; `removable` has no health row (`tests/e2e/support/engine-seed.ts` records `source_health` for steady, failing and empty only) so it is a `never` problem row before removal; assert it gone after. Follow-up `2026-11-16-portal-sources` #8 F6 fires on this edit: count `next-action` POSTs for „Anuluj” |
| unchanged | `action-skew.spec.ts` (stale stays inline), `manual-run.spec.ts` (refusal stays inline, run line out), `portal-sources.spec.ts` `message(page)` refusals, settings refusals, `item-chat.spec.ts`, login specs | — |

Timing: Playwright's default `expect` timeout is 5 s (`playwright.config.ts` sets none); a success shown for 5 s
is read by an assertion issued right after the click. The success assertions found by grep sit next to their
click in the lines read; the plan must re-check each one it moves for a slow step between click and assertion. One new spec should prove disappearance with `page.clock` (Playwright clock),
not with a real 5 s wait. A support helper `toast(page)` in `tests/e2e/support/` keeps specs readable.

### 7. Triggered follow-ups (verified)

- `2026-11-17-filters-prompts-model` #14: **closed in code** — `filters-form.tsx` `FiltersForm` is controlled
  (`minText`/`ageText` `useState`, the `seen` re-sync). Mark closed in the plan.
- `2026-11-16-portal-sources` #11 F9 / `2026-11-22-signal-portal-settings` #2 „`not_listed` no revalidate”: **already
  done** — `src/app/sources/actions.ts` `removeSourceAction` revalidates on `not_listed` (and
  `2026-11-23-portal-client-errors` #1 records it). Remaining part (YAML mapping in `src/core/status/sources.ts`) is
  not triggered.
- `2026-11-23-portal-client-errors` #9 F6 (skew sentence in three places): ride-along recommended — `StalePageNotice`
  becomes the one owner; `src/app/sources/messages.ts` `CODE.stale` is dead weight once the stale branch renders the
  notice (it already does in `AddSourceForm`), `thread-picker.tsx` keeps its shorter announce or uses the notice.
- `2026-11-23-portal-client-errors` #11 (focus to `<body>`): fires; fix in the shared hook (§2).
- `2026-11-28-plan-usage-meter` #11, `2026-11-28-guest-access` #4/#7: not fired (no `usage-card.tsx`, no nav edit).

## Code References

- `src/app/settings/form-message.tsx` `FormMessage`, `FormFooter` — the settings status line and stale switch
- `src/app/settings/fail.ts` `settingsFail` — `stale|failed` state on a throw
- `src/lib/guard-action.ts` `guardAction`, `callGuarded`, `reportActionFailure`
- `src/components/ui/stale-page-notice.tsx` `StalePageNotice` — `role="alert"`, skew sentence + „Odśwież”
- `src/components/reading-desk/confirm-delete.tsx` `ConfirmDelete` — in-dialog error, `afterDelete` focus
- `src/components/reading-desk/app-shell.tsx` `AppShell` — server component, wraps every signed-in page (mount point for the provider/toast)
- `src/app/dashboard/dashboard-view.tsx` `DashboardView`, `SourcesTile`; `src/app/dashboard/source-list.tsx` `SourceList`
- `src/core/status/dashboard.ts` `toSourceState` (`ok|failed|empty|never`)
- `src/app/settings/actions.ts`, `src/app/sources/actions.ts`, `src/app/guests/actions.ts` — tone per result (`ok` success, `warning` refusals, `error` failures)
- `designs/signal/dist/app/app.js` `toast()`, `overview()`; `dist/app/index.html` `#toast`; `dist/app/app.css` `#toast` (read-only)

## Architecture Insights

- Message state is per `useActionState`; the shared piece sits beside it, not inside `guardAction`: a pure reducer
  (`src/lib/action-message.ts`: `start(source)`, `settle(source, {tone, text|code})`, `expire(id)`, policy „ok → 5000
  ms, else stays”) is Vitest-testable (`vitest.config.ts` includes `src/lib/**`), client-safe (no `src/core`).
- A provider (client leaf) inside `AppShell` holds the reducer; forms call a hook (`useActionMessage(source)`) that
  reports start/settle and returns whether their inline region shows the current refusal. One provider per page is
  enough: `AppShell` is rendered by each page, and a navigation clears the message (acceptable: „wynik ostatniej
  akcji” is about the page in front of the user).
- `scripts/ui-literals.test.ts` and `src/app/guard-action-scan.test.ts` keep applying; no new route, so
  `role-guard-scan.test.ts` is unaffected.

## Historical Context (from prior changes)

- `context/archive/2026-11-23-portal-client-errors/` — introduced `guardAction`, `StalePageNotice`, follow-ups #9/#11.
- `context/archive/2026-11-16-portal-sources/` — `AddSourceForm` region, DESIGN-GAP 10 copy, follow-up #8.
- `context/archive/2026-11-22-signal-portal-settings/` — `FormFooter`, card-scoped status regions (gate shots).
- `context/archive/2026-11-28-guest-access/` — `InviteForm`, `RowButton` per-row regions.

## Related Research

Not applicable beyond the archived changes above.

## Open Questions (for `/10x-plan`, none blocks)

- DESIGN-GAP 1: card title, link text, row cap (proposals above) — `[human]` acceptance.
- DESIGN-GAP 2: toast accessible name and 400 px placement — `[human]` acceptance.
- DESIGN-GAP 3: resolved by the recommendation (refusals inline) — `[human-review]` because the kit toasts refusals.
- Whether `SourcesTile` adopts „Wszystkie działają poprawnie” (kit copy) — plan choice.

## Proposed phase shape (5 coarse phases)

1. **Overview problem-sources card** — `impl`; touches rendered UI (`/`). `DashboardView` grid, new card, `SourcesTile`
   copy choice; unit test in `dashboard-view.test.ts`; update `run-and-source-status.spec.ts` and the `/` part of
   `portal-sources.spec.ts` (+ follow-up #8 POST count). Full e2e in gate: yes.
2. **Message rule core** — `tdd`; no UI. `src/lib/action-message.ts` reducer + timer policy (fake timers), latest wins,
   start clears, ok expires at 5000 ms, warning/error/stale stay. Full e2e: no.
3. **Provider, toast and settings forms** — `impl`; rendered UI (`/settings`, shell). Provider + toast in `AppShell`,
   `--shadow-toast` token, `useActionMessage` hook with the focus fix (#11), `FormMessage` shows refusals only;
   six settings components; update `settings.spec.ts`, `usage.spec.ts`, add `tests/e2e/support` toast helper. Full e2e: yes.
4. **Remaining surfaces + docs** — `impl`; rendered UI (`/sources`, `/guests`, `/`, share page, chat pane). `AddSourceForm`,
   `ConfirmDelete` clear-on-confirm, `InviteForm`, `RowButton`, manual-run refusal, share composer copy/autosave split
   from the stream line, thread-picker; skew sentence ride-along (#9); update `team-summary-share.spec.ts`
   (+ optional `guest-access.spec.ts`); AGENTS.md (dashboard card, message rule, toast, `--shadow-toast`), DESIGN-GAP
   notes in `change.md`. Full e2e: yes.
5. **FR-018 / FR-017 browser risks** — `e2e`. New spec: latest-wins across two settings cards, success gone after 5 s
   (`page.clock`) and announced via `role="status"`, refusal stays until the next action, overview shows only problem
   sources and the link reaches `/sources`. Full e2e: yes.
