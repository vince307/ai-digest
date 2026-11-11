# Handoff — `failed-item-retries` (slice S-08)

Written by the `/10x-plan-review` step of autonomous run `2026-11-11-s05-s08-s06`. Verdict PROCEED: 0 critical,
4 warnings fixed in `plan.md`, 3 observations accepted; no code yet. The next agent (Phase 1, `tdd`) must record an
`error` row in the `runTranscripts` batch `catch` only when `attempt`'s own `recordAttempt` did not already run
(review F2), and read the limit only from `ATTEMPT_LIMIT` in the new `src/core/db/attempts.ts`.

## 1. State

| | |
|---|---|
| Branch | `feat/failed-item-retries`, cut from `main` at `57c75ca` |
| Commits | 4 on the branch: change identity, research, plan, `docs(failed-item-retries): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 28 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/failed-item-retries/reviews/plan-review.md` | Plan review report (F1–F4 fixed, O1–O3 accepted), ends `VERDICT: PROCEED — …` |
| `context/changes/failed-item-retries/plan.md` | Edited: Phase 1 throw-path contract (F2), Phase 2 FK-on-before-migrate proof (F4), Phase 4 follow-up bookkeeping (F3), Phase 4 CI row full sha (F1), Known risks (O1, O2) |
| `context/changes/failed-item-retries/change.md` | Frontmatter `status: plan_reviewed` |
| `context/changes/failed-item-retries/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/failed-item-retries` |
| `rg ATTEMPT_LIMIT\|countExhausted\|summary_failures\|summaryFailed\|recordFailure src` ; `ls src/core/db/attempts.ts` | nothing / absent — no implementation exists, so `Driver: tdd` is right for phases 1–4 |
| `scripts/ci-local.sh --log 9de4319 gate` | prints usage, exit 0 (short sha rejected) → F1 |
| `scripts/ci-local.sh --log 9de431985b68f6e330552607dbc052288fd4fe3d gate` | contains `Test Files  38 passed (38)`, `Tests  711 passed (711)` — cited in row 4.10 |
| Read of `src/core/summarise/agent.ts` `attempt`, `run-summarise.ts` `runSummarise`, `run-transcripts.ts`, `db/transcripts.ts`, `db/summaries.ts`, `db/digests.ts`, `db/open.ts`, `digest/render.ts`, `db/db.test.ts` 0004 proof | plan's current-state claims confirmed; `catch` in `attempt` returns `kind: "retry"` (O1) |
| `grep` of header/stop lines across `src scripts deploy AGENTS.md` | only the two runner tests and `image-smoke.sh` (`No videos waiting for a summary`, unchanged) |
| sqlite3 on a scratchpad copy of `data/ai-digest.db` (copy removed) | `user_version` 3; 4 transcript rows, all `ok`; 0 at `attempts ≥ 3` (no first-digest flood locally) |
| Progress ↔ phase bullets | 5/5, 5/5, 5/5, 13/13; one `## Progress`; every phase `Full e2e in phase gate: no` |
| Lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline in the agent contract) |

## 4. Next command

`/10x-tdd failed-item-retries phase 1`

## 5. Open

- `[human]` rows (plan Progress): 4.11 limit 3 per item per stage (`src/core/db/attempts.ts` `ATTEMPT_LIMIT`);
  4.12 6.14 keep the 429 stop, never counted (`src/core/run-summarise.ts` `runSummarise`); 4.13 suffix „— nie udało
  się streścić” under „⚠️ Bez transkryptu” (`src/core/digest/render.ts` `renderDigest`). Review upheld all three.
- Risk O1: a 429 or an environment-wide failure thrown as an exception (`src/core/summarise/agent.ts` `attempt`
  `catch`, `query failed: …`) spends item attempts; bounded by the streak and attempts-first order. Follow-up in the
  new `follow-ups/review-fixes.md` (Phase 4).
- Risk O2: `DigestEntry.summaryFailed` from a live `LEFT JOIN summary_failures` (`src/core/db/digests.ts`
  `weekEntries`) drops the suffix on a rebuild after a manual success.
- Phase 4 bookkeeping now also carries markdown-weekly-digest #6 and first-video-fetch-review #2, and closes only
  the S-08 half of markdown #4.
- S-06 overlap: `render.ts` (one line), `digests.ts` (`DigestEntry.summaryFailed`).

## 6. Autonomous decisions

1. **Triage in place, no AskUserQuestion** (contract rule 1): WARNINGs with an obvious fix fixed in `plan.md`,
   OBSERVATIONs recorded. Would change: a maintainer present.
2. **429-as-exception kept as a risk, not fixed** (step prompt asked). Rejected: a regex classifier in `agent.ts`'s
   `catch` (guesses an unobserved message shape, edits a file the plan excludes). Would change: a logged
   `query failed:` line showing a 429/rate-limit text.
3. **Product decisions upheld** (limit 3; 429 stop never counted; suffix under „Bez transkryptu”): none clearly
   wrong against PRD FR-013 / guardrail (`build-digest` is separate, so the digest still goes out). Would change:
   the maintainer's `[human]` answers.
4. **Deep mode without a subagent**: the risky claims sit in ~10 small files, read directly. Would change: a plan
   touching many modules.
5. **F2 fix = flag in the catch** rather than moving `store.get` out of `attempt`. Would change: the implementer
   finding a simpler shape that keeps the "+1 only" test green.
6. **Drivers all `tdd`, unchanged**: nothing of S-08 exists and each phase has store/runner tests that can fail
   first. Would change: code found already present (then `tdd → impl`).
