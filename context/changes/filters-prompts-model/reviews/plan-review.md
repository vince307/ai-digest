<!-- PLAN-REVIEW-REPORT -->
# Plan Review: filters-prompts-model Implementation Plan

- **Plan**: context/changes/filters-prompts-model/plan.md
- **Mode**: Deep (claims checked inline against the code; no sub-agent)
- **Date**: 2026-11-17
- **Verdict**: REVISE → SOUND after the in-plan fixes below
- **Findings**: 1 critical, 4 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F2, F4) |
| Blind Spots | WARNING (F3, F5, F7, F9) |
| Plan Completeness | FAIL → PASS after fix (F1) |

## Grounding

Grounding: 16/16 paths ✓ (`write-sources.ts`, `sources/operations.ts`, `sources/lock.ts`, `run-backup.ts`,
`ai-digest-pull.sh`, `image-smoke.sh`, `e2e-query.ts`, `nav.ts`, `landing-imports.test.ts`, share `route.ts`,
`item-detail.tsx`, `login-redirect.ts`, `availability-copy.ts`, `use-share-stream.ts`, `ad-ops-root`, `ad-ops.test.ts`);
symbols ✓ (`withSourcesLock`, `findInput`, `runShareGeneration`/`beginTurn`/`setPause`, `Body`, `NavLink.href` union,
`SNAP_FILE_RE`/`SUMS_LINE_RE` at `ai-digest-run.sh:540-541` and `ai-digest-pull.sh:18`, portal regex `ad-ops-root:366`,
`openDatabase` `DB_TOO_NEW` at `open.ts`, `SUMMARY_MODEL`/`MAX_ATTEMPTS` 2 in `summarise/agent.ts`,
`outputFileTracingIncludes` without the summarise prompts); brief↔plan ✓.

Focus checks that held (no finding):
- Nightly safety: write guards (`empty`, `too_long` 32 000, `nul`, allow-list) plus `effectiveSummariseConfig` never
  throwing; `openDatabase` throws `DB_TOO_NEW` on a newer file and migrates an older one, the plan maps both to the
  fallback with `settings=too_new|unreadable` and an unchanged exit code. Matches R3; the engine is not on the read-only
  opener on purpose (R2).
- Migrations: own forward-only track, previous image's code names no `settings.db`; `next.config.ts` gains the track and
  both summarise prompts; module-graph test + build + smoke + E2E guard the bundle trap.
- Preview: `runAvailability` keeps `disabled → run_active → window → paused → budget`; first write after every refusal;
  a rejected limit writes the existing pause, single attempt; session first on the route and on every action; three
  fixed-word journal words added to the `ad-ops-root` regex.
- Rollout window: the installed wrapper and pull script validate file names and `SHA256SUMS` lines only, never `meta`
  content, so the new image's `settings_db=absent` meta line passes the old scripts; nothing creates `settings.db` before
  a save (readers existence-gated; preview refused at `disabled` in production).
- S-06 store: `setFilters` under `withSourcesLock`, no schema change, bounds as operation refusals (rollback safe).
- PRD: FR-011 (edit, preview, restore), FR-014 (engine reads the file without the portal), FR-015 (CLI = same
  operations), FR-016 (no engine migration, summaries untouched), precedence rule (shared budget, run/limit refusals),
  Access Control (session first). Product choices (budget sharing, model list incl. Opus, bounds, cap, history depth,
  nav label) already carry `[human]` rows 3.6 and 6.5.

## Findings

### F1 — Phase 5 changes the E2E seed but skipped the E2E suite

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 5 — `Full e2e in phase gate:`
- **Detail**: Phase 5 edits `tests/e2e/support/engine-seed.ts` (deletes `settings.db*`, may add a post with text and a
  summary). Every spec runs on that seed; existing specs assert seeded counts. `Full e2e in phase gate: no` left the
  change unproven until Phase 6.
- **Fix**: `Full e2e in phase gate: yes` with the reason; gate bullet and Progress row 5.3 now include full E2E and
  smoke.
- **Decision**: FIXED

### F2 — CLI root and the store's `engineRoot(env)` disagree

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architectural Fitness
- **Location**: Phase 1 § 4 Operations, Phase 2 § 1/§ 3
- **Detail**: The contracts key the store on `env` (`share.ts` pattern, `engineRoot`: `AI_DIGEST_ENGINE_ROOT`, else
  `AI_DIGEST_ROOT`, else null — never the repo root), while `pnpm run settings` and `summarise` resolve their root with
  the `fetch` rules (repo-root fallback; `defaultRunSummariseDeps(root)`). Locally without `AI_DIGEST_ROOT`, `summarise`
  would silently read `absent` and `settings set-model` would throw „no engine root”. The server works only because the
  Dockerfile sets `AI_DIGEST_ROOT`. S-06 avoids it by injecting `root`.
- **Fix**: CLI entries pass a fresh `{ AI_DIGEST_ROOT: root }` from the root they resolved, never `process.env`; a Phase 1
  case proves it with no root variable in the process env.
  - Strength: keeps the proven `share.ts` store shape and the portal call unchanged.
  - Tradeoff: two env shapes in callers.
  - Confidence: HIGH — `engineRoot` and `resolveRoot` read in code.
  - Blind spot: None significant.
- **Decision**: FIXED

### F3 — Six open follow-ups fire on the `summarise/agent.ts` edit

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 § 2; change.md follow-up list
- **Detail**: `Trigger: the next edit of src/core/summarise/agent.ts` names observability-fixes #24,
  env-failures-and-unsent-week #1 and #2, failed-item-retries #1, audit-fixes-batch #6 and source-health-and-blog-fixes
  #2. change.md listed only the video-verdict-summary items. None is in scope (all concern error classification,
  redaction and result parsing; this edit adds a model parameter and an export).
- **Fix**: Phase 2 § 2 states the deferral and why; Phase 5 re-arms them in `follow-ups/review-fixes.md` with a narrower
  trigger (next edit of agent.ts error classification or result parsing).
- **Decision**: FIXED

### F4 — A faulty `settings.db` takes chat and share down through the budget count

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 3 § 1 Guard split
- **Detail**: `countPreviewsSince` joins `chatAvailability`'s sum; like `countGenerationsSince` it throws on a newer or
  corrupt file, so chat and share become „unavailable” and log `chat_db=error`. The plan did not say so.
- **Fix**: stated fail-closed (precedence rule) in the contract, a test case (`too_new` → `chatAvailability` throws,
  preview `error` + `settings_db=error`), and a Known risk for the misattributed chat word.
- **Decision**: FIXED

### F5 — `[e2e:limit]` preview case races the chat and share specs

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 6 § 1 S07-E3
- **Detail**: the case writes the chat-wide pause into the shared E2E root; `playwright.config.ts` has
  `fullyParallel: true` and `tests/e2e/support/chat-state.ts` clears the pause only at the start of a serial spec, so a
  parallel chat/share spec can be refused.
- **Fix**: dropped from E2E; the pause and the paused frame stay proven by the Phase 3 operation/route cases.
- **Decision**: FIXED

### F6 — Wrong row number and loose reinstall commands

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Critical Implementation Details; Phase 2 `[human]` row
- **Detail**: the rollout bullet cited row 2.8 (it is 2.7); the server step lacked its `ssh root@… 'bash …'` form and the
  home step had no copy command.
- **Fix**: row 2.7; runbook § 13/§ 17 command forms with placeholders only.
- **Decision**: FIXED

### F7 — A valid but bad prompt is not stopped by any guard

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 § 4, Phase 2 § 3
- **Detail**: guards stop malformed text only. The JSON schema, the 3-in-a-row batch stop, the header `prompt=data/`
  and `settings default <kind>` bound the damage; the preview is the check.
- **Fix**: recorded under `## Known risks`.
- **Decision**: ACCEPTED

### F8 — Phases 3 and 4 are large

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phases 3, 4
- **Detail**: each mirrors one S-05 phase that a single session finished; not split.
- **Fix**: Known risk names the split point (Phase 4b: preview pane) if a fresh agent runs out.
- **Decision**: ACCEPTED

### F9 — The path form alone does not prove bundle safety

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — Bundle trap; decision 10
- **Detail**: `chat/turn.ts` uses the same `join(dirname(fileURLToPath(import.meta.url)))` form as `db/share.ts` and is
  still kept out of page graphs (`chat/active-turn.ts` comment). `defaults.ts` must read at call time and import only
  `node:` modules; build + smoke + S07-E2 decide, decision 10 is the fallback.
- **Fix**: recorded under `## Known risks`.
- **Decision**: ACCEPTED

VERDICT: PROCEED — approach sound and grounded; one CRITICAL gate line and four warnings fixed in plan.md, observations recorded as Known risks.
