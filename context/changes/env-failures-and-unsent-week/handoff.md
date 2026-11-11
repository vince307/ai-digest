# Handoff — `env-failures-and-unsent-week` (slice fix:env-failures-and-unsent-week)

Written by the `/10x-tdd` Phase 1 step of run 2026-11-11-fix-env-unsent. Phase 1 (transcripts, rule R) is committed as `eb699ab`; Phases 2–4 are untouched. The next agent must REUSE `src/core/pending-failures.ts` (`createPendingFailures`: `add`, `pass`, `drop`, `end(hadPass)`) in `runSummarise`, never copy rule R, and must not classify transcripts `detail` strings.

## 1. State

| | |
|---|---|
| Branch | `feat/env-failures-and-unsent-week`, cut from `main` at `7acf013` |
| Commits | 5 docs commits + `eb699ab` (Phase 1) + this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged; `/10x-tdd` setup step skipped as non-essential, next phase may set `implementing`) |
| `## Progress` rows remaining | 24 (`grep -c '^- \[ \]' plan.md`); 1.1–1.5 ticked with `eb699ab`; 1.6, 1.7 are `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/pending-failures.ts` | New rule-R helper (no DB access) |
| `src/core/db/transcripts.ts` | `recordAttempt(..., opts?: { count?: boolean })`, new `countAttempt` |
| `src/core/run-transcripts.ts` | Failing results stored uncounted, `counted=pending`, settle/drop/end, `exhausted=K uncounted=U` summary, #6 fixed |
| `src/core/db/transcripts.test.ts`, `src/core/run-transcripts.test.ts` | New `uncounted attempts (rule R)` and `environment failures do not spend attempts (rule R)` describes; existing attempt expectations updated |
| `AGENTS.md` | `transcripts` entry documents uncounted failures (summary-line text of `exhausted=<K> uncounted=<U>` not added to the `degraded=` sentence: it did not match; `uncounted` is in the entry's rule sentence) |
| `context/changes/env-failures-and-unsent-week/plan.md`, `handoff.md` | Progress rows 1.1–1.5, this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (tests only, store stub: `countAttempt` returned undefined, `opts` ignored) | store: `AssertionError: expected undefined to be 3` (countAttempt), count:false cases failed on attempts; runner: 14 failed, e.g. lone blocked `expected 2 to be +0`, outage `expected 2 to be 1`, `expected [ …(5) ] to include 'video=vid00000001 counted attempts=1'` |
| GREEN: both test files | 62 passed; only the tsx entry-point case fails inside the sandbox (passes unsandboxed in the full run) |
| Deliberate breaks (each restored) | (a) `count: true` → 8 red incl. outage case; meta-check: the outage case reads `attempts` through `stored()` (the table), not the output line. (b) count on `stopped:` → outage case red. (c) `end(true)` → lone-failure + 2 throw cases red. (d) no `exhausted` line in settle → 3 red incl. #6 throw case. All went red |
| `pnpm lint`; `next typegen && tsc --noEmit` | clean |
| `vitest run --passWithNoTests` (sandbox disabled) | 41 files passed (baseline 41, +0), 859 tests (baseline 849, +10) |
| `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no`, E2E=off |
| Live check (row 1.6) | not run: `[reviewer]` row |

## 4. Next command

`/10x-tdd env-failures-and-unsent-week phase 2`

## 5. Open

- Reviewer rows: 1.6 dead-proxy live check on a copied database (absolute scratchpad root, never `data/`); 1.7 code checks (`primary.ts`/`fallback.ts`/`chain.ts` untouched, `ATTEMPT_LIMIT` unchanged); 2.6, 3.7, 4.6.
- Human checklist (Phase 4): 4.7 stuck-only-queue residual risk (`runTranscripts`, `runSummarise`); 4.8 env failures stop after 3 in a row; 4.9 rule R under partial outages, single id, SE-1 order.
- Follow-ups to write in Phase 4 (`follow-ups/review-fixes.md`, 5 `Trigger:` lines); Closed lines for failed-item-retries #1/#6/#9 and digest-email-delivery #4/#5.
- Note for Phase 2: the helper is generic (`createPendingFailures<T>`); `runTranscripts` uses it with video ids and its local `settle` function (counts via `store.countAttempt`). Summarise needs the deferral at the runner level (no row for an uncounted failure).
- No lessons file in the foundation folder.

## 6. Autonomous decisions

- Manual confirmation gate, commit message, "next phase" and unrelated-dirty-path prompts decided in place: committed the planned set only (code, tests, `AGENTS.md`, `plan.md`), message proposed by the skill, stopped after Phase 1.
- Driver stays `tdd`; gate found no existing implementation (no `countAttempt`, no pending logic).
- RED needed a stub: added `opts` and a `countAttempt` stub (undefined) to the store so failures are assertions, not TypeErrors; replaced in GREEN.
- `exhausted` printing: at settle both `counted attempts=<n>` and, when `n >= ATTEMPT_LIMIT`, `exhausted attempts=<n> status=<s>` are printed. Would change: owner wanting one line.
- A throw caught by the batch `catch` is stored uncounted and enters the pending list as `error` like any failing result (this is what closes #6). A `record=failed` video has no row, so settling it is a silent no-op.
- The test for #6 gives both videos the same prior attempts so batch order is by publication (fewest attempts first would otherwise reorder them).
- `change.md` status not touched (stays `plan_reviewed`).
