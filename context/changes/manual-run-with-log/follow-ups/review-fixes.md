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
