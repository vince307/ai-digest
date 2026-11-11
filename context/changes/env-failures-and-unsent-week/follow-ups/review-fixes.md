# Follow-ups — env-failures-and-unsent-week

1. Carried from observability-fixes #24: its trigger fired by the `agent.ts` edit (phase 2), but redaction is not retry accounting; stays open.
   Trigger: S-05 first reader of summarise output, or the next edit of `src/core/summarise/agent.ts`

2. Carried from markdown-weekly-digest #6 (digest language, writer-side validation): not part of environment-failure accounting.
   Trigger: next edit of `src/core/summarise/agent.ts` or `summaries.ts`

3. Residual risk (accepted pending `[human]` 4.7): a queue holding only stuck videos, with no other video passing, is retried daily without spending attempts (`runTranscripts`, `runSummarise`).
   Trigger: S-07 logs showing the same video failing uncounted in 7 consecutive daily runs

4. S-07 must map the `send` exit 1 line `send: week=<label> uncertain: …` (an older week with a kept marker) to its failure mail.
   Trigger: S-07

5. An environment failure stops a batch after 3 in a row (the existing streak), not at once like a 429 (`[human]` 4.8).
   Trigger: owner reversing `[human]` 4.8, or logs showing 529 bursts that waste calls

6. impl-review F3 (OBSERVATION): `runSend` outer `catch` returns 2 and drops `worst`; an unexpected throw after older weeks were sent gives a `send: <error>` line naming no week. The `sent` lines are already printed, so nothing is lost.
   Trigger: S-07 mapping `send` exit codes to its failure mail, or the next edit of `runSend`

7. impl-review F4 (OBSERVATION): `DigestStore.unsentOlder(...).sendStartedAt` has no runtime reader; `runSend` re-reads the row (`store.digest`) and decides with `refuse`. Either use the field or narrow the return type.
   Trigger: next edit of `src/core/db/digests.ts` `unsentOlder` or `src/core/run-send.ts` older-week loop

8. impl-review F5 (OBSERVATION): `runTranscripts` batch `catch` after an `ok` row was already stored (`state.recorded`) adds the video to `pending` as `error`; `countAttempt` skips the `ok` row (no double count), but `uncounted=` can over-report by one.
   Trigger: next edit of the `runTranscripts` batch `catch`, or S-07 logs where `uncounted=` disagrees with the stored rows
