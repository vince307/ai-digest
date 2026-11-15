# Handoff — `portal-audit-fixes` (slice fix:portal-audit-fixes)

Written by the `/10x-tdd portal-audit-fixes phase 3` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phases 1 (`b30d9a8`), 2 (`6b78f9d`) and 3 (`e1953e2`) are committed and green; phases 4–6 are untouched. Phase 4 edits the same wrapper (`deploy/systemd/ai-digest-run.sh`, `mode_check`, `record_run`, `lock`) and its test.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-audit-fixes`, cut from `main` at `682c8ce` |
| Commits | 4 earlier docs commits, `b30d9a8` (p1), `6b78f9d` (p2), docs commits, `e1953e2` (p3 code and tests), then the docs commit with this handoff and the Progress ticks |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged (`plan_reviewed`) |
| `## Progress` rows remaining | 28 (`grep -c '^- \[ \]' plan.md`); phase 3 rows 3.1–3.6 ticked, 3.7/3.8 `[reviewer]`, 3.9/3.10 `[human]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `deploy/ops/ad-deploy-root` | `record_history` (called at the end of `write_env`): appends `<epoch> <sha40>` to `$APP_DIR/deploy-history` only for a sha not yet listed, tmp + `mv -f`, 0644 |
| `deploy/ops/install-ops.sh` (+ `.test.sh`) | seeds `deploy-history` only when absent and `deploy.env` exists: `PREV_TAG` (when 40-hex and different) then `APP_TAG`; test asserts absent first, then two lines in order, mode 644 |
| `deploy/systemd/ai-digest-run.sh` | `deploy_line` (`deploy=current|older|unknown`, reason `older-image`); `portal_line`: `unsupported` no longer passes, `portal=not-enabled after-setup` (reason `portal-after-setup`); `portal_ready` reads `engine_db=`/`runs_db=` into `PORTAL_ENGINE_DB`/`PORTAL_RUNS_DB` (first word, `^[A-Za-z_]{1,32}$` else `other`, absent `unknown`); line `run: mode=check engine_db=<w> runs_db=<w>` (only when readiness was read); `mode_check` reasons `engine-db`, `runs-db` after `portal` |
| `deploy/systemd/ai-digest-run.test.ts` | new describe "deploy history, unsupported route, portal after setup, engine readiness"; shared fixture test now expects exit 0 only for `ready=yes` with no coded engine/runs line |
| `src/core/run-notify-failure.ts` (+ test) | new Polish check intro naming all reasons |
| `deploy/README.md` | § 13 history file, § 15 new check words and reinstall-order warning, § 16 `rm portal.env` retirement and the `unsupported` alarm |
| `deploy/ops/ad-deploy.test.ts` | describe "deploy: history of deployed shas" (4 cases) |

## 3. Verification

| command | result |
|---|---|
| RED | `ad-deploy.test.ts`: `ENOENT ... deploy-history` (first deploy) and `AssertionError: expected [ …(2) ] to deeply equal [ …(3) ]` (forward deploy after rollback); `ai-digest-run.test.ts` 16 failures, e.g. `expected 'run: mode=check app_tag=0123456789abc…' to contain 'run: mode=check deploy=older app_tag=…'`, `expected +0 to be 1` (unsupported), `expected [] to deeply equal [ 'runs-db' ]`; `run-notify-failure.test.ts` `expected 'Kontrola: digest nie wyszedł, codzien…' to be 'Kontrola: digest nie wyszedł, brak ud…'` |
| GREEN | `deploy/**` 442 passed (ad-ops.test.ts and prod-verify.test.ts unchanged and green); `run-notify-failure.test.ts` 14/14 |
| Deliberate break: `record_history` appends on every deploy | 2 red: "a redeploy of a listed sha appends nothing" and "a rollback to PREV_TAG never becomes the newest sha, also from the installer seed" (`expected [ …(3) ] to deeply equal [ …(2) ]`); restored. Meta-check: the rollback case goes red on the extra line, so it proves the history, not the file format; the "listed sha" case is the same rule from a seeded file |
| Shellcheck (docker, sandbox off) | exit 0 |
| Installer container test | `PASS: deploy-history seeded once: PREV_TAG then APP_TAG`, `PASS: second run: no changes`, `ALL PASSED` |
| `pnpm lint && pnpm format:check`; `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 81 files / 1788 tests (after p2: 81 / 1770: +0 files, +18 tests) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; ok |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Hooks | no complaints |

## 4. Next command

`/10x-tdd portal-audit-fixes phase 4`

## 5. Open

**Manual rows**: `[reviewer]` 3.7, 3.8 (CI at ship); earlier 1.5, 1.6, 2.5, 2.6 `[reviewer]`, 1.7 `[visual]`; `[human]` 3.9, 3.10, 4.7, 5.8.

**Carried risks**: the `mode_check` time-budget comment is unchanged (the new reads are local files and string parsing, no new docker call). `deploy_line` treats a running tag absent from the history as `older` (production runs anything but the newest). The follow-up `portal-proc-lookup` #1 (afterAll removing only own `lookupfx-*` dirs) was already in place (`made` array), nothing to change. Reinstall of the installer only after a verified forward deploy (runbook § 13, § 15).

## 6. Autonomous decisions

- **TDD gate**: nothing of phase 3 existed, `Driver: tdd` kept, no redirect. Manual-gate, next-phase and commit-message prompts decided: planned set only, stop after this phase, proposed message.
- **Alarm for `engine-db`/`runs-db` raised in `mode_check`, not inside `portal_line`**: keeps the order `portal` then `engine-db`, `runs-db`. Rejected: `check_fail` inside the function. Would change: a need for the reason before `portal`.
- **Engine/runs line printed only when readiness was read** (`ready != unknown`); `unsupported` prints `unknown unknown`.
- **Installer seed test placed just before the "second run" check** (earlier `ad-ops status` tests expect `app_tag=none`, so `deploy.env` is created late).
- **Shared fixture test**: expected exit is computed from the lines (a coded `engine_db`/`runs_db` is an alarm), `READINESS_FIXTURES` and `ad-ops.test.ts` untouched.
