# Handoff — `portal-login-readiness` (slice fix:portal-login-readiness)

Written by the `/10x-tdd` step, Phase 2, of run `2026-11-13-obsfix2`. Phases 1 (526ede3) and 2 (c195dd8) are committed; Phase 3 is next. The
one thing the next agent must not get wrong: readiness is **reported, never wired to `health_js`**, and `prod-verify` (Phase 4) exits **1 only for
image-attributable faults** and **3 for config/state-dir faults** (plan review F1, D5 revised).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-login-readiness`, cut from `main` at `72a0e4b` |
| Commits | Phase 1 `526ede3`, Phase 2 `c195dd8` (+ handoff commits) on top of identity, research, plan, plan review |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 27 (rows 1.1-1.4 and 2.1-2.6 ticked; `[reviewer]` 1.5, 1.6, 2.7, 2.8 not mine) |
| Working tree | clean after the handoff commit |
| Roadmap | none: non-roadmap fix change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/api/health/ready/route.ts` | `GET`: `await connection()`, `?smtp=1` exact, `checkReadiness`, 200/503, `text/plain`, `no-store` |
| `src/proxy.ts` | `/api/health/ready` in `OPEN_PATHS` (exact); `logConfigProblems` on a bad session config; anchored matcher (`icon\.svg$`, `_next/static/`, `fonts/`) |
| `src/instrumentation.ts`, `src/core/portal/startup.ts` | `register()` (nodejs runtime only) and `logStartup` -> `portal: start config=ok\|invalid` (+ names-only problems line) |
| `src/core/portal/startup.test.ts` | 5 tests (logStartup x3, register x2); lives under `src/core` because vitest only collects `src/core/**` |
| `tests/e2e/portal-readiness.anon.spec.ts` | 2 tests `risk-7 portal-readiness: …` |
| `tests/e2e/portal-boundary.anon.spec.ts` | dot-segment `next=/.//example.com` inside the existing external-next test |
| `scripts/portal-local.sh`, `scripts/portal-local.test.ts` | smoke: `/api/health/ready` 503 `ready=no` on a server started with root and mail/portal vars unset (`env -u`); reuse branch accepts `ready=yes\|no`; test stub answers it |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-login-readiness` |
| RED | startup: `AssertionError: expected "vi.fn()" to be called with arguments: [ 'portal: start config=ok' ]` (3 failed with stub files); E2E: `Expected: 200 Received: 401` (both readiness tests) |
| GREEN | startup.test.ts 5 passed; readiness spec passes |
| Real `pnpm build` (Turbopack) | route table `ƒ /api/health/ready` (`○ /api/health`); no `ready.body` under `.next/server/app/api/health/`; `grep -c "health/ready" .next/prerender-manifest.json` = 0 |
| Two-request proof (scratch `proof.sh`, temp root) | req 1: `200`, `ready=yes config=ok db=ok version=1/1 smtp=skipped`; after `PRAGMA user_version=99`: `503`, `ready=no`, `db=DB_TOO_NEW`; port 3100 free after |
| Break: `throw` in `logStartup` catch | `never throws, even when the logger itself throws` red; restored (cmp identical), 5 green |
| Break: `/api/health/ready` out of `OPEN_PATHS` | both readiness E2E tests red (`Received: 401`); restored (cmp identical) |
| Break: remove `await connection()` | STAYS GREEN: rebuilt route table still `ƒ`, no body, no manifest key, two-request proof unchanged. Meta-check: the handler reads `request.url`, which already makes it dynamic, so the route-table check does not prove `connection()`; the two-request proof is the evidence of per-request behaviour. `connection()` kept as belt and braces. Not ticked as red; restored (cmp identical) |
| `pnpm lint && pnpm format:check` | OK |
| typegen + `tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 65 files, 1474 tests = Phase 1 (64/1469) + 1 file / + 5 tests |
| `pnpm build`, `portal-local.sh smoke 3100` | OK; new line `PASS: /api/health/ready answers`; port free after |
| `pnpm exec playwright test` (cold, 3102/3103 free before) | 7 passed = baseline 5 + 2; ports free after, no leftover processes |
| `deploy/caddy/` | not in the diff; `@health path /api/health*` -> `respond @health 404` covers the new path publicly |

## 4. Next command

`/10x-tdd portal-login-readiness phase 3`

## 5. Open

- Manual rows: 3.11, 4.9, 4.10, 4.11, 4.12; `[reviewer]` rows 1.5, 1.6, 2.7, 2.8, 3.8; CI at ship 3.9, 3.10, 4.7, 4.8.
- Profile § 5 `PROD_VERIFY_CMD` lists exits 0/1/4 only; verify can exit 3 after this slice (maintainer `--setup` refresh).
- The `connection()` meta-check above: a reviewer may prefer a comment saying it is defensive; the route is dynamic through `request.url` anyway.
- The E2E token budget: login link throttle is 3 per 15 min (setup 1 + boundary 2); the dot-segment case therefore reuses the one link of the external-next test (first `//example.com` opened without confirming, then the dot-segment confirmed).
- Carried unproven: `OnFailure=` merge into a running alert; server Docker log driver relaying the health-kill line (4.11).
- Plan Open Risks F6-F8 stand. A scratch dir `proof-root-*` remains in the scratchpad only (not in the repo).

## 6. Autonomous decisions

- **TDD gate / mixed phase.** No route, `instrumentation.ts`, `startup.ts` existed; `Driver: tdd` kept. Inline (not TDD): proxy matcher/OPEN_PATHS edit, `portal-local.sh` change, boundary-spec second step.
- **Manual-confirmation gate, commit-message, next-phase prompts** decided: commit the planned set only, proposed message in Polish, stop after the phase.
- **`register` test placed in `startup.test.ts`.** Chosen: the plan's "one file", under `src/core/portal/` because vitest's include does not collect `src/instrumentation.test.ts` (I first wrote it there, saw it not run, moved it). Would change: vitest include widened.
- **Dot-segment E2E step reuses one link** (see §5) instead of requesting a third, which the throttle would refuse.
- **`scripts/portal-local.test.ts` edited** (stub answers `/api/health/ready`), a consequence of the stricter reuse branch; not in the plan's file list.
- **RED stubs.** Empty-body `startup.ts`/`instrumentation.ts` stubs were created to turn "module not found" into an assertion failure, then replaced.
- **No `lessons.md`** exists; none applied.
