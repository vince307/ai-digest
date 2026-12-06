# Handoff — `audit-165-newsletter-demo-fixes` (slice fix:audit-165-newsletter-demo-fixes)

Written by the `/10x-tdd phase 3` step of run `2026-12-06-audit-165-fixes`: phase 3 committed as `2c63b8b9`. `demo_db` is now on every surface the audit named (09:15 check line and alarm, `ssh ad-ops status`, `prod-verify.sh`, owner journal lines) and an enumerating test keeps the nine readiness store names bound to all of them.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-165-newsletter-demo-fixes` |
| Commits | phase 1 `b2c0d80b`, phase 2 `ee4ce156`, phase 3 `2c63b8b9`, plus this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | phase 1: 1.7–1.9 (human/reviewer); phase 2: 2.9, 2.10 (human); phase 3: 3.10, 3.11 (human), 3.12 (reviewer); phase 4 untouched |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/readiness-names.test.ts` (new) | enumerating seam: names from `readiness.ts` vs wrapper (parser arm in the one multi-name case line, variable, check echo, `check_fail` arm), `ad-ops-root` (arm + `echo "portal_<name>=`), `prod-verify.sh` (key array); empty `EXCEPTIONS` map with a reason slot |
| `deploy/readiness-fixtures.ts` | `ReadinessFixture.demo`, `NO_DEMO`; frozen demo row flipped to `demo-db`; rows `absent`, `DB_TOO_OLD`, older image with no line |
| `deploy/systemd/ai-digest-run.sh` | `PORTAL_DEMO_DB` (parser arm, three resets), own line `run: mode=check demo_db=` after the unchanged four-field line, `check_fail demo-db`, `portal_lost_store demo` (stamp `demo-configured`, reason `demo-lost`) |
| `deploy/ops/ad-ops-root` | `demo_db` local, arm, `echo "portal_demo_db="` before `portal_landing=` |
| `scripts/prod-verify.sh` | own group `dkeys=(portal_demo_db)`, own missing-key notice, same `chat_class` rule |
| `src/app/dashboard/demo-tile.tsx`, `src/app/guests/guests-props.ts` | owner-only `portalLog("demo_db=busy|unavailable")` (optional `LogDeps` last parameter) |
| `src/core/run-notify-failure.ts` | `CHECK_SENTENCE["demo-db"]` (DESIGN-GAP) |
| `deploy/README.md` § 16, § 17 | check line, reasons, stamp, status key, prod-verify notice; restore note on `demo-lost` |
| tests | `readiness-names.test.ts`, `ai-digest-run.test.ts` (demo describe + fixture loop), `ad-ops.test.ts`, `prod-verify.test.ts`, `demo-tile.test.ts`, `demo-contacts.journal.test.ts`, `run-notify-failure.test.ts`, `journal-emitters-scan.test.ts` (TEMPLATES + STATE_WORDS `demo_db=busy`) |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, no implementation, no stubs needed: the new tests assert on existing symbols) | 68 failed, e.g. `readiness-names`: `parser arm: expected '…' to contain 'demo_db=*'`; props: `AssertionError: expected [] to deeply equal [ 'portal: demo_db=busy' ]`; `ad-ops`: `expected [] to deeply equal [ 'portal_demo_db=SQLITE_CORRUPT' ]`; `prod-verify`: `expected '' to be 'prod-verify: portal_demo_db missing (…'`; wrapper fixtures 46 failed |
| GREEN | all touched files green (986 tests in the two shell-heavy files) |
| Break 1: `demo_db=*` dropped from the `ad-ops-root` case only | first attempt stayed green for the enumerating test (the second `demo_db=*)` arm line satisfied the substring), so the test now reads the one multi-name case line (`armOf`); then red in `readiness-names` (ad-ops-root row) and the 4 `ad-ops` fixture/order rows; the wrapper `-t demo` rows stayed green (11 passed): the two parsers are checked separately |
| Break 2: `demo_db=` appended to the four-field line | red: the wrapper fixture rows and the three M-3 rows (byte-identical line) |
| Break 3: `portal_demo_db` into `mkeys` | red: the two chat-rule old-status rows, the M-3 all-missing row, the demo missing row |
| Break 4: `demo_db=error` for busy | red: `demo-tile.test.ts` busy row (`expected [ 'portal: demo_db=error' ] to deeply equal [ 'portal: demo_db=busy' ]`), unavailable row red by dedup |
| lint / format / typecheck | OK (prettier fixed three files) |
| Vitest | baseline 267 files / 5372 tests at `f185e03`; now 270 / 5512 (+3 files, +140 vs baseline; phase 3 alone +123 over 5389) |
| install-ops.test.sh / shellcheck | ALL PASSED / clean |
| build / smoke 3100 | OK / OK |
| E2E full (`CI=true pnpm exec playwright test`, ports 3102/3103 free) | 153 passed, no retry, no flaky line = baseline + 0 (no spec added; the phase changes only journal lines, no rendered output). Three earlier full runs were red on `team-summary-share.spec.ts:39` (the Stop race, known flaky, open issue #143: the fake answer finished before the Stop click; 50 serial tests then did not run) and, without `CI=true`, on anon mail-count races between parallel workers; the same spec passed alone on stashed baseline and alone on this branch, and the last full run was green. Not accepted as a retry-only pass: the gate is the final clean run |

## 4. Next command

`/10x-tdd audit-165-newsletter-demo-fixes phase 4`

## 5. Open

- `[human]` rows 1.7, 1.8, 2.9, 2.10, 3.10, 3.11; `[reviewer]` 1.9, 3.12.
- `ARTIFACT GAP`: none.
- Note for the gate: a full E2E run needs `CI=true` (one worker, as `scripts/ci-local/e2e.sh`), otherwise the anon projects race on the shared mail sink; `team-summary-share.spec.ts:39` is #143.

## 6. Autonomous decisions

1. Gate prompts decided in place; committed the planned set only, stopped after phase 3. Driver stays `tdd`.
2. No stub needed for RED: the tests assert fixture words, status keys and journal lines that the unchanged code does not produce (assertion failures, no missing module).
3. `readiness-names.test.ts` reads the single multi-name case line instead of any `<name>=*` substring (break 1 proved the weaker check green); `EXCEPTIONS` is empty today.
4. The old status order tests of `ad-ops.test.ts` (`M3_UNKNOWN`, `M3_UNKNOWN_KEYS`) gained `portal_demo_db=unknown`; the M-3 `m3Keys` helper and the four-field wrapper line stayed four fields.
5. `[human-review]` Decision 3 (new check reasons `demo-db`, `demo-lost`, stamp `demo-configured`) and the DESIGN-GAP sentence `CHECK_SENTENCE["demo-db"]` are the plan's own proposals, recorded in rows 3.10 and 3.11.
6. Runbook § 17 restore note added for `demo-lost` (plan review F3), § 16 gets the whole description in one bullet beside the M-3 one.
