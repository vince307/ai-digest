# Run and source status (M-2 S-02) — Plan Brief

> Full plan: `context/changes/run-and-source-status/plan.md`
> Research: `context/changes/run-and-source-status/research.md`

## What & Why

After login the owner sees, on `/` („Przegląd”), the last daily, Friday and check run with result and errors, the
state of every source, and what waits for a transcript or a summary — without logging in to the server (PRD FR-002,
US-01; the M-2 north star). Read-only: actions and the run log are S-08, the item list S-03.

## Starting Point

The root page is only the mark and „Wyloguj”. Run outcomes exist only as `run: mode=…` journal lines; the portal
container mounts only its own state dir and opens only `portal.db`. All "what waits" numbers already exist as engine
store reads the CLI uses; per-source state lives in `source_health` (migration 0008).

## Desired End State

A logged-in dashboard in the kit's layout shows three run lines (with reason and failed step), the next digest time,
the counts and waiting sentences and a source list (OK / Błąd / Brak wpisów / Jeszcze nie sprawdzono); busy,
unavailable and no-run states are visible, never a 500. The scheduled wrapper records each run through a new
`record-run` engine command into a separate `runs.db`; the portal reads both files read-only and never writes
`ai-digest.db` (stays at version 8).

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Engine DB access | rw mount of `data/`, `:ro` root, `readonly` + `fileMustExist` handle | A `:ro` mount fails `SQLITE_CANTOPEN` whenever the engine is idle | Research |
| Run records | separate `runs.db` track, written only by `record-run`, newest 100 per mode, not backed up | An engine 0009 breaks every step after a rollback to `c1409ce` | Research / change.md |
| Writer | wrapper `record_run` in `finish`/`die`, ≤ 20 s, `\|\| true`, never via `step` | Only the wrapper knows alert and liveness; recording must never change exit or alert | Research |
| Numbers | only the CLI's own store functions, compared in tests | FR-015 and "state matches the engine" | Research / Plan |
| Version gate | exact track count, else „unavailable”, retried per request | Older or newer schemas may not match the queries | Plan |
| Shown runs | latest per kind; three kinds shown, backup recorded | FR-002 names three; history waits for a request | Plan |
| Schedule | fixed 05:00 / Fri 06:00 constants pinned to the timer files | The portal cannot read systemd; the kit's 07:00 is wrong here | Plan |
| Counts sentence | from `eligible(now)` (what the next digest would hold) | Reconciles as the kit requires with no second rule | Plan |
| DESIGN-GAP copy 1–8 | research's recommendations, marked in code, owner acceptance row | Kit has no copy for these states | Research / Plan |
| Nav | only „Przegląd”, „Wyloguj” in the nav row | No links to unbuilt routes | Research |

## Scope

**In scope:** read-only opener + handle cache, `SourceHealthStore.list()`, extracted CLI helpers, status aggregator,
`runs.db` track + store, `record-run`, wrapper record + check reason tokens, portal mount, image smoke, runbook
§§ 15–17, AGENTS.md, dashboard `/`, E2E engine seed + specs; S-01 follow-ups #1, #2, #6, F3, OB-52 states, PL-3
narrowed.

**Out of scope:** actions/log (S-08), items (S-03), engine migration, `started` row, run history, `runs.db` backup,
readiness/alarm changes, login throttle and supervision follow-ups, test-plan/test-stack edits, any server step.

## Architecture / Approach

Wrapper → `record-run` (engine container) → `<root>/data/runs.db`. Portal (`/srv/engine` ro + `data/` rw) →
`src/core/status/` (`readEngineStatus`, `readRunStatus`) → stores via `src/core/db/read-only.ts` → server components
in `src/app/dashboard/`.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Engine read layer (tdd) | read-only opener, store reads, aggregator, formatters, portal.db single handle | a number drifting from the CLI's rule |
| 2. Runs track (tdd) | `runs.db` migration, store, reader, tracing include | rollback tolerance; pruning on populated rows |
| 3. record-run + wrapper (tdd) | command, accumulator, call sites, check tokens, 580 s budget | a record failure changing exit/alert |
| 4. Portal mount (impl) | mounts, `PORTAL_FLAGS`, image smoke lines, runbook, AGENTS.md, follow-ups | native mount behaviour unproven until reinstall |
| 5. Dashboard (impl, e2e) | page, kit copies, DESIGN-GAPs, E2E engine seed, seam sweep | states and copy vs kit |
| 6. Dashboard E2E (e2e) | `dashboard-matches-engine` specs | — |

**Prerequisites:** S-01 shipped (gate, session); Docker for image smoke and ops tests; scratchpad roots only.
**Estimated effort:** ~6 agent sessions, one per phase.

## Open Risks & Assumptions

- Mount behaviour proven on Docker Desktop only; native proof after the maintainer's reinstall + § 16.
- Busy state practically unreachable (WAL); visual gate may mark it not captured.
- Check time budget at 580 s of 600 s.
- Until the reinstall the dashboard shows „Stan jest niedostępny” and no run is recorded (ships inert).

## Success Criteria (Summary)

- Logged in, the owner reads the three runs, every source's state and the waiting counts, matching the engine.
- Scheduled runs keep their exits, alerts and stamps; `ai-digest.db` stays at version 8; rollback is harmless.
- Without a session `/` reveals no state.
