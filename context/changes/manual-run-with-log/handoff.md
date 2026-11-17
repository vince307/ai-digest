# Handoff — `manual-run-with-log` (slice S-08)

Written by `/10x-implement manual-run-with-log phase 4` (run 2026-11-17-landing-obs-s07-s08). Phases 1–4 are committed; phase 5 (E2E specs) is next. The next agent must not tick 4.10 or 4.12 (visual and reviewer rows) and must write the P5 specs against the shared fixtures and the fake pickup in `tests/e2e/support/manual-pickup.ts`, never a test-only product path.

## 1. State

| | |
|---|---|
| Branch | `feat/manual-run-with-log`, cut from `main` at `f78356f`; `main` `e30c22d` merged in as `5f16481` |
| Commits | phase 1 `0f3ff80`, phase 2 `e303d23`, phase 3 `5889aec`, phase 4 `acde934` (`feat(manual-run-with-log): … (p4)`), plus docs commits with sha suffixes and this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 15 (`grep -c '^- \[ \]' plan.md`); 4.1–4.9 and 4.11 ticked; 4.10 `[visual]` and 4.12 `[reviewer]` are not mine |
| Working tree | clean after the commits |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/dashboard/manual-actions.ts` (+ test) | `startManualRun(kind: string)`: `requireSession`, kind check, `requestManualRun` |
| `src/app/api/manual-run/route.ts` (+ test) | `GET` only, session first (401 JSON `{error:"unauthorized"}`), `no-store`, `toWire(readManualStatus(...))` |
| `src/app/dashboard/manual-run.tsx` | the only new `"use client"` leaf: buttons, `role="status"` line, `<details>` log, 2 s polling, 401 redirect, keeps polling until the newest id >= the started id |
| `src/app/dashboard/manual-copy.ts` (+ test) | client-safe copy map (`REASON_COPY` over every `REASONS` entry), `runLine`, `scheduledLine`, `actionsDisabled`, `isNonTerminal`, wire types |
| `src/app/dashboard/manual-wire.ts` | server-only `toWire`: dates to `formatWarsaw` strings (the plan named `warsaw-clock.ts`, but `formatWarsaw` lives in `core/status/format.ts`, so formatting is server-side) |
| `src/app/dashboard/manual-imports.test.ts` | no value import of the leaf or the copy module reaches `src/core` or `deploy/` |
| `src/app/page.tsx`, `src/app/dashboard/run-summary.tsx` | `Card` „Ręczny przebieg” with `ManualRun`; `RunSummary` takes `scheduled` and renders „Trwa: …” as a `<p>` above the rows |
| `tests/e2e/support/engine-seed.ts` | creates an empty `manual/{requests,state}` beside the root (removes only those two dirs first) |
| `AGENTS.md`, `change.md` (DESIGN-GAP 6), `follow-ups/review-fixes.md` (5 Trigger lines), archive run-and-source-status follow-up #3 | docs: manual-run entry, 12 units, `manual 10` tail, `docker:` heads |

## 3. Verification

| Command | Result |
|---|---|
| lint / format:check / typecheck / build / smoke 3100 | all OK; 3100 free afterwards |
| Full Vitest (sandbox off) | 158 files, 3034 passed (P3 154 / 3010: +4 files, +24) |
| Playwright full, all projects | 66 passed (baseline 66, +0: no new spec in this phase); 3102 and 3103 free afterwards |
| Vitest `src/app src/core/manual scripts/ui-literals.test.ts` | 26 files, 261 passed |
| Client files | only `src/app/dashboard/manual-run.tsx` is new; `git grep AI_DIGEST_E2E_DIR -- src scripts deploy Dockerfile` hits only comments and the wrapper test's negative assertion, no product use |
| 401 probe on a standalone build at 3101 (the e2e root and portal env of the last suite run, started by hand because `portal-local.sh serve` strips the root) | no cookie `401`; `playwright/.auth/owner.json` cookie `200` `{"installed":true,"latest":null,"scheduled":null}`; 3101 free |
| `validate-rule-files.sh` | PASS (24 files, 0 missing) |
| Break 1: route session check removed and `/api/manual-run` added to the proxy `OPEN_PATHS`, rebuilt | anonymous probe answered `200` with the JSON (red); restored. Meta-check: the proxy alone already answers 401 to every anonymous `/api/*`, so the route check is defence in depth; only the pair removes the gate, and `route.test.ts` proves the route check by itself (401 without a session, nothing read) |
| Break 2: `actionsDisabled` dropping `running` | `manual-copy.test.ts` `is true for running` red; restored. Meta-check: the other outcomes stay green, so the case pins exactly the running word |
| Break 3: `REASON_COPY['schedule-soon']` returning the raw token | 2 cases red (`no raw token`, `words every outcome`); restored |
| Break 4: `manual-run.tsx` importing a value from `core/manual/status` | `manual-imports.test.ts` red; restored. Meta-check: the sibling case (leaf imports `./manual-actions`) proves the walk sees value imports, and the action file is the intended boundary, so the test checks direct imports, not the transitive graph |
| Seam sweep P1–P4 | no second copy of the request regex, reason list, stale bounds or window values in `src/app` (copy is keyed by the fixtures' `Reason`); wrapper header and `read-only.ts` already current; `engine-seed.ts` header gained the spool line; `RunSummary` comment reworded for two status regions; AGENTS.md updated |
| Scope | P4 changed only planned files plus `manual-wire.ts`, `manual-actions.test.ts`, `route.test.ts`, `manual-copy.test.ts` (tests and one helper for the wire shape) |

## 4. Next command

`/10x-e2e manual-run-with-log phase 5`

## 5. Open

- **`[visual]` 4.10** (not mine): screenshots (a)–(l) at 1280 and ~400 px, both themes, on 3101 with a seeded root and `manual-pickup.ts` states. Use `engine-seed.ts` with an absolute scratchpad root.
- **`[reviewer]` 4.12** (not mine): session checks first (action and route), leaf imports no `src/core`, log rendered as text in a `<pre>`, no raw hex, targets >= 44 px (`h-11`).
- A request nobody picks up (path unit disabled) stays in `requests/`, so the portal answers busy: the buttons stay disabled next to „Serwer nie podjął żądania.”. The plan sets no way out, so none was added; recorded as follow-up 5 in `follow-ups/review-fixes.md`.
- DESIGN-GAP 6 added to `change.md`: the four portal-side refusal sentences in `manual-copy.ts` `REQUEST_REFUSAL_COPY` (`busy`, `scheduled`, `io`; `not_installed` reuses gap 2). The truncation line of gap 3 was not added: the wrapper bounds the log at 400 lines and the `<pre>` scrolls.
- P5 can seed states only through `manual-pickup.ts` (`pickup`, `writeRunActive`, `resetSpool`); the spool is shared by every spec of a `fullyParallel` run, so the manual spec must use its own project (plan P5 rows 5.4).
- Rows 1.7, 2.6–2.9, 3.7, 4.10, 4.12, 5.x unchanged.

## 6. Autonomous decisions

1. **Commit message, manual gate, next phase:** took the proposed message and stopped after phase 4. Would change: a dirty unrelated path.
2. **Wire types and `manual-wire.ts`:** dates are formatted on the server (`formatWarsaw` is in `core/status/format.ts`, a client leaf may not import it) and the leaf gets strings in both the page props and the route JSON, one shape. Rejected: passing `Date` objects (a second shape for the route). Would change: moving `formatWarsaw` to `src/lib`.
3. **Polling also while a scheduled run is fresh** (`isNonTerminal`), so the buttons re-enable when it ends; the plan names only the manual states.
4. **`startManualRun(kind: string)`** rather than the literal union, so a forged call gets `{ok:false,reason:"io"}` instead of a throw, as the plan's contract says.
5. **`manual-imports.test.ts` checks direct value imports** (the Server Action file is the boundary and imports the core); the usage test's transitive check would fail by design. Would change: a stricter reviewer rule.
6. **Seed removes only `manual/requests` and `manual/state`**, never the `manual` dir itself, so a wrong root can delete nothing but those names.
7. **Break 1 rebuilt the app twice** (a standalone build with the gate removed) because the proxy gate masks a route-only break; documented in §3.
