# Follow-ups — `demo-account` (written by phase 5)

Deferred items; each carries a `Trigger:` line. Copy decisions are in `change.md` § Design gaps and Progress row 5.9.

## 1. S-03 `guest-chat-pool` meets a third role

`Role` (`src/core/portal/roles.ts`), `Caller` (`src/core/portal/caller.ts`) hold `demo` (`NavRole` is gone: `nav.ts` takes `Role`); `sessionRole`, `role-guard-scan.test.ts` (`VIEWER_PAGES`, `DEMO_ACTIONS`), the `gate.ts` redirects, `chatForRole` (a demo gets the static `ExampleChat`, never `chat.db`) and the chat pool gate in `src/core/chat/guards.ts` must keep the demo role out of chat and out of any pool. S-03's plan names the demo role in each.
Trigger: S-03 `guest-chat-pool`.

## 2. Backup of `demo.db` (D16, owner row 5.15)

The file stays out of the snapshot: `run-backup.test.ts` freezes the file set, so the installed wrapper and the home pull script accept every snapshot as before. If the owner wants it: an own flag beside `AI_DIGEST_BACKUP_PEOPLE`, `SNAP_FILE_RE`/`SUMS_LINE_RE` widened in the wrapper and `deploy/home/ai-digest-pull.sh`, the new pull-script copy on the home device in one sitting (runbook § 17, the people-backup recipe).
Trigger: the owner asking, or contacts worth keeping beyond 12 months.

## 3. `readBoundedBody` private copies in the owner routes (re-armed, plan-review F6)

`2026-11-29-audit-m3-fixes` named „the next change to `src/core/portal/public-form.ts`”; phase 3 of this slice edited it (`WindowKind` gained `demo`), so the trigger fired. Deferred: no owner route (`client-error`, `settings/preview`, `items/[id]/chat`, `items/[id]/share`) was edited here and the demo door imports the shared helper.
Trigger: an edit of one of those four owner routes, or the next change to `src/core/portal/public-form.ts` that is not a new `WindowKind`.

## 4. `FIXED` repeats `ROUTE_PATTERNS` in `src/lib/client-error.ts` (re-armed, plan-review F6)

`2026-11-23-portal-client-errors` #9 fires on „a new portal route”. `/api/demo/request` is an API route, not a page pattern of `ROUTE_PATTERNS`, so the `FIXED` duplicate stays unchanged.
Trigger: a new portal route that is a page, or the next edit of `src/lib/client-error.ts`.

## 5. The demo props builder still reads prompt bodies on the server

`settingsProps(…, "demo")` calls `readSettingsState`, which loads version texts into server memory; none reaches the props (tested), but „never reads a prompt body” holds at the props boundary, not at the store read. A cheaper reader would close it.
Trigger: the next edit of `src/app/settings/settings-props.ts` or `src/core/settings/`.

## 6. Two-process proof of `consumeToken`'s `.immediate()` (plan row 1.5)

Not provable by a cheap deterministic test: under WAL, dropping `.immediate()` turns a concurrent second consume into `SQLITE_BUSY_SNAPSHOT` at the `UPDATE` (still never two sessions), and with `.immediate()` it waits for the lock and answers `invalid`; both are a failed second consume, so no assertion on the result separates them without a timing race between two real processes.
Trigger: a second consume ever seen succeeding, or a change of the store's journal mode.

## 7. A server-side sample refusal raises no daily alarm (impl-review F1)

`src/core/demo/sample.ts` `sendDemoSample` answers `refused reason=config|file|compose` when the transport configuration is missing, the edition's `digest/<label>.md` is gone or the mail cannot be composed. The visitor now sees the failure copy (`src/app/demo-actions.ts` `ANSWER`, fixed in review), but the journal word `demo_sample=refused reason=<config|file|compose>` is not in the daily `faults=` ERE (`deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault` and the wrapper's copy), so the owner learns of it only from the visitor. Either rename those three to `demo_sample=failed reason=<w>` (counted) or add the ERE alternative, with a seam row in `journal-seam.test.ts` and a reinstall of `deploy/`.
Trigger: the owner's go-live (row 5.14), or the next edit of `PORTAL_ERROR_EREs`.

## 8. Demo store fault handling in the owner operations (impl-review F6)

`src/core/demo/operations.ts` `removeDemoContact` and `pruneDemo` do not call `dropDemoHandle` on a non-busy fault (the door, `sample.ts` and `login.ts` `demoFailed` do), so a broken cached handle survives in the portal after a failed owner removal; `src/core/run-demo.ts` `list`/`remove` print no ` | Name CODE` tail on a store fault (`counts`/`prune` do); `sample.ts` logs a contact removed between `sessionContact` and `reserveSample` (FK failure) as `demo_sample=failed reason=store`, a counted fault, though nothing is broken; `src/app/guests/guests-view.tsx` `GuestsView` hides the owner's „Kontakty demo” when the guests store is unavailable; the `demo_db=unavailable` alternative of the fault ERE has no emitter (dead, harmless).
Trigger: the next edit of `src/core/demo/operations.ts`, `src/core/demo/sample.ts` or `src/app/guests/guests-view.tsx`.
