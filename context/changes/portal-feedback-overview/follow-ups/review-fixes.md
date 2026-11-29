# Follow-ups — portal-feedback-overview

Dispositions of the earlier follow-ups whose Trigger this change fired (written by Phase 4).

1. **`2026-11-23-portal-client-errors` #9 (skew sentence duplicated), partial**: `sources/messages.ts` `CODE.stale` is
   removed (the stale page shows `StalePageNotice`, `messageLines` answers none for it). The sentence in
   `thread-picker.tsx` stays: its shorter announce is read by `action-skew.spec.ts` (chat case).
   Trigger: the owner's wording decision for the chat pane's skew announce.
2. **`2026-11-23-portal-client-errors` #11 (focus falls to `<body>` after a pending save)**: closed in code by
   `useRestoreFocus` in the settings forms, `AddSourceForm`, `InviteForm` and `RowButton`; the toast never takes focus.
   Trigger: a new form with a disabled-while-pending submit button (use the hook).
3. **`2026-11-16-portal-sources` #8 (the „Anuluj” spec red only as a timeout)**: `portal-sources.spec.ts` already counts
   `next-action` POSTs (Phase 1); closed.
4. **`2026-11-17-filters-prompts-model` #14 (refused filters value reset)**: closed in code, `filters-form.tsx` is
   controlled and a refused save keeps what was typed.
5. **Left open on purpose**: `ConfirmDelete` keeps its in-dialog error (a dialog answer, not a page message); the share
   page keeps its own status line for autosave and stream text.
   Trigger: the owner's answer to row 4.8 (`[human]`) of the plan.
