# Handoff — `video-verdict-summary` (slice S-04)

Written by the Phase 3 step (`/10x-tdd video-verdict-summary phase 3`, run `2026-11-10-s03-s04`). Phase 3 is committed (`feat(video-verdict-summary): … (p3)`); the slice is mid-implementation. The next agent must not get this wrong: `@anthropic-ai/claude-agent-sdk` is pinned `0.3.322` and the Dockerfile/smoke must use the SDK's bundled binary (Claude Code `2.1.322`, not a global install), and the image must ship `src/core/prompts/summarise.md`.

## 1. State

| | |
|---|---|
| Branch | `feat/video-verdict-summary`, cut from `main` at `d7feb423fef743a22620754bf9dcdf756c1af5cd` |
| Commits | `eed9e72` … `a6af5a8` (P1), `7dc4300` (P2), the Phase 3 commit (`git log --oneline -3`), then `docs(video-verdict-summary): handoff po p3` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 21 (`grep -c '^- \[ \]' plan.md`); 3.1–3.5 ticked, 3.6 is `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/summarise/agent.ts` | `SUMMARY_MODEL`, `Summariser`, `SummariseOutcome`, `createAgentSummariser` (only SDK adapter; `query` injected, `import type` only) |
| `src/core/summarise/agent.test.ts` | 5 cases: pinned options, result mapping, retry on invalid output, retry on `error_max_turns`/throw, API-key denylist vs `oauth` |
| `src/core/run-summarise.ts` | `runSummarise`, `defaultRunSummariseDeps` (real `query` import lives here), guard, single/`--force`/batch |
| `src/core/run-summarise.test.ts` | 14 cases (single id x6, batch x5, guard x1, tsx entry point x2) |
| `src/core/cli.ts` | `summarise` command, lazy `await import("./run-summarise")`, usage line |
| `package.json`, `pnpm-lock.yaml` | SDK `0.3.322` exact; script `summarise` |
| `pnpm-workspace.yaml` | pnpm itself added `minimumReleaseAgeExclude` for the SDK `0.3.322` and its 8 platform packages (see §6) |
| `context/changes/video-verdict-summary/plan.md` | Progress 3.1–3.5 ticked |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/video-verdict-summary` |
| `pnpm add @anthropic-ai/claude-agent-sdk@0.3.322 --save-exact` (sandbox off) | installed `0.3.322`; release-age policy did not refuse it (pnpm recorded excludes in `pnpm-workspace.yaml`) |
| RED (stubs returning `ok:false` / exit 0) | `vitest run src/core/summarise/agent.test.ts src/core/run-summarise.test.ts`: 19 failed. First: `AssertionError: expected [] to have a length of 1 but got +0` (summariser never called, `run-summarise.test.ts` single-id case); adapter cases failed on assertions too; other files untouched |
| GREEN | same command: 19 passed |
| Break (a) drop `settings.disableClaudeAiConnectors` | only the pinned-options case red; restored (meta-check: it is the option research saw load connector tools; `tools: []` alone would not catch it) |
| Break (b) `MAX_ATTEMPTS = 1` | both retry cases red; restored |
| Break (c) guard moved after `openDatabase` | only the guard/no-file-created case red (exit 2 still returned; the tsx exit-2 case stays green, as the plan predicted); restored |
| Break (d) single id re-summarises an existing row without `--force` | only "prints the stored JSON … without calling the summariser" red; restored |
| `rg -n "claude-agent-sdk" src` | real import only in `run-summarise.ts`; `agent.ts` and `agent.test.ts` use `import type` |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK (after casting `NodeJS.ProcessEnv` in the test) |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 33 files / 574 tests passed (baseline 28 / 527; P1 +2/+20, P2 +1/+8, P3 +2/+19) |
| `pnpm install --frozen-lockfile` (sandbox off) | passes |
| `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no`, E2E off |
| Hooks | no output left to fix |

## 4. Next command

`/10x-implement video-verdict-summary phase 4`

## 5. Open

- `[reviewer]` Progress 1.5, 2.5 and 3.6 (no test imports the real `query` or spawns Claude; `runSummarise` reads only `<root>/data/ai-digest.db`, `<root>/data/channels.json` and the prompt file; no env value printed).
- Phase 4: the image needs the platform package `…-linux-x64` (glibc) for SDK `0.3.322`; `image-smoke.sh` should check the bundled binary's `--version` (`2.1.322`). Copy `src/core/prompts/summarise.md`. Remove the global CLI.
- Carried (plan "Known risks"): `apiKeySource` live unobserved; SDK runtime binary proven by S-07's first call; JSON-schema keywords (`maxItems`, `pattern`) live; verdict quality is a human judgement (Phase 5 tuning).
- Phase 5 follow-ups (`follow-ups/review-fixes.md`, 6 `Trigger:` lines) unchanged; `[human]` rows 5.8–5.11 remain.

## 6. Autonomous decisions

- **Driver stays `tdd`, no redirect**: nothing of the phase existed. Inline scaffolding (not test-led): the pinned SDK dependency, the `summarise` script and the `cli.ts` dispatch.
- **pnpm release-age**: not refused, no fallback to an older version. pnpm wrote `minimumReleaseAgeExclude` entries into `pnpm-workspace.yaml` automatically; kept and committed (needed for reproducible installs of the same-day release). Would change: the maintainer wanting the policy untouched, then pin an older SDK or drop the entries after 2026-11-17.
- **Auth failure of a single id** exits 2 (plan: "auth failure" is an exit-2 case); in a batch, 2 when nothing was saved this run else 1.
- **Stop-after-3** counts consecutive failed items including auth-free failures only; an ineligible item in batch (cannot happen via `waitingForSummary`) is counted as failed without feeding the streak.
- **Batch prints a per-video status line on `out`** (the same text as the single-id `err` line) and failure lines `video=<id> failed attempts=<n> reason="…"`; plan only fixed the header, stop line and summary line. Would change: S-07 wanting machine output.
- **Single-id missing `ok` transcript** message: `<id>: no usable transcript (status <s>)`.
- **`--force` without an id** is a usage error (exit 2).
- **Guard** triggers on `env.ANTHROPIC_API_KEY !== undefined` (empty counts), before usage parsing and before opening the database; message never contains the value.
- **Commit message** `feat(video-verdict-summary): …`; no unrelated dirty paths; stopped after Phase 3.
