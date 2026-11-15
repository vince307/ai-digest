# Handoff — `portal-audit-fixes` (slice fix:portal-audit-fixes)

Written by the `/10x-tdd portal-audit-fixes phase 1` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phase 1 is committed (`b30d9a8`) and green; phases 2–6 are untouched. The next agent must not let `engine_db=`/`runs_db=` flip `ready=` or throw out of the readiness route (Phase 2), and Phase 3's installer seeds `deploy-history` with `PREV_TAG` then `APP_TAG`.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-audit-fixes`, cut from `main` at `682c8ce` |
| Commits | 4 earlier docs commits, `b30d9a8` (phase 1 code and tests), then the docs commit with this handoff and the Progress ticks |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing`-equivalent unchanged by this step (`plan_reviewed`; DESIGN-GAP 8 row added) |
| `## Progress` rows remaining | 38 (`grep -c '^- \[ \]' plan.md`); phase 1 rows 1.1–1.4 ticked, 1.5–1.7 are `[reviewer]`/`[visual]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/db/read-only.ts` (+ `.test.ts`) | `isClassifiable`; `withReadPass` logs `engine_db=error` and rethrows an uncoded error, keeps the handle; optional `{ log }` third argument |
| `src/core/status/dashboard.ts`, `items.ts`, `runs.ts` (+ tests) | `lastLogged` copies deleted (`portalLog` 60 s window); `sources_<CODE>`/`sources_invalid`; `sources=<CODE\|invalid>` log in `yamlSources`; `runs_db=missing` log; `itemExists` catch-all with log |
| `src/core/status/format.ts` (+ test) | four formatters return „—” for an invalid date |
| `src/core/portal/request-error.ts` (+ test, new) and `src/instrumentation.ts` | `logRequestError` and the `onRequestError` export (nodejs runtime only) |
| `src/app/error.tsx`, `src/app/global-error.tsx` (new) | Polish error pages, tokens only, DESIGN-GAP 8 |
| `context/changes/portal-audit-fixes/change.md` | DESIGN-GAP 8 row |
| `context/changes/portal-audit-fixes/plan.md` | rows 1.1–1.4 ticked with `b30d9a8` |

## 3. Verification

| command | result |
|---|---|
| RED (first run of the new cases) | `read-only.test.ts`: `AssertionError: expected function to throw an error, but it didn't`; `format.test.ts`: `RangeError: Invalid time value`; `dashboard.test.ts`: `expected { state: 'unavailable', …(1) } to match object` (`sources_ENOENT`); `items.test.ts`: `expected [] to include 'portal: sources=invalid'`; `runs.test.ts`: `expected [] to deeply equal [ 'portal: runs_db=missing' ]`; `request-error.test.ts` against a throwing stub: `Error: not implemented` (14 failures in all) |
| GREEN | same files 85/85 passed |
| `grep -rn lastLogged src` | nothing |
| Deliberate break 1: `withReadPass` classifies everything again | 3 red (`read-only` uncoded rethrow, `items` itemExists log, `items` list rethrow); restored. Meta-check: proves the predicate, not only that a log line exists |
| Deliberate break 2: `itemExists` catch-all removed (rethrow) | 1 red (`itemExists answers unknown and logs on an uncoded throw`), on its own; restored. Meta-check: the proxy-safety guard has its own test |
| Deliberate break 3: `NEXT_` guard dropped | 1 red (`skips control-flow throws`); restored |
| `pnpm lint && pnpm format:check`; `next typegen && tsc --noEmit` | OK (one `eslint-disable-next-line @next/next/no-html-link-for-pages` in `global-error.tsx`, with a reason) |
| `vitest run --passWithNoTests` (sandbox off) | 81 files / 1757 tests passed (baseline 80 files / 1743 tests: +1 file, +14 tests) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | build OK; smoke ok |
| `pnpm exec playwright test` | 25 passed (baseline 25, unchanged); ports 3100/3102/3103 free afterwards |
| Hooks | no complaints at edit or end of turn |

## 4. Next command

`/10x-tdd portal-audit-fixes phase 2`

## 5. Open

**Manual rows**: `[reviewer]` 1.5 (proxy.ts not in diff, no message/path/URL in any log line) and 1.6 (DESIGN-GAP comments and row, no `AppShell` or `src/core` import in the error files); `[visual]` 1.7 error page states from a temporary uncommitted throw (not done: visual gate is the orchestrator's). Earlier `[human]` rows 3.9, 3.10, 4.7, 5.8 unchanged.

**DESIGN-GAP added**: 8, error page copy (`src/app/error.tsx`, `src/app/global-error.tsx`, row in `change.md`). Still expected: the stale line in `src/app/dashboard/run-summary.tsx` `RunLine` (Phase 4).

**Carried risks**: the `readItem`/`readItemList` pages now throw on an uncoded read error (to the new boundary), by design; `src/proxy.ts` is protected only through `itemExists`'s catch-all. Other risks as in plan `## Known risks`. Follow-ups as in the previous handoff (OB-60 deferral, `portal-proc-lookup`).

## 6. Autonomous decisions

- **TDD gate**: no implementation existed (no `isClassifiable`, no `onRequestError`, no error files), so the phase stayed `Driver: tdd`; no redirect. The error pages (`error.tsx`, `global-error.tsx`) are the untestable-by-Vitest part, done inline as scaffolding after GREEN; the phase keeps `Driver: tdd`.
- **Manual gate, next-phase and commit-message prompts**: skipped/decided: commit the planned set only, stop after this phase, proposed message used (contract rule 1).
- **`sources_<CODE>` only for system-call errors** (`syscall` present): a yaml parser error carries its own upper-case `code` (`MISSING_CHAR`), which would have produced a misleading `sources_MISSING_CHAR`; those are `sources_invalid`. Rejected: any well-formed code. Would change: the owner wanting parser codes named.
- **`withReadPass` takes an optional `{ log }`** third argument and `readRunStatus` an optional `{ log }` second one, so the 60 s window and the line text are testable with an injected clock. Rejected: spying on `console.error`. Would change: nothing.
- **Eslint-disable on `global-error.tsx` anchor**: `next/link` needs a router context that a root-layout failure may lack; a plain full-load link is the safe exit. Would change: Link proven to work inside `global-error`.
- **Next 16 error props**: `retry` (not `reset`) per the installed docs; `error` is accepted and never rendered.
- **Visual row 1.7 left unticked** (not mine; needs a browser).
