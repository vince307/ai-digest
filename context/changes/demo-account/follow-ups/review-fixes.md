# Follow-ups — `demo-account` (written by phase 5)

Deferred items; each carries a `Trigger:` line. Copy decisions are in `change.md` § Design gaps and Progress row 5.9.

## 1. S-03 `guest-chat-pool` meets a third role

`Role` (`src/core/portal/roles.ts`), `Caller` (`src/core/portal/caller.ts`) and `NavRole` now hold `demo`; `sessionRole`, `role-guard-scan.test.ts` (`VIEWER_PAGES`, `DEMO_ACTIONS`), the `gate.ts` redirects, `chatForRole` (a demo gets the static `ExampleChat`, never `chat.db`) and the chat pool gate in `src/core/chat/guards.ts` must keep the demo role out of chat and out of any pool. S-03's plan names the demo role in each.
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
