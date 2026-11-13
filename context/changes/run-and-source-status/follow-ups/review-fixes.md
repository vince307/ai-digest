# Follow-ups — run-and-source-status

Deferred from the slice; each carries a `Trigger:` line.

1. Test-plan risk `dashboard-matches-engine` (the dashboard shows the engine's own state, only after login) is not yet in `context/foundation/test-plan.md`; the phase 6 specs name it descriptively.
   Trigger: `/10x-test-plan --refresh`

2. `context/foundation/test-stack.md` § E2E is stale: it lacks the engine seed (`AI_DIGEST_E2E_DIR` for the test run), the `setup` project and the SMTP sink entry.
   Trigger: next `/10x-e2e-setup` run

3. The dashboard shows only the latest run per kind; a `started` row (a live "running" state, S-08) is not written, so a run in progress is invisible until it ends.
   Trigger: S-08

4. `data/runs.db` is not in the nightly backup (`ai-digest-run backup` snapshots `ai-digest.db`, `sources.yaml` and `digest/` only); after a restore the run history starts from zero. Decision of the owner request, runbook § 17.
   Trigger: owner request for the run history in the backup, or the first restore

5. Playwright is not a `scripts/ci-local.sh` job (ports 3102 and 3103, cold build); the dashboard specs run only in the local gate.
   Trigger: next change to `scripts/ci-local.sh`

6. The portal container has `root/data` writable (needed for SQLite's `-shm`/`-wal` beside an idle database); the "portal never writes the engine database" proof is a read-only handle in code, not a privilege boundary.
   Trigger: the first portal feature that opens an engine handle outside `src/core/db/read-only.ts`, or an engine database moved to another mount
