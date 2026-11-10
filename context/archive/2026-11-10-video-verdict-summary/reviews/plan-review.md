<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Video verdict summary (S-04)

- **Plan**: context/changes/video-verdict-summary/plan.md
- **Mode**: Deep (claims verified inline against code and the SDK 0.3.322 package / bundled CLI 2.1.322; no subagent)
- **Date**: 2026-11-10
- **Verdict**: SOUND (after triage; REVISE before)
- **Findings**: 0 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F3, fixed) |
| Blind Spots | WARNING (F1, F5 fixed; F6 recorded) |
| Plan Completeness | WARNING (F2, F4 fixed) |

## Grounding

Grounding: 7/7 paths ✓ (`src/core/cli.ts`, `src/core/run-transcripts.ts`, `src/core/db/open.ts`, `src/core/db/db.test.ts`, `src/core/youtube/channel-cache.ts`, `Dockerfile`, `scripts/image-smoke.sh`; new paths absent as expected, `migrations/` ends at `0002`), 9/9 symbols ✓ (`VIDEO_ID`, `BLOCKED_STREAK_LIMIT`, `defaultMigrationsDir`, `fileSchema`/`createChannelCache`, "real entry point under tsx", "fresh open reaches user_version 2", "applies 0002 to a populated 0001 database", `CLAUDE_CODE_VERSION`, `loadEnvFile`), SDK options ✓ (`title`, `disableClaudeAiConnectors`, `outputFormat`, `strictMcpConfig`, `persistSession`, `settingSources`, `structured_output`, `modelUsage`, `total_cost_usd` all in `sdk.d.ts` 0.3.322; `optionalDependencies` include `…-linux-x64` and `…-linux-x64-musl`), brief↔plan ✓.

Mechanical checks: every phase has `Driver:` (tdd, tdd, tdd, impl, impl — correct: Phases 1–3 have no implementation and a failing test can lead; 4–5 are image/docs/live work) and `Full e2e in phase gate: no` (correct: E2E=off). Progress ↔ Success Criteria one-to-one (5/5/6/7/11 rows), one `## Progress`, no checkboxes outside it.

## Orchestrator risk verdicts

**(a) `apiKeySource` under `CLAUDE_CODE_OAUTH_TOKEN`.** Known statically, and it is `none`: in the bundled CLI 2.1.322 (`claude-agent-sdk-darwin-arm64/claude`, same version as linux), `jln()` → `Um()` → `EP()` returns `{ source: "ANTHROPIC_API_KEY" }` only for an API key, `apiKeyHelper` only when a helper is configured, `/login managed key` only for a stored Console key, else `{ key: null, source: "none" }`; `CLAUDE_CODE_OAUTH_TOKEN` is never a source there. The CLI's own schema text: "'none' (no API key in use - e.g. claude.ai OAuth login, a bearer token …). 'user' | 'project' | 'org' | 'temporary' | 'oauth' are legacy members that current CLIs never emit". So the plan's rule would not block S-07 today, but an allowlist of `none` would block a future CLI that re-labels the token path (`oauth` is still in the type). Fixed (F1) to a denylist of exactly the API-key sources.

**(b) Global Claude CLI removal.** Only `Dockerfile` (`ARG CLAUDE_CODE_VERSION`, `npm i -g @anthropic-ai/claude-code`), `scripts/image-smoke.sh` (the `--entrypoint claude … --version` / `2.1.319*` check) and `deploy/README.md` (table row `Dockerfile` "Claude CLI", § 10 bullet "Aktualizacja yt-dlp lub Claude CLI"; the image-size sentence "binarka Claude CLI" stays true for the bundled binary) reference it — all covered by Phase 4. `git grep` finds no use in `deploy/ops/*` (`ad-ops`, `ad-ops-root`, `ad-deploy*`, `install-ops*`), the probe (`run-probe-transcripts.ts`, smoke probe checks use `node`/`yt-dlp` entrypoints), any `*.test.ts`, or the workflows (they call `image-smoke.sh`, updated in the same phase). Nothing deployed today runs `claude`. Verdict: safe as planned.

## Findings

### F1 — `apiKeySource` allowlist of `none` could block the production auth path

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details "Auth"; Phase 3 adapter cases; Known risks
- **Detail**: Rule "anything other than `none` → auth failure". Statically `none` is what CLI 2.1.322 emits for the token (see risk (a)), but the type still carries `oauth`; an allowlist turns a harmless label change in an SDK bump into a total S-07 outage, while the purpose (never bill an API key) only needs the key sources refused.
- **Fix**: Refuse exactly `ANTHROPIC_API_KEY`, `apiKeyHelper`, `/login managed key` and the legacy key scopes `user|project|org|temporary`; `none`, `oauth` pass. Test cases for `ANTHROPIC_API_KEY`, `apiKeyHelper`, `/login managed key`, `user` (refused) and `oauth` (ok).
  - Strength: matches the AGENTS.md rule's intent; immune to token-path relabelling.
  - Tradeoff: an unknown future key-source label would pass the adapter (the env guard still refuses `ANTHROPIC_API_KEY`, and `settingSources: []` excludes an `apiKeyHelper`).
  - Confidence: HIGH — read from the bundled CLI source.
  - Blind spot: live token run still unobserved (`[human]` row 5.9 stays).
- **Decision**: FIXED (plan Critical Implementation Details, Phase 3 contract, Known risks, Phase 5 follow-up wording; plan-brief Auth row and risk line)

### F2 — Deliberate break (a) in Phase 1 cannot go red as specified

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1, migrations cases / break (a)
- **Detail**: Break (a) appends an `INSERT INTO summaries … FROM items` to `0003`; the populated-db proof only asserted "every row intact" in `items`/`transcripts`, which the insert does not change, so the proof would stay green.
- **Fix**: The proof also asserts `summaries` is empty after `migrate`.
- **Decision**: FIXED

### F3 — Static import would make every command load the Agent SDK

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 3, `cli.ts`
- **Detail**: `cli.ts` imports every `run-*` module statically; mirroring that for `run-summarise.ts` (which wires the real `query`) makes `fetch`, `transcripts` and `probe-transcripts` — including the server probe under `--read-only --network none` — depend on the SDK module loading.
- **Fix**: `cli.ts` imports `./run-summarise` lazily inside the `summarise` branch.
- **Decision**: FIXED

### F4 — S-03 follow-up #6 (Trigger S-05 / S-04) deferred without a stated reason

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: What We're NOT Doing
- **Detail**: The deferral is right (the summariser reads `transcripts.language`, already corrected by #6's fix; the NULL `audio_language` only matters to the server fallback, #9/S-07) but the plan only named it. Other S-04 follow-ups: `vps-agent-ops` #1 → Phase 4; `first-video-fetch` retention → `[human]` row 5.10. All three accounted for.
- **Fix**: Reason added to the NOT-doing bullet.
- **Decision**: FIXED

### F5 — Batch auth failure after saved rows would exit 2 ("nothing ran")

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3, batch cases
- **Detail**: Same class as S-03 follow-up #10: exit 2 after rows were written misreports the run.
- **Fix**: Auth failure stops at once; exit 2 only when no row was saved in the run, else 1.
- **Decision**: FIXED

### F6 — Image smoke does not prove the SDK picks the right platform binary at call time

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4, image smoke
- **Detail**: Both `linux-x64` and `linux-x64-musl` are optional deps; the smoke runs the found glibc binary's `--version` and loads the module, but no `query` spawns a binary in the image until S-07 (a real call needs auth and network).
- **Fix**: Recorded in Known risks; S-07's first call proves it.
- **Decision**: ACCEPTED

## Product decisions against the PRD

No decision contradicts FR-005/FR-007/FR-014 or the "jeden model domyślny" constraint. `--force` overwriting (vs FR-014 "zachować wszystkie streszczenia"), the pinned model and the prompt path deviate from `ai-digest-2-PLAN.md`, not the PRD; all have `[human]` row 5.11; retention has 5.10. Phase sizing: 5 coarse phases, each independently green; Phase 3 is the largest with a recorded split point.

VERDICT: PROCEED — approach sound and grounded in code and the SDK; three warnings and two observations fixed in plan.md, the auth rule now refuses exactly API-key sources (token path is `none` in CLI 2.1.322), and nothing deployed depends on the global Claude CLI.
