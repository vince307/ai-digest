# Handoff — `portal-readiness-classify` (slice fix:portal-readiness-classify)

Written by the `/10x-tdd phase 2` step of run `2026-11-13-obsfix3-s02`. Both phases are committed (P1 `4684901`, P2 `2a5ef1f`); `change.md` status is `implemented`. Next: impl-review.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-readiness-classify`, cut from `main` at `673076f` |
| Commits | `4b94a9d` identity, `c1b24b2` handoff new, `f6bd00c` research, `16524ae` plan, `925d435` plan review, `4684901` P1, `f80da35` handoff p1, `2a5ef1f` P2, plus `docs(portal-readiness-classify): handoff p2` and the status/SHA commit if separate |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 1.7-1.9 `[reviewer]`; 2.7-2.9 `[reviewer]`; 2.10-2.12 `[human]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/readiness-fixtures.ts` (new) | `READINESS_FIXTURES`: 21 rows (ready, config names, ten `db=` words, planted values, empty, `http=401/404` unsupported, `http=502`, `http=200` w/o ready, old shape without `http=`) |
| `deploy/ops/ad-ops-root`, `deploy/systemd/ai-digest-run.sh` | fetch JS prints `http=<status>` first; `portal_ready` reads it, `unsupported`/`none` for 401/404 with no `ready=`; wrapper `portal_line` returns 0 for `unsupported` |
| `scripts/prod-verify.sh` | explicit external allowlist (SQLITE_{CANTOPEN*,READONLY*,FULL,IOERR*,CORRUPT*,NOTADB,PERM}, E{ACCES,PERM,ROFS,NOSPC,DQUOT,IO,NOENT,NOTDIR}, config names, not_configured, busy); `unknown|unsupported` decided by git through `PROD_VERIFY_GIT` (route present 1, absent notice+0, commit unknown or git failing 5) |
| `scripts/prod-deploy.sh` | header only: exit 5 passthrough |
| tests | `ad-ops.test.ts`, `ai-digest-run.test.ts` (fixture loops), `prod-verify.test.ts` (+ git stub, allowlists), `prod-deploy.test.ts` (exit 5) |
| docs | `deploy/README.md` § 13 and § 16, `AGENTS.md` (prod-verify/prod-deploy exit lists, parsers), `follow-ups/review-fixes.md` (new, with Trigger lines) |

## 3. Verification

| Command | Result |
|---|---|
| RED (before parsers/prod-verify) | 22 failed: `AssertionError: expected [ 'portal_ready=unknown', …(1) ] to deeply equal [ 'portal_ready=unsupported', …(1) ]` (ad-ops, both `http=401/404` rows); wrapper `expected 'run: mode=check app_tag=…' to contain '… ready=unsupported problems=none'`; prod-verify `expected 1 to be 5` (git failing) and the allowlist/git cases |
| GREEN | `vitest run deploy scripts`: 22 files, 793 passed |
| Break 1: blanket `db=SQLITE_[A-Z_]+` external | red: `SQLITE_ERROR`, `SQLITE_NOMEM`, `SMTP_PASS,db=SQLITE_ERROR` (`expected 3 to be 1`); restored (cmp) |
| Break 2a/2b: `elif true` instead of the `http` condition, in `ad-ops-root` then in the wrapper separately | red in both: `http=502 HTML`, `http=200 without ready=`, `no output` fixture rows (6 in ad-ops, 4 in wrapper); the same fixtures bind both parsers; restored (cmp) each |
| Break 3: wrapper alarms on `unsupported` | red: the two `unsupported` fixture rows (`expected 1 to be 0`); restored |
| Break 4: git check inverted (`|| return 0`) | red: 5 cases (route absent/present for unknown and unsupported, old `unknown` exit 1); restored |
| shellcheck (AGENTS.md command), install-ops container test | exit 0; `ALL PASSED` |
| `validate-rule-files.sh` | PASS, missing 0 |
| `pnpm lint`, `format:check`, typegen + `tsc --noEmit` | clean |
| `vitest run --passWithNoTests` | 66 files, 1609 passed (baseline 66 / 1537: +0 files, +72 tests) |
| `pnpm build`, `portal-local.sh smoke 3100` | OK, `portal-local: ok`; port 3100 free after |
| E2E | skipped: plan says `Full e2e in phase gate: no` and the seam sweep did not touch `src/app`, `src/proxy.ts` or `tests/e2e` (P1 gate ran the full suite, 7 passed) |
| Docker | only `coiled-spring-run-db` (not mine) running; nothing of mine left |

Seam sweep (`main...HEAD`): no second copy of the track check or of the `E*` regex (single `FS_CODE`/`NODE_CODE` in `readiness.ts`); `portal_state` "kept in step by hand" comment, wrapper/ad-ops header words, `prod-verify` and `prod-deploy` headers, runbook § 13/§ 16 and AGENTS.md fixed in this phase; `version_mismatch` is gone from `src/`, remains only as an "unknown token" example in `prod-verify.test.ts` (follow-up with trigger); no stale exit-0/1/3/4-only text left in AGENTS.md/README.

Not verified: `[reviewer]` rows 1.7-1.9, 2.7-2.9 and `[human]` rows 2.10-2.12.

## 4. Next command

`/10x-impl-review portal-readiness-classify`

## 5. Open

- Rows 2.7 (reviewer: fetch argv fixed, timeouts unchanged, `cmd_status`/`cmd_runs` not in diff), 2.8/2.9 (CI at ship), 1.7-1.9 (reviewer), 2.10-2.12 (human: native amd64 Deploy smoke, reinstall `deploy/`, confirm decisions D1/D2/D4/D5/D6).
- `context/foundation/autonomous-run.md` § 5 NOT edited (maintainer `--setup`, `[human]` row 2.11): the `PROD_VERIFY_CMD` and `DEPLOY_CMD` rows still say exit 0/1/3/4; the new verify exit 5 (cannot tell, BLOCKED, no rollback) must be added there by the maintainer.
- A ship in this run reaches `prod-verify` with exit 5 only when `<want>` is missing locally; the ship step treats it as BLOCKED.
- `PROD_VERIFY_GIT` is used with `-C <repo root of the script>`; in CI the tree has no history, tests rely on the stub only.
- Plan Open Risks (F4-F6) unchanged.

## 6. Autonomous decisions

- Manual-confirmation gate, commit-message approval, "next phase" question: decided in place (planned set only, proposed message, stop after P2).
- Driver stays `tdd` (implementation did not exist): no `tdd → impl` line.
- Epilogue (status `implemented`) done despite open `[reviewer]`/`[human]` rows, as the run prompt orders.
- Fixtures join lines with `\n` for ad-ops (printf `%s`) and with a literal backslash-n for the wrapper stub (printf `%b`). Would change: a stub that reads the body from a file.
- External allowlist regexes written as grouped alternatives (`db=SQLITE_(CANTOPEN|READONLY|IOERR|CORRUPT)(_[A-Z_]+)?`); `SQLITE_FULL|NOTADB|PERM` exact. Would change: a real extended code outside these forms.
- Kept the old `db=version_mismatch` test word (still an unknown token); recorded as a follow-up.
