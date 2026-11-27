# Handoff — `summarise-failure-visibility` (slice fix:summarise-failure-visibility)

Written by the `/10x-impl-review` step over all five phases: verdict APPROVED, two warnings found and fixed (`94de9ea`, `472e50a`), full gate incl. E2E and the image smoke green on the final tree. Next is archive, then ship — and ship stops at an OPEN PR (owner: no merge, no deploy before the Friday 2026-11-27 send); `deploy/` changed, so `DEPLOY_CMD` (with the reinstall) runs only on the owner's word.

## 1. State

| | |
|---|---|
| Branch | `feat/summarise-failure-visibility`, cut from `main` at `b2d50f7` |
| Commits | docs steps, `f356dd5` P1, `6148e58` P2, `7bac271` P3, `16d2a5b` P4, `a1a24f3` P5, review fixes `94de9ea`, `472e50a`, + this docs commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `impl_reviewed` |
| Progress rows remaining | 8: 5.8 `[reviewer] (CI at ship)`, and `[human]` 2.6, 5.9–5.14 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/summarise-failure-visibility/reviews/impl-review.md` | the review report (`Reviewed phases: 1, 2, 3, 4, 5`, APPROVED, F1–F5 with decisions, risks a–f judged) |
| `src/core/summarise/agent.ts` (+ `agent.test.ts`) | F1: invalid-output path and message through `oneLine` (zod quotes enum options) |
| `src/core/run-summarise.ts` (+ `run-summarise.test.ts`) | F2: single-id `commit` guarded: `record=failed | <cause>` on stderr, exit 1 |
| `AGENTS.md` | summarise `<id>` text: re-summarises an unreadable stored row; save failure words |
| `context/changes/summarise-failure-visibility/follow-ups/review-fixes.md` | old item 3 (single-id save) closed with evidence, zod-quote fix noted; 3 open |
| `context/changes/summarise-failure-visibility/plan.md` | Progress 1.5, 3.6, 4.4, 5.6, 5.7 ticked with evidence |
| `context/changes/summarise-failure-visibility/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| F1 red first | `expected 'invalid structured output at verdict: Invalid option: expected one of "watch"|"skim"|"skip" issues=1' not to contain '"'`; green after the fix |
| F2 red first | single-id row threw `Error: disk I/O error` out of `runSummarise`; green after the fix (meta: the row uses the same `faultyDb` save fault as the batch OB-327 row, so it proves the guard, not a fixture) |
| lint + format:check, typegen + tsc | OK |
| Vitest (sandbox disabled) | 206 files / 3938 tests (baseline 3877, +61; +2 this step) |
| `pnpm build` / `smoke 3100` | OK / `portal-local: ok` |
| `pnpm exec playwright test` | 113 passed (baseline 113); 3100/3102/3103 free before and after |
| shellcheck v0.11.0 (AGENTS.md command) | exit 0 |
| `docker build … ai-digest:local` + `scripts/image-smoke.sh` | 49 PASS lines, `ALL PASSED`; `Dockerfile`/`.dockerignore` unchanged |
| old installed wrapper vs new lines | `git show main:deploy/systemd/ai-digest-run.sh`: greps `^summarise: .* settings=` (header only), `^stopped: `, `(record|count)=failed` all still match the same lines; no grep on `build-digest:`/`item=` |

`install-ops.test.sh` not re-run here (no `deploy/` change since `a1a24f3`, where it ended `ALL PASSED`; inherited) — CI `ops-check` at ship covers it (row 5.8).

## 4. Next command

`/10x-archive summarise-failure-visibility` then ship (stop at an open PR)

## 5. Open

- Reviewer row 5.8 (CI at ship): `scripts/ci-local.sh --log <40-hex sha> ops-check` shows `PASS: systemd units installed and verified` and `ALL PASSED`.
- Human checklist: 2.6 item-hold rule; 5.9 `verdict-skew` (do not tick; owner's `digest-always-one-pick` pending); 5.10 `summarise-exhausted` advisory; 5.11 `digest-skipped`; 5.12 three Polish sentences (DESIGN-GAP in `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE`/`FRIDAY_SENTENCE`); 5.13 first nightly run after deploy + reinstall; 5.14 first Friday after the deploy.
- `deploy/` changed: the reinstall (`scripts/prod-reinstall-local.sh` inside `DEPLOY_CMD`) is needed at the owner-approved deploy; the old wrapper is safe with the new image meanwhile (§ 3).
- Carried risks: `verdict-skew` repeats nightly while skewed (`deploy/systemd/ai-digest-run.sh` `summarise_alerts`, plan Known risks F3); a reclaimed invalid row is aged at once (`src/core/db/summaries.ts` `waiting`, F4); the digest summary line's „nowych” excludes unreadable entries (`src/core/digest/render.ts` `renderDigest`, review F4).
- Follow-ups open in `follow-ups/review-fixes.md`: chat/preview `AUTH_ERRORS` words, by-id `weekEntries` suffix, `digest-always-one-pick`.

## 6. Autonomous decisions

1. **Triage without questions**: F1 and F2 fixed in this change (small, test-first, one commit `94de9ea`); F3–F5 accepted as observations (plan Known risks / intended behaviour). Would change: the owner wanting the skew alarm edge-triggered now.
2. **AGENTS.md wording fix as its own `fix(…)` commit `472e50a`** rather than inside the docs commit, so code-facing doc changes stay out of the review-artifact commit. Would change: nothing material.
3. **Merge verdict CLEAR**: no open warning, full gate + E2E + image smoke observed green; the remaining rows are CI-at-ship and owner rows that do not block the PR (ship stops at an open PR anyway). Would change: a red `ci-local` on the PR head.
