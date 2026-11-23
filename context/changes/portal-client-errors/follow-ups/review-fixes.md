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

## From the implementation review (2026-11-23, `reviews/impl-review.md`)

6. **F3 Stop window**: `runStream` (`src/app/items/[id]/chat/run-stream.ts`) decides `stopped` from `signal.aborted`,
   set only after `stopTurnAction` returns; the old hooks' `stopRequested` ref was set before it. A fetch throw in
   that window now ends `interrupted` with a `kind=stream reason=client` report. Fix: pass `isStopping` into
   `runStream`.
   Trigger: the next edit of `run-stream.ts` or a stream hook, or a production `client_error kind=stream reason=client`
   line right after a Stop.
7. **F4 Ops view crowding**: `cmd_runs` in `deploy/ops/ad-ops-root` keeps the last 20 portal lines; ~20 anon
   `client_error` lines per 10 minutes can push `request_error`/`chat_turn` out of it. Fix: a separate
   `client_error` tail, or anon lines as a count.
   Trigger: `fix:engine-store-faults` (it edits `deploy/` and needs a reinstall anyway), or `caller=anon` lines
   crowding `ssh ad-ops runs`.
8. **F5 Word lists**: `SETTINGS_REFUSALS` (`src/core/settings/operations.ts`, not used by `setFilters`) and
   `TEST_MAIL_CODES` (`src/core/settings/test-mail.ts`) are hand lists; derive the result types from them.
   Trigger: the next change adding a settings or test-mail result word.
9. **F6 Duplicates**: the skew sentence lives in `stale-page-notice.tsx`, `sources/messages.ts` `CODE.stale` and a
   shorter announce in `thread-picker.tsx`; `routePattern`'s `FIXED` set repeats `ROUTE_PATTERNS`
   (`src/lib/client-error.ts`).
   Trigger: the owner's wording decision on plan row 3.6, or a new portal route.
10. **F7 Probe cost**: `E2eCrashProbe` reads `headers()` on every request in production (inert); check
    `crashAccepted(process.env)` before rendering its Suspense.
    Trigger: the next edit of `src/components/reading-desk/e2e-crash.tsx`.
11. **Visual gate: focus after a pending save on /settings**: every settings form disables its submit button while
    the action runs (e.g. `prompt-editor.tsx` „Zapisz prompt”), so after any answer (also the skew prompt) the focus
    is on `<body>`; the next Tab starts from the top of the page. Not a modal, so no trap; the status line is a live
    region. Same pattern was fixed for `ConfirmDelete` in `72d6760` (focus back to „Anuluj”).
    Trigger: the next edit of a settings form's submit button, or a keyboard-path review of `/settings`.

Item 2 above (item-browse 9, „Wyloguj” at 400 px): **closed** by the visual gate: in the 400 px top bar „Wyloguj”
is visible (x 309, 75×44 px) and reached by keyboard (`screenshots/gate/overview-logout-focus-400-*`).
