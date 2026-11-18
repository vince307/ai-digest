# Handoff — `silent-fallback-alarms` (slice fix:silent-fallback-alarms)

Phase 1 is done and committed (`e776019`): error identity through `StoreFault` causes, the settings fault carried by
`readSettingsState`, the BUSY retry in `effectiveSummariseConfig`, the `/settings` log tail. Phase 2 (daily alarms
`settings-store`, `pull-stamp`) is next. Note for Phase 2: the engine's `summarise` header already ends `settings=<word>`;
nothing about it changed.

## 1. State

| | |
|---|---|
| Branch | `feat/silent-fallback-alarms` |
| Commits | new, research, plan, merge, plan-review, Phase 1 (`e776019`), this handoff |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 32 (Phase 1: 1.1–1.4 ticked with sha, 1.5 `[reviewer]` left) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/portal/log.ts` | `describeDbError`: generic `Error` without valid code walks one cause level (`describeOne`) |
| `src/core/db/settings.ts` | `SettingsState` `too_new`/`unreadable` carry `fault: unknown` |
| `src/core/settings/effective.ts` | `effectiveSummariseConfig(env, deps?: { read })`, `BUSY_RETRIES = 2` on `SQLITE_BUSY*` |
| `src/app/settings/settings-props.ts` | `settings_db=` line passes `{ error: state.fault }` |
| tests | `log.test.ts` (describe "describeDbError cause identity"), `effective.test.ts` ("BUSY retry"), `db/settings.test.ts` (NOTADB fault), `settings-props.test.ts` (tail rows), `operations.test.ts` (toMatchObject) |
| `AGENTS.md` | Settings paragraph: ` | <Name CODE>` on `settings_db=` and pool-gate lines |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| RED | 7 assertion failures, e.g. `expected 'Error' to be 'SqliteError SQLITE_BUSY'` (log.test.ts), `expected +0 to be 3` (effective.test.ts), `expected undefined to match object { code: 'SQLITE_NOTADB' }` (settings.test.ts) |
| Deliberate breaks | (a) cause walk dropped: StoreFault row red; (b) walk despite valid code: coded-top row red; (c) retry on every unreadable: CORRUPT/too_new one-read row red; (d) retry cap 50: BUSY x3 row red; each restored, green again |
| Meta-check | (a) uses the real `StoreFault` class; retry rows use an injected reader, so they prove the loop, not SQLite locking (NOTADB row covers the real reader) |
| lint / format / typecheck | green |
| unit (sandbox off) | baseline 158 files; now 158 files, 3046 tests all passing (+10 tests, 0 files) after fixing `operations.test.ts` `toEqual` -> `toMatchObject` |
| build / smoke 3100 | green / `portal-local: ok`; port free after |
| e2e | skipped (`Full e2e in phase gate: no`) |

## 4. Next command

`/10x-tdd silent-fallback-alarms phase 2`

## 5. Open

- `[reviewer]` 1.5: only NAME/CODE words reach a portal tail; retry only in `effectiveSummariseConfig`.
- `[human]` 2.7, `[visual]` 3.6, post-ship 4.10–4.12 as in the plan.
- Phase 4 seam sweep: mark archived backup follow-up item 4 closed, amend S-08 follow-up 7.
- No guards.test.ts row was added: the StoreFault identity is pinned in `log.test.ts` through the real class.
- No lessons file exists.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Commit set | planned files only | stage all | contract | unrelated dirty paths (none existed) |
| 2 | Manual gate / next-phase prompts | skipped, stopped after phase | wait | unattended run | none |
| 3 | Existing too_new log test and two `toEqual({state})` assertions | updated to the new contract (tail, `toMatchObject`) | leave | the phase changes exactly these shapes | none |
| 4 | guards.test.ts row | not added | add | log.test.ts uses the real StoreFault; duplicate | reviewer asking for a guard-level row |
| 5 | Commit message | `fix(...)` Polish | `test(...)` | production code dominates | none |
