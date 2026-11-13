# Handoff — `portal-readiness-classify` (slice fix:portal-readiness-classify)

Written by the `/10x-tdd phase 1` step of run `2026-11-13-obsfix3-s02`. Phase 1 is committed (`4684901`): readiness
probe is a rolled-back dry run, `db=` vocabulary extended. Phase 2 (parsers, `prod-verify`, fixtures, docs) is next.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-readiness-classify`, cut from `main` at `673076f` |
| Commits | `4b94a9d` identity, `c1b24b2` handoff new, `f6bd00c` research, `16524ae` plan, `925d435` plan review, `4684901` P1 feature, plus `docs(portal-readiness-classify): handoff p1` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` is NOT yet set (unchanged `plan_reviewed`; the orchestrator or P2 sets it) |
| `## Progress` rows remaining | 15: P1 manual 1.7-1.9 `[reviewer]`; P2 1.x none, 2.1-2.12 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/open.ts` | `validatedTrack`, `applyMigrationFile` (wraps `SQLITE_ERROR/CONSTRAINT/MISMATCH` as `MIGRATION_FAILED`, cause kept), `migrate` uses them; new `probeDatabase(path, dir, deps?)`, `ProbeDeps` |
| `src/core/db/portal-auth.ts` | `probePortalDb(env, deps?)` |
| `src/core/portal/readiness.ts` | `checkDb` calls `probePortalDb` (`deps.probePortalDb`); `version_mismatch` removed; `dbWord` passes `MIGRATION_FAILED`, `^E[A-Z]{2,15}$`, `^ERR_[A-Z_]{1,28}$` |
| `src/core/db/probe.test.ts` (new, 17 cases), `db.test.ts` (+2), `readiness.test.ts` (reworked, +cases) | tests |
| `scripts/image-smoke.sh` | readiness regex pinned to `db=ok version=0/1` only |
| `plan.md` | rows 1.1-1.6 ticked with `4684901` |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, stub `probeDatabase` throwing "not implemented") | `probe.test.ts` 16 failed: `AssertionError: expected error to match asymmetric matcher` (`code: "MIGRATION_FAILED"` etc.); `db.test.ts`: `AssertionError: expected 'SQLITE_ERROR' to be 'MIGRATION_FAILED'`; `readiness.test.ts` 14 failed, e.g. `expected [ 'ready=yes', 'config=ok', …(2) ] to include 'db=MIGRATION_FAILED'` and `to include 'db=ok version=0/1'` |
| GREEN | `vitest run src/core/db src/core/portal`: 250 passed |
| Break 1: drop the `PRAGMA user_version` write | first run stayed GREEN (the 0444 case had a pending migration whose own write failed): strengthened the 0444 test to a track with nothing pending; then red only in the guarded `0444` case (non-root, uid 501). The injected `SQLITE_READONLY` case proves only the code mapping; CI runs as root so it skips the 0444 case: the write proof is the local non-root run |
| Break 2: `openPortalDb` before the probe in `checkDb` | red: "is ready…" and "never writes" cases; restored (cmp identical) |
| Break 3: no `MIGRATION_FAILED` wrapping | red: 3 cases (absent+bad track, bad pending, db.test cause) |
| Break 4: wrap every `SQLITE_*` | red: 0444 case and the "disk or lock fault keeps its code" case |
| Break 5 (image): `openPortalDb` before the probe, image rebuilt as `ai-digest:brk` | smoke `FAIL: portal /api/health/ready …` with `db=ok version=1/1`; restored (identical to the good copy), image removed |
| `pnpm lint`, `pnpm format:check`, `next typegen` + `tsc --noEmit` | all clean |
| `node_modules/.bin/vitest run --passWithNoTests` | 66 files, 1537 tests passed (baseline 65 / 1511: +1 file, +26 tests) |
| `grep -rn version_mismatch src/` | nothing |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `PASS: /api/health/ready answers` |
| `pnpm exec playwright test` (full, cold) | 7 passed (baseline 7), `portal-readiness.anon.spec.ts` still `db=ok version=1/1` |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | `ALL PASSED` with the pinned regex (readiness PASS line, `portal opens portal.db in the image (user_version 1)`) |
| Ports 3100/3102/3103 afterwards | free; no container of mine left |

Not verified: the `[reviewer]` rows 1.7-1.9.

## 4. Next command

`/10x-tdd portal-readiness-classify phase 2`

## 5. Open

- Rows 1.7, 1.8 `[reviewer]` (impl-review), 1.9 `[reviewer] (CI at ship)`; P2 rows as in the earlier handoff (2.7-2.9 reviewer, 2.10-2.12 human).
- Probe facts for P2: `absent` = `db=ok version=0/1`; a path under a regular file reads `ENOTDIR`; `SQLITE_READONLY*`, `E*`, `ERR_*` are passed through, so the P2 allowlists in `prod-verify` must match them.
- `change.md` status still `plan_reviewed` (the tdd skill's step 5 was left to the first commit-owner; P2 or the orchestrator may set `implementing`).
- Risks in plan Open Risks (F4-F6) unchanged.

## 6. Autonomous decisions

- Manual-confirmation gate, commit-message approval, "next phase" question: decided in place (commit the planned set only, stop after P1).
- Plan driver stays `tdd` (implementation did not exist); no redirect.
- Probe shape: `ProbeDeps` = `{stat, access, open, busyTimeoutMs}`; only `ENOENT` means "absent", `ENOTDIR` and other stat codes propagate; the ancestor walk uses the same `stat`. Would change: a reason to treat `ENOTDIR` as absent.
- Test snapshots read a copy of the db file, never the file itself (a read-only handle leaves `-wal`/`-shm` and hid the probe's traces).
- `db.test.ts` SQLITE_FULL case injects through a Proxy over the db (no extra export). Would change: nothing.
