# Handoff — `env-failures-and-unsent-week` (slice fix:env-failures-and-unsent-week)

Written by the `/10x-research` step of run 2026-11-11-fix-env-unsent. `research.md` answers the open unknowns with
source anchors and proposes rule R (an environment-class failure is counted only once another video in the same
batch passes; dropped when the batch ends in `stopped:`) plus the SE-1 send sequence. The next agent must not parse
transcripts `detail` strings to classify `error` (research §2: unreliable) and must not widen RT-1 to "never count".

## 1. State

| | |
|---|---|
| Branch | `feat/env-failures-and-unsent-week`, cut from `main` at `7acf013` |
| Commits | 2 on the branch: change identity, then `docs(env-failures-and-unsent-week): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/env-failures-and-unsent-week/research.md` | Research: failure-string map (transcripts, summarise), rule R, SE-1 sequence, migration verdict, 4 proposed phases |
| `context/changes/env-failures-and-unsent-week/change.md` | Frontmatter only: `status: preparing`, `updated: 2026-11-11` |
| `context/changes/env-failures-and-unsent-week/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/env-failures-and-unsent-week` |
| Source read in full: `run-transcripts.ts`, `db/transcripts.ts`, `transcripts/chain.ts`, `run-summarise.ts`, `summarise/agent.ts`, `run-send.ts`, `db/digests.ts` (store part), migrations 0002/0005/0006; classifiers `primary.ts` `classify`, `fallback.ts` `classifyFailure` | claims of change.md re-confirmed; claim 12 (`unsentOlder` ignores `send_started_at`) confirmed |
| SDK types `sdk.d.ts` `SDKResultError.subtype`, `TerminalReason` | four error subtypes listed; used for the summarise class table |
| `node .claude/skills/10x-research/scripts/metadata-guard.mjs mark-researched …` | `changed: true` |
| lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline on main at 7acf013 inherited, unverified here) |
| Live experiment | none needed; `data/` not read or written |

## 4. Next command

`/10x-plan env-failures-and-unsent-week`

## 5. Open

- Plan choices with recommendations in `research.md` § Open Questions: output wording for uncounted failures; older-week compose failure (skip, exit 2 recommended); single-id mode keeps counting (recommended).
- Residual risk: a queue of only stuck videos is retried daily without bound under rule R (`runTranscripts`, `runSummarise`) — candidate follow-up `Trigger: S-07`.
- D4 risk for S-07: markerless weeks (pre-0006) are certain-unsent and will be auto-sent (`createDigestStore` `unsentOlder`); count on the server unobserved.
- Follow-ups to record in this change's `follow-ups/review-fixes.md` when `agent.ts` is edited: observability-fixes #24, markdown-weekly-digest #6 (out of scope). Closed by this change: failed-item-retries #1, #6, #9; digest-email-delivery #5.
- `AGENTS.md` `send` entry ("never sent automatically") must change with SE-1.
- No lessons file in the foundation folder (none applied).

## 6. Autonomous decisions

- Research done locally, no sub-agent fan-out (skill default is 2–4 workers): ~1 700 lines in 11 files, all read in full in one context; workers would re-read the same files. Would change: a scope beyond `src/core` run/store/agent files.
- Transcripts class: no detail-string classifier; rule R decides from the batch (chosen) vs a regex split of `error` details (rejected: free text merged from two mechanisms, ambiguous rows are the ones that matter). Would change: the owner requiring a network-`error` never to count even when the video fails alone.
- Summarise class: split `kind: "retry"` into environment (5xx/529, no status, `error_during_execution`, `error_max_budget_usd`, no result, thrown) vs item (`invalid structured output`, `error_max_turns`, `error_max_structured_output_retries`), environment under rule R. Rejected: 529 as `limit` (immediate batch stop) — one 529 on one video would end the batch. Would change: runtime evidence that 529 arrives in bursts that the streak limit handles badly.
- SE-1: stop the run on the first older-week send failure (keeps oldest-first, avoids hammering an SMTP outage); an uncertain older week alarms (the existing `refuse` line), exit 1, and does not block the others; catch-up runs also when the current week is not built. Would change: the owner preferring the current week to go out even when an older one fails.
- No migration (D6 confirmed): defer `recordFailure` rather than store a 0-attempt row (0005 CHECK). Would change: the plan choosing to persist `env|item`.
- 4 phases proposed (3 `tdd`, 1 `impl`), under the 5–6 cap.
