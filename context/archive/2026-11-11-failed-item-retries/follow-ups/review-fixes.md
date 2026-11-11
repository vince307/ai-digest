# Follow-ups — failed-item-retries (S-08)

1. A 429 raised as an exception (not as a result) lands in `attempt`'s `catch` as `kind: "retry"` and would count as an item failure; no evidence it happens in SDK 0.3.322. The same holds for any environment-wide thrown failure (network down, CLI crash). Bounded by `FAILURE_STREAK_LIMIT`.
   Trigger: the next edit of `src/core/summarise/agent.ts`
   Closed by env-failures-and-unsent-week, phase 2: a thrown `query` failure is classed `environment` and held by rule R, not counted at once.

2. The server database's exhausted count is unobserved: the first post-S-08 digest there may list several exhausted items at once.
   Trigger: S-07 (first server run)

3. `blocked` from a mislabelled 403 now spends attempts (observability-fixes #21, T-6).
   Trigger: observability-fixes #21, or logs showing `blocked` clearing on a retry

4. The limit counts runs, not time: the cron cadence decides how fast 3 attempts pass (daily runs: 3 days).
   Trigger: S-07 (cadence)

Closed by automatic-friday-run, phase 4: the daily timer makes 3 attempts about 3 days

5. `save` throwing inside `summariseOne` (bad verdict CHECK) is not counted as a summary failure; the `skipped reason` path (`findInput` rejects) records nothing.
   Trigger: real logs showing either

## Carried, with the reason

- markdown-weekly-digest #6: its trigger "next edit of `summaries.ts`" fired here, but nothing in it is retry work; stays open. observability-fixes #24 lives in `agent.ts`, which this slice does not edit. verdict-summary #8's `get` validation, the `buildUserMessage` whitespace, the JSON-schema target and the SDK `env` are not retry work. video-transcripts #6 is digest language.
- first-video-fetch-review #2: a `pending` premiere is held, not failed; reopen if `held.pending` grows in real logs.

## From the implementation review (2026-11-11)

6. A throw in `runTranscripts`' batch `catch` that stores the video's 3rd failed attempt prints no `video=<id> exhausted …` line and is not counted in the summary `exhausted=`; the next header and the digest still see it (impl-review F2).
   Trigger: the next edit of the `runTranscripts` batch `catch` in `src/core/run-transcripts.ts`
   Closed by env-failures-and-unsent-week, phase 1: every counted attempt now goes through `settle` in `runTranscripts`, which prints the `exhausted` line and counts it in `exhausted=` (the batch `catch` stores the failure uncounted and rule R settles it).

7. An exhausted summary failure already claimed into `no_transcript` and then summarised by id (`summarise <id>`) loses its `summaryFailed` suffix on a rebuild of that week (`createDigestStore` `weekEntries`), so it renders as a plain „Bez transkryptu” line although it has a transcript and a summary (impl-review F4).
   Trigger: S-06 (touches `src/core/digest/render.ts`), or a report of the mislabel

## Z sesji decyzji właściciela (2026-11-11)

8. Kadencja S-07: transcripts i summarise codziennie, digest i wysyłka w piątek; limit 3 = ok. 3 dni (decyzja do wiersza 4.11; doprecyzowuje #4).
   Trigger: S-07

Closed by automatic-friday-run, phase 4: transcripts and summarise run daily, digest and send on Friday

9. Awaria środowiska (blokada IP przy transkryptach, 529/5xx Claude) nigdy nie zużywa prób; partia staje jak przy 429 (decyzja właściciela 2026-11-11, audyt RT-1 w raporcie obserwowalności 2026-11-11_1440 dla S-05/S-08/S-06). Miejsca z raportu: `src/core/db/transcripts.ts` (upsert `attempts + 1` dla `blocked`/`error`, `waitingVideos`), `src/core/run-summarise.ts` `summariseOne` (`recordFailure` poza auth/limit), `src/core/summarise/agent.ts` `attempt` (529/5xx i wyjątek `query` jako `retry`), `src/core/db/digests.ts` `eligible` (claim `no_transcript` po `ATTEMPT_LIMIT`). Film, który pada sam, gdy inne przechodzą, dalej liczy się normalnie. Zamyka też #1.
   Trigger: fix:env-failures-and-unsent-week (przed S-07)
   Closed by env-failures-and-unsent-week, phases 1-2: `blocked` (transcripts) and environment failures (summarise) are stored without spending an attempt; rule R (`src/core/pending-failures.ts`) counts them only when another video in the batch passes.
