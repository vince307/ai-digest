# Handoff — `run-and-source-status` (slice S-02)

Written by the `/10x-impl-review run-and-source-status` step of run `2026-11-13-obsfix3-s02`. Full-plan review done: **MERGE: CLEAR**; one warning fixed (`859e7a0`, the run line now shows the short `app_tag`), four observations recorded. Next is the visual gate; the dashboard's run line gained a short mono tag after the date since P5, so screenshots must be taken on a build of `859e7a0` or later.

## 1. State

| | |
|---|---|
| Branch | `feat/run-and-source-status` (cut from `main` at `c1409ce`) |
| Commits | `1f38a43` … `4823a44` (earlier steps), `859e7a0` (impl-review fix), plus this review/handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 9: 4.7, 4.8 `[reviewer] (CI at ship)`; 5.9 `[visual]`; 4.9, 4.10, 4.11, 5.10, 5.11, 6.6 `[human]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/run-and-source-status/reviews/impl-review.md` | the review report (verdict APPROVED, findings F1–F5, suites, proofs), ends `MERGE: CLEAR — …` |
| `src/app/dashboard/run-summary.tsx` | `RunLine` renders `run.appTag.slice(0, 7)` mono muted (F1, `859e7a0`) |
| `tests/e2e/support/seed-constants.ts`, `tests/e2e/support/engine-seed.ts`, `tests/e2e/run-and-source-status.spec.ts` | `SEED_APP_TAG` shared; the spec asserts the short tag on the „Dzienny” line (F1, `859e7a0`) |
| `context/changes/run-and-source-status/plan.md` | rows 1.6, 2.7, 3.6, 5.7, 5.12, 6.5 ticked `— 859e7a0` |
| `context/changes/run-and-source-status/follow-ups/review-fixes.md` | #7 (shared `digestCounts`, F3), #8 (`cmd_runs` window, F4), each with `Trigger:` |
| `context/changes/run-and-source-status/change.md` | status `impl_reviewed` |

## 3. Verification

Baseline (contract, `c1409ce`): 66 files / 1609 tests, e2e 7.

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check`; `next typegen && tsc --noEmit` | clean, before and after the fix |
| `vitest run` (full, sandbox off) | 73 files / 1686 tests = 66 + 7 files, 1609 + 77 tests |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | ok, before and after the fix; `runs-migrations/0001_runs.sql` in the standalone trace; 3100 free |
| `pnpm exec playwright test` (full, cold) | 11 passed = 7 + 1 `engine-seed` + 3 P6; again 11 after the fix; 3102/3103 free |
| amd64 image build + `scripts/image-smoke.sh ai-digest:local` | `ALL PASSED` with the three planned new PASS lines (plus `portal refuses a missing engine database and creates nothing`) |
| `install-ops.test.sh`; shellcheck; actionlint | `ALL PASSED`; exit 0; exit 0 |
| Break: `defaultOpen` `readonly: false` | `read-only.test.ts` write-refused case red, restored |
| Break: `readEngineStatus` `empty` → `ok` | E2E source-state test red (`Expected substring: "Brak wpisów"`), counts test green, restored |
| F1 RED → GREEN | tag assertion red on the unfixed `RunLine`, green after |
| Migration on data | seeded root: `runs.db` v1 re-opened by a 4th `record-run` (4 rows); 25 portal read passes; `ai-digest.db` sha256 `086100d55e66cfed` unchanged, v8 |
| Rollback | old `cli.ts` (`c1409ce` = `673076f`): `record-run` → exit 2, nothing created (wrapper test: `record=failed record_exit=2`, exit/alert/stamp unchanged); new image with old mounts → engine `unavailable` (`sources`), runs `none`, nothing written |
| Real record bound | stub ignoring TERM: `record_exit=137` after 15 s + `docker rm`; honouring TERM: `124` after 12 s; final `exit=0` unchanged |
| Native arm64 mount | `root:ro` + `data` rw: idle WAL read v8, write refused, root not writable; `root:ro` alone: `unable to open database file (14)` |

All scratch roots and containers were in the scratchpad / `--rm`; no server, port or container left running.

## 4. Next command

`visual gate run-and-source-status`

## 5. Open

- Visual (5.9): states (a)–(g) at 1280 and ~400 px; note the short tag (`e2e0e2e`) now on each recorded run line (`src/app/dashboard/run-summary.tsx` `RunLine`).
- `[reviewer] (CI at ship)`: 4.7 (`image` log: the three new PASS regex lines, `ALL PASSED`), 4.8 (`gate` `Test Files .*passed`; `ops-check` units verified, `ALL PASSED`).
- `[human]`: 4.9 Deploy smoke, 4.10 reinstall + § 16, 4.11 live proof; 5.10 DESIGN-GAP copy 1–8; 5.11 deviations (a)–(f), incl. the rw `data/` blast radius; 6.6 test-plan / test-stack refresh.
- Busy and unavailable dashboard states are unit-covered only (not reachable through the seed).
- Follow-ups #1–#8 in `follow-ups/review-fixes.md` (#7 `digestCounts` in `src/core/status/`, #8 `ad-ops-root` `cmd_runs`).

## 6. Autonomous decisions

1. **F1 fixed in place, not deferred**: added the tag after the date and kept the existing mode word (no redesign of the line). Rejected: replacing the mode word (layout change before the visual gate). Would change: the visual gate or the owner preferring the tag in place of the mode word.
2. **Row 5.7 ticked**: the unplanned files are seam fixes and test helpers within the plan's intent (F2). Would change: an extra file crossing "What We're NOT Doing".
3. **F3 deferred** to follow-up #7 rather than refactoring the aggregator after its gate. Would change: a later change to the counts.
4. **Rollback proofs without building the old image**: the old CLI's whitelist was run from `c1409ce`'s `cli.ts` (identical in `673076f`) against the current modules; the dispatch rejects before any import. Would change: a doubt that the old image's entrypoint differs (it is the same `tsx src/core/cli.ts`).
5. **Native arm64 proof with the sqlite3 CLI** (alpine) instead of the amd64 image's `better-sqlite3`: same `SQLITE_OPEN_READONLY` semantics, no emulation. Would change: nothing; the server proof stays row 4.11.
