# Handoff — `video-verdict-summary` (slice S-04)

Written by the research step (`/10x-research video-verdict-summary`, run `2026-11-10-s03-s04`). `research.md` answers every unknown from `change.md` with source and live evidence; `change.md` is `preparing`. The next agent must not get this wrong: a minimal SDK call needs `settings: { disableClaudeAiConnectors: true }` and `title` besides `systemPrompt`/`tools: []`/`settingSources: []` (otherwise claude.ai MCP connectors load and an extra Haiku call re-reads the whole transcript), and `maxTurns` must be ≥ 3 with structured output.

## 1. State

| | |
|---|---|
| Branch | `feat/video-verdict-summary`, cut from `main` at `d7feb423fef743a22620754bf9dcdf756c1af5cd` |
| Commits | 2 after this step: `eed9e72` identity, then `docs(video-verdict-summary): research` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/video-verdict-summary/research.md` | research: SDK facts pinned (0.3.322 / CLI 2.1.322), 6 live calls, `0003_summaries` shape, channel label, trim rule, re-summarise/batch semantics, auth guard, image CLI decision, prompt location, model pin, retention, 5-phase grouping |
| `context/changes/video-verdict-summary/change.md` | frontmatter only: `status: new` → `preparing`, `updated` |
| `context/changes/video-verdict-summary/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/video-verdict-summary` |
| `npm view @anthropic-ai/claude-agent-sdk` (temp cache) | `0.3.322` latest; `claudeCodeVersion 2.1.322`; platform optional deps; peers `zod ^4`, `@anthropic-ai/sdk`, `@modelcontextprotocol/sdk` |
| SDK installed in a temp dir (outside repo), 5 live calls on a synthetic transcript | all `success`, `apiKeySource none`, nested under `CLAUDECODE` OK; connectors loaded until `disableClaudeAiConnectors`; Haiku title call gone with `title` |
| `AI_DIGEST_ROOT=<scratchpad copy> pnpm run transcripts TFCDWrEBaFM` | exit 0, `status=ok mechanism=primary chars=60191`; `data/` not written (copy via `sqlite3 .backup`) |
| Live summary of that transcript (structured output, plan § 4 prompt) | `success`, `num_turns` 3, verdict `skim`, Sonnet ~24k input tokens, `total_cost_usd` 0.146 (estimate, incl. Haiku title call) |
| `ANTHROPIC_API_KEY` presence | unset (count 0); no secret printed |
| Gate (lint/typecheck/vitest/build) | not run: docs-only step, no code changed. Baseline inherited, unverified: `d7feb42` lint OK; typecheck OK; unit 28 files / 527 tests; build OK |
| E2E | off (contract) |

## 4. Next command

`/10x-plan video-verdict-summary`

## 5. Open

- Plan inputs: `research.md` "Proposed phase grouping" (5 phases: 1 migration+store+schema tdd; 2 prompt+input builder tdd; 3 SDK adapter+`summarise` command tdd; 4 image CLI impl; 5 docs/follow-ups/live tuning impl). None touch UI or routes.
- Expected `[human]` rows: verdict quality on 3–4 videos (FR-007); `CLAUDE_CODE_OAUTH_TOKEN` path with the bundled binary (`claude setup-token`, one call with the token in env) unless S-07 covers it; retention decision (`research.md` § 10).
- Follow-ups to write in the plan's last phase: S-07 server-run needs (network, writable `CLAUDE_CONFIG_DIR` under `--read-only`; telemetry opt-out) in `follow-ups/review-fixes.md` with `Trigger: S-07`; close `2026-11-08-vps-agent-ops` #1 when phase 4 lands.
- Correction carried: re-summarise idempotence comes from plan § 1, not test plan risk #6 (`research.md` § 5).
- Temp artefacts outside the repo (scratchpad DB copy, temp SDK install) are not referenced by anything; no DESIGN-GAP (no UI).

## 6. Autonomous decisions

- **Structured output over JSON-in-text.** Chosen: `outputFormat` json_schema + zod parse. Rejected: text JSON (1 turn, ~500 fewer cache tokens). Why: SDK enforces the schema and returns `structured_output`; plan § 2's retry-once stays for zod failures. Would change: the live tuning showing repeated `error_max_structured_output_retries` or turn costs that matter for limits.
- **Model pinned to `claude-sonnet-5-5`** (observed resolution of `sonnet`). Rejected: the alias. Why: test plan risk #5 (silent verdict shift on an SDK bump). Would change: the maintainer preferring automatic model upgrades.
- **Drop the global CLI from the image.** Rejected: `pathToClaudeCodeExecutable` → global 2.1.319. Why: version skew with the SDK's 2.1.322; two ~340 MB binaries. Would change: the bundled binary failing in the image smoke.
- **Prompt in `src/core/prompts/summarise.md`**, not root `prompts/`. Why: the image copies only `src/core`; same pattern as migrations. Would change: phase 2 prompt editor.
- **Batch form included in S-04.** Why: same code path; S-05/S-07 need it. Would change: the plan sizing it beyond phase 3.
- **Refuse `ANTHROPIC_API_KEY` (exit 2)** rather than strip it. Why: a misconfiguration must be visible. Would change: the maintainer wanting API-key auth as a configured alternative (shape-notes mentions it as a future option).
- **Live calls run in this step** (6 calls, temp dir, local subscription) — the step prompt allowed small, few experiments. Would change: n/a.
- **No subagents.** Research was done inline: the scope was one package plus a handful of repo files already named by `change.md`. Would change: a wider codebase question.
