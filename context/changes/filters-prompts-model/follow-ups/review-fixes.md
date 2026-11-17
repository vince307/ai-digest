# Follow-ups — filters-prompts-model (S-07)

Opened in Phase 5. Each carries a `Trigger:` line.

## Carried over from Phase 2 (plan-review F3), re-armed

The S-07 edit of `src/core/summarise/agent.ts` added a `model` parameter and an export and touched no error path, result
parsing or classification, so none of these was taken. Original sources are in the archives named.

1. `oneLine`/`tailSuffix` and the `is_error` reason are scrubbed of URL userinfo only (no token-shaped redaction, no
   quote or control-character strip, no cap on the total); `run-summarise.ts` prints it inside a line
   (`context/archive/2026-11-11-observability-fixes/follow-ups/review-fixes.md` #24).
   Trigger: the next edit of the error classification or result parsing in `src/core/summarise/agent.ts`
2. A 429 thrown as an exception is classified by message text, not a typed error (`audit-fixes-batch` #6).
   Trigger: the next edit of the error classification or result parsing in `src/core/summarise/agent.ts`
3. `env-failures-and-unsent-week` #1: `observability-fixes` #24 carried on (redaction is not retry accounting).
   Trigger: the next edit of the error classification or result parsing in `src/core/summarise/agent.ts`
4. `env-failures-and-unsent-week` #2 (carried from `markdown-weekly-digest` #6): digest language, writer-side
   validation of the summary.
   Trigger: the next edit of the error classification or result parsing in `src/core/summarise/agent.ts`
5. `source-health-and-blog-fixes` #2 (rest of `video-verdict-summary` #8): validate the stored JSON in
   `createSummaryStore().get`, `ON CONFLICT` instead of `INSERT OR REPLACE`, draft-7 JSON schema, a minimal `env` for
   the SDK subprocess. (`failed-item-retries` #1 is already closed by `env-failures-and-unsent-week`.)
   Trigger: the next edit of the error classification or result parsing in `src/core/summarise/agent.ts`

The preview adapter (`src/core/settings/preview-agent.ts`) emits fixed words only, so #1's quote problem cannot reach a
new line from the portal.

## New

6. `Query.supportedModels()` is not called: the model allow-list (`src/core/settings/models.ts`) is a literal pair. A
   subscription not listing `claude-opus-5-5` would show up only as a failed summary or preview.
   Trigger: the next change to `src/core/settings/models.ts` or a model bump of `SUMMARY_MODEL`
7. Filters and the model keep no history (only prompts have versions); a persistent summary history for previews does
   not exist (a preview is shown once and not stored).
   Trigger: the owner asks for an audit trail of settings or for stored previews
8. `runBackup` fails the whole snapshot on a newer optional database (`context/archive/2026-11-16-team-summary-share/follow-ups/review-fixes.md`);
   `settings.db` is a third such file, still at track `0001`, where the follow-up does not fire.
   Trigger: `src/core/db/settings-migrations/0002` or any later optional-database track
9. A settings store fault takes chat and share down through the preview budget count and logs `chat_db=error` (fail
   closed by design, plan-review F4); the cause is read from `/settings` and the `settings=` header word.
   Trigger: the next edit of `src/core/chat/guards.ts` `chatAvailability`
