# Handoff — `env-failures-and-unsent-week` (slice fix:env-failures-and-unsent-week)

Written by the `/10x-new` step of run 2026-11-11-fix-env-unsent. The change folder exists with `change.md`
(source, scope, 15-row claim table, triggered follow-ups, decisions); no research or plan yet. The next agent must
not widen RT-1 to "never count `blocked`/`error` at all": a video that fails alone while others pass still counts
(follow-up failed-item-retries #9, change.md D3).

## 1. State

| | |
|---|---|
| Branch | `feat/env-failures-and-unsent-week`, cut from `main` at `7acf013` |
| Commits | 1 on the branch: `docs(env-failures-and-unsent-week): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/env-failures-and-unsent-week/change.md` | Change identity: source (audit RT-1/SE-1, owner decisions PR #37, follow-ups), scope, migration expectation, claim → repo-now → correction table, triggered follow-ups, autonomous decisions D1–D6 |
| `context/changes/env-failures-and-unsent-week/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/env-failures-and-unsent-week` |
| Uniqueness: `ls context/changes/env-failures-and-unsent-week context/archive/env-failures-and-unsent-week` before creation | both absent |
| Claims read from source (symbols): `createTranscriptStore` `upsert`/`waitingVideos`, `runTranscripts` streak, `createSummariser` `attempt`, `summariseOne`, `createDigestStore` `eligible`/`beginSend`/`unsentOlder`/`restoreSendStarted`, `runSend`, `refuse`, `isCertainlyUndelivered` | 15 claims checked; 14 confirmed (3 with a narrower/broader nuance), 1 corrected (`unsentOlder` ignores `send_started_at`) |
| lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline on main at 7acf013 inherited, unverified here) |

## 4. Next command

`/10x-research env-failures-and-unsent-week`

## 5. Open

- Research must map every failure string to environment vs item: transcripts `error` details (`src/core/transcripts/primary.ts` classifier, `fallback.ts` `BLOCKED`/`RATE_LIMITED` and `error` returns, `chain.ts` `runChain` catch, `runTranscripts` batch `catch`) and summarise `retry` reasons (`src/core/summarise/agent.ts` `attempt`: `api_error_status` 5xx/529, `catch` → `query failed`, `no result message`, `invalid structured output`). change.md D2.
- The bounding rule against endless retries (change.md D3) — plan decides; must keep "a video failing alone while others pass counts".
- `src/core/db/digests.ts` `unsentOlder` cannot tell certain from uncertain older weeks (claim 12); SE-1 needs that split.
- SE-1 sequencing (change.md D5): catch-up when the current week is not built; whether a certain older-week failure stops the current send; the alarm line text for S-07.
- Risk for S-07: markerless older weeks (digest-email-delivery #4) will be auto-sent under SE-1 (change.md D4).
- Follow-ups to carry into this change's `follow-ups/review-fixes.md` once `agent.ts` is edited: observability-fixes #24, markdown-weekly-digest #6 (out of scope, triggers fire). failed-item-retries #1 closes with #9; #6 if the `runTranscripts` batch `catch` is edited.
- No lessons file exists in the foundation folder (none applied).

## 6. Autonomous decisions

- Next step `/10x-research` (step prompt) instead of the skill default `/10x-plan` or `/10x-frame`: the failure classes need a source-backed map; framing is fixed by the owner. Would change: the owner reopening the decision.
- No `AskUserQuestion`; the skill's clipboard hand-off skipped (unattended). Would change: nothing (contract rule 1).
- Content decisions D1–D6 are recorded with reversal conditions in `change.md` § Autonomous decisions (environment definition, endless-retry guard, markerless weeks auto-sent, sequencing handed to the plan, no migration).
