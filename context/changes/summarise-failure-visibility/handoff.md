# Handoff — `summarise-failure-visibility` (slice fix:summarise-failure-visibility)

Written by the `/10x-research` step: `research.md` settles questions (a)–(e) and proposes 5 coarse phases. No code was changed.
The next agent must not judge posts by any verdict-skew rule: the v2 post prompt gives all `skip` by design. The other trap is the
header's all-time ` exhausted=`: `summarise-exhausted` must grep the *summary* line `^summarise: ok=… failed=… exhausted=[1-9]`, or it alarms nightly.

## 1. State

| | |
|---|---|
| Branch | `feat/summarise-failure-visibility`, cut from `main` at `b2d50f7` |
| Commits | 2 (`94a451d` change identity; this step's `docs(summarise-failure-visibility): research`) |
| Pushed / PR / merged | no / no / no (this run stops at an open PR; ship step only) |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| Progress rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/summarise-failure-visibility/research.md` | research: SDK word → class map (a), item-hold end rule (b), reclaim without migration + reader effects (c), alarm words/thresholds (d), parser table (e), 5-phase proposal, carried scope, live-call verdict |
| `context/changes/summarise-failure-visibility/change.md` | frontmatter only: `status: new → preparing` |
| `context/changes/summarise-failure-visibility/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/summarise-failure-visibility` |
| `node_modules/@anthropic-ai/claude-agent-sdk/package.json` version; `sdk.d.ts` `SDKAssistantMessageError`, `TerminalReason`, `SDKAPIRetryMessage` | `0.3.322`; 13 error words read verbatim |
| Code read (symbols) | `summarise/agent.ts` `attempt`/`AUTH_ERRORS`; `run-summarise.ts` `summariseOne`/`databaseFailure`/`settle`/`summaryLine`; `pending-failures.ts`; `db/summaries.ts` `waiting`/`waitingPosts`/`get`/`exhausted`; `db/digests.ts` `classifyVideo`/`classifyPost`/`weekEntries`; `digest/render.ts`; `run-build-digest.ts`; `chat/agent.ts` `ASSISTANT_ERRORS`; `status/items.ts` `stateOf`; `status/dashboard.ts`; wrapper `settings_alerts`/`daily_alerts`/`friday_alerts`/`only_advisory_reasons`/`mode_friday`/`step`; `run-notify-failure.ts`; `engine-line-fixtures.ts`; `ad-ops-root` `cmd_runs` |
| Parser sweep `grep -rlE "build-digest: \|summarise: \|ADVISORY_REASONS\|skipped=" src deploy scripts tests` | readers listed in research (e); `ad-ops-root` and the portal parse no engine line |
| `sqlite3 -readonly data/ai-digest.db "select count(*) from summaries"` | `0`, so the local DB cannot size the skew threshold |
| Gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed (baseline in the contract: unit 206 files / 3877 tests, e2e 113) |

## 4. Next command

`/10x-plan summarise-failure-visibility`

## 5. Open

- QUESTION: verdict-skew rule (video-only, ≥ 5 video summaries in a night, one verdict = 100%): accept N and the rule? — `deploy/systemd/ai-digest-run.sh` `daily_alerts` — blocks: none
- QUESTION: Polish sentences for `verdict-skew`, `summarise-exhausted` (advisory) and `digest-skipped` (Friday) — `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE`/`FRIDAY_SENTENCE` — blocks: none
- Plan inputs:
  - the phase shape (5 phases, all `deploy/` in phase 5, Full e2e: no on all, no rendered UI or route touched) and the dropped/carried list are in `research.md`;
  - the reclaim must keep transcripts' rule R untouched (`pending-failures.ts` is shared with `run-transcripts.ts`): use a second pending instance for item entries.
- New follow-up for the plan to file in `follow-ups/review-fixes.md`: the chat/preview `AUTH_ERRORS` lack `verification_required`/`cloud_credential_error` — `src/core/chat/agent.ts` `AUTH_ERRORS` — Trigger: the next edit of `src/core/chat/agent.ts` error classification.
- Carried, needs a migration: the by-id `weekEntries` `summaryFailed` suffix (a stored claim cause).
- Ship: `deploy/` changes, so the reinstall is needed (inside `DEPLOY_CMD`). This run stops at an open PR.
- Carried from change.md (not this change): OB-326/EF-4, digest language, draft-7 `cliJsonSchema`, minimal SDK `env`, OB-9.

## 6. Autonomous decisions

1. **Research done locally, no sub-agents** (skill default: delegate wide scopes). Why: the scope was pinned to about 15 named files, already listed with symbols in change.md, and the main context read them whole. Would change it: an open area without known files.
2. **OB-324 map: every ambiguous word → environment, item only on positive evidence.** Rejected: "all 4xx → environment" without words; `invalid_request` → item. Why: rule R counts a held failure when a later item passes, so an item-caused 400 is still counted. Would change it: evidence that an item-specific `invalid_request` is common on nights with no pass.
3. **OB-325: item entries held in the streak, counted at the natural end even without a pass; age bound for both classes.** Rejected: full rule R for items (a lone bad item retried for 7 days); unchanged (systemic failures spend 3 per night). Would change it: the owner preferring rule R for items.
4. **OB-335: reclaim unclaimed invalid rows by re-summarising; invalid + exhausted → `summary_failed`; claimed rows not reclaimed.** Rejected: immediate quarantine (loses an item a retry fixes); reclaiming claimed rows (reaches no mail). Would change it: a reclaim that loops, which is impossible here because attempts bound it.
5. **`model_not_found` → environment (3-streak stop), not an immediate auth-like stop.** Would change it: SDK evidence that the CLI retries a 404 at length (cost).
6. **Verdict-skew video-only, N = 5, advisory** `[human-review]`. Rejected: the report's "zero skim" (alarms on small nights and on posts every night). Would change it: production volumes, or a post prompt that gives `skim` (verdict-skim follow-up 5).
7. **`summarise-exhausted` advisory, `digest-skipped` a Friday reason, OB-340 without a `run: mode=friday verdicts=` line** `[human-review]`. Would change it: the owner wanting a hard alarm or a weekly tally in `ad-ops runs`.
8. **No live Claude call.** Why: the map's outcome for a retired model is the same for every word the CLI could send. Would change it: a map where the outcome depended on the exact word.
9. **The by-id `weekEntries` suffix follow-up carried.** Why: it needs a stored claim cause (a migration), against the step's no-schema rule. Would change it: a migration already planned for `digest_items`.
