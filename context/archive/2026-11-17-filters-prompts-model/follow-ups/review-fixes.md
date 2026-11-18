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

## From the impl review (`reviews/impl-review.md`)

10. `runSettingsPreview` paths still without a case: the `withDeadline` callback (`cause=deadline`), the `TURN_MAX_MS`
    timer (`cause=timeout`), a limit without `resetsAt` (the 5 h `FALLBACK_PAUSE_MS`), `limitWarning` words on a done
    preview, a `beginPreview` failure (`unavailable` + `settings_db=error`), a throwing `emit`, the `previews.status` of
    `done`/`paused`/`run_active`, the `settings_preview=refused reason=<w>` lines, and the guard order with two refusals
    active at once (impl-review F3; the agent-throw and disconnect cases were added there).
    Trigger: the next edit of `src/core/settings/preview.ts` or `src/core/chat/guards.ts` `runAvailability`
11. `savePromptVersion`/`restorePromptVersion` write `insertVersion`, `setActive`, `pruneVersions` as three short
    transactions; a fault between them leaves an inactive extra version and answers `failed` (benign, the cap prunes it).
    One store helper in one `db.transaction` would make the save atomic (impl-review F5).
    Trigger: the next edit of `src/core/settings/operations.ts` or `src/core/db/settings.ts`
    Closed by digest-recipients-test-mail (p1): `commitPromptVersion` runs the three writes in one transaction.
12. Duplicates: `preview.ts` `invalid()` repeats the empty/too_long/NUL rules of `savePromptVersion`, the sha256 helper
    exists in `operations.ts` and inline in `preview.ts`, `db/settings.ts` `STALE_GRACE_MS` copies `DEADLINE_GRACE_MS`
    by comment; `chat/agent.ts` now exports ten internals for `preview-agent.ts` (impl-review F6).
    Trigger: the next edit of the prompt text rules or of `src/core/chat/agent.ts` exports
13. `settings-props.ts` logs a sources-file fault as `settings_db=sources` and a missing image prompt as
    `settings_db=default_prompt`, under the settings store word; other pages use `sources=` (impl-review F7).
    Trigger: the next edit of `src/app/settings/settings-props.ts` or of the `portal:` word list in `deploy/ops/ad-ops-root`
    Closed by digest-recipients-test-mail (p3): `settings-props.ts` logs `sources=<cause>` and `prompt_image=missing`; the `ad-ops-root` filter learns `prompt_image=` in Phase 4.
14. After a refused filters save (`out_of_range`, `invalid_input`) the form resets to the stored values, so the refusal
    stands under a valid number, not under the value it refused (visual gate 6.4, shots 05). Keep the submitted values
    in the action state (or control the fields) so the refused value stays visible with its message.
    Trigger: the next edit of `src/app/settings/filters-form.tsx` or the owner's row 6.5 review
