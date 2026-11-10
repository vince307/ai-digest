# Handoff — `video-verdict-summary` (slice S-04)

Written by the Phase 2 step (`/10x-tdd video-verdict-summary phase 2`, run `2026-11-10-s03-s04`). Phase 2 is committed (`7dc4300`); the slice is mid-implementation. The next agent must not get this wrong: `buildUserMessage` neutralises fence tags BEFORE trimming and reports `inputChars` = length of the text inside the fence (after trim, marker included); `PROMPT_PATH` is a filesystem path (not a URL) and the image (Phase 4) must ship `src/core/prompts/summarise.md`.

## 1. State

| | |
|---|---|
| Branch | `feat/video-verdict-summary`, cut from `main` at `d7feb423fef743a22620754bf9dcdf756c1af5cd` |
| Commits | `eed9e72` … `a6af5a8` (P1), `47bb1ee` handoff p1, `7dc4300` Phase 2, then `docs(video-verdict-summary): handoff po p2` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 26 (`grep -c '^- \[ \]' plan.md`); 2.1–2.4 ticked, 2.5 is `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/summarise/input.ts` | `PROMPT_PATH`, `loadPrompt`, `channelLabels`, `labelFor`, `trimTranscript`, `buildUserMessage` |
| `src/core/summarise/input.test.ts` | 8 cases (prompt hash and shipped prompt, labels, trim x3, message x2) |
| `src/core/prompts/summarise.md` | Polish system prompt (plan § 4 rules, data-only `<transcript>` fence) |
| `src/core/youtube/channel-cache.ts` | `fileSchema` now exported as `channelCacheFileSchema` (one source of truth); behaviour unchanged |
| `context/changes/video-verdict-summary/plan.md` | Progress 2.1–2.4 ticked with `7dc4300` |
| `context/changes/video-verdict-summary/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/video-verdict-summary` |
| RED (stub `input.ts` with wrong values, no prompt file) | `vitest run src/core/summarise/input.test.ts`: 8 failed. First: `AssertionError: expected '' to be 'Hello\n'` (loadPrompt); also `expected 'UC1?' to be '@foo'`, `expected '' to contain 'Tytuł filmu'`. Other files untouched |
| GREEN | same command: 8 passed (plus youtube suites 49 passed) |
| Break (a) head cut at exactly 45,000 instead of last `\n` | only "cuts head and tail on line boundaries" red; hard-cut case stayed green (meta-check: the boundary rule is what is tested); restored |
| Break (b) skip fence neutralisation | only "neutralises fence tags" red; restored |
| Break (c) hash `text.trim()` instead of bytes | only the one-byte (trailing newline) loadPrompt case red; restored |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 31 files / 555 tests passed (baseline 28 / 527; Phase 1 delta +2 / +20; Phase 2 +1 file, +8 tests) |
| `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no`, E2E off |
| Hooks | no output to fix |

## 4. Next command

`/10x-tdd video-verdict-summary phase 3`

## 5. Open

- `[reviewer]` Progress 1.5 (0003 migration) and 2.5 (`summarise.md`: plan § 4 verdict rules, Polish/English rule, data-only fence, no secret/path/account).
- Carried (plan "Known risks"): pnpm release-age on a same-day SDK; linux-x64 platform package; structured-output schema keywords; `apiKeySource` live unobserved; SDK runtime binary proven by S-07's first call; verdict quality is a human judgement (live tuning, Phase 5).
- Phase 4 image must copy `src/core/prompts/summarise.md`; Phase 5 follow-ups (`follow-ups/review-fixes.md`, 6 `Trigger:` lines) unchanged; `[human]` rows 5.8–5.11 remain.
- Phase 3 consumes `loadPrompt(PROMPT_PATH)` (`systemPrompt`, `promptSha256`), `channelLabels`/`labelFor`, `buildUserMessage` (`inputChars`, `trimmed`) in `src/core/summarise/input.ts`.

## 6. Autonomous decisions

- **Driver stays `tdd`, no redirect**: nothing of the phase existed. Stub `input.ts` (wrong values) was added so RED is an assertion failure, then replaced.
- **Exported `channelCacheFileSchema`** from `channel-cache.ts` (plan allowed "only if exported for reuse"); rejected: duplicating the schema. Would change: n/a.
- **Neutralisation form**: `<transcript>` / `</transcript>` (case-insensitive) become `[transcript]` / `[/transcript]`; runs before trimming so the marker is never altered. Would change: a live tuning finding that the model misreads the brackets.
- **Trim details**: head cut at the last `\n` at or before 45,000 (hard cut when none); tail starts after the first `\n` in the last 15,000 (hard cut when none); N = chars actually dropped including the cut newlines. `inputChars` counts the text inside the fence after trim.
- **Unknown duration** renders as `nieznany`; duration as `m:ss` (no hours split). Would change: a prompt-quality finding.
- **Commit message** `feat(...)`; no unrelated dirty paths; mixed-phase question not triggered (no scaffolding inline beyond the prompt file and the schema export); stopped after Phase 2.
