<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Video verdict summary (S-04)

- **Plan**: context/changes/video-verdict-summary/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-11
- **Verdict**: APPROVED (after fixes in `cdd0114`)
- **Findings**: 0 critical, 3 warnings, 7 observations

Single-user CLI with no accounts: two-account (authz) checks do not apply. No UI, E2E off.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (one documented drift, `cliJsonSchema`, F5) |
| Scope Discipline | WARNING (`pnpm-workspace.yaml` release-age exclusion, F3) |
| Safety & Quality | PASS after fixes (F1, F4, F6 fixed) |
| Architecture | PASS |
| Pattern Consistency | PASS (minor items in F8) |
| Success Criteria | WARNING (row 5.6 partly unmet: `data/` was written in Phase 5, F2) |

## Evidence observed in this review

- Local gate on `558cf3d` (before fixes): lint OK, typegen + tsc OK, Vitest 33 files / 574 tests, build OK. After fixes (`cdd0114`): 33 / 577. Baseline on main 28 / 527 → delta +5 files / +50 tests (+47 phases 1–5, +3 review).
- Deliberate breaks, each red and restored: keep `$schema` in `cliJsonSchema` → `agent.test.ts` "passes … exactly the pinned options" red (re-execution of the Phase 5 RED evidence: a real assertion `not.toHaveProperty("$schema")` on the options the fake `query` received); old fence regex → new variants case red; no `scrubUserinfo` in `attempt` → scrub case red; blank `AI_DIGEST_ROOT` allowed → refusal case red. Meta-check: each break removes exactly the behaviour the new assertion names; the `$schema` test proves the key is absent at the call boundary, not that the CLI accepts the schema (only Phase 5's live calls proved that).
- Migration 0003 on data: a read-only `backup()` of the v2 database `/tmp/claude-501/ir-live/data/ai-digest.db` into `/tmp/claude-501/ir-s04-mig1` (350 items, 15 transcripts), then `AI_DIGEST_ROOT=/tmp/claude-501/ir-s04-mig1 pnpm run summarise zzzzzzzzzzz` (exit 2 "unknown id", no model call): `user_version` 2 → 3, `items` and `transcripts` row hashes identical before/after, `summaries` 0, `foreign_key_check` empty. `data/ai-digest.db` mtime unchanged across the review.
- Image: `docker build --platform linux/amd64 -t ai-digest:ir-s04 .` then `scripts/image-smoke.sh ai-digest:ir-s04`: `PASS: claude-agent-sdk binary 2.1.322 (Claude Code)`, `PASS: no claude on PATH`, `PASS: summarise loads in the image: nothing waiting, exit 0`, `PASS: summarise refuses ANTHROPIC_API_KEY`, `ALL PASSED`. Size 1.03 GB.
- No real `summarise` model call was made: Phase 5's `tuning.md` (4 calls, all schema-valid, one trimmed) is sufficient for this review.

## Findings

### F1 — Set-but-empty `AI_DIGEST_ROOT` silently fell back to the repo root

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/paths.ts `resolveRoot`; src/core/paths.test.ts
- **Detail**: `env.AI_DIGEST_ROOT?.trim()` treated `""`/whitespace as unset, so an unexpanded variable pointed the engine at the maintainer's `data/` — the exact mechanism of the Phase 5 incident (F2). The S-01 test pinned the fallback for `"   "`.
- **Fix**: A set but blank value throws `AI_DIGEST_ROOT is set but empty; unset it to use the repo root` (cli `main` → `fatalLine`, exit 2); the test now asserts the refusal for `""`, `"   "`, `"\n"`; `AGENTS.md` fetch bullet documents it.
- **Decision**: FIXED (`cdd0114`)

### F2 — Phase 5 wrote the maintainer's `data/ai-digest.db` (process incident)

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Success Criteria
- **Location**: process (Phase 5 live tuning), not product code; plan row 5.6
- **Detail**: An unsandboxed `pnpm run transcripts` loop ran with `AI_DIGEST_ROOT` empty and applied migration 0002 plus 4 `transcripts` rows to `data/ai-digest.db` (`items` untouched). Not restored (the restore was denied by the permission gate). Row 5.6's product parts are met (4 videos, all schema-valid, one trimmed, `tuning.md` filled, 4 model calls ≤ 10, no secret printed), its "data/ untouched" part is not and cannot become true, so 5.6 stays unticked.
- **Fix**: Root cause closed in code by F1. The maintainer decides on `data/` (`rm data/ai-digest.db*` + `pnpm run fetch`, or restore a backup) — PR owner section.
- **Decision**: ACCEPTED — owner section of the PR; does not block (process breach, its recurrence path is fixed; the remaining data decision belongs to the maintainer)

### F3 — `minimumReleaseAgeExclude` bypasses the release-age guard for the SDK

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Scope Discipline
- **Location**: pnpm-workspace.yaml `minimumReleaseAgeExclude` (added in `90c51f6`)
- **Detail**: Plan Known risks said: if pnpm refuses `0.3.322` as too new, pin the newest accepted version. Phase 3 instead excluded nine exact `@0.3.322` packages (SDK + 8 platform binaries) from the guard; no handoff recorded it. `0.3.322` was published 2026-11-10T01:57Z; `0.3.321` (bundling CLI 2.1.321) on 2026-11-09.
- **Fix (chosen)**: Keep it: the entries are exact-version (narrow), the package is first-party Anthropic, the tuning and the image were proven on `0.3.322`, and falling back would re-open Phase 4 (smoke literal) and Phase 5 (tuning). Visible as `[human]` row 5.12 for the PR owner section; follow-up #7 removes the entries once the release is older than the window.
  - Strength: no re-proof of image and tuning; the bypass is time-limited.
  - Tradeoff: one supply-chain guard skipped for a day-old release.
  - Confidence: MED — the exact pnpm default window was not re-measured.
  - Blind spot: whether pnpm would refuse `0.3.322` today without the entries.
- **Decision**: ACCEPTED — `[human]` row 5.12, follow-up #7

### F4 — Fence neutralisation missed tag variants

- **Severity**: ⚠️ WARNING (recorded as fixed)
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/summarise/input.ts `neutralise`
- **Detail**: `/<(\/?)transcript>/gi` let `</ transcript>`, `< /transcript >`, `<transcript foo="x">` through, so an untrusted transcript could fake the fence close.
- **Fix**: `/<\s*(\/?)\s*transcript\b[^>]*>/gi` plus a variants case in `input.test.ts`.
- **Decision**: FIXED (`cdd0114`)

### F5 — `cliJsonSchema()`: contract drift from Phase 3, weak boundary assertion, orphaned docblock

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/summarise/agent.ts `cliJsonSchema`, `createAgentSummariser`; agent.test.ts
- **Detail**: Phase 5 changed Phase 3's contract (`schema: z.toJSONSchema(summarySchema)`) after the live CLI rejected the draft 2020-12 `$schema` URI; documented in handoff/follow-ups, not in the plan body. It was tested at the boundary (on the options the fake `query` received) but only by `toMatchObject` on `type`/`required`, and the "exactly the pinned options" test did not check for extra keys. Robustness: `z.toJSONSchema` returns a fresh object per call (the `delete` mutates nothing shared); this schema emits `$schema` only at the root, no `$defs`, only draft-07-valid keywords. The module docblock had been split off `createAgentSummariser`.
- **Fix**: Test now deep-equals the passed schema with `z.toJSONSchema(summarySchema)` minus `$schema` and pins the exact option key set; docblock moved back. `target: "draft-7"` is follow-up #8 (needs a live call).
- **Decision**: FIXED (`cdd0114`)

### F6 — SDK error text printed unscrubbed

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/summarise/agent.ts `attempt` (catch)
- **Detail**: `query failed: ${err.message}` reached stdout/stderr without `scrubUserinfo`, unlike the database error path in `runSummarise`; CLI errors can carry proxy URLs.
- **Fix**: `scrubUserinfo`, whitespace collapsed, capped at 300 chars; test asserts no `s3cret`, no newline.
- **Decision**: FIXED (`cdd0114`)

### F7 — Image 1.16 GB → 1.03 GB (−11 %) against "within ~5 %"

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: Dockerfile runtime stage; deploy/README.md (image size line)
- **Detail**: Smaller because the global `@anthropic-ai/claude-code` install left; the SDK's `claude-agent-sdk-linux-x64@0.3.322` (327 MB, glibc; musl variant not installed) is the only Claude binary. Every smoke check passes (better-sqlite3, yt-dlp, youtube-transcript, probe offline and via proxy, summarise load + API-key refusal, env, no `.env`/data/context under `/app`). The runbook still said 1,15 GB.
- **Fix**: Runbook line set to 1,03 GB; row 4.7 ticked with this record.
- **Decision**: FIXED (`cdd0114`)

### F8 — Small hardening items in prompt input and store

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/summarise/input.ts `buildUserMessage`; src/core/db/summaries.ts `createSummaryStore` (`save`, `get`); src/core/summarise/agent.ts options
- **Detail**: Header fields (creator-controlled title) are not whitespace-collapsed; `save` uses `INSERT OR REPLACE` while `createTranscriptStore` uses `ON CONFLICT DO UPDATE` (harmless today, nothing references `summaries`); `get` parses stored JSON without the schema; the SDK subprocess inherits the full env (`YOUTUBE_API_KEY` from `.env`; tools are off).
- **Fix**: Follow-up #8 (`Trigger: S-05 or the next edit of src/core/summarise/`).
- **Decision**: DEFERRED — follow-ups/review-fixes.md #8

### F9 — Batch/arg edge cases

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/run-summarise.ts `runSummarise`
- **Detail**: Non-auth failures followed by an auth failure with no saved row exit 2 (plan's literal rule, "nothing ran" is slightly off); an 11-char flag-like argument matching `VIDEO_ID` reports "unknown id" instead of usage (still exit 2); the single-id path reads the stored row twice. All harmless.
- **Fix**: None now.
- **Decision**: ACCEPTED

### F10 — Seams and remaining manual rows

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan.md `## Progress`
- **Detail**: Seam sweep clean (one `VIDEO_ID`, one each of `trimTranscript`/`channelLabels`/`loadPrompt`, no `claude-code@`/`CLAUDE_CODE_VERSION` outside `context/`, SDK imported only by `agent.ts` (type) and `run-summarise.ts` default deps, `cli.ts` lazy import). Ticked here: 1.5, 2.5, 3.6, 4.7. Open: 4.6 (CI at ship: `scripts/ci-local.sh --log <PR head sha> image`, `^PASS: claude-agent-sdk binary 2\.1\.322` + `ALL PASSED`), 5.7 (CI at ship: `… gate`, `Test Files .*passed`, none `failed`), 5.6 (data/ part unmet, F2), `[human]` 5.8–5.12.
- **Fix**: None.
- **Decision**: ACCEPTED

## PR owner section (must appear in the PR body)

- Production image change: no global Claude CLI; the only binary is the SDK-bundled 2.1.322; image 1.03 GB.
- `pnpm-workspace.yaml` `minimumReleaseAgeExclude` for SDK 0.3.322 + 8 platform packages (release-age guard bypassed) — row 5.12.
- Incident: Phase 5 wrote `data/ai-digest.db` (migration 0002 + 4 transcripts rows, not restored); the maintainer decides; the root cause (blank `AI_DIGEST_ROOT`) is now refused by `resolveRoot`.
- Leftover temporary roots to delete by hand: `/tmp/claude-501/tune.Yxws`, `/tmp/claude-501/ir-s04-mig1`; local image tag `ai-digest:ir-s04`.

MERGE: CLEAR — suites green (33 files / 577 tests, baseline +5 / +50), image smoke ALL PASSED, migration 0003 proven on a populated v2 copy, no open CRITICAL; the only unmet item is row 5.6's "data/ untouched", a process incident whose cause is fixed (F1) and which goes to the PR owner section (F2) rather than code.
