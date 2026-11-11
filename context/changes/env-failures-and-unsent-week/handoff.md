# Handoff — `env-failures-and-unsent-week` (slice fix:env-failures-and-unsent-week)

Written by the `/10x-tdd` Phase 2 step of run 2026-11-11-fix-env-unsent. Phases 1 (`eb699ab`) and 2 (`5285b6e`) are committed; Phases 3–4 are untouched. The next agent must not touch the transcripts/summarise rule-R code or the explicit `send <week>` path; Phase 3 is about `send` only.

## 1. State

| | |
|---|---|
| Branch | `feat/env-failures-and-unsent-week`, cut from `main` at `7acf013` |
| Commits | docs commits + `eb699ab` (P1) + `5285b6e` (P2) + handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 19 (`grep -c '^- \[ \]' plan.md`); 1.1–1.5 and 2.1–2.5 ticked; 1.6, 1.7, 2.6 are `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/summarise/agent.ts` | `SummariseOutcome` failure branch gains `environment: boolean`; `Attempt` `retry` carries it; classification (`ITEM_TERMINAL_REASONS`, `ENVIRONMENT_SUBTYPES`); last in-call attempt decides; reasons unchanged |
| `src/core/run-summarise.ts` | Reuses `createPendingFailures` from `pending-failures.ts`; `summariseOne` records only item failures; batch settles/drops/ends pending; `class=environment\|item` on the failed line; `counted failures=<n>`; summary line ends `uncounted=<n>` |
| `src/core/summarise/agent.test.ts` | New describe `failure class (environment vs item)` |
| `src/core/run-summarise.test.ts` | New describe `environment failures do not spend attempts (rule R)`; existing summary-line expectations gained `uncounted=0`; outcome fixtures gained `environment` (`ENV` added) |
| `AGENTS.md` | `summarise` entry documents class and held environment failures |
| `context/changes/env-failures-and-unsent-week/plan.md`, `handoff.md` | Progress rows 2.1–2.5, this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub: `environment` always false in `agent.ts`, runner unchanged) | 13 failed / 35 passed. Agent: `AssertionError: expected false to be true` (529/500/throw class case and last-attempt case). Runner: `expected { attempts: 1, …(2) } to be undefined` (lone env failure, limit stop, single id), `expected [ …(4) ] to include 'video=vid00000002 counted failures=1'`, `expected [ …(6) ] to include 'summarise: ok=0 failed=3 exhausted=0 …'` (uncounted=3) |
| GREEN: both files | 48 passed (sandbox disabled; includes the tsx entry-point cases) |
| Deliberate breaks (each restored, `git diff` shows only the phase work) | (a) 529 as item (`status === undefined` only): 2 agent cases red; the batch outage case stays green because the batch tests inject a fake summariser, so that part of the plan row cannot hold (row 2.3 annotated). (b) invalid output as environment: 2 agent cases red. (c) `recordFailure` for environment at once: 7 batch cases red; meta-check: they read `summary_failures` via `failure()`, not the output. (d) pending counted at a limit stop (`settle(pending.pass())`): the env-then-limit case red |
| `pnpm lint`; `next typegen && tsc --noEmit` | clean (one `status` null error fixed: `status == null`) |
| `vitest run --passWithNoTests` (sandbox disabled) | 41 files passed (baseline 41, +0), 871 tests (baseline 849, +22: P1 +10, P2 +12) |
| `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no`, E2E=off |

## 4. Next command

`/10x-tdd env-failures-and-unsent-week phase 3`

## 5. Open

- Reviewer rows: 1.6 dead-proxy live check (copied database, absolute scratchpad root, never `data/`); 1.7; 2.6 (limit/auth never reach `recordFailure`; `runSummarise` imports `pending-failures.ts`); 3.7; 4.6.
- Human checklist (Phase 4): 4.7 stuck-only-queue residual risk (`runTranscripts`, `runSummarise`); 4.8 env failures stop after 3 in a row; 4.9 rule R under partial outages (an explicit 529 counts when another video passes), single id, SE-1 order.
- Follow-ups to write in Phase 4 (`follow-ups/review-fixes.md`, 5 `Trigger:` lines); Closed lines for failed-item-retries #1/#6/#9 and digest-email-delivery #4/#5.
- An unknown non-success result subtype is classed as item (counts at once); only `error_during_execution` and `error_max_budget_usd` are environment.
- No lessons file in the foundation folder.

## 6. Autonomous decisions

- Manual confirmation gate, commit message, "next phase" and unrelated-dirty-path prompts decided in place: committed the planned set only, message proposed by the skill, stopped after Phase 2. Driver stays `tdd` (no existing implementation: no `environment` field, no pending logic in `run-summarise.ts`).
- RED needed a stub: `environment: false` everywhere in `agent.ts`, so failures are assertions, not TypeErrors; replaced in GREEN.
- `class=` is printed only for item and environment failures (auth/limit stops carry none, they are neither). Would change: owner wanting a class on every failed line.
- Plan row 2.3 (a) expected the batch outage case to go red too; it cannot (fake summariser). Ticked with the annotation instead of strengthening the batch test, since the classifier is covered by the agent cases. Would change: a reviewer wanting an integration test through `createAgentSummariser` in the batch.
- Unknown non-success subtypes default to item (conservative: counts). Would change: evidence that other subtypes are infrastructural.
- Settled environment failures are recorded with `deps.now()` at settle time, not at failure time.
- `change.md` status not touched.
