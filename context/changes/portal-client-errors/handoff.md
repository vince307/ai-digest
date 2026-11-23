# Handoff — `portal-client-errors` (slice fix:portal-client-errors, non-roadmap)

Written by the `/10x-tdd` Phase 1 step of run `2026-11-23-audit-fixes`: the client error channel is committed (`e7f10df`).
The next agent must not get wrong: `guardAction` calls `unstable_rethrow` (from `next/navigation`) first in every catch
(`confirmLogin` ends in `redirect()`), and the crash probe switches only on `crashMode(env, header)`, null unless
`crashAccepted` holds (inertness rows are Phase 2, row 2.1).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-client-errors`, cut from `main` at `4d3af82` |
| Commits | 5 + this handoff: identity, research, plan, plan review, `e7f10df` feat(p1), then a docs commit with this handoff and the ticks |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`; rows 1.1–1.4 ticked, 1.5 and 1.6 are `[reviewer]`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/lib/client-error.ts` (+ test) | `CLIENT_ERROR_KINDS`, `ROUTE_PATTERNS`, `NAME`, `DIGEST`, `STREAM_REASON`, `routePattern`, `errorName`, `errorDigest`, `reportClientError` (per-load dedup, 10 sends, never rejects) |
| `src/core/portal/client-error.ts` (+ test) | `acceptClientError(body, caller, deps)`, `resetClientErrorLimits`; windows 10 min, anon 20 / owner 60; lines `client_error kind=… route=… name=… digest=… caller=…[ reason=…]`, `client_error=refused …`, `client_error=capped caller=…` |
| `src/app/api/client-error/route.ts` (+ test) | `POST`: 415 / 413 / invalid JSON 400 before the session read; caller from `readSessionCookie` + `hasSession`; empty bodies, `no-store` |
| `src/core/portal/gate.ts` (+ test), `src/proxy.ts` | `clientErrorOpen(pathname, method)`; proxy passes it before the `/api` 401 |
| `src/core/portal/log.ts`, `src/core/portal/request-error.ts` | `NAME` / `DIGEST` now imported from `src/lib/client-error.ts` (one definition each) |
| `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops.test.ts` | `client_error` in the `cmd_runs` portal head list; keep and cut rows |
| `context/changes/portal-client-errors/plan.md` | rows 1.1–1.4 ticked with ` — e7f10df` |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs exporting wrong values) | `AssertionError: expected [] to deeply equal [ 'boundary', 'global', … ]` (words), `expected 500 to be 204` (validator), `expected [] to deeply equal [ …(4) ]` (cmd_runs); 35 failures before implementation |
| `pnpm lint && pnpm format:check` | OK (prettier fixed two new test files) |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 175 files / 3271 tests (baseline 172 / 3226, +3 files, +45 tests) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; `portal-local: ok` |
| `pnpm exec playwright test` | 101 passed (baseline 101); ports 3100/3102/3103 free after |
| Break (a) `!ROUTES.has(route)` → `false` | red: `refuses planted route with 400…` got 204; restored |
| Break (b) anon cap 20 → 9999 | red: `caps anon at 20…` expected 429 got 204; restored |
| Break (c) `clientErrorOpen` without the method check | red: `keeps the gate for /api/client-error GET|HEAD|PUT`; restored |
| Break (d) `client_error` removed from `cmd_runs` | red: `keeps the portal's client_error lines…` (real script, stubbed `journalctl`); restored |
| Meta-check | (a) runs the real validator over the real lists, so the lists bind, not a stub; (d) runs the real `ad-ops-root`, so it proves the filter. The route test mocks only the session modules |

## 4. Next command

`/10x-implement portal-client-errors phase 2`

## 5. Open

- Manual rows: 1.5 and 1.6 `[reviewer]` (1.6 at ship: ci-local ops-check shows `::: shellcheck (21 files)` and `ALL PASSED`);
  2.7, 3.6, 5.6 `[human]` copy; 6.5 reinstall `deploy/` after the verified deploy (runbook § 15, `client_error` in `ssh ad-ops runs`);
  6.6 a production report seen there. `[visual]` rows 2.6, 3.5, 5.5.
- The route reports an unparseable body as `caller=anon` (the session is not read before JSON validity, plan review F8).
- In-memory caps reset on restart; the anon cap can be spent by one visitor (plan § Open Risks).
- Follow-ups file is written in Phase 5. Share clipboard flake did not fire in this E2E run.
- Tell `fix:engine-store-faults`: OB-216 (2026-11-18) is done in Phase 5 (`recipientsView`).

## 6. Autonomous decisions

- TDD gate: implementation absent, so the phase stayed `Driver: tdd`; no inline scaffolding part (every piece is testable).
  The only non-test-first code is the browser sender `reportClientError` (no Vitest row: `window`/`fetch`; its Phase 6 E2E proves it).
  Would change: owner wanting a jsdom row for the sender.
- RED came from stubs (wrong values / `throw`), not missing modules. Manual gate, how to proceed, commit message and
  dirty-path prompts: committed the planned set only, proposed message, stopped after the phase.
- `NAME`/`DIGEST` moved into `src/lib/client-error.ts` and imported back by `portal/log.ts` and `request-error.ts` (plan's
  first option). Rejected: importing core words into the lib (the lib must stay client-safe).
- Invalid JSON is refused before the session read and logged as `caller=anon`. Would change: wanting the caller class on
  that line (needs a session read for garbage bodies).
- `acceptClientError` shares one in-process state per caller; the capped line uses default dedup (never `dedup: false`).
