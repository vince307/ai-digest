# Follow-ups — manual-run-with-log

Deferred from the slice; each carries a `Trigger:` line.

1. Manual runs are not in `runs.db` (they have their own spool state); the owner sees them only in „Ręczny przebieg”, not in the „Ostatnie przebiegi” history.
   Trigger: owner asks for one history list

2. A manual request while another is pending or a scheduled run is active is refused, never queued.
   Trigger: owner asks for a queue instead of refusal

3. Test-plan risks `manual-run-never-parallel`, `manual-run-state-visible` and `manual-run-only-after-login` are not yet in `context/foundation/test-plan.md`.
   Trigger: `/10x-test-plan --refresh`

4. The manual-run E2E specs are not a `scripts/ci-local.sh` job (profile § 11); they run only in the local gate.
   Trigger: next change to `scripts/ci-local.sh`

5. A request nobody picks up (path unit disabled) stays in `requests/`, so the portal answers busy and both buttons stay disabled beside „Serwer nie podjął żądania.”; the owner has no way out from the UI.
   Trigger: owner reports a stuck request, or the first server enablement of § 18
   Impl review 2026-11-17 (F1): the same dead end opens whenever `manual/` exists and the portal was restarted but `ai-digest-manual.path` is not enabled (any later reinstall of `deploy/` creates the tree; § 18 „Wyłączenie” leaves the portal as it is). Before a click both buttons are enabled and invite a request nobody serves; after one click polling stops at „Serwer nie podjął żądania.” and every later click answers busy until root removes the file or enables the unit (then `stale`). Fix candidates: `mode_portal` mounts the spool only when `systemctl is-enabled --quiet ai-digest-manual.path`; or `not_picked_up` stops blocking (`actionsDisabled`, the busy predicate of `requestManualRun`) and the wrapper picks the newest valid request.

6. The path unit's `TriggerLimitBurst=5` in 60 s can be hit by the owner himself (a refusal such as `cooldown` re-enables both buttons at once, so six quick clicks), and also by a directory entry (`die` leaves `requests/` non-empty). The path unit then stops in `trigger-limit-hit` silently: no `OnFailure=` on the path unit, nothing in the Friday check; every later request ends in item 5. Fix candidates: the check reports `ai-digest-manual.path` ActiveState/Result when `manual/` exists; a larger burst; the portal showing the cooldown.
   Trigger: first server enablement of § 18, or the owner reports a stuck request

7. Two tabs passing the busy check at once both write a request; the wrapper runs the oldest and drops the newer with no state, so the newer tab keeps „Czeka na serwer” and polls every 2 s until it is reloaded (`manual-run.tsx` `startedId`). Since silent-fallback-alarms (p3) the wrapper runs the NEWEST request, so the older tab is the dropped one.
   Trigger: owner reports a tab stuck on „Czeka na serwer”

8. The two kinds exist three times (`deploy/manual-fixtures.ts` `KINDS`, `src/core/manual/config.ts` `MANUAL_KINDS`, `src/app/dashboard/manual-copy.ts` `ManualRunKind`) with no test pinning them together (the wrapper's `MANUAL_REQ_RE` is pinned to `REQUEST_NAME` since the impl review).
   Trigger: a third manual kind, or the next edit of any of the three

9. In manual mode the step's raw output never reaches the journal (`step` writes it to fd 7 = `/dev/null`); the plan's „the journal keeps everything” (Known risks, decision 5) no longer holds: past 400 lines / 64 KiB, and for non-ASCII characters (`LC_ALL=C`), the output is lost. Also: values under 8 characters in `secrets.env` are not masked, and a value that is a substring of another is masked first; `readManualStatus` logs `kind=-` outside the documented `kind=<k>` grammar; a symlinked `manual/requests` makes `mode_portal` print `manual=absent` instead of exit 3.
   Trigger: owner needs a longer manual log, a new secret shorter than 8 characters, or the next edit of `manual_mask_cut`/`mode_portal`
