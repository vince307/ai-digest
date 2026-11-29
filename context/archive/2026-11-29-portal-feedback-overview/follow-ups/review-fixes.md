# Follow-ups — portal-feedback-overview

Dispositions of the earlier follow-ups whose Trigger this change fired (written by Phase 4).

1. **`2026-11-23-portal-client-errors` #9 (skew sentence duplicated), partial**: `sources/messages.ts` `CODE.stale` is
   removed (the stale page shows `StalePageNotice`, `messageLines` answers none for it). The sentence in
   `thread-picker.tsx` stays: its shorter announce is read by `action-skew.spec.ts` (chat case).
   Trigger: the owner's wording decision for the chat pane's skew announce.
2. **`2026-11-23-portal-client-errors` #11 (focus falls to `<body>` after a pending save)**: closed in code by
   `useRestoreFocus` in the settings forms, `AddSourceForm`, `InviteForm`, `RowButton` and (impl-review F5) `ManualRun` and `ThreadPicker`; the toast never takes focus.
   Trigger: a new form with a disabled-while-pending submit button (use the hook).
3. **`2026-11-16-portal-sources` #8 (the „Anuluj” spec red only as a timeout)**: `portal-sources.spec.ts` already counts
   `next-action` POSTs (Phase 1); closed.
4. **`2026-11-17-filters-prompts-model` #14 (refused filters value reset)**: closed in code, `filters-form.tsx` is
   controlled and a refused save keeps what was typed.
5. **Left open on purpose**: `ConfirmDelete` keeps its in-dialog error (a dialog answer, not a page message); the share
   page keeps its own status line for autosave and stream text.
   Trigger: the owner's answer to row 4.8 (`[human]`) of the plan.

## From the implementation review (2026-11-29, `reviews/impl-review.md`)

6. **F7 — the hook's settle reads its token at settle time** (`src/components/reading-desk/action-message.tsx`
   `useActionMessage` `settle` uses `token.current`): two queued submits of one form let the first result settle with
   the second token and flash before the second. Every rule form disables its submit while pending, so it needs Enter
   during pending. Fix shape: capture the token in the action closure (have `start()` return it).
   Trigger: a rule form whose submit stays enabled while pending, or a report of a flashing result.
7. **F8 — a share clipboard failure hides behind a later status line** (`src/app/items/[id]/share/share-composer.tsx`
   `{status || copyMsg.inline?.text}`; `copy()` empties the autosave line).
   Trigger: the owner's answer to row 4.8 (`[human]`) of the plan, or any edit of the share composer's status line.
8. **F1 — GA-E2 counted nav links on the Suspense fallback** (`tests/e2e/guest-access.spec.ts` GA-E2, since S-02
   `e87f007`): fixed in this branch (2 of 3 chained runs red before, green after). Evidence: error context
   `link "AI Digest"` + `link "Materiały"`, `Received: 2`.
   Trigger: any other spec that counts shell links after waiting only for an h1 the fallback also renders (`items/page.tsx`,
   `items/[id]/page.tsx` fallbacks render `AppShell role={null}`).

## From the visual gate (2026-11-29, `reviews/visual-review.md`)

9. **Recipients refusal copy with a partly valid list** (`src/app/settings/copy.ts` `RECIPIENT_TEXT.invalid`, on main
   since `36f8096`): „Podaj co najmniej jeden poprawny adres. Niepoprawne: nie-adres, zly@.” also when the list holds a
   valid address. A first sentence like „Popraw niepoprawne adresy.” would fit both cases; the settings spec reads the
   current text.
   Trigger: the next change to the recipients card or its copy.
10. **All-OK tile sentence wraps at 1280** (`src/app/dashboard/dashboard-view.tsx` `SourcesTile`): „Wszystkie działają
    poprawnie” with the check icon takes two lines; the row height is unchanged. Short form only in the tile if the owner
    wants one line.
    Trigger: the owner's answer to row 1.6 (`[human]`).
