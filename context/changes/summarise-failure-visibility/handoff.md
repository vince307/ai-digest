# Handoff — `summarise-failure-visibility` (slice fix:summarise-failure-visibility)

Written by the `/10x-new` step: the change identity exists with every claim of OB-316, OB-324, OB-325, OB-335, OB-336
checked against the repo, the same-file findings sorted in/later/out and the fired follow-ups listed.
The next agent must not apply the report's "zero `skim`" rule to posts: the shipped post prompt v2 gives all-`skip` on
the corpus, so that rule would alarm every night (change.md, claims table and decision 3).

## 1. State

| | |
|---|---|
| Branch | `feat/summarise-failure-visibility`, cut from `main` at `b2d50f7` |
| Commits | 1 (`docs(summarise-failure-visibility): change identity (autonomous run)`) |
| Pushed / PR / merged | no / no / no (this run stops at an open PR; ship step only) |
| `change.md` status | `new` |
| Progress rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/summarise-failure-visibility/change.md` | identity: intent, source, claims table (finding claim / repo now / correction), same-report findings in/later/out, migration/deploy/UI verdict, fired follow-ups with takes, autonomous decisions |
| `context/changes/summarise-failure-visibility/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/summarise-failure-visibility` |
| Code read for the claims | `src/core/run-summarise.ts` (`summaryLine`, `summariseOne`, `databaseFailure`, `settle`), `src/core/summarise/agent.ts` (`AUTH_ERRORS`, `attempt`, retry loop), `src/core/pending-failures.ts`, `src/core/db/summaries.ts` (`waiting`, `waitingPosts` SQL), `src/core/db/digests.ts` (`validateSummary`, `classifyVideo`, `classifyPost`, `eligible`, `weekEntries`), `src/core/run-build-digest.ts`, `src/core/digest/render.ts` (`verdictOf`, `renderDigest`), `deploy/systemd/ai-digest-run.sh` (`daily_alerts`, `friday_alerts`, `mode_friday`), `deploy/engine-line-fixtures.ts`, `src/core/run-notify-failure.ts` `ADVISORY_REASONS`, `deploy/ops/ad-ops-root` `cmd_runs` filter, SDK 0.3.322 `sdk.d.ts` `SDKAssistantMessageError` |
| Portal readers of the invalid class | `src/core/status/dashboard.ts` (`counts.invalid` → `src/app/dashboard/queue-sentences.tsx`), `src/core/status/items.ts` `stateOf` → `src/app/items/[id]/item-detail.tsx` |
| Gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed (baseline in the contract: unit 206 files / 3877 tests, e2e 113) |

## 4. Next command

`/10x-research summarise-failure-visibility`

## 5. Open

- Research questions (from change.md):
  - item-failure hold rule for OB-325 — `src/core/run-summarise.ts` `summariseOne` / `createPendingFailures`: count unless the batch stopped, vs rule R's "drop at a natural end without a pass";
  - per-word mapping of `SDKAssistantMessageError` for OB-324 — `src/core/summarise/agent.ts` `attempt`: `invalid_request` and `max_output_tokens` may be item-caused;
  - verdict-skew rule and threshold for OB-316 — `deploy/systemd/ai-digest-run.sh` `daily_alerts`, grep before the rc gate; posts' expected all-`skip`;
  - OB-335 reclaim shape — `src/core/db/summaries.ts` `waitingForSummary`/`waitingPosts` with code-side `validateSummary`, and what `classifyVideo`/`classifyPost` return for invalid + exhausted (portal state card changes);
  - OB-337 partial (`digest-skipped` Friday token) — `friday_alerts`/`mode_friday`;
  - the `weekEntries` `summaryFailed` follow-up (in if one condition) — `src/core/db/digests.ts` `createDigestStore` `weekEntries`.
- Ship: `deploy/` changes, so the reinstall (`scripts/prod-reinstall-local.sh` inside `DEPLOY_CMD`) is needed; this
  run stops at an open PR, merge + deploy on the owner's word after the Friday 2026-11-27 check.
- Seam: new `summarise:`/`build-digest:` words must enter `deploy/engine-line-fixtures.ts` with old-image lines that do
  not alarm; `ADVISORY_REASONS` and the wrapper's case list must match.
- Carried follow-ups (not this change): 429 thrown / `rate_limit_event` (OB-326, EF-4), digest language, draft-7
  `cliJsonSchema`, minimal SDK `env`, empty post text (OB-9) — see change.md table.

## 6. Autonomous decisions

1. **Next step `/10x-research`** (step prompt), not `/10x-plan`/`/10x-frame`. Would change it: no open design question.
2. **Scope** = five HIGH + OB-317, OB-327, OB-328, OB-331, OB-332, OB-334, OB-339, OB-340 (build line), OB-341 and the
   fired follow-ups marked „in”; OB-337 partial at research's call. Rejected: whole report (migrations, owner copy),
   HIGH only. Would change it: research finding an „in” item not cheap.
3. **Skew alarm advisory and per kind; posts not judged by "zero skim"** `[human-review]` (threshold and rule for the
   owner). Would change it: post `skim` softened (verdict-skim follow-up 5) or the owner wanting a hard alarm.
4. **No migration; `deploy/` changes; reinstall at ship.** Would change it: a persisted hold or reclaim marker.
5. **Reclaim (re-summarise) preferred over immediate quarantine for OB-335.** Would change it: re-summarising a
   schema-invalid row proving costly or looping.
