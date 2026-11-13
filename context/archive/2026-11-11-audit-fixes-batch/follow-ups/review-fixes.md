# Follow-ups — audit-fixes-batch

Deferred from the slice (source: observability audits under `context/audits/observability/`, PR #35, #40, #43, and the batched follow-ups); each carries a `Trigger:` line.

1. DG-1 (audit 2026-11-11_1440): `build-digest` prints `held:` with a count but no age of the held items; an item held for weeks (for example a `pending` video from a channel removed from `sources.yaml`) looks fresh.
   Trigger: the next edit of `src/core/db/digests.ts` `eligible` or of the `held:` line in `src/core/run-build-digest.ts`, or a digest week showing the same held count for 3 weeks
   Closed by blog-post-summaries (phase 4: `held:` line carries `oldest=`) (DG-1).

2. DG-2 (audit 2026-11-11_1440): a stored summary that fails the schema is never claimed or retried (`summarise` sees the row), so every later `build-digest` exits 1 for it.
   Trigger: a `summarySchema` change, or an `item=… skipped reason=…` line repeated in 2 consecutive builds

3. SE-5 (audit 2026-11-11_1440): `markSent` overwrites `sent_at`; there is no history of the first delivery or the number of sends (needs migration 0007, for example a `send_count` column or a sends table). The `send` success line now carries `message_id` and the server reply, but only in the journal.
   Trigger: the next migration touching `digests`, or a question about how many times a week went out

4. PL-3: the image has no `APP_SHA`; a wave of bad digests or summaries cannot be pinned to a deploy from the command headers (`ARG APP_SHA` into the environment, printed in each command's header).
   Trigger: the next edit of the `Dockerfile`, or a digest incident needing the engine build (fired by portal-walking-skeleton Phase 3)
   **Closed (narrowed) by run-and-source-status: the dashboard shows the `app_tag` of the last recorded run (`record-run --tag`); the engine command headers still print no `APP_SHA`, so a digest incident needing the build still reads `ssh ad-ops runs`.**
   **Re-deferred by portal-walking-skeleton: the portal stage does not change engine identity and the scheduled path prints app_tag; new Trigger: S-02 (the first portal view showing engine runs) or a digest incident needing the engine build.**

5. EF-3: partial-outage accounting. A batch in which some videos pass and the rest fail with environment errors counts the failures once any video passes (rule R); a flaky half-outage can still spend attempts on healthy videos.
   Trigger: logs where `counted attempts=` rises for videos during a day with 529 or network errors

6. EF-4: a 429 thrown as an exception is classified by message text, not by a typed error in `src/core/summarise/agent.ts`; changing it would fire the open environment follow-ups #1 and #2 of `context/archive/2026-11-11-env-failures-and-unsent-week/follow-ups/review-fixes.md`.
   Trigger: the next edit of `src/core/summarise/agent.ts`

7. Carried from automatic-friday-run #12: the 06:00 Friday run that takes the lock late (about 07:19) can still be active at 07:30, so systemd merges the 07:30 start into it and the retry never happens.
   Trigger: a Friday whose 06:00 run started its steps after 07:15

8. Carried from automatic-friday-run #13d: `fetch`, `summarise` and `send` each get every secret of `secrets.env` through `--env-file`; per-step env files would narrow it.
   Trigger: a new secret added to `secrets.env`, or the next change to `deploy/systemd/ai-digest-run.sh` `step`

9. Rest of SE-7: there is no command to abandon an older unsent week (one that cannot be composed or no longer matters); the automatic `send` reports it on every run and exits 1 until `send <week>` is done by hand.
   Trigger: an older week reported as `uncertain` or `cannot be composed` for more than 2 Fridays

10. automatic-friday-run #13a rest: `scripts/image-smoke.sh` keeps its own copy of the hardened docker flag set (it runs outside the wrapper); the wrapper's copy is pinned by a test, the smoke's is not.
    Trigger: the next change to the hardened flags in `deploy/systemd/ai-digest-run.sh` (`HARDEN`)

11. S-09 (blog summaries): the wrapper's classifier reads `^0/[1-9][0-9]* channels ok` from the `fetch` summary line. A change of the fetch summary (blogs added) must keep that meaning "every source failed", or `deploy/systemd/ai-digest-run.sh` and its test must be updated; and a stop or failure line of a new blog step must be added to the alert classifier.
    Trigger: S-09 blog-post-summaries
   Closed by blog-post-summaries (phase 1: the `fetch` channel line stays the last line and byte-identical; the wrapper gained one grep for `^blogs: 0/N feeds ok` -> `fetch-blogs-failed`, no new step).

12. The Monday-to-Thursday check rule (`check-sent --previous`: previous week sent prints `late` and no alarm) rests on decision A5 of this slice, read against the owner's earlier "missed-Friday policy unchanged" answer.
    Trigger: owner answer to `[human]` 6.12 of `context/changes/audit-fixes-batch/plan.md`, or a missed or late digest week that the Monday check did not report
