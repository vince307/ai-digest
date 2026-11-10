# Video verdict summary (S-04) — Plan Brief

> Full plan: `context/changes/video-verdict-summary/plan.md`
> Research: `context/changes/video-verdict-summary/research.md`

## What & Why

Roadmap S-04 (FR-005, FR-007, FR-014): summarise one collected video in Polish with a `watch | skim | skip`
verdict and its reason, keep the result, and tune the prompt on real videos. This is where the digest's value is
made; S-05 waits on it, and weak verdicts would undermine the secondary success criterion.

## Starting Point

S-03 stores full timestamped transcripts in `transcripts` and ships `pnpm run transcripts`. There is no
summariser, no Agent SDK dependency, no `summaries` table; the image carries a separate global Claude CLI 2.1.319.

## Desired End State

`pnpm run summarise <id>` summarises a video once and prints JSON; re-running prints the stored result without a
model call; `--force` re-summarises and shows `verdict old → new` with the prompt hash — the tuning loop.
`pnpm run summarise` covers every video with an `ok` transcript and no summary. Summaries live in SQLite with
model id, prompt hash, usage and cost. The image has one Claude binary (the SDK's).

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| SDK | `@anthropic-ai/claude-agent-sdk` `0.3.322` exact | Bundles CLI 2.1.322; observed working nested and on the subscription | Research |
| Call shape | custom system prompt, `tools: []`, `settingSources: []`, connectors off, `title`, `maxTurns` 5 | Without connectors-off and `title` the call loads MCP tools and an extra Haiku pass | Research |
| Output | structured output + zod + one retry | SDK enforces the schema; zod stays the gate | Research |
| Model | pinned `claude-sonnet-5-5`, stored per row | An alias could shift verdicts silently (risk #5) | Research |
| Storage | migration `0003_summaries` (new table, verdict column) | S-05 groups by verdict in SQL; no existing table altered | Research |
| Prompt | `src/core/prompts/summarise.md`, SHA-256 stored | The image copies only `src/core`; hash makes prompt changes visible | Research / Plan |
| Re-run | stored result printed; `--force` overwrites, no history | Plan § 1 idempotence + FR-007 loop with least storage | Research / Plan |
| Batch | in S-04; failures isolated; stop after 3 in a row | Same path; S-05/S-07 need it | Research / Plan |
| Auth | refuse when `ANTHROPIC_API_KEY` is present; `apiKeySource` naming an API-key source is refused (`none`, `oauth` pass) | Misconfiguration must be visible (`AGENTS.md`) | Research |
| Trim | > 60k chars: 45k head + 15k tail at line boundaries | Plan § 4 "keep beginning + end" | Research / Plan |
| Image | drop the global CLI, smoke the bundled binary and `summarise` | One CLI version (follow-up vps-agent-ops #1) | Research |
| Phases | 5 coarse: tdd ×3, impl ×2 | Each a vertical, independently green chunk | Plan |

## Scope

**In scope:** schema, migration and store; prompt file and input builder (channel label, trim, fence, hash); SDK
adapter and `summarise` command (single, `--force`, batch); image change; docs, follow-ups, live tuning on 3–4
videos (≤ 10 calls, temp copy of the db); seam sweep.

**Out of scope:** digest/e-mail (S-05/S-06); server run and container config for a real call (S-07); `--model`
flag (FR-006 parked); summary history; retry limits (S-08); blog posts (S-09); model calls in Vitest or CI.

## Architecture / Approach

`run-summarise.ts` (mirrors `run-transcripts.ts`) reads candidates from `createSummaryStore`, builds the fenced user
message (`summarise/input.ts`), calls an injected `Summariser`; the real one (`summarise/agent.ts`) is the only
module importing the SDK `query`, validates with `summarySchema`, retries once, and returns model, usage and cost;
the command saves the row. Tests inject a fake `query` and a fake summariser.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Schema, migration, store (tdd) | `summarySchema`, `0003_summaries`, store with selection | Timestamp pattern too narrow (`h:mm:ss`) |
| 2. Prompt and input (tdd) | prompt file, hash, channel label, trim, fence | Fence escape by transcript text |
| 3. SDK adapter and command (tdd) | pinned SDK, options contract, retry, guard, exit codes | pnpm release-age policy on a same-day SDK |
| 4. Image, one Claude binary (impl) | **production image change**; smoke of bundled binary and `summarise` | Platform package missing in the image |
| 5. Docs, follow-ups, live tuning, sweep (impl) | `AGENTS.md`, 6 follow-ups, `tuning.md` from real calls | Subscription limit; verdict quality |

**Prerequisites:** S-03 merged (`d7feb42`); local Claude login for the live tuning; Docker for the image smoke.
**Estimated effort:** 5 phase sessions; Phase 3 is the largest.

## Open Risks & Assumptions

- `apiKeySource` under `CLAUDE_CODE_OAUTH_TOKEN` is `none` by the CLI 2.1.322 source (live unobserved); the adapter refuses only API-key sources, so S-07 is not blocked — `[human]` row before S-07.
- Structured output may reject `maxItems`/`pattern`; then strip them from the SDK schema only.
- Verdict quality is a human judgement (`[human]` row on `tuning.md`).

## Success Criteria (Summary)

- One command summarises, stores and re-shows a video; `--force` makes prompt tuning a visible before/after.
- No model call in Vitest/CI; schema always enforced; no API key path; one Claude binary in the image.
- Four `[human]` rows: verdict quality, OAuth token path, retention, working-plan deviations.
