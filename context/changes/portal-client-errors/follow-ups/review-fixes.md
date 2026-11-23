# Follow-ups — portal-client-errors

Dispositions of the earlier follow-ups that named this change (plan review F6), written by Phase 5.

1. **`2026-11-22-signal-portal-settings` item 2 (sources code leftovers), part „`not_listed` does not revalidate”**:
   done in `removeSourceAction` (a `not_listed` refusal now revalidates `/sources` and `/`).
   Part „`logEvent` dedup”: closed as intended: `dedup: false` keeps one line per owner click, the same rule as the
   other action lines.
   Part „duplicated YAML mapping in `src/core/status/sources.ts`”: still open.
   Trigger: the next edit of `src/core/status/sources.ts`.
2. **`2026-11-13-item-browse-and-page` item 9 („Wyloguj” on narrow screens)**: checked by the ~400 px Przegląd
   screenshot of row 5.5 (the shell's top bar carries „Wyloguj”); closed there, or re-armed by the visual reviewer.
   Trigger: row 5.5 of the plan (visual review of this change).
3. **`2026-11-16-chat-share-obs-fixes` deferred table**: OB-145 (2026-11-16) is the same defect as OB-210 and closes
   with this change; OB-119 (2026-11-16) is already met (`run_active=` is in `cmd_runs`); OB-142 (2026-11-16)
   `previewAction` `.catch` exists and gained the report in Phase 3; the rest stay deferred.
   Trigger: the next audit of the chat or the share flow.
4. **`2026-11-15-portal-audit-fixes` F6** stays a record. **`2026-11-17-audit-fixes-ob158` #4** belongs to
   `fix:engine-store-faults`.
   Trigger: that change.
5. **Unreadable usage store reports its state, not an error name**: `usage_db=error state=<busy|unavailable>` on
   `/settings` carries the read state because `withUsageRead` returns no error object.
   Trigger: `withUsageRead` gaining the fault of a failed read.
