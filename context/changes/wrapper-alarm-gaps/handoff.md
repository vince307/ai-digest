# Handoff — `wrapper-alarm-gaps` (slice fix:wrapper-alarm-gaps, non-roadmap)

Written by the `/10x-tdd` step, Phase 1 (commit 83dbebe), run `2026-11-23-audit-fixes-2`. Phase 1 is done and committed; the next agent must remember that the wrapper still matches only `store=too_new|unreadable|invalid` (`RECIPIENTS_STORE_ERE`), so `store=no_root` and the CLI `store=` word need Phase 2/wrapper handling, not a change in Phase 1 code.

## 1. State

| | |
|---|---|
| Branch | `feat/wrapper-alarm-gaps`, cut from `main` at `a3d0cd7` |
| Commits | identity, research, plan, plan review, `83dbebe` feat Phase 1 (+ handoff commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` is set by the next step if not yet (unchanged here) |
| `## Progress` rows remaining | 31 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/portal/log.ts` | `describeDbError`: bounded (5 links) walk over `cause` / `AggregateError.errors[0]` to the first coded error; `NonError` for non-Error values |
| `src/core/settings/recipients.ts` | `store: "no_root"` for a missing root |
| `src/core/settings/test-mail.ts`, `src/core/run-test-mail.ts` | CLI continues past a store fault; result carries `store`/`storeFault`; line `test-mail: <r> recipients=<n> source=env store=<w>[…][ \| Name CODE]` |
| tests | `log.test.ts` (`describeDbError cause walk`), `recipients.test.ts`, `test-mail.test.ts`, `run-test-mail.test.ts`, `run-send.test.ts` (`a missing engine root … store=no_root`) |
| `plan.md` | rows 1.1–1.5 ticked with sha; 1.6 `[reviewer]` left |

## 3. Verification

| Command | Result |
|---|---|
| RED (observed before code) | e.g. `AssertionError: expected 'Error' to be 'SqliteError SQLITE_NOTADB'` (3-level chain), `expected 'AggregateError' to be 'SqliteError ECONNREFUSED'`, `expected 'unreadable' … no_root`, `expected 1 to be +0` (CLI test-mail); 12 failing, real assertions (functions existed, so no stub needed) |
| Vitest full | 183 files / 3400 tests (baseline 183 / 3391, +9 tests, 0 files); existing rows for NonError / deeper chain / CLI store changed deliberately |
| lint, format:check, tsc | clean |
| build, smoke 3100 | green, port stopped |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Import guard | only `src/core/manual/status.ts`; no Dockerfile/.dockerignore diff |
| Break (a) walk limit 5→1 | 7 red in log.test.ts, restored; meta: chain rows build real `Error` objects with `cause`/`AggregateError` |
| Break (b) `no_root`→`unreadable` | 3 red (recipients, run-send), restored |
| Break (c) CLI refuses again | 3 red (test-mail, run-test-mail), restored |
| Privacy | cause chain with address/path messages yields only `Name CODE` (log.test.ts) |

## 4. Next command

`/10x-tdd wrapper-alarm-gaps phase 2`

## 5. Open

- `[reviewer]` 1.6: no tail from a message; portal test-mail form state unchanged (portal path still `refused/store`).
- Phase 2 must add `no_root` to the wrapper's recipients-store match and `RECIPIENTS_STORE_ERE` (`deploy/engine-line-fixtures.ts`) / rollback row (plan Phase 1 note).
- `[human]` rows unchanged: 2.8, 3.6, 4.6, 4.7, 5.7, 5.5, 5.6; `[reviewer]` 5.4.
- Deferred OB-230 (11-18) and retry-count follow-up as in plan.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | Driver stays `tdd`; functions existed but the behaviours were absent | redirect to impl | RED observed on assertions | none |
| 2 | Commit only the planned set, stop after Phase 1 | staging extras / continuing | step prompt | none |
| 3 | CLI result carries `store`/`storeFault` beside `fault` | reusing `fault` | `fault` means the send's own failure; keeps both tails distinct | a need for two tails |
| 4 | `RECIPIENTS_STORE_ERE` left for Phase 2 | adding `no_root` now | wrapper change belongs to Phase 2 | none |
