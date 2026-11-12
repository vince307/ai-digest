# Follow-ups — env-failures-and-unsent-week

1. Carried from observability-fixes #24: its trigger fired by the `agent.ts` edit (phase 2), but redaction is not retry accounting; stays open.
   Trigger: S-05 first reader of summarise output, or the next edit of `src/core/summarise/agent.ts`

2. Carried from markdown-weekly-digest #6 (digest language, writer-side validation): not part of environment-failure accounting.
   Trigger: next edit of `src/core/summarise/agent.ts` or `summaries.ts`

3. Residual risk (accepted pending `[human]` 4.7): a queue holding only stuck videos, with no other video passing, is retried daily without spending attempts (`runTranscripts`, `runSummarise`).
   Trigger: S-07 logs showing the same video failing uncounted in 7 consecutive daily runs

Closed by automatic-friday-run, phase 1: superseded by the stuck-video age bound (#9)

4. S-07 must map the `send` exit 1 line `send: week=<label> uncertain: …` (an older week with a kept marker) to its failure mail.
   Trigger: S-07

Closed by automatic-friday-run, phase 3: the alert mails the journal, including the `uncertain` line, and the unit fails on exit 1

5. An environment failure stops a batch after 3 in a row (the existing streak), not at once like a 429 (`[human]` 4.8).
   Trigger: owner reversing `[human]` 4.8, or logs showing 529 bursts that waste calls

6. impl-review F3 (OBSERVATION): `runSend` outer `catch` returns 2 and drops `worst`; an unexpected throw after older weeks were sent gives a `send: <error>` line naming no week. The `sent` lines are already printed, so nothing is lost.
   Trigger: S-07 mapping `send` exit codes to its failure mail, or the next edit of `runSend`

Closed by automatic-friday-run, phase 1: the wrapper maps every step exit and an unexpected `send` error (exit 2) reaches the failure mail

7. impl-review F4 (OBSERVATION): `DigestStore.unsentOlder(...).sendStartedAt` has no runtime reader; `runSend` re-reads the row (`store.digest`) and decides with `refuse`. Either use the field or narrow the return type.
   Trigger: next edit of `src/core/db/digests.ts` `unsentOlder` or `src/core/run-send.ts` older-week loop
    Closed by audit-fixes-batch (p2: unsentOlder narrowed to weeks).

8. impl-review F5 (OBSERVATION): `runTranscripts` batch `catch` after an `ok` row was already stored (`state.recorded`) adds the video to `pending` as `error`; `countAttempt` skips the `ok` row (no double count), but `uncounted=` can over-report by one.
   Trigger: next edit of the `runTranscripts` batch `catch`, or S-07 logs where `uncounted=` disagrees with the stored rows
    Closed by audit-fixes-batch (p1: runTranscripts catch no longer adds a stored row to pending).

9. Owner decision 2026-11-11 ([human] 4.7, audit 2026-11-11_1908 EF-2): bound the stuck-video case. A video whose failures stayed uncounted (rule R) for about 7 days has its next failure counted anyway, so after the limit it reaches „⚠️ Bez transkryptu” instead of a daily exit 1 forever. Applies to transcripts and summarise; the age comes from stored data (e.g. the first uncounted failure time), the exact threshold is the plan's choice.
   Trigger: S-07 (before the daily timer runs), or the batched audit-fix slice if it comes first

Closed by automatic-friday-run, phase 1: `waitingSince` bounds the stuck-video case (7 days since publication)

10. Owner decision 2026-11-11 ([human] 4.9, audit 2026-11-11_1908 SE-6): when an older week's send fails and stops the automatic run, `send` prints one line saying the current week was not tried (week label), so S-07's failure mail names both weeks. Order (a)(b)(c) stays unchanged.
   Trigger: S-07, or the batched audit-fix slice if it comes first

Closed by automatic-friday-run, phase 1: the daily run prints the `current week not tried` line the failure mail carries

