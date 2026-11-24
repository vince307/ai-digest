# Handoff — `landing-gates` (slice fix:landing-gates)

Written by `/10x-tdd landing-gates phase 5` (run `2026-11-23-audit-fixes-2`). Phase 5 is committed (`3b9545a`) after the local gate (E2E skipped: `Full e2e in phase gate: no`) plus shellcheck and the install-ops container test.
Must not be got wrong: `deploy/` changed again (`ad-ops-root`), so the post-ship reinstall (runbook § 15) covers P4 and P5; nothing was run against production.

## 1. State

| | |
|---|---|
| Branch | `feat/landing-gates`, cut from `main` at `b78b981` |
| Commits | docs commits, `bdd1799` (p1), `3da16cb` (p2), `df3f12c` (p3), `9b46d89` (p4), `3b9545a` (p5, `feat(landing-gates): strona / po wdrożeniu w status i verify (p5)`), this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged by this step) |
| `## Progress` rows remaining | 19 (`grep -c '^- \[ \]' plan.md`): 5.1 to 5.5 ticked with `3b9545a`; 5.6 `[reviewer]`, 5.7 and 5.8 `[human]` left |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/ops/ad-ops-root` | `portal_landing` function (fixed `landing_js`, token rule for `Cache-Control`, needle, `timeout 15`, `AbortSignal.timeout(10000)`), shell re-validation regex, `portal_landing=` printed after `portal_share_db=` |
| `deploy/ops/ad-ops.test.ts` | `describe("portal_landing (OB-215)")` (word passthrough, exec failure, hostile stdout, no container, fixed argv, order) and `the JS computes the word` (the shipped JS run by node against a local http server); docker stub knows the landing exec by `cache-control` in argv (`STUB_LANDING_OUT`, `STUB_LANDING_EXIT`); existing status expectations gained `portal_landing=unknown` |
| `scripts/prod-verify.sh` | `ships_landing` (git show of `landing-header.tsx` and `proxy.ts`), landing rule after the readiness rule, header comment |
| `scripts/prod-verify.test.ts` | `describe("prod-verify.sh landing rule (OB-215)")`, git stub knows the two files via `STUB_GIT_LANDING`; chat and readiness bodies carry `LANDING_OK` |
| `scripts/landing-needle.test.ts` | needle pin now also reads `deploy/ops/ad-ops-root` |
| `AGENTS.md`, `deploy/README.md` | `portal_landing=` key and the verify rule (README after the chat rule bullet) |
| `plan.md`, `handoff.md` | Progress, this file |

## 3. Verification

| Command | Result |
|---|---|
| RED: `ad-ops.test.ts` before the script change | `AssertionError: expected [] to deeply equal [ 'portal_landing=ok' ]` (status lacked the line), 33 failures |
| RED: `prod-verify.test.ts` before the script change | `AssertionError: expected +0 to be 1` (status_502 with a shipping sha), `expected '' to contain 'prod-verify: portal_landing missing (…'`, `expected +0 to be 5` |
| Break (a) drop the shell re-validation regex | red: 9 failures (hostile-stdout rows, plus status expectations); restored |
| Break (b) `prod-verify.sh` exits 1 on a missing line | red: 6 failures (`expected 1 to be +0`, incl. the missing-line row and the chat/readiness rows that have no landing line); restored. Meta-check: the missing-line row is the old-`ad-ops-root` window, so it proves a healthy production before the reinstall cannot get a false exit 1 |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` (sandbox off) | 200 files / 3653 tests (P4 200 / 3610; +0 files, +43) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| shellcheck (Docker) `ad-ops-root`, `prod-verify.sh`, `prod-common.sh` | clean (rc 0; without `prod-common.sh` as input only SC1091 info) |
| `install-ops.test.sh` container test | ALL PASSED |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Ports 3100-3103 | free |

## 4. Next command

`/10x-implement landing-gates phase 6`

## 5. Open

- Rows 5.6 `[reviewer]`; 5.7, 5.8 `[human]` (post-ship reinstall, first `portal_landing=ok`). Carried: row 4.3 and 4.6, row 2.3, 2.6, 2.7, 3.5, 6.8, 6.9 reviewer; 1.5 `[visual]`.
- ARTIFACT GAP (resolved by rule): the served `Cache-Control` is Next's own `private, no-cache, no-store, max-age=0, must-revalidate`, so P5 uses the token rule, not the exact string the plan text names; the plan row example `private, no-store, max-age=0` -> `shared_cache` is therefore now `ok` (tests use `public`, `s-maxage`, `max-age>0`, missing `no-store` for `shared_cache`).
- Engine image: untouched (`deploy/`, `scripts/`, docs only).
- `deploy/` changed: reinstall after the deploy (runbook § 15), never Friday 05:00-09:15 Warsaw; until then status prints no `portal_landing=` and verify notices it.
- Known limit: a landing image fault sits behind the readiness exits (an external readiness fault exit 3 or image fault exit 1 returns before the landing rule runs).

## 6. Autonomous decisions

- **Token rule instead of exact header** (orchestrator instruction, ARTIFACT GAP above). Would change: Next serving exactly `private, no-store`.
- **Word computed in container, testable**: the test extracts `local landing_js='…'` from the script and runs it with node against a local http server (async spawn, the server shares the process); it replaces `127.0.0.1:3000` only in the test copy.
- **Exec status matters**: the first version piped into `head` and masked a failing exec; now the exec status is captured without a pipe and a non-zero exit is `unknown`.
- **Git rule**: `ships_landing` uses `git show` (needle in `landing-header.tsx` and `private, no-store` in `proxy.ts`), `<want>` unknown -> 5, any `show` failure -> older image notice.
- **Landing is read independently of readiness** (whenever a container exists), printed last. Commit message form accepted; plan.md ticks go in the handoff commit as in P4. Skill checkpoints decided in place: stop after this phase.
