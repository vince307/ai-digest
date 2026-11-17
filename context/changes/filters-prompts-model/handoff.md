# Handoff — `filters-prompts-model` (slice S-07)

Written by the `/10x-tdd phase 1` step: Phase 1 is committed (`51604b8`), test-first. Nothing reads the store yet
(Phase 2 wires the engine). The next agent must not get wrong: every CLI entry passes a fresh `{ AI_DIGEST_ROOT: root }`
to the settings store (done in `run-settings.ts`; `defaultRunSummariseDeps(root)` must do the same in Phase 2), and
`settings.db` is created only by a write after every refusal.

## 1. State

| | |
|---|---|
| Branch | `feat/filters-prompts-model` |
| Commits | `51604b8` Phase 1 (code + tests) on top of the six docs commits; this handoff and the Progress ticks follow |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `in_progress` |
| `## Progress` Phase 1 | 1.1-1.3 ticked, 1.4 `[reviewer]` left |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/settings-migrations/0001_settings.sql` | one-transaction track: `prompt_versions`, `settings`, `previews` (no text columns) |
| `src/core/db/settings.ts` | store: `settingsDbPath`, `readSettingsState` (absent/ok/too_new/unreadable, never throws), `insertVersion`, `setActive`, `setModelRow`, `pruneVersions`, `beginPreview`, `finishPreview`, `settleStalePreviews`, `countPreviewsSince`; readers existence-gated |
| `src/core/settings/{models,defaults,operations}.ts` | closed model list (`DEFAULT_MODEL` a literal, test keeps it equal to `SUMMARY_MODEL`), `imagePrompt(kind)`, `savePromptVersion`/`restorePromptVersion`/`resetPromptToDefault`/`setModel`, `HISTORY_CAP` 20, `MAX_PROMPT_CHARS` 32 000 |
| `src/core/config/write-sources.ts`, `src/core/sources/operations.ts` | `setFiltersEntry`, `setFilters` (bounds 1-3600 / 1-60, `FILTER_BOUNDS`) |
| `src/core/run-settings.ts`, `cli.ts`, `package.json` | `pnpm run settings show|set-filters|set-model|restore|default` |
| Tests | `db/settings.test.ts`, `settings/operations.test.ts`, `settings/defaults.test.ts`, `sources/set-filters.test.ts`, `run-settings.test.ts` (43 tests) |

## 3. Verification

| Command | Result |
|---|---|
| First RED (stubs in place) | `AssertionError: expected { result: 'failed', cause: 'stub' } to deeply equal { result: 'ok' }`; `expected 99 to be +0`; `expected { state: 'unreadable' } to deeply equal { state: 'absent' }` (41 failed) |
| GREEN | 43/43 in the five new files |
| Deliberate breaks | `readHandle` without existence check: red `a reader answers absent and creates nothing` (asserts the file and `data/` are absent after the read; meta-check ok). `out_of_range` bound dropped: 5 red (4 `setFilters` bound cases, CLI `refused is 1`). Prune ignoring the active version: red `pruneVersions keeps the newest N and never deletes the active version`. Each restored, 43/43 again |
| lint / format / typecheck | green (one unused import fixed) |
| unit (sandbox off) | 122 files / 2603 tests passed; baseline 117 / 2560: delta +5 files / +43 tests |
| build / smoke 3100 | green / `portal-local: ok` |
| e2e | skipped: `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd filters-prompts-model phase 2`

## 5. Open

- Rows left in Phase 1: 1.4 `[reviewer]`.
- Phase 2 must: make `agent.ts` take the model/prompt, use `effectiveSummariseConfig` once per process with
  `{ AI_DIGEST_ROOT: root }`, add the backup/`deploy/` regexes for `settings.db`, trace the track in `next.config.ts`.
- `SUMMARY_MODEL` stays in `summarise/agent.ts`; `settings/models.ts` holds a literal copy (bundle safety), a test pins equality.
- Other rows/risks as in plan `## Known risks`; `[human]` 2.7, 3.6, 6.5, 6.6; `[visual]` 6.4.

## 6. Autonomous decisions

1. Driver kept `tdd` (no mixed-phase split); scaffolding (migration SQL, CLI wiring, stubs) done inline.
2. `DEFAULT_MODEL` is a literal in `settings/models.ts`, not an import of `summarise/agent.ts`: that module would pull the
   adapter into page graphs. Would change: Phase 2 moving `SUMMARY_MODEL` to `models.ts`.
3. `savePromptVersion` refuses `unchanged` against the image text too when the default is active (no file created).
4. A `settings.db` that is `unreadable` (not a database) fails writes with cause `SETTINGS_UNREADABLE`, like `too_new`.
5. CLI has no `save` command (the plan lists none): prompt text goes in through the portal.
6. A test fixture comment spacing is normalised by `yaml` (as for add/remove); the fixture uses single-space comments.
7. No lessons file exists; none applied.
