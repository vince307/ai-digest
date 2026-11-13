# Handoff — `run-and-source-status` (slice S-02), phase 1 done

Written by the `/10x-tdd phase 1` step of run `2026-11-13-obsfix3-s02`. Phase 1 (engine read layer) is committed as
`7d18264`; rows 1.1–1.5 ticked, 1.6 is `[reviewer]`.

## 1. State

| | |
|---|---|
| Branch | `feat/run-and-source-status` |
| Commits | earlier steps, `7d18264` (P1 code + tests), plus this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 43 (P1 only 1.6 `[reviewer]` open) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/read-only.ts` (+test) | `openReadOnly`, `readOnlyHandle` (cache per path, busy/failed never cached), `withReadPass` (one transaction, `user_version` re-checked), `classifyDbError`, tolerance policy comment |
| `src/core/status/{engine-root,dashboard,schedule,format}.ts` (+tests) | `engineRoot`, `readEngineStatus` (store calls only), `SCHEDULE`/`nextDigestAt`, `formatWarsaw` |
| `src/core/summarise/batch.ts` | `POST_BATCH_CAP`, `postsDeferred` (moved out of `run-summarise.ts`) |
| `src/core/db/{source-health,digests,open}.ts` | `list()`, `latest()`, `sendState`, `heldTotal`; `coded` and `engineMigrationsDir` exported |
| `src/core/paths.ts` | `engineDbPath(root)`, used by `run-{fetch,transcripts,summarise,build-digest,check-sent,send,backup}.ts` |
| `src/core/portal/{login,log}.ts` | one shared `portal.db` handle (`closePortalHandle`, `deps.openPortalDb`), dedup map capped at 256 (`seenSize`) |

## 3. Verification

| Command | Result |
|---|---|
| RED (new files, stub with wrong values) | `format.test.ts`: `AssertionError: expected '' to be '8 lis, 07:02'`; store cases: `TypeError: store.list is not a function`, `sendState is not a function`, `seenSize is not a function`; other new files `Cannot find module` before code |
| `pnpm lint && pnpm format:check` | clean |
| `next typegen && tsc --noEmit` | clean |
| `vitest run` (sandbox off) | `Test Files 70 passed (70)`, `Tests 1634 passed` = baseline 66/1609 + 4 files / +25 tests; existing `run-*` tests unchanged |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| `pnpm exec playwright test` (cold, 3102/3103 free) | `7 passed` (baseline 7, single `portal.db` handle) |
| Break 1: `defaultOpen` → `new Database(path)` | red: `expected function to throw an error, but it didn't` (write refused) — the missing-file case first stayed GREEN (missing dir throws anyway); strengthened with a case "missing file in an existing directory, file not created" and re-broke: 2 red; restored (cmp) |
| Break 2: source state forced to `"never"` | red: `joins sources.yaml with source_health` mismatch; restored (cmp) |
| Break 3: naive waiting-transcript `SELECT` | red: `expected 3 to be 1`; restored (cmp). Meta-check: the seed has `naive != store` asserted in the test itself |
| Byte-identical engine file after 20 reads | passes (`sha256` + `user_version` unchanged); note it does not go red under break 1 (reads never write) — the write-refused case carries that claim |

## 4. Next command

`/10x-tdd run-and-source-status phase 2`

## 5. Open

- 1.6 `[reviewer]` (no SQL/Next import under `src/core/status/`, one sync pass, policy comment) left for impl-review.
- Not done from the plan: `login.ts` keeps a cached handle past a vanished file only when `existsSync` says the file is there (checked per call); not dropped on busy.
- `readEngineStatus` returns `held: {total, oldest}` separately from `counts` (P5 renders from these); `lastDigest.send` is `DigestSendState`.
- `unavailable.reason` is the error code (`SQLITE_CANTOPEN`, `DB_TOO_NEW`, `DB_TOO_OLD`, `BUILD_PHASE`) or `not_configured`/`sources`.
- Phase 2 still needs the `runs.db` track and `outputFileTracingIncludes` update (P2/P4).

## 6. Autonomous decisions

1. **Driver stays `tdd`** (implementation absent; checked by grep for `read-only`, `src/core/status`).
2. **Manual gate / commit message / next phase prompts**: committed the planned set only, proposed message accepted, stopped after P1.
3. **`engineDbPath` applied across `run-*.ts`** (the droppable part of P1) because it was mechanical and tests stayed byte-identical.
4. **Shared `portal.db` handle** dropped on any non-busy statement error so a damaged or replaced file self-heals; busy keeps it.
