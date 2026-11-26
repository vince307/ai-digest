# Handoff — `summarise-failure-visibility` (slice fix:summarise-failure-visibility)

Written by the `/10x-tdd` Phase 5 step: wrapper reasons, alarm mail sentences, seam rows, docs and the seam sweep, committed as `a1a24f3`. All code phases are done; `/10x-impl-review` is next.

## 1. State

| | |
|---|---|
| Branch | `feat/summarise-failure-visibility`, cut from `main` at `b2d50f7` |
| Commits | docs steps, `f356dd5` P1, `6148e58` P2, `7bac271` P3, `16d2a5b` P4, `a1a24f3` P5 (+ sha/handoff docs commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged by this step) |
| Progress rows remaining | 13 (all [reviewer]/[human]); 5.1-5.5 ticked |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `VERDICT_SKEW_MIN=8`, `summarise_alerts` (before the rc gate, beside `settings_alerts`): `verdict-skew` from the summary line's `recent_*`, `summarise-exhausted` from the summary line's `exhausted=`; `friday_alerts build-digest` → `check_fail digest-skipped`; both daily reasons added to `only_advisory_reasons` |
| `deploy/engine-line-fixtures.ts` | `SUMMARISE_VERDICT_WINDOW_ERE`, `SUMMARISE_EXHAUSTED_ERE`, `BUILD_SKIPPED_ERE`; fixture `reason` union widened |
| `src/core/run-notify-failure.ts` | `ADVISORY_REASONS` + sentences for `verdict-skew` (mentions the planned one-pick rule), `summarise-exhausted`; Friday sentence `digest-skipped` (all DESIGN-GAP-marked) |
| Tests | `deploy/systemd/ai-digest-run.test.ts` describe "summarise-failure-visibility reasons" (harness, ERE verbatim, advisory set); `run-notify-failure.test.ts` (two new `it`); `run-summarise.test.ts` and `run-build-digest.test.ts` describe "wrapper seam" (engine lines match the EREs, F2) |
| Docs | `deploy/README.md` § 7 policy paragraph and stamp list; `AGENTS.md` advisory/Friday text; `follow-ups/review-fixes.md` (new, 4 open, 4 closed with evidence) |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run) | 7 wrapper/notify rows red by assertion, e.g. `expected 'run: mode=daily alert=no' to be 'run: mode=daily alert=yes reasons=ver…'`, `expected '' to be 'digest-skipped'`, `expected [ Array(8) ] to include 'verdict-skew'`, `expected '#!/usr/bin/env bash…' to contain '^summarise: ok=[0-9]+ .* recent_watch…'` |
| GREEN | 4 files: 625 tests pass; engine seam rows green at once (the engine lines of P2/P4 already match the new EREs) |
| Break (a) skew check after the rc gate | 1 row red (exit-0 row); restored. Meta: proves bash placement, not the TS fixture |
| Break (b) exhausted ERE without `ok=… failed=` | 2 rows red (header `exhausted=40` row, verbatim row); restored. First attempt with BSD `sed -i` was a no-op and stayed green: redone with python |
| Break (c) `summarise-exhausted` out of `only_advisory_reasons` | 2 rows red (exit/stamp row, advisory-set seam); restored (`cmp` with backup) |
| Seam sweep greps | `grep -rn "status >= 500" src/core/summarise` empty; `git diff --stat main -- pending-failures.ts run-transcripts.ts Dockerfile .dockerignore` empty; no second copy of the word map; comments in `pending-failures.ts` (header is about environment failures, still true for transcripts; the second instance lives in `run-summarise.ts`), `agent.ts`, `summaries.ts`, wrapper header checked |
| `bash -n`, shellcheck (AGENTS.md command) | OK / exit 0 |
| `install-ops.test.sh` | `ALL PASSED` |
| lint + format:check, typegen + tsc | OK |
| Vitest (sandbox disabled) | 206 files / 3936 tests (baseline 3877; P4 left 3918; +18 this phase) |
| `pnpm build` / `smoke 3100` | OK / `portal-local: ok` (no server on 3100) |
| E2E | skipped (`Full e2e in phase gate: no`) |

Driver stays `tdd`: the implementation did not pre-exist, no redirect. Hooks reported nothing to fix.

## 4. Next command

`/10x-impl-review summarise-failure-visibility`

## 5. Open

- Human checklist: 2.6 item-hold rule; 5.9 `verdict-skew` (do not tick); 5.10 `summarise-exhausted`; 5.11 `digest-skipped`; 5.12 three Polish sentences; 5.13 post-deploy nightly run; 5.14 first Friday after the deploy.
- Reviewer rows: 1.5, 3.6, 4.4, 5.6 seam sweep, 5.7 image build + `scripts/image-smoke.sh` (Dockerfile unchanged), 5.8 ci-local `ops-check`.
- `deploy/` changed: the reinstall at ship (`DEPLOY_CMD`) is needed; an old wrapper ignores the new words.
- Follow-ups filed in `follow-ups/review-fixes.md`: chat `AUTH_ERRORS` gap, by-id `weekEntries` suffix, single-id save throw, and the owner's one-pick rule.
- Known risks F3 (verdict-skew repeats nightly while the window is skewed) and F4 stay as in the plan.

## 6. Autonomous decisions

1. **Mixed question / gates**: no mixed question asked; the wrapper harness, seam rows and advisory set were TDD'd, the docs, follow-ups and sweep were done inline. Driver stays `tdd`.
2. **Owner input 2026-11-26 (not implemented here)**: the owner wants a digest never to be all „Pomiń” — „z automatu jeden wybieramy, żeby zawsze był”. That is a separate next change, `digest-always-one-pick` (follow-up 4). `verdict-skew` stays an advisory in this change; its alarm sentence and the runbook say a separate one-pick rule is planned. Row 5.9 is not ticked.
3. **Friday `digest-skipped`** is checked on the `build-digest` step (any exit below 2 reaches it), and the send still runs; `friday_alerts` returns early for it, so the `send` branches are byte-identical.
4. **`digest-skipped` is not advisory-listed** (Friday reasons raise the exit by design; `ADVISORY_REASONS` stays daily-only, a test asserts it is absent).
5. **Sha in Progress** was written by a follow-up edit (the first commit holds the rows with a placeholder), committed as a docs commit.
