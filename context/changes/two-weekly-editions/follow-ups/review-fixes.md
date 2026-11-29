# Follow-ups — two-weekly-editions

Opened in Phase 4 (the seam sweep). Each open item carries a `Trigger:` line.

## Carried (out of scope of this change)

1. The send-recipients busy-retry count (`wrapper-alarm-gaps`). Trigger: the next change under `deploy/systemd/ai-digest-run.sh` that touches the send step.
2. The stored claim cause (`summarise-failure-visibility` #2): needs a `digest_items` migration of `ai-digest.db`, which this change keeps at track length 8. Trigger: any change that adds an `ai-digest.db` migration.
3. SE-5 send history. Trigger: a `digests` migration (fires only then).
4. The late-06:00 retry merge (`automatic-friday-run` audit-fixes #7): the same shape now applies to the Tuesday slot (06:00 and 07:30), noted in runbook § 15. Trigger: the first real double start of either slot.
5. `db-offsite-backup` #1, „backup timer never enabled stays silent”: the backup set does not change here (`editions.db` and edition files stay out of snapshots by design, runbook § 17) and `backup=not-enabled after-setup` already alarms once § 17 was started. Trigger: S-07 planning or any change that touches the backup set.
6. A readiness line for `editions.db` (no `plan_db=`/`guests_db=` precedent; `ad-ops-root` and `prod-verify.sh` would change). Trigger: a fault of the editions store seen in the portal journal.
7. The dashboard tile „Następny digest” keeps announcing Tuesday after the owner disables the Tuesday timer (the portal cannot see systemd). Trigger: the owner turning the Tuesday timer off for good.
8. The manual-run kind `build-digest` has no Tuesday variant (no flag): a dashboard build always makes the Friday edition (copy: `BUILD_HELPER`). Trigger: the owner asking to build Tuesday's edition from the portal.

## Seam sweep (Phase 4)

- One `EDITION_LABEL` and one `editionFor`, both in `src/core/digest/edition.ts`.
- `editions.db` is opened by path only in `src/core/db/editions.ts` (`editionsDbPath`); other files name it in comments, `scripts/image-smoke.sh` and the E2E seed (a delete).
- `ADVISORY_REASONS` (`src/core/run-notify-failure.ts`) equals the wrapper's advisory case list.
