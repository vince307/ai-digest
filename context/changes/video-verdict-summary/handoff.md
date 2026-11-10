# Handoff — `video-verdict-summary` (slice S-04)

Written by the Phase 5 step (`/10x-implement video-verdict-summary phase 5`, run `2026-11-10-s03-s04`). All five phases are committed (Phase 5 in `8871e48`); `change.md` is `implemented`. The next agent must know that Phase 5 live tuning accidentally wrote to `data/ai-digest.db` (see §5) and that the live call revealed a real bug fixed in this phase.

## 1. State

| | |
|---|---|
| Branch | `feat/video-verdict-summary`, cut from `main` at `d7feb423fef743a22620754bf9dcdf756c1af5cd` |
| Commits | `eed9e72` … `a6af5a8` (P1), `7dc4300` (P2), `90c51f6` (P3), `76877af` (P4), `8871e48` (P5), then handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 11 (`grep -c '^- \[ \]' plan.md`), all `[reviewer]` or `[human]` (1.5, 2.5, 3.6, 4.6, 4.7, 5.6–5.11) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `AGENTS.md` | Commands: `pnpm run summarise [<video-id>] [--force]`; Project Structure: `run-summarise.ts`, `summarise/`, `prompts/`, `summaries.ts`, image line (SDK-bundled binary) |
| `context/changes/video-verdict-summary/follow-ups/review-fixes.md` | six follow-ups with `Trigger:` lines; closes `2026-11-08-vps-agent-ops` #1; notes the `$schema` fix |
| `context/changes/video-verdict-summary/tuning.md` | live tuning results: 4 videos, verdicts, reasons (abridged), chars, trimmed, cost, prompt sha8 `e3fad1a8` |
| `src/core/summarise/agent.ts`, `agent.test.ts` | `cliJsonSchema()` drops `$schema`: the bundled CLI rejected zod's draft 2020-12 URI (`--json-schema is not a valid JSON Schema`); test asserts the keyword is absent |
| `src/core/transcripts/types.ts`, `run-summarise.ts`, `run-transcripts.ts` | one shared `VIDEO_ID` |
| `context/foundation/roadmap.md` | S-04 status `in-progress` (the entry sync had not been done) |
| `plan.md`, `change.md` | Progress 5.1–5.5 ticked with sha; status `implemented` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/video-verdict-summary` |
| Seam sweep | `rg -c "pnpm run summarise" AGENTS.md` = 1; one `VIDEO_ID =`; one each of `trimTranscript`, `channelLabels`, `loadPrompt`; no `claude-code@`/`CLAUDE_CODE_VERSION` outside `context/`; 6 `Trigger:` lines |
| `validate-rule-files.sh` | PASS (12 files, missing 0) |
| Scope `git diff main --stat` | only planned paths (plus `pnpm-workspace.yaml`, `run-fetch.test.ts`, `channel-cache.ts`, `cli.ts` from earlier phases) |
| Break 1: `pnpm run summarize` in AGENTS.md | `rg -c` printed 0; restored (meta-check: the check reads the command text) |
| Break 2: keep `$schema` in `cliJsonSchema` | `agent.test.ts` 1 failed; restored (meta-check: guards the key, not the CLI's validator; only a live call proves the latter, which passed) |
| `pnpm lint` / typegen + `tsc --noEmit` | OK / OK (one unused-variable warning fixed before commit) |
| `vitest run --passWithNoTests` | 33 files / 574 tests passed (baseline 28 / 527; delta +5 / +47; P5 +0 files, +0 tests: one assertion added) |
| `pnpm build` | OK |
| Live tuning | 4 successful model calls (cap 10) after 8 pre-model failures from the `$schema` bug; verdicts watch/skip/skim/skip; cost 0.3265 USD; one input trimmed (229530 to 60016 chars); no prompt edit |
| E2E | skipped: `Full e2e in phase gate: no`, E2E off |

## 4. Next command

`/10x-impl-review video-verdict-summary`

## 5. Open

- **Incident, `data/` touched:** a `pnpm run transcripts` loop ran with `AI_DIGEST_ROOT` empty (the unsandboxed `$TMPDIR` differs from the sandbox one, so `$(cat $TMPDIR/tuneroot)` was empty) and therefore wrote to `data/ai-digest.db`: migration 0002 applied and 4 `transcripts` rows (ANeMTAvDlxs, XzjSx7u9mGw, RYIV5E2Xq60, 1v7ldJiyH-Y) added; `items` untouched (350). Restoring the pre-run copy was denied by the permission gate, so it is NOT restored. Harmless for tests (they use temp files); to undo: `rm data/ai-digest.db*` and re-run `pnpm run fetch`, or copy back a backup. `data/` is gitignored. Everything after used the explicit temporary root.
- Temporary root not removed (`rm` denied): `/tmp/claude-501/tune.Yxws` (copy of the db with transcripts and summaries, `channels.json`, `out-*.json`, `err-*.txt`); delete it by hand.
- `[reviewer]` 1.5, 2.5, 3.6, 4.6, 4.7, 5.6 (data/ untouched criterion is NOT met, see first bullet), 5.7 (CI at ship).
- `[human]` 5.8 verdict quality (`tuning.md`), 5.9 `CLAUDE_CODE_OAUTH_TOKEN` path (carried to S-07, follow-up 2), 5.10 retention, 5.11 plan deviations.
- Carried risks: `apiKeySource` live unobserved; `maxItems`/`pattern` keywords worked live (4 of 4 schema-valid).
- Follow-ups: `follow-ups/review-fixes.md`.

## 6. Autonomous decisions

- **Driver `impl`**, executed in this context (no subagent), per the contract.
- **Prompt left unchanged**: all four verdicts and reasons were concrete and Polish; no iteration used. Would change: the human review (5.8) judging a verdict wrong.
- **`$schema` fix in the adapter** (not a CLI flag or the schema module): zod's output stays valid for tests; only the CLI call site strips it. Would change: the SDK/CLI accepting draft 2020-12.
- **Shared `VIDEO_ID` lives in `transcripts/types.ts`** (already imported by both commands). Would change: a neutral shared module appearing.
- **Roadmap S-04 flipped to `in-progress`** at this step because the entry sync was missing; the ship step or archive moves it on.
- **Did not retry the denied restore or the `rm`** (permission gate); recorded here instead.
- **Commit messages** proposed ones taken; handoff in a separate `docs(video-verdict-summary): handoff po p5` commit; stopped after Phase 5.
