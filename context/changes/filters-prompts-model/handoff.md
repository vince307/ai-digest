# Handoff — `filters-prompts-model` (slice S-07)

Written by the `/10x-implement phase 5` step: Phase 5 (seam sweep and docs) is committed (`89411f2`). Phases 1-5 are done; Phase 6 (E2E and visual gate) is next. The next agent must not get wrong: `src/app/settings/**` must never reach `core/settings/preview.ts`, `core/summarise/input.ts`, `core/chat/turn.ts` or `core/chat/share.ts` (`settings-imports.test.ts` is the guard), and the E2E seed now deletes `data/settings.db*` per run.

## 1. State

| | |
|---|---|
| Branch | `feat/filters-prompts-model` |
| Commits | `51604b8` P1, `e134355` P2, `0dd2daa` P3, `ba8e091` P4, `89411f2` P5 on top of the docs commits; this handoff follows |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `in_progress` |
| `## Progress` Phase 5 | 5.1-5.3 ticked; 5.4 `[reviewer]` left |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `AGENTS.md` | new bullet „Settings (S-07)” (page, actions, preview route, `src/core/settings/`, `db/settings.ts`, `settings-migrations/`, bundle rule, tracing, journal words); new `pnpm run settings …` command line with the `summarise:` header words and the backup `meta` words; `ssh ad-ops runs` word list gains `settings_save=\|settings_preview=\|settings_db=` |
| `deploy/README.md` | § 13 rollback note for `settings.db`; § 15 settings paragraph (three journal words, reinstall before the first save and what fails if skipped, header words); § 16 settings page paragraph and the word list; § 17 snapshot file list, `meta` words, restore of `data/settings.db` (remove `-wal`/`-shm` first), pull script note |
| `tests/e2e/support/engine-seed.ts` | removes `settings.db`, `-wal`, `-shm` per run; the existing seed already has accepted videos with `ok` transcripts and stored summaries and a post with stored text (preview candidates), so no new rows |
| `context/changes/filters-prompts-model/follow-ups/review-fixes.md` (new) | the `agent.ts` follow-ups re-armed to `Trigger: the next edit of the error classification or result parsing in src/core/summarise/agent.ts` (#24, audit #6, env #1/#2, source-health #2; `failed-item-retries` #1 already closed), plus `supportedModels()`, no history for filters/model/previews, `runBackup` newer-optional-db for `settings-migrations/0002`, the `chat_db=error` misattribution |
| `plan.md` | Progress 5.1-5.3 ticked with the sha |

## 3. Verification

| Command | Result |
|---|---|
| validate-rule-files.sh | PASS (24 files, 281 paths, 0 missing) |
| lint / format:check / typecheck | green |
| unit (sandbox off) | 132 files / 2697 tests; baseline 132 / 2697: delta 0 (docs, seed only) |
| build / smoke 3100 | green / `portal-local: ok` |
| e2e (full, reseeded root) | 55 passed (baseline 55, delta 0); ports 3100/3102/3103 free after |
| Deliberate break | `src/core/settings/missing.ts` named in `AGENTS.md`: `validate-rule-files.sh` `missing: 1`, FAIL; restored, PASS. Meta-check: the validator reads the rule files' backticked paths, so the break proves the path check on `AGENTS.md`, not that the new lines are accurate (that was a manual read against the code) |
| Seam sweep | journal words, `ad-ops-root` regex (`settings_save=\|settings_preview=\|settings_db=` present), backup `meta` words, CLI `settings` command, `next.config.ts` tracing (`settings-migrations`) and the `summarise:` header all agree with the code; no TODO/stale phase comments in the S-07 files; no duplicated helper found. The docs had been the only gap |

## 4. Next command

`/10x-e2e filters-prompts-model phase 6`

## 5. Open

- Rows left in Phase 5: 5.4 `[reviewer]`.
- Earlier: 2.5 `[reviewer]`, 2.6 `[reviewer] (CI at ship)`, 2.7 `[human]`; 3.5 `[reviewer]`, 3.6 `[human]`; 4.4 `[reviewer]`; Phase 6: `[human]` 6.5, 6.6, `[visual]` 6.4.
- The runbook says the emergency CLI `settings default <kind>` has no `ai-digest-run` mode; it is run from the image directly. If the owner wants a wrapper mode, that is a new change.
- `/settings` has no `[visual]` pass yet (Phase 6). I did not run the seed against a root holding a stale `settings.db` by hand (the sandbox denied it); the deletion loop mirrors the `share.db` one and the full E2E ran green on the reseeded root.

## 6. Autonomous decisions

1. Driver `impl` kept; Phase 5 only, stopped after the commit.
2. No new seed rows: the seed already has preview candidates of both kinds with usable text and summaries; adding rows would shift counts other specs assert. Would change: Phase 6 needing a specific candidate title.
3. Follow-ups: `failed-item-retries` #1 is listed as already closed, not re-armed; the five open `agent.ts` ones share one narrower trigger as plan-review F3 says.
4. The runbook states the CLI emergency path without inventing an `ai-digest-run` mode.
5. Vitest, build, smoke and Playwright ran with the sandbox disabled; no lessons file exists, none applied.
