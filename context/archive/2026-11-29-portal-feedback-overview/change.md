---
change_id: portal-feedback-overview
title: „Przegląd” tylko ze źródłami z problemem i jedna zasada komunikatu po akcji
status: archived
created: 2026-11-29
updated: 2026-11-29
archived_at: 2026-11-29T02:38:57Z
---

## Notes

Roadmap slice S-04 of milestone M-3 „Otwarcie na ludzi z zewnątrz” (`context/foundation/roadmap.md` `### S-04`),
PRD v4 FR-017 and FR-018 (`context/foundation/prd-v4.md`; `context/foundation/prd.md` is v1 and not the current PRD).
Outcome: the owner sees on „Przegląd” only the sources with a problem (or „wszystkie działają”) plus a link to
„Źródła”; after any portal action only the result of the last action is shown, a success disappears after about 5 s.

Run `2026-11-28-m3`, branch `feat/portal-feedback-overview` cut from `main` at `f032a26` (merge of #136, S-02
`guest-access`). HOW FAR: full ship (profile § 5). Not an M-1/M-2 slice: archived M-1/M-2 follow-ups also say
„S-04” (M-2 S-04 was item chat); those triggers are not this slice (table below). No `lessons.md` exists in the
foundation folder (nothing to apply).

## Source

- PRD v4 FR-017 (must-have, modified): „Przegląd” shows only the sources with a problem (or „wszystkie działają”) and a
  link to the full list on „Źródła”; the section does not grow with the number of sources and leaves no empty area
  beside it. Was: every source in the right column, an empty area under the shorter left one.
- PRD v4 FR-018 (must-have, modified): after an action the portal user sees only the result of the last action; a new
  action replaces the old message at once; a success disappears after about 5 s and is announced to a screen reader at
  once; an error stays; one rule across the whole portal. Was: a success line stayed until the same form was submitted
  again, also after another action.
- Socrates notes in the PRD: the full list already lives on `/sources` (decided: overview shows problems + link,
  owner 2026-11-28); „a disappearing success can be missed” (decided: ~5 s plus an immediate screen-reader
  announcement; errors stay).

## Claims checked against the repo (2026-11-29, branch at `f032a26`)

| Roadmap claim (plan-time) | Repo now | Correction |
|---|---|---|
| „Prerequisites: —”, parallel with S-01/S-02 | S-01 and S-02 shipped. S-02 added `/guests` (`src/app/guests/invite-form.tsx` `InviteForm`, `guest-actions.tsx` `RowButton` with **one status region per row button**, `messages.ts` `guestMessage`), a guest role and `AppShell role` | Sharpened: `/guests` is one more surface under the message rule; its per-row status lines are the clearest „old message stays after another action” case. The dashboard stays owner-only (`requireOwner`), so the overview part has no guest variant. |
| „Przegląd” shows all sources in the right column | `src/app/dashboard/dashboard-view.tsx` `DashboardView`: grid `nav:grid-cols-2`, left `RunSummary`, right `QueueSentences` + `src/app/dashboard/source-list.tsx` `SourceList` (`Card title="Źródła" id="sources"`, every `SourceState` as a compact `SourceRow`) | Confirmed. `SourcesTile` („Aktywne źródła”) already counts `failed`+`empty` („N z błędem”) and `never` („N bez sprawdzenia”) and says „wszystkie OK” only when both are 0. |
| „only sources with a problem” — what a problem is | `SourceStateWord` = `ok | failed | empty | never` (`src/core/status/dashboard.ts` `toSourceState`) | Decided below (decision 3): a problem is every state but `ok` (`failed`, `empty`, `never`), the same rule `SourcesTile` uses. |
| „one message rule for all portal forms”, „small logic change, wide view surface” | No shared rule exists. Each form owns its live region: `src/app/settings/form-message.tsx` `FormMessage` (6 settings forms: filters, model, pool, prompt editor, version list, recipients + test mail), `src/app/sources/add-source-form.tsx` `AddSourceForm` (inline region), `src/app/guests/invite-form.tsx`, `guest-actions.tsx` `RowButton` ×N, `src/app/dashboard/manual-run.tsx` (refusal line beside the run status), `src/app/items/[id]/share/share-composer.tsx` („Szkic zapisany.”, send result). `ConfirmDelete` (`src/components/reading-desk/confirm-delete.tsx`) shows its error inside the dialog and nothing on success. Every `useActionState` action goes through `src/lib/guard-action.ts` `guardAction` (enforced by `src/app/guard-action-scan.test.ts`) | Confirmed and sized: about 12 call sites in 5 folders; the stale-deploy notice (`src/components/ui/stale-page-notice.tsx` `StalePageNotice`) is an error-class message and must stay. `guardAction` is the natural seam only for failures; the success timer and „latest wins” need a shared client piece (research). |
| „Risk: … mała zmiana logiki” | The E2E suite asserts success text inside **card-scoped** status regions: `tests/e2e/settings.spec.ts` (`card.getByRole("status")` „Zapisano filtry.”, „Zapisano nową wersję promptu.”, …), `usage.spec.ts` („Zapisano pulę.”), `portal-sources.spec.ts` (`region "Dodaj źródło"` → status), `guest-access.spec.ts` („Zaproszenie wysłane.”), `team-summary-share.spec.ts` („Szkic zapisany.”), `run-and-source-status.spec.ts` (dashboard `region "Źródła"` lists the `steady` OK source) | Sharpened: a global toast moves every one of these selectors, and the overview change removes the OK row the dashboard spec asserts; both must be updated in the same phase (run contract). A ~5 s success also makes late assertions racy (check each `toContainText` follows the click directly). |
| Unknowns: — | The kit gives a toast but disagrees with the PRD on two points (below) | Two decisions recorded (4, 5). |

## Portal, design and copy (profile § 6, `designs/signal/` read-only)

- **Bound kit view — the toast.** `designs/signal/dist/app/index.html` `#toast` (`role="status"`, one per app, fixed
  bottom-right, `surface-raised`, `border-strong`, radius 10 px, 12 px text, `box-shadow`), driven by
  `designs/signal/dist/app/app.js` `toast()`: a new message replaces the text and restarts one timer
  (`clearTimeout`), hidden after 4500 ms. `designs/signal/DESIGN.md` § Hierarchia: „cień rezerwujemy dla dialogu i
  komunikatu”; § Responsywność: „statusy zapisu ogłaszane przez role=status”. Kit differences from the PRD: the kit hides
  **every** message (also refusals) after 4.5 s; the PRD keeps errors and says „ok. 5 s”. PRD wins (decision 4).
  `AGENTS.md` says `--shadow-dialog` belongs to dialogs only: a toast shadow is a new token or the dialog token's second
  use, decided in plan (tokens rule: a new value is a new token in `src/app/globals.css`).
- **Bound kit view — overview.** `designs/signal/dist/app/app.js` `overview()` and `designs/signal/screenshots/overview-dark.jpg`
  / `overview-light.jpg`: the two-column row holds only „Ostatnie przebiegi” and „Kolejka”; **the kit has no sources
  panel on the overview**; the metric „Aktywne źródła” reads „Wszystkie działają poprawnie” (kit copy key, bound for the
  all-OK state; the repo tile says „wszystkie OK” today — the plan decides whether the tile adopts the kit sentence too).
- **Kit copy bound:** „Wszystkie działają poprawnie” (all-OK); the kit's toast mechanism (no copy). Existing result
  sentences stay word for word (`src/app/settings/copy.ts` `FORM_TEXT`, `src/app/sources/messages.ts` `CODE`,
  `src/app/guests/messages.ts` `CODE`, manual-run and share copy).
- **DESIGN-GAPs (never invented as kit copy; proposals with a `[human]` acceptance row in the plan):**
  1. the overview problem-sources card: title, the link text to `/sources` (proposal „Wszystkie źródła →”, in the
     kit's link style „Otwórz archiwum →”), and its place in the grid so no empty area remains (FR-017);
  2. the toast placement on narrow screens (kit: bottom-right 25 px, `max-width: calc(100% - 50px)`; no mobile shot)
     and whether an error toast gets a close control (the kit has none; PRD keeps errors);
  3. whether inline field-level refusals (e.g. filters `out_of_range` under the form) stay inline or move to the toast
     (the kit toasts its refusals too: „Podaj adres HTTP lub HTTPS.”).
- Reuse: `src/components/reading-desk/` (`Card`, `SourceRow` `layout="compact"`, `StatTile`), `src/components/ui/`
  (`StalePageNotice`), `src/lib/guard-action.ts`; no new component dir.

- **Proposed strings (DESIGN-GAPs 1-3, run 2026-11-28-m3; `[human]` rows 1.6, 3.6, 4.8 of the plan):**
  1. overview card title „Źródła z problemem”, link „Wszystkie źródła →” (to `/sources`), overflow „i N więcej” after 5 rows,
     tile sentence „Wszystkie działają poprawnie”;
  2. the toast: accessible name „Wynik akcji”, bottom-right from 800 px and full width at the bottom below it, no close
     control, `--shadow-toast`;
  3. refusals, warnings and the stale notice stay inline in their own form; only successes are toasted; the share
     draft autosave line, the stream lines, the manual-run run line, the login replies and the share sent block stay out.
  Result sentences are unchanged (`FORM_TEXT`, sources and guests `CODE`, share copy); sources `CODE.stale` is gone
  (the stale page shows `StalePageNotice`).

## Migration

**None expected** (profile § 4). FR-017 is a view over the existing `SourceState` from `readEngineStatus`; FR-018 is
client state. No store, no migration track, no journal word, no wrapper or `ad-ops-root` parser touched; no
`deploy/` reinstall.

## Open follow-ups whose Trigger names this slice

No archived follow-up names M-3 S-04 or `portal-feedback-overview`. Every `Trigger: S-04` in
`context/archive/*/follow-ups/review-fixes.md` is an M-1/M-2 S-04 (`2026-11-07-first-video-fetch`,
`2026-11-08-vps-agent-ops`, `2026-11-12-db-offsite-backup`, `2026-11-10-video-transcripts`, `2026-11-13-item-browse-and-page` #9,
`2026-11-13-portal-readiness-classify`, `2026-11-16-team-summary-share` „S-04 row 5.7”) and is not this slice. File-edit
triggers that fire if the plan edits the named file:

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-23-portal-client-errors` #9 F6 — the skew sentence duplicated in `stale-page-notice.tsx`, `sources/messages.ts` `CODE.stale`, `thread-picker.tsx` | the owner's wording decision, or a new route | **Not fired** by its trigger, but the shared message piece is the natural single owner of the skew sentence: **ride-along candidate**, plan decides (cheap, same surface). |
| `2026-11-23-portal-client-errors` #11 — focus falls to `<body>` after a pending save on `/settings` | the next edit of a settings form's submit button | **Fires if** the plan edits the submit buttons (likely when moving messages). In scope then: keep focus on the button/form after the answer; the toast must not steal focus. |
| `2026-11-17-filters-prompts-model` #14 — refused filters value reset under the message | the next edit of `src/app/settings/filters-form.tsx` | **Fires if** `filters-form.tsx` is edited. The form is now controlled (`minText`/`ageText` `useState`), so it looks closed in code: research confirms and marks it closed. |
| `2026-11-16-portal-sources` #11 F9 / `2026-11-22-signal-portal-settings` #2 — `logEvent` dedup, `not_listed` no revalidate, duplicated YAML mapping | the next edit of `src/app/sources/` (or `actions.ts`) | **Fires if** `src/app/sources/` is edited (`add-source-form.tsx` will be). Scope: only the client-visible part (`not_listed` revalidate, focus after delete) rides along; the `logEvent`/YAML server leftovers stay open unless `actions.ts` is edited. |
| `2026-11-16-portal-sources` #8 F6 — `portal-sources.spec.ts` „Anuluj” red only as a timeout | the next edit of `portal-sources.spec.ts` or `confirm-delete.tsx` | **Fires** (the spec's message selector moves): count `next-action` POSTs in the same edit. |
| `2026-11-22-signal-portal-settings` #6 — `ConfirmDelete` trigger variant | a second caller | Already two callers (S-02 `RemoveGuest`) and both use the quiet variant; not needed here. Not in scope. |
| `2026-11-28-plan-usage-meter` #11 — „Dziś” tile wraps | the next edit of `usage-card.tsx` (or a dashboard UI pass) | **Not fired** unless the plan edits `usage-card.tsx`; the overview change touches `dashboard-view.tsx`/`source-list.tsx` only. |
| `2026-11-28-guest-access` #4 (owner nav empty while `/items` streams), #7 („Goście” off-screen at 400 px) | S-03, a new owner nav link | Not fired (no nav link added). |

## Autonomous decisions

1. **Next step `/10x-research portal-feedback-overview`, not the skill default `/10x-plan`.** Chosen: research (fixed by
   the step prompt; the message architecture — one page toast vs. coordinated per-form regions — the ~12 call sites,
   the E2E selector cost and the overview grid are open). Rejected: `/10x-plan` (shape of the shared piece unknown),
   `/10x-frame` (framing is the PRD's own, owner-decided). Would change it: the shared piece already settled on disk.
2. **Scope of FR-018 „one rule across the portal”: every result of a user-initiated Server Action** — the settings forms,
   add source, the guest invite and row actions, the manual-run start refusal, the share draft/send result. **Out:** live
   progress lines that are not an action result (the chat/share/preview stream status „Odpowiedź gotowa.”, the
   manual-run run-status line `role="status" aria-label="Ręczny przebieg"`, the items count), errors inside
   `ConfirmDelete` (they stay in the dialog until it closes), and the login screens (`/login` „link jest już w drodze”
   must stay until the mail is read; `tests/e2e/auth.setup.ts` asserts it). `[human-review]` (the PRD says „w całym
   portalu”; the login exclusion and the stream lines are this run's reading). Would change it: the owner wanting the
   chat stream status or the login reply under the same timer.
3. **Overview „problem” = every state but `ok`** (`failed`, `empty`, `never`), the rule `SourcesTile` already applies
   („wszystkie OK” only when none is failed, empty or never). All-OK shows one sentence plus the link; the list never
   shows an OK source. Rejected: `failed`+`empty` only (a never-checked source would vanish from both the tile's warning
   and the list). Would change it: the owner calling „Jeszcze nie sprawdzono” noise for a freshly added source.
4. **PRD over kit on timing and errors:** success hides after 5 s (PRD „ok. 5 s”; kit 4.5 s), a refusal/error stays
   until the next action replaces it (PRD; the kit hides refusals too), the stale-deploy notice is an error. Both
   announced at once through `role="status"` (error: research decides `status` vs `alert`). Rejected: the kit's 4.5 s for
   everything. Would change it: the owner picking the kit's timing.
5. **Lean, for research to confirm: the kit's single toast per page** (one live region in the shell or page, latest
   wins by construction) rather than per-form regions coordinated through a shared store. Why: the kit binds it, and
   „only the last action's result” is structural with one region. Cost: every card-scoped E2E status selector moves in
   the same phase, and field-level refusals lose their place next to the field (DESIGN-GAP 3). Would change it:
   research showing the card-scoped selectors or inline refusals matter more than the kit placement — then per-form
   regions with one shared hook (`useActionMessage`-like over `guardAction`) that clears the other regions on a new
   action and runs the 5 s timer. `[human-review]` (visible placement change on every form).
6. **No migration, no journal word, no `deploy/` change** (section above). Would change it: a design needing a server
   record of messages (none foreseen).

## DESIGN-GAPs

1. **Problem-sources card** (`src/app/dashboard/problem-sources.tsx` `ProblemSources`): the kit has no such card. Proposed:
   title „Źródła z problemem”, header link „Wszystkie źródła →” (`/sources`), cap 5 with „i N więcej”, full width under the
   two-column row; the all-OK sentence „Wszystkie działają poprawnie” is the kit's copy. Owner row: plan 1.6 `[human]`.
