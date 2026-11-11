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
