# Follow-ups — usage-metering

Opened in Phase 5. Each carries a `Trigger:` line.

## Re-deferred (plan-review F10)

1. `filters-prompts-model` follow-ups #1–#5 (the scrubbing of `oneLine`/`tailSuffix`, a 429 thrown as an exception
   classified by message text, retry accounting vs redaction, digest language and writer-side summary validation, and
   the rest of `video-verdict-summary` #8: validate the stored JSON in `createSummaryStore().get`, `ON CONFLICT`
   instead of `INSERT OR REPLACE`, draft-7 JSON schema, a minimal `env` for the SDK subprocess). The usage capture in
   `src/core/summarise/agent.ts` (`onUsage`) touched `attempt`'s result branch but no error classification or reason
   text, so none was taken. The open rest of `2026-11-10-video-verdict-summary` #8 (its trigger "the next edit of
   `src/core/summarise/`" fired by this change) is the same set and is carried here with them.
   Trigger: the next edit of the error classification or reason text in `src/core/summarise/agent.ts`

## Met

2. `2026-11-13-portal-backup-watch` #4 (no `run: mode=portal` line in `ad-ops runs`; trigger "the next edit of `cmd_runs`
   in `deploy/ops/ad-ops-root`" fired by the `usage_db=` allow-list edit) is already met: the allow-list holds
   `run: mode=portal ` (and the portal words), and `ad-ops.test.ts` proves it. Nothing left to do.

## New

3. The chat turn, the share generation and the settings preview each repeat the same guard, slot, adapter and usage
   recording sequence; a shared runner would remove the copies (`team-summary-share` follow-up).
   Trigger: the next edit of `src/core/chat/share.ts` or `src/core/settings/preview.ts`
4. A newer optional database fails the whole snapshot: `backup` verifies each optional file, and one `user_version`
   above the code's track (now also `usage.db`, only with the flag) exits 1 and publishes nothing, including the
   engine database. A per-file skip with a visible `meta` word would keep the engine copy.
   Trigger: `src/core/db/usage-migrations/0002` or any later optional-database track
5. Plan utilisation (`rate_limit_event` `utilization`, five-hour and seven-day) as a dashboard gauge, instead of the
   pool counted from our own rows.
   Trigger: the owner asks for a subscription-limit gauge, or the next edit of `src/core/usage/extract.ts`

## From the implementation review (`reviews/impl-review.md`)

6. The week's digest cost (`src/core/db/week-cost.ts` `weekSummaryCost`) sums the known `summaries.cost_usd` values;
   a week mixing known and NULL costs shows a partial sum with no marker (plan: "A NULL is unknown"). Add a `known`
   count to `WeekCost` and show it on the dashboard card and the `usage: week=` line (impl-review F3).
   Trigger: the next edit of `src/core/db/week-cost.ts`, `src/app/dashboard/usage-card.tsx` or `src/core/run-usage.ts`,
   or the owner's review of the card (row 6.5)
7. `src/core/db/open.ts` `migrate` reads `user_version` outside a deferred transaction; `usage.db` 0001 is idempotent
   (`IF NOT EXISTS`), so two first writers are safe, but a non-idempotent later migration would fail in the second
   process. Re-read `user_version` inside the transaction or use `BEGIN IMMEDIATE` first (impl-review F7).
   Trigger: `src/core/db/usage-migrations/0002` or any later migration on a track written by two processes
