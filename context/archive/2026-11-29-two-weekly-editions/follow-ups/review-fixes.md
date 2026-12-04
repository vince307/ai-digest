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

## From the implementation review (2026-11-29)

9. `send` automatic lists, every week forever, an edition the previous image sent „by the week” (its own `sent_at` stays null, so `EditionStore.unsentBefore` keeps returning it) and prints `send: week=… edition=… already sent at …; nothing sent` (exit 0). Harmless noise after a rollback and roll forward. Fix: let `unsentBefore` callers drop labels whose `editionSendState` is `sent`, or stamp the edition's own `sent_at` from the week row on the first such read. Trigger: the first rollback-then-roll-forward on production, or the next edit of `src/core/run-send.ts`.
10. `runBuildDigest` takes `since` from `EditionStore.previousBuiltAt` before `DigestStore.previousBuiltAt`: after a rollback period with legacy weeks only, the edition header span and `source_health.failing(since)` reach back to the last edition before the rollback. Fix: the later of the two. Trigger: the next edit of `src/core/run-build-digest.ts` or a roll forward after a rollback.
11. The dashboard is not byte-identical to before with the Tuesday timer off: „Ostatni digest” shows `W49 · pt` once a Friday edition exists, and „Następny digest” reads `piątek 06:00 · …` (planned copy, DESIGN-GAP, owner row 4.13). If the owner prefers the subject's rule (slot word only for a week with a Tuesday edition), `dashboard-view.tsx` `editionShort` and `StatTileNext` take `hasTuesday`. Trigger: the owner's answer on row 4.13.
12. `scripts/prod-deploy-local.sh` refuses Tuesday 05:00–09:59 even while the Tuesday timer is disabled (and its message says 09:15, the Friday precedent). Kept: fail-safe, costs five morning hours a week. Trigger: the owner wanting a Tuesday-morning deploy while the timer is off.

## Seam sweep (Phase 4)

- One `EDITION_LABEL` and one `editionFor`, both in `src/core/digest/edition.ts`.
- `editions.db` is opened by path only in `src/core/db/editions.ts` (`editionsDbPath`); other files name it in comments, `scripts/image-smoke.sh` and the E2E seed (a delete).
- `ADVISORY_REASONS` (`src/core/run-notify-failure.ts`) equals the wrapper's advisory case list.

## Owner session (2026-11-29)

13. PRD v4 FR-020 says the editions go out „o 05:00”; the owner confirmed the Tuesday slot 06:00 with a 07:30 retry, mirroring Friday (row 4.14, H-168). The PRD wording moves to 06:00 through `/10x-prd`, never a hand edit. Trigger: the next PRD revision.
- Follow-up 11 is closed: its trigger, the owner's answer on row 4.13, fired — keep `W49 · pt` and `piątek 06:00 · …` while the Tuesday timer is off (H-155).
- Follow-up 12 keeps its trigger: the owner confirmed the Tuesday-morning deploy refusal and the chat pause while the timer is off (H-177).

## Closed by `audit-batch-2026-12` (phase 6)

- #9 (`send` re-lists an edition the previous image sent „by the week”): already met in the code,
  `src/core/run-send.ts` `sentByTheWeekRow` filters such labels out of the automatic list (line `.filter((l) => !sentByTheWeekRow(…))`);
  no code change in this change.
