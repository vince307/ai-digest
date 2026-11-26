# Handoff — `summarise-failure-visibility` (slice fix:summarise-failure-visibility)

Written by the `/10x-plan-review` step: verdict PROCEED, 0 critical, 2 warnings fixed in `plan.md`, 2 risks recorded
under `## Known risks`; no code changed. The next agent must follow the new Phase 1 **precedence** (API key → auth
word/401/403 → limit → positive item evidence → everything else environment, unknown subtype included), and must keep
`verdict-skew` on the 168 h stored-video window and `summarise-exhausted` on the *summary* line, never the header.

## 1. State

| | |
|---|---|
| Branch | `feat/summarise-failure-visibility`, cut from `main` at `b2d50f7` |
| Commits | 4 (`94a451d` identity, `fffa73a` research, `e0b2077` plan, this step's `docs(summarise-failure-visibility): plan review`) |
| Pushed / PR / merged | no / no / no (this run stops at an open PR; ship step only) |
| `change.md` status | `plan_reviewed` |
| Progress rows remaining | 35 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/summarise-failure-visibility/reviews/plan-review.md` | the review report (findings F1–F6, the five specific checks, `VERDICT: PROCEED`) |
| `context/changes/summarise-failure-visibility/plan.md` | edited: Phase 1 precedence + 3 precedence rows (Progress 1.1); Phase 3 portal row for an exhausted invalid post (3.4); Phase 5 engine-side ERE seam rows (5.2); new `## Known risks` (F3, F4) |
| `context/changes/summarise-failure-visibility/change.md` | `status: planned → plan_reviewed` |
| `context/changes/summarise-failure-visibility/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/summarise-failure-visibility` |
| `sdk.d.ts` `SDKAssistantMessageError` (package 0.3.322) | 13 words, identical to the plan's map |
| `agent.ts` `attempt` read | `AUTH_ERRORS` 4 words; environment = subtype set or `status == null \|\| status >= 500`; word/subtype precedence absent in plan → F1 fixed |
| `run-summarise.ts` read | `recordFailure` inside `summariseOne` before the streak (OB-325 confirmed); `aged` environment-only; `databaseFailure` adds to `pending` |
| `summarySchema` vs `validateSummary` | same schema (`summarise/schema.ts`), so a reclaim success is always valid: no loop |
| `summaries.created_at` | always `toISOString()` (migration 0003 + `save`): string window comparison sound |
| Wrapper `daily_alerts`/`friday_alerts`/`only_advisory_reasons`, `run-notify-failure.ts` daily/Friday branches, record-run `TOKEN` | plan's placement and tokens fit; engine↔ERE seam row missing → F2 fixed |
| `status/verdict.ts` `readyEntryVerdict`, `status/items.ts` `classify` | code-side classification; exhausted invalid post needs validated `get` → row added (F5) |
| `grep tests/e2e` for invalid summaries | none (only `.invalid` addresses and a fake manual log) |
| Progress↔Phase | 5/5 phases, rows 1:1 with criteria, `Driver:` and `Full e2e in phase gate:` present and right |
| Gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step (baseline in the contract: unit 206 files / 3877 tests, e2e 113) |

## 4. Next command

`/10x-tdd summarise-failure-visibility phase 1`

## 5. Open

- Human checklist (Progress `[human]` rows, owner via Step 6): 2.6 item-hold rule; 5.9 `verdict-skew` (168 h, threshold 8, 100 % one verdict, advisory; see Known risks F3 on repeat mails); 5.10 `summarise-exhausted` advisory; 5.11 `digest-skipped` Friday reason; 5.12 the three Polish sentences (DESIGN-GAP proposals in `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE`/`FRIDAY_SENTENCE`); 5.13 post-deploy nightly run; 5.14 first Friday after the deploy. None blocks a later slice.
- Known risks (plan `## Known risks`): F3 `verdict-skew` base rate ≈ 4–9 % a week with nightly repeats — `deploy/systemd/ai-digest-run.sh` `daily_alerts`; F4 reclaimed invalid rows count environment failures at once (`counted=age`) — `src/core/db/summaries.ts` `waiting`.
- Follow-ups to file in Phase 5 (`follow-ups/review-fixes.md`): chat/preview `AUTH_ERRORS` gap — `src/core/chat/agent.ts` `AUTH_ERRORS`; by-id `weekEntries` suffix carried — `src/core/db/digests.ts` `weekEntries`.
- Ship: `deploy/` changes in Phase 5, so the reinstall runs inside `DEPLOY_CMD`; this run stops at an open PR (no merge or deploy before the Friday 2026-11-27 send).
- Carried (not this change): OB-326/EF-4, OB-330, OB-318, digest language, draft-7 `cliJsonSchema`, minimal SDK `env`, OB-9.

## 6. Autonomous decisions

1. **F1: precedence written into Phase 1, unknown subtype → environment.** Chosen: first match API key → auth word or 401/403 → limit → positive item evidence (`max_output_tokens`, item terminal, item subtype, invalid output) → environment. Rejected: environment word beats item subtype (would hold a genuinely bad item whenever a transient word appeared earlier in the attempt, since `assistantError` is never cleared); keeping „unknown subtype = item” (contradicts the plan's „item only on positive evidence”). Would change: SDK evidence that a terminal item subtype follows a systemic word for every item (then environment words win).
2. **F2: engine-side ERE seam rows in Phase 5, not Phases 2/4.** The EREs are born in Phase 5, so the rows live there, following the `SUMMARISE_SETTINGS_WORD_ERE` pattern. Would change: a phase reorder that defines the fixtures earlier.
3. **F3/F4 recorded as Known risks, not fixed.** Both are advisory or rare, and F3's reversal belongs to the owner's row 5.9. Would change: the owner asking for an edge-triggered skew alarm.
4. **Phase 3 `Full e2e in phase gate: no` kept** (the prompt asked for a judgement): data-only `ItemClass` change for a state no E2E seed holds, no component/route/copy; status unit rows cover it, impl-review and CI run the full suite. Would change: a new portal string or a seed with an invalid summary.
5. **All five drivers `tdd` kept; Phase 5 not split.** The wrapper stub harness and seam tests lead Phase 5; docs/follow-ups/sweep ride along. Would change: the Phase 5 agent running out of context (then split docs/sweep into a sixth `impl` phase).
6. **Verdict SOUND → `VERDICT: PROCEED`**, `change.md` → `plan_reviewed`. Would change: a structural mismatch found during Phase 1 (then RETHINK via the orchestrator).
