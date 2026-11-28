# Follow-ups — plan-usage-meter

Opened in Phase 4 (the seam sweep). Each open item carries a `Trigger:` line.

## Closed here

1. `2026-11-17-usage-metering` #5 (plan utilisation as a dashboard gauge): closed by this change. The dashboard card shows
   both plan windows (`src/app/dashboard/usage-card.tsx`, `data-plan-window`, `data-plan-freshness`) over
   `src/core/status/plan.ts` `readPlanStatus`.
2. `2026-11-17-usage-metering` #6 (week cost with a `known` count): closed by this change. The week tile says „koszt znany
   dla <known>” when `known < summaries`; the `usage: week=` line of `run-usage.ts` carries ` known=` (phase 2).

## Carried

3. The experimental usage API (`Query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET`) is the fallback if
   `unifiedWindows` of the `rate_limit_event` disappears or never appears under the server's setup token (research
   Open Question 1; the `[human]` rows 5.5 and 5.6 observe it).
   Trigger: a production night with ` plan=0` after the capture shipped, or an SDK bump that changes `SDKRateLimitInfo`
4. `scripts/image-smoke.sh` names `plan.db` beside the other optional tracks (the `PASS: plan track in the image` line);
   the plan's sweep expected only `src/core/db/plan.ts`, the seed and docs. It is a path in a smoke script, not a second
   path builder, so it stays.
   Trigger: a change of the data file name

## Older follow-ups whose trigger this slice fires

5. `2026-11-11-observability-fixes` #14 and `2026-11-11-markdown-weekly-digest` #7 (`scripts/image-smoke.sh`, a missing
   binary with no `FAIL:` line): closed earlier by digest-email-delivery (S-06), phase 4. Nothing left.
6. `2026-11-13-portal-backup-watch` § 4 (no `run: mode=portal` line in `ad-ops runs`): met earlier (usage-metering #2). The
   `plan_db=` word added to the `cmd_runs` list in phase 3 sits beside it; `ad-ops.test.ts` pins both.
7. `2026-11-15-portal-audit-fixes` F4 (`docker:` head in `cmd_runs`) and `2026-11-13-run-and-source-status` #8 (history
   length): closed earlier (the `docker:` line is kept only as `Error response from daemon` or printed `docker: other`;
   #8 closed by portal-audit-fixes). Phase 3 changed only the portal word alternation.
8. `2026-11-17-filters-prompts-model` #13 (the `portal:` word list): closed earlier by digest-recipients-test-mail (p3);
   `plan_db=` joined the same list in phase 3, covered by `ad-ops.test.ts`.
9. `2026-11-22-signal-portal` „E2E specs other than signal-portal reach i.ytimg.com”: closed earlier by the `context`
   fixture of `tests/e2e/support/test.ts` (AGENTS.md); this change edits only `engine-seed.ts` in `tests/e2e/`.

## From the implementation review

10. One live summarise call stored two `rate_limit_event`s 5 s apart (impl-review F2): ` plan=` on the `summarise:` line
    counts rows written (two per event), not calls, and `latestPlanReadings` takes the newest. Nothing to change in S-01.
    Trigger: S-03 (`guest-chat-pool`) reading ` plan=` or the row count as a number of calls

## From the visual gate

11. The „Dziś (czat, notatki, podglądy)” tile of the card (`src/app/dashboard/usage-card.tsx` `todayValue`, from
    usage-metering, not this slice) wraps its value „1 200 / 1 000 000” onto two lines at 1280 and 1000 px, so that
    tile is taller than its two neighbours; at 400 px it fits one line. Cosmetic, pre-existing, not a plan-tile defect.
    Trigger: the next change that edits `usage-card.tsx` (S-03 `guest-chat-pool` or a dashboard UI pass)
