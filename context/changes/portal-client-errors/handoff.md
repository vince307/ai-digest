# Handoff — `portal-client-errors` (slice fix:portal-client-errors, non-roadmap)

Written by the `/10x-implement` Phase 2 step of run `2026-11-23-audit-fixes`: the truthful error pages, the window hook and the E2E crash probe are committed (`db5598a`).
The next agent must not get wrong: the crash probe is inert unless `crashMode(env, header)` is non-null, which needs `crashAccepted` (`AI_DIGEST_E2E_CRASH=1` set only in `playwright.config.ts`, plus the shared `engineRootInsideE2eDir` rule); `guardAction` (Phase 3) calls `unstable_rethrow` first in every catch.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-client-errors`, cut from `main` at `4d3af82` |
| Commits | identity, research, plan, plan review, `e7f10df` (p1), handoff p1, `db5598a` feat(p2), then a docs commit with this handoff and the ticks |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 30 (`grep -c '^- \[ \]' plan.md`; rows 2.1–2.4 ticked; 2.5 `[reviewer]`, 2.6 `[visual]`, 2.7 `[human]` open) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/components/reading-desk/error-view.tsx` | `ErrorView` client card for both boundaries: reports once (`reportClientError`), „Kod błędu” line from `errorCodeLine`, „Zgłoszenie trafiło do dziennika serwera.” only after a 2xx |
| `src/app/error.tsx`, `src/app/global-error.tsx` | now thin wrappers over `ErrorView` (`kind` boundary/global; `error` prop used); new description „…Spróbuj ponownie albo odśwież stronę.” |
| `src/lib/client-error.ts` (+ test) | gained `errorCodeLine(value)` |
| `src/instrumentation-client.ts` | `window` `error` (skips `error === null`) and `unhandledrejection` → `reportClientError` |
| `src/core/portal/e2e-dir.ts` (+ test) | `engineRootInsideE2eDir(env)`, the one directory rule; `src/core/chat/query-source.ts` `fakeAccepted` now uses it (rows unchanged) |
| `src/core/portal/e2e-crash.ts` (+ test) | `crashAccepted`, `crashMode`, `CRASH_HEADER`; the test also scans `deploy/`, `Dockerfile`, `.env.example`, `scripts/image-smoke.sh` for the env name |
| `src/components/reading-desk/e2e-crash.tsx`, `e2e-crash-client.tsx` | `E2eCrashProbe` (own `<Suspense fallback={null}>`, `headers()` inside) and the `ClientCrash` leaf (throws after a mount timer) |
| `src/app/login/page.tsx`, `src/app/page.tsx` | mount `E2eCrashProbe` (login: beside the form; dashboard: first child of `Dashboard`, after `requireSession`) |
| `playwright.config.ts` | webServer env `AI_DIGEST_E2E_CRASH: "1"` |
| `deploy/systemd/ai-digest-run.test.ts` | portal-flags assertion also excludes `AI_DIGEST_E2E_CRASH` |
| `context/changes/portal-client-errors/plan.md` | rows 2.1–2.4 ticked with ` — db5598a` |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK (one `react-hooks/set-state-in-effect` error in the probe leaf fixed with a timer) |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 177 files / 3292 tests (baseline 172 / 3226; phase 1 left 175 / 3271; this phase +2 files, +21 tests) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK (probe in its own Suspense builds on `/login` and `/`); `portal-local: ok` |
| `pnpm exec playwright test` | 101 passed (baseline 101); ports 3100/3102/3103 free after; the share clipboard flake did not fire |
| `grep -rn "zapisany w dzienniku" src/` | no hits; `landing-imports.test.ts` and `ui-literals.test.ts` green unedited |
| Break (a) `engineRootInsideE2eDir` returns true | red: 7 failures (`e2e-dir.test.ts` and the `query-source.test.ts` rows „refuses the fake for a dot-dot escape / outside root / sibling prefix / the dir itself”); restored |
| Break (b) `errorCodeLine` ignores `none` | red: `errorCodeLine is the Kod błędu line only for a real digest`; restored |
| Break (c) `crashMode` without the `crashAccepted` check | red: 7 failures, `crashMode > is null for both headers: flag 0 / dir empty / dir missing / dir relative …`; restored |
| Meta-check | (a) the shared helper is what both `fakeAccepted` and `crashAccepted` call, and the break reddens rows of both, so it proves the factored rule, not a copy. (b) the „code line” decision lives in `errorCodeLine` (not in JSX), so the row binds the page. (c) `crashMode` is the only switch the component uses |

## 4. Next command

`/10x-tdd portal-client-errors phase 3`

## 5. Open

- Manual rows: 1.5, 1.6 (`[reviewer]`, 1.6 at ship); 2.5 `[reviewer]`; 2.6 `[visual]` (error page 1280 and ~400 px, light/dark, server error with „Kod błędu”, client error with the accepted sentence, logged-out `/login` crash; the probe is driven by header `x-ai-digest-e2e-crash: server|client`, Phase 6 builds the specs); 2.7 `[human]` copy; 3.6, 5.6 `[human]`; 6.5 reinstall `deploy/` after deploy; 6.6 production report.
- DESIGN-GAP added in `error-view.tsx` header: „Kod błędu: <kod>” and „Zgłoszenie trafiło do dziennika serwera.”, new description sentence.
- The probe is not exercised in the browser yet (Phase 6); only its inertness and build are proven here.
- `errorCodeLine` and `ErrorView`'s reporting effect have no rendered-DOM test (no jsdom); Phase 6 E2E covers them.
- Earlier opens still hold (anon bad-JSON caller class, in-memory caps, share flake, tell `fix:engine-store-faults` OB-216 is done in Phase 5).

## 6. Autonomous decisions

- Driver `impl` kept. Skill prompts (manual gate, how to proceed, commit message) decided in place: proposed message in Polish, stop after the phase.
- Code-line rule extracted into `errorCodeLine` in `src/lib/client-error.ts` so break (b) has a red-able row; rejected: an inline JSX condition with no test. Would change: jsdom added to the project.
- Shared directory rule placed in `src/core/portal/e2e-dir.ts` (`engineRootInsideE2eDir`); rejected: exporting it from `query-source.ts` (would make the crash probe import chat code).
- Client crash leaf throws after a `setTimeout(0)` mount flip, not `setState` in the effect body (lint rule `react-hooks/set-state-in-effect`).
- Env-name scan skips `deploy/systemd/ai-digest-run.test.ts`, which names the variable only to assert it is not a portal flag.
- `ErrorView` puts „Kod błędu” and the accepted sentence in the `EmptyState` `action` slot (the component takes a string description only), above the buttons. Would change: owner design preference (row 2.7).
