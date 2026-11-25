# Handoff — `portal-error-counting` (slice fix:portal-error-counting)

Written by `/10x-tdd portal-error-counting phase 5` (run `2026-11-24-audit-fixes-3`). Phase 5 is implemented test-first and committed (`8ab1726`). The next agent must not get wrong: Phase 6 is docs and the seam sweep (driver `impl`); the new readiness words are `settings_db=` and `usage_db=write_fault` (readiness), `portal_settings_db=`/`portal_usage_db=` (status, after `portal_share_db=`, before `portal_landing=`), check line tail ` settings_db=<w> usage_db=<w>`, reasons `settings-db`/`usage-db`. Phase 5 changed `src/core/portal/readiness.ts` (imports only `src/core`; no Dockerfile change).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-counting`, from `main` at `02bd102` |
| Commits | phases 1–4 `d8c01d9`, `fd4bd8f`, `2ab3488`, `98d4880`; phase 5 `8ab1726`; this handoff in a follow-up docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | untouched (orchestrator owns it) |
| `## Progress` rows remaining | 21 (`grep -c '^- \[ \]' plan.md`); rows 5.1–5.4 ticked, 5.5 `[reviewer]`, 5.6–5.7 `[human]` open |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/portal/readiness.ts` | `optionalStoreLines`: order `chat_db, share_db, usage_db, settings_db`; `version=<v>/<migrationCount(dir)>`; `usage_db=write_fault` while breaker count >= 3; deps `probeSettingsDb`, `usageWriteFaults` |
| `src/core/portal/readiness.test.ts` | new describe „settings_db line and the usage write state”; existing line-order rows updated |
| `deploy/readiness-fixtures.ts` | `stores?: StoreWords`, `NO_STORES`, five new rows (ok/ok, absent+DB_TOO_OLD, settings CORRUPT, write_fault, planted) and the old `usage_db=DB_TOO_NEW` row now expects `usage-db` |
| `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops.test.ts` | `portal_settings_db=`, `portal_usage_db=`; fixture loop for store keys |
| `deploy/systemd/ai-digest-run.sh`, `ai-digest-run.test.ts` | `PORTAL_SETTINGS_DB/USAGE_DB`, check line tail, `settings-db`/`usage-db` reasons; „settings_db and usage_db words” rows |
| `scripts/prod-verify.sh`, `prod-verify.test.ts` | store rule outside `keys`; `write_fault` external for `portal_usage_db` only; new describe |
| `tests/e2e/portal-readiness.anon.spec.ts` | expected line list gains `settings_db=` |

## 3. Verification

| Command | Result |
|---|---|
| First RED | readiness: `AssertionError: expected [ 'ready=yes', 'config=ok', …(9) ] to include 'usage_db=write_fault'`, plus `expect(src).not.toContain("version}/${version")` failing; prod-verify (before impl): `AssertionError: expected +0 to be 3` (write_fault), `expected '' to contain 'prod-verify: portal_settings_db=DB_TOO_NEW'`; ad-ops with the old script: 47 failed (`expected [ 'portal_landing=unknown' ] to deeply equal [ 'portal_settings_db=ok', … ]`); wrapper: check-line tail and reasons rows failed (`expected [] to deeply equal [ 'usage-db' ]` shape) |
| GREEN | readiness 50, `deploy` 979, prod-verify 147 passed |
| Break (a) new keys added to `keys=(…)` in `prod-verify.sh` | red: `AssertionError: expected +0 to be 1` (the „both keys missing … chat keys still checked” row) and the write_fault EXTERNAL row; restored |
| Break (b) `check_fail usage-db` line removed | red: `expected [] to deeply equal [ 'usage-db' ]` (wrapper write_fault row and two shared-fixture rows); restored |
| Meta-check | (a) proves the optional read: the row carries an image-fault chat word that must still exit 1, and the old-ad-ops row expects exactly the stores notice; (b) proves the reason, the fixtures also pin settings-db separately |
| lint, format:check, typegen + tsc | ok |
| shellcheck (AGENTS.md ops-check command, v0.11.0) | clean, rc 0; `bash -n` of wrapper, `ad-ops-root`, `prod-verify.sh` ok |
| Vitest (sandbox off) | baseline 206 files / 3789 tests → 206 / 3874 (+0 files, +85; main baseline 202 / 3751) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok |
| Full E2E | first run 112 passed + 1 failed (`portal-readiness.anon.spec.ts` line list, expected: new line); spec updated, that file re-run 4 passed; the full suite was not repeated (113 = baseline) |
| Import guard / image | `grep` of `src` imports from `deploy/` prints `engine-line-fixtures`, `manual-fixtures` only; Dockerfile/.dockerignore diff vs main empty |
| Lessons | `lessons.md` absent; contract image lesson applied |
| Background processes | none left (Playwright webServer exited) |

## 4. Next command

`/10x-implement portal-error-counting phase 6`

## 5. Open

- `[human]` rows: 1.7, 2.5, 3.5–3.10, 4.6, 4.7, 5.6, 5.7. `[reviewer]`: 4.5, 5.5, 6.4–6.7.
- `usage_db=write_fault` outlives a fixed fault until a successful write (plan Known risks F3); owner decides with 5.7.
- `usage_db=DB_TOO_NEW` now raises the `usage-db` check reason (before: informational); intended by the plan, covered by the shared fixture row.
- The server picks up `ad-ops-root`/wrapper only after the `deploy/` reinstall; an older image has no lines -> `unknown`, no reason.
- Docs (runbook §§ 15–16, AGENTS.md mention of the new fields and keys) belong to Phase 6; the header comment of `ai-digest-run.sh` and `prod-verify.sh` were updated here.
- No DESIGN-GAP added.

## 6. Autonomous decisions

- **Skill prompts decided in place**: commit the planned set only, message `feat(portal-error-counting): linie magazynów w gotowości przez każdy parser (p5)`, stop after Phase 5, manual gate not waited for (rows 5.5–5.7 left open).
- **Gate: implementation absent** (no `settings_db` line, no keys): no `tdd → impl` redirect. RED was an assertion everywhere (no new module needed).
- **Test changes to existing rows**: prod-verify `chat()` helper now appends two quiet store keys (new `chatKeys` is the raw five) so old chat rows read unchanged; the two „keys missing” rows now expect both notices. The readiness `usage_db` fixture row flipped to the `usage-db` alarm (plan class). Landing-after-share_db row now anchors on `portal_usage_db=`.
- **Readiness dep**: `usageWriteFaults` dep (default `usageWriteState().count`) rather than reading the module only, so the threshold is testable; the real-breaker rows also run.
- **E2E spec edit**: `portal-readiness.anon.spec.ts` updated in this phase (planned: readiness route line list).
