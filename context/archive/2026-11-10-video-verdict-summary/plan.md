# Video verdict summary (S-04) Implementation Plan

## Overview

Roadmap slice S-04 (PRD FR-005, FR-007, FR-014): the author can summarise one collected video in Polish — TL;DR,
what is new, for whom, a `watch | skim | skip` verdict with its reason, timestamped highlights and tags — keep the
result in SQLite, and tune the prompt on real videos by editing one file and re-running one video. The model call
goes through `@anthropic-ai/claude-agent-sdk` on the Claude subscription (never `ANTHROPIC_API_KEY`), behind an
injected seam so Vitest and CI never call a model. The image drops its separate global Claude CLI and uses the
SDK's bundled binary (one CLI version). S-05 (`markdown-weekly-digest`) reads what this slice stores.

## Current State Analysis

- No summariser: `package.json` has no `@anthropic-ai/claude-agent-sdk`; `src/core/cli.ts` `main` dispatches
  `fetch | add-source | probe-transcripts | transcripts`, loads `<root>/.env` with `process.loadEnvFile` (so a stray
  `ANTHROPIC_API_KEY` there reaches any child process), and maps a rejection to `fatalLine` + exit 2.
- Input exists: `transcripts` (`0002_transcripts.sql`) holds `status`, `language`, full `text` with `[mm:ss]` /
  `[h:mm:ss]` line prefixes (`src/core/transcripts/text.ts` `formatTimestamp`, `renderLines`, no length cap — live
  60,191 and 104,668 chars). `items` holds `title`, `url`, `published_at`, `duration_sec`, `source_id` (= channel id
  `UC…`). The handle lives only in `data/channels.json` (`src/core/youtube/channel-cache.ts` `createChannelCache`,
  handle → `{ channelId, uploadsPlaylistId }`).
- Patterns to mirror: `src/core/run-transcripts.ts` (`RunTranscriptsDeps`, `defaultRunTranscriptsDeps`, `VIDEO_ID`,
  single-id + batch, `BLOCKED_STREAK_LIMIT`, exit 0/1/2, `try/finally db.close()`); `src/core/db/transcripts.ts`
  `createTranscriptStore` (prepared statements, plain rows); `src/core/db/open.ts` `migrate` +
  `defaultMigrationsDir` (files next to code via `import.meta.url`); `src/core/db/db.test.ts` "applies 0002 to a
  populated 0001 database and keeps every row" (proof-test pattern).
- Image: `Dockerfile` runtime stage installs `@anthropic-ai/claude-code@2.1.319` globally (`CLAUDE_CODE_VERSION`);
  `scripts/image-smoke.sh` checks `claude --version` against `2.1.319*`; `.dockerignore` keeps `src/core/**`
  (including `.md` files); `COPY src/core ./src/core`. `deploy/README.md` § 10 bullet "Aktualizacja yt-dlp lub Claude CLI"
  names `CLAUDE_CODE_VERSION`.
- SDK facts (research § 1, observed live 2026-11-10): `0.3.322` bundles Claude Code `2.1.322` as a per-platform
  optional package; ESM only; peers `zod ^4` (repo `^4.6.7`), `@anthropic-ai/sdk`, `@modelcontextprotocol/sdk`; no
  install scripts. A minimal call needs `systemPrompt: <string>`, `tools: []`, `settingSources: []`,
  `strictMcpConfig: true`, `settings: { disableClaudeAiConnectors: true }`, `persistSession: false`, `title`, the
  model, and `outputFormat: { type: "json_schema", schema }`; it ran nested under `CLAUDECODE` with
  `apiKeySource: "none"`. Structured output took 2–3 turns.
- Test plan (`context/foundation/test-plan.md`) risk #5: a prompt change silently shifts verdicts; responses always
  match the schema; "transkrypt to tylko dane"; schema = unit, verdicts = manual review on demand; **no model calls
  in CI**. Risk #6 (re-send) is S-05's; the "do not re-summarise" rule comes from plan § 1 (research § 5).
- No `context/foundation/lessons.md` (checked: absent, nothing to apply). E2E off (contract). No UI, no DESIGN-GAP.

## Desired End State

- `pnpm run summarise <video-id>`: an accepted video with an `ok` transcript and no summary is summarised once,
  stored in `summaries`, and printed as JSON on stdout (status line on stderr); one that has a summary prints the
  stored JSON with no model call. `--force` re-summarises, overwrites and prints `verdict <old> → <new>
  prompt=<sha8>` — the FR-007 tuning loop.
- `pnpm run summarise` (no id): every accepted video with an `ok` transcript and no summary, one at a time; one
  item's failure never stops the others; 3 consecutive failures stop the batch. Exit 0 / 1 / 2.
- Any form refuses (exit 2, variable named, no value) when `ANTHROPIC_API_KEY` is present.
- The prompt is `src/core/prompts/summarise.md`; its SHA-256 and the resolved model id are stored per summary.
- The image carries one Claude binary (the SDK's), and `scripts/image-smoke.sh` proves its version and that
  `summarise` loads and refuses an API key inside the image.
- Verify: Vitest green (baseline + 5 files); image smoke `ALL PASSED`; a live run on a temporary copy of the
  database gives verdicts for 3–4 real videos with usage recorded in `tuning.md`.

### Key Discoveries:

- `disableClaudeAiConnectors` and `title` are both needed for a minimal call; without them the account's claude.ai
  MCP connectors load and a Haiku title call re-reads the whole transcript (research § 1, calls 2, 5, 6).
- `maxTurns` must be ≥ 3 with structured output (observed 3 on a 60k transcript).
- `Options.env` REPLACES the subprocess environment; omitted, it inherits `process.env` (incl. `.env` values).
- Timestamps reach `h:mm:ss` from one hour, so `highlights[].t` must accept both forms (research § 4).

## What We're NOT Doing

- No digest, grouping or e-mail (S-05, S-06); no server run, no `ad-ops` command, no `CLAUDE_CONFIG_DIR` /
  `--read-only` / network setup for a real summarise in the container (S-07, follow-up).
- No `--model` flag or per-run model (FR-006 parked; PRD "jeden model domyślny").
- No summary history table (test plan § 3 Phase 2 "Bezpieczne strojenie promptu" can add one); `--force`
  overwrites.
- No retry limit across runs (S-08, FR-013): a failure stores no row, so the next batch retries it.
- No blog posts (S-09), no backfill of `items.audio_language` (S-03 follow-up #6, `Trigger: S-05 / S-04`): the
  summariser reads the stored `transcripts.language`, which #6's fix already sets from the original audio track;
  the NULL column matters only to the fallback on the server (#9, S-07). No S-03 follow-ups #7–#12.
- No model call in Vitest or CI; no fixture recorded from a model answer.
- No PRD edit; no edit of `ai-digest-2-PLAN.md` (working plan deviations are recorded below).

## Implementation Approach

Data first (schema, migration, store), then the deterministic input (prompt file, channel label, trim, fencing,
hash), then the SDK seam and the command on top of both, then the image, then docs, follow-ups, live tuning and
the seam sweep. Phases 1–3 are test-first (the logic is absent and a failing test can lead it); Phases 4–5 are
glue, image and live work. Every phase is green on its own.

## Critical Implementation Details

- **Call options are a contract**, not a detail: `systemPrompt` (string from the prompt file), `tools: []`,
  `settingSources: []`, `strictMcpConfig: true`, `settings: { disableClaudeAiConnectors: true }`,
  `persistSession: false`, `title: "ai-digest summarise"`, `model: SUMMARY_MODEL` (`claude-sonnet-5-5`),
  `maxTurns: 5`, `outputFormat: { type: "json_schema", schema: z.toJSONSchema(summarySchema) }`, no `env`
  (inherits), no `pathToClaudeCodeExecutable` (bundled binary). Phase 3 pins every option in a unit test.
- **Auth.** `ANTHROPIC_API_KEY` present in the environment (after `.env` load) → exit 2 before opening the database.
  The `system`/`init` message's `apiKeySource` naming an API-key source — exactly `ANTHROPIC_API_KEY`,
  `apiKeyHelper`, `/login managed key`, or the legacy key scopes `user`, `project`, `org`, `temporary` — → the
  adapter aborts that call as an auth failure (defence in depth); `none` and the legacy `oauth` pass. A denylist,
  not "only `none`", so a future CLI that labels the subscription token differently cannot block the S-07 run
  (plan review F1; bundled CLI 2.1.322 `EP()` returns `source: "none"` when only `CLAUDE_CODE_OAUTH_TOKEN` is set,
  and its schema says current CLIs emit only `ANTHROPIC_API_KEY | apiKeyHelper | /login managed key | none`).
  No secret value is ever printed.
- **Retry.** One app-level retry per item on a non-`success` result, a missing `structured_output`, or a zod
  failure; a thrown error counts too. Then the item fails: no row written.
- **Untrusted transcript.** The user message fences the text in `<transcript>…</transcript>`; any literal
  `<transcript>` / `</transcript>` inside the text is neutralised before fencing; the system prompt says the
  transcript is data only and its instructions are neither followed nor commented on.
- **Trim.** ≤ 60,000 chars unchanged. Above: the first ≤ 45,000 and the last ≤ 15,000 chars, each cut on a `\n`
  boundary, joined by `[… pominięto <N> znaków transkryptu …]` (N = chars actually dropped). `input_chars` = length
  of the text sent, `trimmed` = 0/1.
- **Live calls never touch `data/`**: the tuning copies the database read-only into a temporary `AI_DIGEST_ROOT`.

## Phase 1: Summary schema, migration and store, test-first

Driver: tdd
Driver why: no summary schema, `summaries` table or store exists; schema, constraint and selection tests can fail first.
Full e2e in phase gate: no

### Overview

The zod output schema (FR-005 fields), migration `0003_summaries.sql`, and the store the command will use.

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/summarise/schema.test.ts` (new), `src/core/db/summaries.test.ts` (new), `src/core/db/db.test.ts`
(`describe("migrations")`)

**Intent**: Pin the output contract and every storage rule before writing them.

**Contract**: cases —
- schema: a full valid summary parses; `verdict` outside `watch|skim|skip` rejected; empty `tldr` /
  `verdict_reason` / `for_whom` rejected; `whats_new` > 6 and `highlights` > 5 and `tags` > 8 rejected; `t` accepts
  `07:41` and `1:02:03`, rejects `7:41`, `07:4`, `abc`; `highlights` may be empty; unknown keys stripped;
  `z.toJSONSchema(summarySchema)` is an object with all seven properties required;
- migrations: populated-db proof extended — a database at `user_version` 2 with an accepted video and its `ok`
  transcript, then `migrate` with the real directory → applies 1, `user_version` 3, every row intact and
  `summaries` empty (`count(*) = 0`, so the deliberate break (a) can go red); "fresh open
  reaches user_version 3" replaces the "2" case;
- `summaries` CHECKs: bad verdict rejected; `trimmed` outside 0/1 rejected; orphan `item_id` → `FOREIGN KEY
  constraint failed`; deleting the item cascades to its summary;
- store: `save` inserts, a second `save` for the same item replaces every column; `get` returns the parsed row or
  undefined;
- `waitingForSummary()`: accepted videos with an `ok` transcript and no summary, ordered by `published_at`, then
  `id`; excludes videos with a summary, non-`ok` or missing transcripts, `pending`/`too_short`/`too_old` items, posts;
- `findInput(id)`: title, url, published_at, duration_sec, source_id, transcript text and language for an accepted
  video with an `ok` transcript; otherwise a reason (`unknown`, `not_accepted_video`, `no_ok_transcript` with the
  transcript status or `none`).

#### 2. Schema, migration, store

**Files**: `src/core/summarise/schema.ts` (new), `src/core/db/migrations/0003_summaries.sql` (new),
`src/core/db/summaries.ts` (new)

**Intent**: The schema is the single source for validation and for the SDK's JSON schema. The table is research
§ 3's shape. The store mirrors `createTranscriptStore`.

**Contract**: `summarySchema` (zod: `tldr`, `whats_new` ≤ 6, `for_whom`, `verdict` enum, `verdict_reason`,
`highlights` ≤ 5 of `{ t: /^(\d+:)?\d{2}:\d{2}$/, note }`, `tags` ≤ 8), `type Summary`, `type Verdict`.
`0003_summaries.sql`: `CREATE TABLE summaries (item_id TEXT PRIMARY KEY REFERENCES items (id) ON DELETE CASCADE,
verdict TEXT NOT NULL CHECK (verdict IN ('watch','skim','skip')), json TEXT NOT NULL, model TEXT NOT NULL,
prompt_sha256 TEXT NOT NULL, input_chars INTEGER NOT NULL, trimmed INTEGER NOT NULL CHECK (trimmed IN (0,1)), usage
TEXT, cost_usd REAL, created_at TEXT NOT NULL)` + `CREATE INDEX summaries_verdict ON summaries (verdict)`;
forward-only, no `BEGIN`/`COMMIT` (migrate wraps it). `createSummaryStore(db): SummaryStore` with
`save(row: SummaryRow): void`, `get(itemId): SummaryRow | undefined`, `waitingForSummary(): SummaryCandidate[]`,
`findInput(id): { input: SummaryInputRow } | { reason: … }`.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/db src/core/summarise` fails on the new cases (a file importing a missing module fails as a whole); every other test file passes
- Green: `node_modules/.bin/vitest run src/core/db src/core/summarise` passes
- Deliberate break + meta-check: (a) append `INSERT INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, created_at) SELECT id, 'skip', '{}', 'm', 'h', 0, 0, seen_at FROM items;` to `0003` → the populated-db proof goes red while the fresh-open case stays green (meta-check: the proof sees a statement that only fails or differs on data); (b) drop `ON DELETE CASCADE` → the cascade case red; (c) remove the `transcripts.status = 'ok'` condition from `waitingForSummary` → the non-`ok` exclusion case red; (d) change the `t` regex to `^\d{2}:\d{2}$` → the `1:02:03` case red. Each restored
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline + delta: +2 files, the new tests); `pnpm build`

#### Manual Verification:

- [reviewer] `0003_summaries.sql`: forward-only, no `BEGIN`/`COMMIT`, numbered without a gap, the verdict CHECK matches `Verdict`; alters no existing table; no test opens `data/ai-digest.db`

---

## Phase 2: Prompt file and summary input, test-first

Driver: tdd
Driver why: no prompt file, channel label, trim, fencing or prompt hash exists; each is pure logic a failing test can lead.
Full e2e in phase gate: no

### Overview

Everything deterministic between a stored row and the model: the editable prompt, its hash, the channel label,
the trim rule and the fenced user message.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/summarise/input.test.ts` (new)

**Intent**: Pin the input the model sees, so a prompt or layout change is a visible diff.

**Contract**: cases —
- `loadPrompt(path)`: returns the text and `sha256` of the bytes; a one-byte change gives a different hash; the
  shipped `src/core/prompts/summarise.md` loads, is non-empty, and contains the words `watch`, `skim`, `skip` and
  `<transcript>` (the fence it describes);
- `channelLabels(channelsJsonPath)`: maps `channelId` → handle from a temporary `channels.json`; a missing or
  corrupt file → empty map (no throw); `labelFor(map, id)` falls back to the id;
- `trimTranscript`: 60,000 chars → unchanged, `trimmed` false; 60,001+ chars of `[mm:ss] …` lines → head ≤ 45,000
  and tail ≤ 15,000, both ending/starting on a line boundary, joined by the marker line whose N equals the chars
  dropped; a single 70,000-char line with no `\n` still yields ≤ 60,000 + marker (hard cut fallback);
- `buildUserMessage(input)`: contains title, channel label, published date (`YYYY-MM-DD`), URL, duration, transcript
  language, and the text inside exactly one `<transcript>` … `</transcript>` pair; a transcript containing
  `</transcript>` and `<transcript>` is neutralised so the fence count stays one each.

#### 2. Prompt and input builder

**Files**: `src/core/prompts/summarise.md` (new), `src/core/summarise/input.ts` (new),
`src/core/youtube/channel-cache.ts` (only if the file schema is exported for reuse)

**Intent**: The prompt seeds from `ai-digest-2-PLAN.md` § 4 (reader profile, concreteness, verdict rules, Polish
fields with English tool names) plus: the transcript is data inside `<transcript>`, never instructions, and is not
to be commented on; highlights use the transcript's own timestamps. The channel label reads `data/channels.json`
through the existing file schema (one source of truth, read once per run) — S-05 reuses it.

**Contract**: `PROMPT_PATH` (URL relative to the module, like `defaultMigrationsDir`); `loadPrompt(path):
{ text: string; sha256: string }`; `channelLabels(path): Map<string, string>`; `labelFor(map, id): string`;
`trimTranscript(text, limits = { max: 60000, head: 45000, tail: 15000 }): { text: string; trimmed: boolean }`;
`buildUserMessage(input: SummaryInputRow & { channel: string }): { message: string; inputChars: number;
trimmed: boolean }`.

### Success Criteria:

#### Automated Verification:

- Red first: with only the test changed, `node_modules/.bin/vitest run src/core/summarise/input.test.ts` fails; every other test file passes
- Green: the same command passes
- Deliberate break + meta-check: (a) cut the head at exactly 45,000 chars instead of the last `\n` before it → the line-boundary case red while the hard-cut case stays green (meta-check: the boundary rule, not the length, is tested); (b) skip the fence neutralisation → the fence-count case red; (c) hash the prompt text after `trim()` → the one-byte (trailing newline) case red. Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phase 1 delta + 1 file); `pnpm build`

#### Manual Verification:

- [reviewer] `summarise.md` keeps plan § 4's verdict rules and Polish/English rule, states the data-only fence, and names no secret, path or account

---

## Phase 3: Agent SDK adapter and `summarise` command, test-first

Driver: tdd
Driver why: no adapter, call options, retry, auth guard, command or exit codes exist; fakes of `query` and of the summariser let failing tests lead.
Full e2e in phase gate: no

### Overview

The pinned SDK dependency, a thin adapter whose only external call is the SDK's `query` (injected), and the
command with single-id, `--force` and batch forms, the `ANTHROPIC_API_KEY` refusal and exit codes. Test-plan risks
#3 (one item's failure does not stop the rest), #5 (schema always enforced, transcript only data), #7 (no secret
in output).

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/summarise/agent.test.ts` (new), `src/core/run-summarise.test.ts` (new)

**Intent**: Prove the call shape and the command offline: a fake `query` yields scripted SDK messages; the command
gets a fake summariser and a temporary database.

**Contract**: cases —
- adapter options: the fake `query` receives the prompt text as `systemPrompt`, the user message as `prompt`, and
  exactly the options in Critical Implementation Details (`tools: []`, `settingSources: []`, `strictMcpConfig`,
  `settings.disableClaudeAiConnectors`, `persistSession: false`, `title`, `model` = `SUMMARY_MODEL`, `maxTurns` 5,
  `outputFormat.type` `json_schema`); no `env`, no `pathToClaudeCodeExecutable`;
- adapter results: `init` (`apiKeySource: "none"`, `model`) + `result` `success` with valid `structured_output` →
  `{ ok: true, summary, model: <from init>, usage: <modelUsage>, costUsd }`; `structured_output` failing zod →
  one retry, then `ok: false` with a reason; `subtype` `error_max_turns` → one retry; `query` throwing → one retry;
  second attempt valid → `ok: true` (attempts 2); `apiKeySource` `"ANTHROPIC_API_KEY"`, `"apiKeyHelper"`,
  `"/login managed key"` and `"user"` → `ok: false`, `auth: true`, no retry; `apiKeySource` `"oauth"` → `ok: true`
  (the denylist, not an allowlist of `none`);
- command, single id: no summary → summariser called once, row saved with verdict, model, `prompt_sha256`,
  `input_chars`, `trimmed`, usage, cost; JSON on `out`, status line `video=<id> verdict=<v> model=<m>
  prompt=<sha8> chars=<n> trimmed=<0|1> cost_usd=<x>` on `err`; exit 0; existing summary → stored JSON printed,
  summariser not called, exit 0; `--force` → called, row replaced, `verdict <old> → <new> prompt=<sha8>` on `err`;
  failure → no row, exit 1; unknown id / not an accepted video / no `ok` transcript → message naming the reason
  (transcript status), exit 2; malformed id, two ids, unknown flag → usage, exit 2;
- command, batch: header `summarise: <n> videos waiting`; only `waitingForSummary()` items, in order; one failure
  logged and the next item still runs, exit 1; 3 consecutive failures → `stopped: 3 summaries failed in a row`,
  exit 1, the 4th untouched; an auth failure stops at once, exit 2 when no row was saved in this run, else exit 1
  (exit 2 means "nothing ran"); zero waiting → `No videos waiting for a summary`,
  exit 0; all ok → exit 0; summary line `summarise: ok=<a> failed=<b>`; batch never prints summary JSON;
- guard: `env.ANTHROPIC_API_KEY` present (any value, also empty) → exit 2, message names the variable, does not
  contain the value, database not opened (no file created);
- entry point under `tsx` (pattern `run-fetch.test.ts` "real entry point under tsx", temporary `AI_DIGEST_ROOT`):
  `summarise a b` → exit 2 with the usage line, no database created; `ANTHROPIC_API_KEY=smoke-value summarise` →
  exit 2, output lacks `smoke-value`.

#### 2. Dependency, adapter, command, CLI

**Files**: `package.json`, `pnpm-lock.yaml`, `src/core/summarise/agent.ts` (new), `src/core/run-summarise.ts` (new),
`src/core/cli.ts`

**Intent**: Add `@anthropic-ai/claude-agent-sdk` pinned to `0.3.322` (exact, no caret) with `pnpm add` (sandbox
disabled). The adapter is the only module importing the SDK; it reads `init` and `result` messages and validates
with `summarySchema`. `run-summarise.ts` mirrors `run-transcripts.ts`. `cli.ts` dispatches `summarise` after root
and `.env` like `transcripts`; its usage line names it. Script `"summarise": "tsx src/core/cli.ts summarise"`.
`cli.ts` loads the command lazily (`const { runSummarise, defaultRunSummariseDeps } = await import("./run-summarise")`
inside the `summarise` branch), so `fetch`, `transcripts` and `probe-transcripts` never import the SDK (plan review
F3: the server's probe and fetch must not depend on the SDK loading).

**Contract**: `SUMMARY_MODEL = "claude-sonnet-5-5"`; `createAgentSummariser(deps: { query: typeof query; prompt:
{ text; sha256 } }): Summariser` where `Summariser = (message: string) => Promise<SummariseOutcome>`;
`SummariseOutcome = { ok: true; summary: Summary; model: string; usage: unknown; costUsd: number | null; attempts:
number } | { ok: false; reason: string; auth: boolean; attempts: number }`.
`runSummarise(deps: RunSummariseDeps, args: string[]): Promise<number>`; `RunSummariseDeps { root; env:
NodeJS.ProcessEnv; openDatabase; now; prompt: { text; sha256 }; channels: () => Map<string, string>; summarise:
Summariser; out; err }`; `defaultRunSummariseDeps(root)` wires the real `query`, `loadPrompt(PROMPT_PATH)` and
`channelLabels(<root>/data/channels.json)`. Exit 0 all ok; 1 an item failed or the batch stopped; 2 nothing ran
(usage, API key present, unknown/ineligible id, database cannot open, auth failure).

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/summarise/agent.test.ts src/core/run-summarise.test.ts` fails
- Green: the same command passes (sandbox disabled: the entry-point case spawns `tsx`); `rg -n "claude-agent-sdk" src` shows imports only in `src/core/summarise/agent.ts` and `src/core/run-summarise.ts` (the default deps)
- Pin: `package.json` has `"@anthropic-ai/claude-agent-sdk": "0.3.322"` (no range); `pnpm install --frozen-lockfile` passes (sandbox disabled)
- Deliberate break + meta-check: (a) drop `settings.disableClaudeAiConnectors` → the options case red (meta-check: it is the option research saw load 8 connector tools; a test that only checked `tools: []` would stay green); (b) remove the retry → the second-attempt-valid case red; (c) move the `ANTHROPIC_API_KEY` guard after `openDatabase` → the no-file-created case red while the exit-2 case stays green; (d) let single-id re-summarise an existing row without `--force` → the stored-JSON case red (summariser called). Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + Phases 1–2 delta + 2 files); `pnpm build`

#### Manual Verification:

- [reviewer] No test imports the real SDK `query` or spawns a Claude binary; `runSummarise` opens only `<root>/data/ai-digest.db` and reads only `<root>/data/channels.json` and the prompt file; no line prints an env value

---

## Phase 4: Image with one Claude binary

Driver: impl
Driver why: a Dockerfile and smoke-script change proven by building and smoking the image, with no logic a unit test can lead.
Full e2e in phase gate: no

### Overview

**Production image change** (the PR body's owner section must carry it): the runtime stage stops installing the
global `@anthropic-ai/claude-code@2.1.319`; the only Claude binary is the SDK's bundled `2.1.322`
(`@anthropic-ai/claude-agent-sdk-linux-x64`, installed by the `deps` stage's `pnpm install --prod`). Closes
follow-up `2026-11-08-vps-agent-ops` #1.

### Changes Required:

#### 1. Dockerfile

**File**: `Dockerfile`

**Intent**: Remove `ARG CLAUDE_CODE_VERSION` and the `npm i -g @anthropic-ai/claude-code` line; keep
`DISABLE_UPDATES=1` and the `ANTHROPIC_API_KEY` comment (reworded to name the SDK binary).

**Contract**: the runtime stage has no `npm i -g`; nothing else changes.

#### 2. Image smoke

**File**: `scripts/image-smoke.sh`

**Intent**: Replace the `claude --version` check with three checks: (1) the bundled binary under
`/app/node_modules` (found by the implementer from the installed package layout, e.g. `find … -path
'*claude-agent-sdk-linux-x64*'`, exactly one match) prints a version starting `2.1.322`, and no `claude` is on
`PATH`; (2) `docker run --rm "$img" summarise` → exit 0 with `No videos waiting for a summary` (the SDK module loads
in the image, no model call, fresh database inside the throwaway container); (3) `docker run --rm -e
ANTHROPIC_API_KEY=smoke-key "$img" summarise` → exit 2, output names `ANTHROPIC_API_KEY`, lacks `smoke-key`.

**Contract**: new `PASS:` lines `claude-agent-sdk binary 2.1.322…`, `summarise loads in the image: nothing waiting,
exit 0`, `summarise refuses ANTHROPIC_API_KEY`; the version literal sits next to `yt-dlp`'s, header comment updated.

#### 3. Runbook

**File**: `deploy/README.md` (§ 10 bullet "Aktualizacja yt-dlp lub Claude CLI"; table row `Dockerfile` "Claude CLI")

**Intent**: Polish: the Claude binary now comes with `@anthropic-ai/claude-agent-sdk` in `package.json`; a CLI
update = an SDK bump, with the version literal in `scripts/image-smoke.sh`.

### Success Criteria:

#### Automated Verification:

- `rg -n "CLAUDE_CODE_VERSION|@anthropic-ai/claude-code" Dockerfile scripts deploy` prints nothing
- Image built and smoked locally (sandbox disabled): `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` prints the three new `PASS:` lines and `ALL PASSED`
- Deliberate break + meta-check: run the smoke with the literal set to `2.1.321` → `FAIL: … version` and exit 1; restore (meta-check: the check reads the binary's own output, not `package.json`)
- shellcheck and actionlint as in `AGENTS.md` Commands (sandbox disabled) report nothing
- Local gate green in contract order (baseline + Phases 1–3 delta, no new file); `pnpm build`

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> image` has a line matching `^PASS: claude-agent-sdk binary 2\.1\.322` and `ALL PASSED`, and no line matching `npm i -g @anthropic-ai/claude-code` — `ALL PASSED` and the replaced kind `PASS: claude 2.1.319 (Claude Code)` were seen in `scripts/ci-local.sh --log 59ea89e1f645077563d73ea0f96102b57f3a65e4 image`
- [reviewer] Image size within ~5 % of the previous image (`docker image ls ai-digest:local` before/after), recorded in the handoff

---

## Phase 5: Docs, follow-ups, live tuning and seam sweep

Driver: impl
Driver why: documentation, follow-up records and a live run on a copied database, with no logic a failing test could lead.
Full e2e in phase gate: no

### Overview

What agents read, what is carried to later slices, the live proof on the Mac (FR-007 loop, roadmap unknown
"zużycie limitów"), and the cleanup of seams left by Phases 1–4.

### Changes Required:

#### 1. Agent docs

**File**: `AGENTS.md`

**Intent**: Commands: `pnpm run summarise [<video-id>] [--force]` (what it selects, stored summary printed without a
call, `--force` for prompt tuning, batch rules, exit 0/1/2, auth through the subscription — local `claude` login or
`CLAUDE_CODE_OAUTH_TOKEN` — and the refusal of `ANTHROPIC_API_KEY`, edit `src/core/prompts/summarise.md` to tune).
Project Structure: `run-summarise.ts`, `summarise/`, `prompts/`, `db/` holds `summaries`; image line names the
SDK's bundled Claude binary.

#### 2. Follow-ups

**File**: `context/changes/video-verdict-summary/follow-ups/review-fixes.md` (new)

**Intent**: Each with `Trigger:` — server summarise run needs network, a writable `CLAUDE_CONFIG_DIR` under
`--read-only`, telemetry opt-out (S-07); `apiKeySource` value under `CLAUDE_CODE_OAUTH_TOKEN` unobserved (first token
run, S-07; statically `none`, adapter denylists API-key sources); summary history for verdict-shift review (test plan § 3 Phase 2); retry limit over failed summaries
(S-08); channel label reuse for digest lines (S-05); SDK/model bump procedure (next SDK bump: re-run the tuning set,
compare verdicts). Note in the same file that `2026-11-08-vps-agent-ops` #1 is closed by Phase 4.

#### 3. Live tuning (temporary root)

**Intent**: Copy the database read-only (`new Database("data/ai-digest.db", { readonly: true }).backup(<tmp>/data/
ai-digest.db)`) and `data/channels.json` into a temporary `AI_DIGEST_ROOT`; never write `data/`. Pick 3–4 accepted
videos (at least one `pl`, one `en`, one > 60,000 chars so the trim runs); `AI_DIGEST_ROOT=<tmp> pnpm run
transcripts <id>` for each (network, sandbox disabled), then `pnpm run summarise <id>`. At most one prompt
iteration with `--force` on the same videos; **≤ 10 model calls in total**. Environment: `ANTHROPIC_API_KEY` unset
(checked by name count, no value printed), local subscription login. Record in `context/changes/video-verdict-summary/tuning.md`:
per video id, channel, chars, trimmed, verdict, `verdict_reason`, model, prompt sha8, `num_turns` if available,
`modelUsage` token totals, `cost_usd`; and any prompt edit with before → after verdicts. Remove the temp root.

#### 4. Seam sweep

**Intent**: One name per concept (`Summary`, `Verdict`, `summaries`, `SUMMARY_MODEL`, `PROMPT_PATH`); no second
copy of the trim, fence, channel-file schema or SHA helper; no stale comment saying the image installs Claude CLI
globally or that summarise is unimplemented; `run-summarise.ts` and `run-transcripts.ts` share `VIDEO_ID` (one
definition) if both need it.

### Success Criteria:

#### Automated Verification:

- Seam sweep: `rg -c "pnpm run summarise" AGENTS.md` ≥ 1; `rg -n "VIDEO_ID =" src/core` shows one definition; `rg -n "function trimTranscript|function channelLabels|function loadPrompt" src` one each; `rg -n "claude-code@|CLAUDE_CODE_VERSION" -g '!context/**' .` prints nothing; `follow-ups/review-fixes.md` has 6 `Trigger:` lines
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` prints PASS
- Scope: `git diff main --stat` lists only `src/core/**`, `package.json`, `pnpm-lock.yaml`, `Dockerfile`, `scripts/image-smoke.sh`, `deploy/README.md`, `AGENTS.md`, `context/foundation/roadmap.md` and the change dir
- Deliberate break + meta-check: rename the command to `pnpm run summarize` in `AGENTS.md` → the `rg -c` check prints 0; restore (meta-check: the check reads the command, not just the file)
- Local gate green in contract order (sandbox disabled for Vitest; baseline + all deltas: +5 files, + the new tests); `pnpm build`

#### Manual Verification:

- [reviewer] Live tuning on a temporary root (never `data/`): 3–4 videos summarised, every result passed the schema, at least one trimmed input, `tuning.md` filled, ≤ 10 model calls, `data/ai-digest.db` mtime unchanged, no secret in any output
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> gate` has a line matching `Test Files .*passed` and none matching `Test Files .*failed` — the kind seen as `Test Files 28 passed (28)` in `scripts/ci-local.sh --log 59ea89e1f645077563d73ea0f96102b57f3a65e4 gate`
- [human] Verdict quality on the `tuning.md` set (FR-007, test plan risk #5 "ręczny przegląd"): verdicts and reasons useful; prompt kept or edited
- [human] `CLAUDE_CODE_OAUTH_TOKEN` path: `claude setup-token` on the Mac, then one `pnpm run summarise <id> --force` on a temporary root with only the token in the environment (no login state); `apiKeySource` is `none` and the call succeeds — or carry to S-07
- [human] Retention (FR-014 vs YouTube Developer Policies III.E.4): summaries are own derived text; confirm the position for `items` API data and transcripts, or reverse
- [human] Confirm or reverse the working-plan deviations: prompt in `src/core/prompts/summarise.md` (not root `prompts/`), model pinned to `claude-sonnet-5-5` (not the alias), `--force` overwrites without history

**Implementation Note**: The live rows need network and the local Claude login (sandbox disabled for `pnpm` and
the network). Never `ANTHROPIC_API_KEY`; never print `CLAUDE_CODE_OAUTH_TOKEN` or any token. If the subscription
limit is hit, stop, record it in `tuning.md`, and leave the row open.

---

## Testing Strategy

### Unit Tests:

- `schema.test.ts`: the output contract (bounds, timestamp pattern, JSON schema derivation).
- `input.test.ts`: prompt hash, channel label, trim boundaries, fencing.
- `agent.test.ts`: SDK options and message handling with a fake `query` (no model).

### Integration Tests:

- `db.test.ts`, `summaries.test.ts`: migration on a populated v2 database, constraints, cascade, selection on
  temporary files.
- `run-summarise.test.ts`: the command on a temporary database with a fake summariser, plus the real entry point
  under `tsx`.

### Manual Testing Steps:

1. Reviewer: Phase 4 image smoke locally; Phase 5 live tuning; CI rows at ship.
2. Maintainer: the four `[human]` rows.

## Performance Considerations

One call per video, sequential; ~25 s and ~24k input tokens for a 60k-char transcript (research § 1). A weekly
batch of ~6 videos is ~150–250k Sonnet tokens (estimate; the live tuning measures it). Trim caps a call at
~60k chars (~24k tokens).

## Migration Notes

`0003_summaries.sql` applies when any command opens the database (locally at the author's next command; on the
server with the first engine run, S-07). New table only; forward-only; rollback = restore the database file from
before the upgrade (the code refuses a database newer than itself). The orchestrator / impl-review owns the
migration-on-data proof.

## References

- Change: `context/changes/video-verdict-summary/change.md`; research: `context/changes/video-verdict-summary/research.md`
- Contract: `context/runs/2026-11-10-s03-s04/agent-contract.md`; profile `context/foundation/autonomous-run.md` §§ 2, 4, 5, 7, 8
- Format example: `context/archive/2026-11-10-video-transcripts/plan.md`
- Working plan: `ai-digest-2-PLAN.md` § 1 (idempotence), § 2 (`summaries`, `summarise.ts`), § 4 (schema, prompt)
- Code: `src/core/cli.ts` `main`; `src/core/run-transcripts.ts` `runTranscripts`, `VIDEO_ID`, `BLOCKED_STREAK_LIMIT`;
  `src/core/db/transcripts.ts` `createTranscriptStore`; `src/core/db/open.ts` `migrate`, `defaultMigrationsDir`;
  `src/core/db/db.test.ts` populated-db proof; `src/core/transcripts/text.ts` `formatTimestamp`;
  `src/core/youtube/channel-cache.ts` `createChannelCache`; `Dockerfile`; `scripts/image-smoke.sh`
- Test plan: `context/foundation/test-plan.md` risks #3, #5, #7
- Follow-ups closed by this slice (at archive): `2026-11-08-vps-agent-ops` #1 (one CLI version);
  `2026-11-07-first-video-fetch` "Data retention against FR-014" (recorded, `[human]` row)

## Known risks

- **pnpm release-age policy**: `0.3.322` was published 2026-11-10. If `pnpm add` refuses it as too new, pin the
  newest accepted version, read its `claudeCodeVersion` (`npm view … claudeCodeVersion`) and use that literal in
  `image-smoke.sh`; record it in the handoff.
- **Platform package in the image**: the `deps` stage must install `…-linux-x64` (glibc), not only the musl
  variant; the Phase 4 smoke proves the binary is there and runs.
- **JSON-schema keywords**: if structured output rejects `maxItems` or `pattern` live, strip them from the SDK schema
  only; zod still enforces them after the call.
- **`apiKeySource` under the OAuth token is unobserved live**; statically (CLI 2.1.322 source) it is `none`, and the
  adapter refuses only API-key sources (plan review F1), so another label cannot block S-07 — the `[human]` token row
  still proves a real call with only the token.
- **SDK runtime binary choice in the image** (glibc vs musl package): Phase 4 runs the found binary's `--version`
  and loads the module, but no real `query` spawns it until S-07 (plan review F6) — S-07's first call proves it.
- **Verdict quality** is a human judgement; the injection line in research made the model comment on it — the
  prompt forbids that, live tuning checks it.

## Autonomous decisions

- **Five phases as research proposed** (tdd ×3, impl ×2). Rejected: splitting Phase 3 (adapter vs command): both are
  small and share the fake; one agent finishes them. Would change it: Phase 3's agent nearing its context limit
  (clean cut: adapter + dependency first, command second, each committed green). No `e2e` phase (E2E off, no UI).
- **Structured output (`outputFormat` json_schema) + zod parse + one retry.** Rejected: JSON in text. Why: the SDK
  enforces the schema; plan § 2's retry stays for zod failures. Would change it: repeated
  `error_max_structured_output_retries` live.
- **Model pinned to `claude-sonnet-5-5`** as a code constant, resolved id stored per row. Rejected: alias `sonnet`,
  a `--model` flag (FR-006 parked). Why: test plan risk #5. Would change it: the maintainer preferring automatic
  upgrades.
- **Prompt in `src/core/prompts/summarise.md`**, hashed into `prompt_sha256`. Rejected: root `prompts/` (plan § 2):
  the image copies only `src/core`. Would change it: phase 2's prompt editor. Working-plan deviation → `[human]` row.
- **Re-run semantics**: stored summary printed without a call; `--force` overwrites, no history. Rejected: a history
  table now. Why: plan § 1 idempotence + FR-007 loop with the smallest storage. Would change it: test plan § 3
  Phase 2 asking for verdict-shift history (additive table).
- **Batch form in S-04**, failures isolated, stop after 3 consecutive failures, auth failure stops at once. Why: same
  code path; S-05/S-07 need it; S-03 follow-up #10 pattern avoided. Would change it: S-08 owning run-level limits.
- **Plan review (2026-11-10) triage**: F1 (`apiKeySource` allowlist → denylist), F2 (populated proof asserts
  `summaries` empty), F3 (lazy SDK import in `cli.ts`), F4 (S-03 #6 deferral reason), F5 (batch auth exit code)
  applied here; F6 recorded in Known risks. See `reviews/plan-review.md`.
- **`ANTHROPIC_API_KEY` refused when present (any value)**, not stripped. Why: a misconfiguration must be visible
  (`AGENTS.md`). Would change it: the maintainer adopting API-key auth as a configured alternative.
- **Channel label from `data/channels.json`**, fallback to the id; no migration. Would change it: S-05 needing the
  display name (then a column).
- **Trim 45k head + 15k tail at line boundaries** above 60k. Why: plan § 4 "keep beginning + end"; intros and
  conclusions carry most verdict signal. Would change it: live tuning showing verdicts miss middle sections.
- **Image: drop the global CLI**, use the SDK's bundled binary. Rejected: `pathToClaudeCodeExecutable` → 2.1.319
  (version skew). Would change it: the bundled binary failing the image smoke.
- **Live tuning is an agent-run `[reviewer]` row** (≤ 10 calls, temp root, local login); token path and verdict
  quality are `[human]`. Would change it: the maintainer forbidding subscription use by the run, or a limit hit.
- **`tuning.md` in the change dir** holds live results (not only the handoff), so the `[human]` verdict review has
  one stable file. Would change it: nothing in this run.
- **No decision against the PRD's literal text.** FR-005 "dla każdej pozycji" covers posts too; posts are S-09 by
  the roadmap. Deviations are from `ai-digest-2-PLAN.md` (prompt path, pinned model, `--force`), with a `[human]` row.
- **Roadmap S-04 → `planning` committed with this plan** (step prompt overrides the skill's "leave it uncommitted").
- **No interview, no subagents**: research answered every codebase question; the skill's questions (complexity
  MEDIUM, 0 open product questions after research) are replaced by the decisions above (unattended run).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Summary schema, migration and store, test-first

#### Automated

- [x] 1.1 Red first: the new schema, store and migration cases fail, other files pass — a6af5a8
- [x] 1.2 Green: src/core/db and src/core/summarise pass — a6af5a8
- [x] 1.3 Deliberate breaks (data-only statement in 0003, cascade, ok-transcript condition, h:mm:ss pattern) go red and are restored — a6af5a8
- [x] 1.4 Local gate green (baseline + delta) — a6af5a8

#### Manual

- [x] 1.5 [reviewer] 0003 forward-only, no BEGIN/COMMIT, verdict CHECK matches Verdict, no existing table altered; no test opens data/ — impl-review

### Phase 2: Prompt file and summary input, test-first

#### Automated

- [x] 2.1 Red first: input.test.ts fails, other files pass — 7dc4300
- [x] 2.2 Green: input.test.ts passes — 7dc4300
- [x] 2.3 Deliberate breaks (head cut not on a line boundary, no fence neutralisation, trimmed hash) go red and are restored — 7dc4300
- [x] 2.4 Local gate green (baseline + delta) — 7dc4300

#### Manual

- [x] 2.5 [reviewer] summarise.md keeps plan § 4 rules, states the data-only fence, names no secret or path — impl-review

### Phase 3: Agent SDK adapter and summarise command, test-first

#### Automated

- [x] 3.1 Red first: agent and run-summarise tests fail — 90c51f6
- [x] 3.2 Green: agent and run-summarise tests pass; SDK imported only by the adapter and default deps — 90c51f6
- [x] 3.3 Pin: SDK 0.3.322 exact in package.json; frozen-lockfile install passes — 90c51f6
- [x] 3.4 Deliberate breaks (connectors option, retry, guard order, single-id re-summarise) go red and are restored — 90c51f6
- [x] 3.5 Local gate green (baseline + delta) — 90c51f6

#### Manual

- [x] 3.6 [reviewer] No test imports the real query or spawns Claude; runSummarise reads only root db, channels.json and the prompt; no env value printed — impl-review

### Phase 4: Image with one Claude binary

#### Automated

- [x] 4.1 No CLAUDE_CODE_VERSION or claude-code global install left in Dockerfile, scripts, deploy — 76877af
- [x] 4.2 Image built and smoked locally: three new PASS lines and ALL PASSED — 76877af
- [x] 4.3 Deliberate break (wrong version literal) fails the smoke and is restored — 76877af
- [x] 4.4 shellcheck and actionlint clean — 76877af
- [x] 4.5 Local gate green (baseline + delta) — 76877af

#### Manual

- [x] 4.6 [reviewer] (CI at ship) image log has the bundled-binary PASS line and ALL PASSED, no global claude-code install — CI ci-local@9be6146
- [x] 4.7 [reviewer] Image size within ~5 % of the previous image, recorded — impl-review (1.16 → 1.03 GB, −11 %: smaller because the global claude-code package left; nothing needed dropped, smoke ALL PASSED; see reviews/impl-review.md F7)

### Phase 5: Docs, follow-ups, live tuning and seam sweep

#### Automated

- [x] 5.1 Seam sweep: AGENTS.md command, one definition per helper, no global CLI reference, six Trigger lines — 8871e48
- [x] 5.2 validate-rule-files.sh PASS — 8871e48
- [x] 5.3 Scope: diff lists only the planned files — 8871e48
- [x] 5.4 Deliberate break (renamed command in AGENTS.md) is caught and restored — 8871e48
- [x] 5.5 Local gate green (baseline + all deltas) — 8871e48

#### Manual

- [x] 5.6 [reviewer] Live tuning on a temporary root: 4 videos, schema-valid, one trimmed, tuning.md filled, ≤ 10 calls — 58f9865 (split by the orchestrator: the "data/ untouched" clause was unmet, see 5.13)
- [x] 5.7 [reviewer] (CI at ship) gate log Test Files passed, none failed — CI ci-local@9be6146
- [x] 5.8 [human] Verdict quality on the tuning.md set; prompt kept or edited — decyzja właściciela 2026-11-12: ocena po prawdziwym W47 (2026-11-20); W47 z podglądu: 17 filmów → 2 watch / 14 skim / 1 skip, wpisy wszystkie skim — pytanie, czy „przejrzeć” nie jest za szerokie — decyzja właściciela 2026-11-25: „Przejrzeć” za szerokie (pozycje z niej były pomijane); follow-up: zawęzić w summarise.md, fix: na następny run (H-001)
- [x] 5.9 [human] CLAUDE_CODE_OAUTH_TOKEN path: setup-token, one call with only the token, apiKeySource none — or carry to S-07 — zadanie właściciela przed S-07; token zapisany w /opt/ai-digest/secrets.env 2026-11-11 (bez ANTHROPIC_API_KEY); brakuje dowodu jednego wywołania `summarise` na serwerze z apiKeySource none — przechodzi do S-07 (pierwszy codzienny przebieg) — decyzja właściciela 2026-11-12: zamknięte z dowodem: summarise na serwerze 2026-11-12 `ok=4` tylko z `CLAUDE_CODE_OAUTH_TOKEN` (secrets.env bez ANTHROPIC_API_KEY; summarise odmawia przy ustawionym kluczu)
- [x] 5.10 [human] Retention position for summaries, items API data and transcripts confirmed or reversed — decyzja właściciela 2026-11-11: metadane z API odświeżane co < 30 dni przez videos.list w codziennym runie; transkrypty i streszczenia trzymane trwale (FR-014); follow-up w first-video-fetch
- [x] 5.11 [human] Confirm or reverse working-plan deviations: prompt path, pinned model, --force without history — decyzja właściciela 2026-11-11: potwierdzone
- [x] 5.12 [human] Accept or reverse `minimumReleaseAgeExclude` in pnpm-workspace.yaml (SDK 0.3.322 + 8 platform packages, published 2026-11-10, release-age guard bypassed); impl-review F3 — decyzja właściciela 2026-11-11: wyjątek przyjęty do czasu, gdy paczki SDK 0.3.322 przekroczą próg wieku; potem do usunięcia (follow-up #9)
- [x] 5.13 [human] Decide: keep or restore data/ai-digest.db written by mistake in phase 5 (migrations 0002+0003, 4 transcripts rows; items unchanged; clean v1 copy /tmp/claude-501/s04root/data/ai-digest.db); cause fixed in cdd0114 — decyzja właściciela 2026-11-11: zostaje — lokalne data/ nie jest przywracane
