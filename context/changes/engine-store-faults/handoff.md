# Handoff — `engine-store-faults` (slice fix:engine-store-faults)

Written by the `/10x-tdd` Phase 1 step of run `2026-11-23-audit-fixes`. Phase 1 is committed (`799be5e`): store and SMTP
faults now reach the engine and portal lines as ` | Name CODE`, and the CLI test mail is off the daily cap. The next agent
must not get wrong: runtime code never imports `deploy/` (Phase 2 defines `ADVISORY_REASONS`, `DAILY_ALERT_LINE_RE`,
`FRIDAY_REASONS_LINE_RE` in `src/core/run-notify-failure.ts`; `deploy/engine-line-fixtures.ts` only re-exports them), and
every tail comes from `describeDbError`, never `fatal.ts` `describeError`.

## 1. State

| | |
|---|---|
| Branch | `feat/engine-store-faults`, cut from `main` at `c37fc20` |
| Commits | phase 1 commit `799be5e` plus this handoff commit, after the 5 docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (left as is; `implementing` is set when the phases run to the end) |
| `## Progress` rows remaining | 18: Phase 1 left only `1.7 [reviewer]`; Phases 2 and 3 open |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/settings/{recipients,effective,operations,test-mail}.ts` | `fault` carried on `EffectiveRecipients`/`EffectiveSummariseConfig`, `guardStore` passes `state.fault`, `TestMailResult` `failed\|uncertain` + `refused/store` carry `fault`, `refused/smtp_config` carries `missing`, CLI skips `claimTestMailSlot` |
| `src/core/run-send.ts`, `run-summarise.ts`, `run-test-mail.ts`, `src/app/settings/actions.ts` | lines with ` \| Name CODE`; `missing=` names; action catch has no `recipients=` |
| `deploy/engine-line-fixtures.ts` | new, test-only: `SUMMARISE_SETTINGS_ERE`, `RECIPIENTS_STORE_ERE`, `OLD_IMAGE_LINES`, `NEW_IMAGE_LINES` (Phase 3 adds the rest) |
| tests | `recipients|effective|operations|test-mail.test.ts`, `run-send|run-summarise|run-test-mail.test.ts`, `app/settings/actions.test.ts`, `deploy/systemd/ai-digest-run.test.ts` describe „engine line seam (fault tails)” |
| `context/changes/engine-store-faults/plan.md` | rows 1.1-1.6 ticked with `799be5e` |

## 3. Verification

| Command | Result |
|---|---|
| RED (first assertions) | `recipients.test.ts`: `expected undefined to be an instance of Error`; `effective.test.ts`: `expected undefined to be Error: c { code: 'SQLITE_CORRUPT' }`; `operations.test.ts` corrupt store: cause was `SETTINGS_UNREADABLE`, not `SqliteError SQLITE_NOTADB`; `test-mail.test.ts` 7 red (e.g. `expected 'cap' to be 'sent'`, `expected 'Error' to be 'Error ECONNECTION'`); `run-send`/`run-summarise` tail rows red; `run-test-mail` 3 red when the line builder was reverted |
| GREEN / suites | Vitest 183 files / 3359 tests = baseline 183 / 3331 + 28 tests, files +0 |
| Deliberate breaks, each red then restored | (a) `effectiveRecipients` drops `e`: 2 red; (b) `guardStore` invented code: 2 red; (c) CLI claims slot: 3 red; (d) tail before `settings=`: 2 red; (e) action catch re-adds `recipients=0`: 1 red |
| Meta-check (d) | the summarise row matches `SUMMARISE_SETTINGS_ERE`, which the wrapper test asserts is verbatim in `ai-digest-run.sh`, so it proves the wrapper grep, not a copy; old and new image lines record the same reasons through the real script (12 rows green, wrapper unchanged) |
| `pnpm lint && pnpm format:check` | green (Prettier fixed on `actions.ts`/`actions.test.ts`) |
| `next typegen && tsc --noEmit` | green |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | green |
| `grep -rn SETTINGS_UNREADABLE src/` | empty |
| import guard (`grep -rln 'from "[./]*deploy/' src/core src/lib`, non-test) | only pre-existing `src/core/manual/status.ts` |
| E2E | skipped: phase says `Full e2e in phase gate: no` |
| Privacy rows | SMTP error with an address and a store error with a path message: only name and code reach any line (`run-test-mail`, `actions`, `run-send`, `run-summarise` tests) |

## 4. Next command

`/10x-tdd engine-store-faults phase 2`

## 5. Open

- Manual rows: 1.7 `[reviewer]` (no tail from `describeError`/a message; `missing=` names only; action form state unchanged), 2.6 `[human]`, 3.10 `[human]`; reviewer rows 2.7, 2.7, 3.8, 3.9 as in plan.
- Docs still saying the CLI test mail is „counted against the cap” (AGENTS.md, deploy/README.md) belong to the Phase 3 seam sweep.
- Phase 3 needs Docker with the sandbox disabled. Known risks and follow-ups as in the plan (`## Known risks`).
- No `DESIGN-GAP`, no lessons file.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | Commit only the planned set (no dirty strays), stop after phase 1; manual gate not waited for | stage everything, ask | contract rule 1 | none |
| 2 | Commit message proposed by the skill accepted, Polish subject | edit | contract rule 1 | none |
| 3 | `run-test-mail` and the action tail rows seen red by reverting the builder / by break (e), not by a separate first run | rewrite the order | same RED evidence, recorded in §3 | none |
| 4 | Existing rows adapted: CLI cap row became „CLI is free of the cap”; `toEqual` on store results became `toMatchObject` because `fault` is now present | keep old rows | behaviour changed by design (OB-218) | none |
