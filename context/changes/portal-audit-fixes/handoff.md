# Handoff — `portal-audit-fixes` (slice fix:portal-audit-fixes)

Written by the `/10x-tdd portal-audit-fixes phase 2` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phases 1 (`b30d9a8`) and 2 (`6b78f9d`) are committed and green; phases 3–6 are untouched. Phase 3's installer seeds `deploy-history` with `PREV_TAG` then `APP_TAG`; the new readiness lines are informational and must stay so.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-audit-fixes`, cut from `main` at `682c8ce` |
| Commits | 4 earlier docs commits, `b30d9a8` (phase 1), `6b78f9d` (phase 2 code and tests), then the docs commit with this handoff and the Progress ticks |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (`plan_reviewed`) |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`); phase 2 rows 2.1–2.4 ticked, 2.5/2.6 are `[reviewer]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/portal/readiness.ts` (+ `.test.ts`) | `engineLines`, `probeReadOnly`; body order `ready=`, `config=`, `db=`, `smtp=`, `engine_db=`, `runs_db=`; `deps.probeEngineDb`/`probeRunsDb`; `DB_TOO_OLD` joined `DB_CODES` |
| `deploy/readiness-fixtures.ts` | three new rows carrying the engine lines (both parsers' tests loop over them unchanged) |
| `scripts/prod-verify.test.ts` | dead word `db=version_mismatch` replaced by `db=DB_TOO_OLD` |
| `scripts/image-smoke.sh` | readiness regex pins `smtp=skipped engine_db=ok version=8/8 runs_db=ok version=1/1`; PASS label unchanged |
| `tests/e2e/portal-readiness.anon.spec.ts` | exact `toEqual` carries the two lines |
| `context/changes/portal-audit-fixes/plan.md` | rows 2.1–2.4 ticked with `6b78f9d` |

## 3. Verification

| command | result |
|---|---|
| RED (first run, implementation stubbed by absence) | `AssertionError: expected undefined to be 'engine_db=DB_TOO_OLD'`; `expected [] to deeply equal [ 'engine_db=other', 'runs_db=other' ]`; `expected [] to deeply equal [ 'engine_db=not_configured', … ]`; 7 failures in `readiness.test.ts` |
| GREEN | `readiness.test.ts` 27/27; `deploy/**` and `prod-verify.test.ts` pass over the new fixture rows (ad-ops-root and wrapper parsers give the same `ready`/`problems` with the lines present) |
| Deliberate break: `ready` also requires `engine_db=ok` | 4 red (DB_TOO_OLD/NEW case, uncoded throw, "ready stays yes", plus a skip-smtp case); restored. Meta-check: the "ready unchanged" cases prove the informational rule, not just the line text |
| Deliberate break (image): `checkReadiness` drops the `runs_db=` line, image rebuilt | `FAIL: portal /api/health/ready does not answer 503 ready=no with names only`; restored |
| Image smoke (`docker build --platform linux/amd64`, `scripts/image-smoke.sh ai-digest:local`) | ALL PASSED |
| `pnpm lint && pnpm format:check`; `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` (sandbox off) | 81 files / 1770 tests (phase-1 baseline 81 / 1757: +0 files, +13 tests) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; ok |
| `pnpm exec playwright test` | 25 passed (baseline 25); ports 3100/3102/3103 free afterwards |
| Hooks | no complaints |

## 4. Next command

`/10x-tdd portal-audit-fixes phase 3`

## 5. Open

**Manual rows**: `[reviewer]` 2.5 (ad-ops-root and prod-verify.sh untouched: confirmed, only `prod-verify.test.ts` changed; new lines carry `ok`, `missing`, `version=<n>/<n>`, a code or `other`/`not_configured`), 2.6 (CI at ship). Earlier: 1.5, 1.6 `[reviewer]`, 1.7 `[visual]`; `[human]` 3.9, 3.10, 4.7, 5.8.

**Carried risks**: `ad-ops.test.ts` and `ai-digest-run.test.ts` needed no edit (they loop over `READINESS_FIXTURES`); Phase 3 adds its own reading of the lines in the wrapper. In the readiness unit test a WAL-mode read-only open leaves `-shm`/`-wal` sidecars (same as the dashboard readers); the test pins the db files' sha256 and the other files, not the sidecars.

## 6. Autonomous decisions

- **TDD gate**: no `engine_db=` code existed, phase stayed `Driver: tdd`, no redirect. Manual gate, next-phase and commit-message prompts decided: planned set only, stop after this phase, proposed message.
- **`runs_db=missing` is decided by `existsSync` only on the default probe**; an injected `probeRunsDb` is always run (testable). Would change: nothing.
- **`DB_TOO_OLD` added to `DB_CODES`** (shared with `db=`, which never produces it for `portal.db`). Rejected: a second set. Would change: `db=` needing to reject it.
- **Sidecar files excluded from the "no write" listing** (see §5); sha256 of both databases still pinned.
- **`ad-ops.test.ts` / `ai-digest-run.test.ts` unchanged**: the compatibility test is the shared fixtures, which they already iterate.
