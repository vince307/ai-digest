<!-- PLAN-REVIEW-REPORT -->
# Plan Review: item-chat Implementation Plan

- **Plan**: context/changes/item-chat/plan.md
- **Mode**: Deep (claims checked against the code inline, no sub-agent)
- **Date**: 2026-11-15
- **Verdict**: REVISE → SOUND after the fixes below (applied to plan.md in this step)
- **Findings**: 1 critical, 5 warnings, 4 observations

## Verdicts

| Dimension | Verdict (before fixes) |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING |
| Blind Spots | WARNING |
| Plan Completeness | FAIL (F1) |

## Grounding

Grounding: 8/8 paths ✓ (`src/core/db/backup.ts`, `src/core/run-backup.ts`, `deploy/systemd/ai-digest-run.sh`,
`deploy/home/ai-digest-pull.sh`, `src/core/portal/readiness.ts`, `deploy/readiness-fixtures.ts`,
`scripts/portal-local.sh`, `src/app/items/[id]/page.tsx`), 12/12 SDK option names in the pinned `sdk.d.ts` 0.3.322 ✓
(`tools`, `settingSources`, `strictMcpConfig`, `persistSession`, `includePartialMessages`,
`pathToClaudeCodeExecutable`, `maxTurns`, `env`, `rate_limit_event`, `allowed_warning`, `resetsAt`,
`api_error_status`), symbols ✓ (`engineRoot`, `readSessionCookie`, `requireSession`, `trimTranscript`,
`DEFAULT_LIMITS`, `lock`, `cleanup`, `die`, `PORTAL_FLAGS`, `portal_flags`), brief↔plan ✓ (brief table updated to the
rebalanced phases).

CI evidence for the `(CI at ship)` rows, observed with the sandbox disabled: `scripts/ci-local.sh --log
b18539c0143065dfd1846468c0176d27f7c7c31e` → `reused 370a337… same tree` → `reused 348f19a… only context/ changed`;
`--log 348f19aaf598b41564b222e343539fb583548d08 ops-check` line 96 `PASS: systemd units installed and verified`, line
102 `ALL PASSED`; `--log 348f19a… image` line 182 `PASS: portal healthy under the server flags`, line 189 `ALL PASSED`.
Rows 1.7 and 3.7 cite lines that exist.

Hard safety checks (all hold after the fixes):
- No test or E2E path reaches the subscription: unit/route tests inject a fake `query`/turn; `chatQueryFor` lazily
  imports the SDK and no test calls the `sdk`-mode query (now in the contract); `portal-local.sh` removes
  `.next/standalone/.env` (`prepare`, checked) and will unset the token, so the repo `.env` (which does name
  `CLAUDE_CODE_OAUTH_TOKEN`) never reaches a served portal; the image-smoke query runs with no token on an internal
  network.
- Chat never runs during a scheduled run: marker (after reinstall) + quiet windows + 15 s marker poll; the token is
  ordered after the reinstall in the `[human]` rows. F2 closes the `lock busy` hole.
- A limit reply is never retried: one `query` call per turn, adapter test "called exactly once", no client auto-retry.
- `ANTHROPIC_API_KEY`: presence check only (same as `summarise`), never set; child env is an explicit five-name list.
- The portal never writes `ai-digest.db`: threads go to a separate `chat.db`.
- Rollback-safe: own track `chat-migrations/`, the previous image never opens `chat.db`.
- Installed server scripts: `chat.db` exists only after a turn, which needs the token, which follows the reinstall;
  readiness parsers ignore unknown lines (`ad-ops-root` `portal_ready` `case` arms checked), and `chat=` is never in
  `problems` → no deploy exit 1/3, no failed backup.
- Chat disabled leaves production as today: no CLI child, no `chat.db`, `ready` unchanged, old `PORTAL_FLAGS` (512m)
  only matter once a CLI child runs.

Open follow-ups whose `Trigger:` names S-04: `2026-11-07-first-video-fetch` „Data retention” (left to the owner,
plan § NOT Doing), `2026-11-10-video-transcripts` #6 (chat never branches on `language`), `2026-11-12-db-offsite-backup`
#1 (deferred, justified: the backup timer check is untouched), `2026-11-08-vps-agent-ops` #1 and
`2026-11-13-item-browse-and-page` #9 (were missing; now recorded — F9).

## Findings

### F1 — Route and action tests would never run

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 — items 1, 2; criteria 3.1, 3.3
- **Detail**: `vitest.config.ts` `include` is `src/core/**`, `deploy/**`, `scripts/**` only; no test exists under
  `src/app/`. `route.test.ts` and `actions.test.ts` (the tdd driver of Phase 3, the 401 and `requireSession` proofs,
  and Phase 5's deliberate break 5.2) would be silently skipped while the gate stays green. `src/app` code also
  imports through `@/`, which Vitest does not resolve today.
- **Fix**: Phase 3 widens `include` with `src/app/**/*.test.ts` and an `@` alias, checks the files are collected, and a
  new deliberate break (drop `requireSession` from an action) proves they run; seam sweep updates the AGENTS.md test
  command.
- **Decision**: FIXED

### F2 — Lock-busy exit would delete the running job's marker

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: wrapper marker (was Phase 2 item 5, now Phase 1 item 4)
- **Detail**: `lock` calls `die "lock busy"` when `flock -w` times out, and `cleanup` runs on every exit (`trap
  cleanup EXIT`). "cleanup removes it on every exit path" would let a second invocation that never got the lock remove
  the marker of the run holding it, re-opening chat mid-run.
- **Fix**: `MARKER_WRITTEN` flag; remove only the marker this invocation wrote; test + deliberate break for `lock busy`.
- **Decision**: FIXED

### F3 — E2E and visual gate depend on the wall clock

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 guards; Phase 6 specs
- **Detail**: `chatAvailability` refuses inside quiet windows (daily 04:50–06:00, Fri 05:50–08:30 Warsaw, …); the
  E2E server has no clock injection, so every streaming spec and the Phase 4/5 visual states would go red when a
  night run reaches the gate inside a window.
- **Fix**: an accepted E2E fake skips the window guard only (it spends no subscription); marker, pause and budget still
  apply; unit cases cover windows and the fake exception.
- **Decision**: FIXED

### F4 — Binary resolution assumes a hoisted platform package

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 2 item 3 `resolveClaudeExecutable`
- **Detail**: `node_modules/@anthropic-ai/` holds only `claude-agent-sdk`; the platform package
  (`claude-agent-sdk-darwin-arm64` locally, linux in the image) lives under `node_modules/.pnpm/`, and the engine
  never passes a path (the SDK finds its own binary). A lookup "from the working directory and its parent" by path
  join would return `null` everywhere, leaving chat permanently `disabled`.
- **Fix**: resolve through `createRequire` from the SDK's real path; unit case in a non-hoisted layout.
- **Decision**: FIXED

### F5 — Phase 3 overloaded

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architectural Fitness
- **Location**: Phases 1–3
- **Detail**: Phase 3 bundled the route, actions, query source + E2E fake, packaging, Docker image build with a new
  smoke check, readiness, `portal-local.sh`, Playwright env and the full E2E gate — the heaviest and least certain
  phase (image-smoke iteration). Phase 2 also carried shell work unrelated to `src/core/chat/`.
- **Fix**: rebalance without a seventh phase: the wrapper marker moves to Phase 1 (same script and test file as the
  backup regexes); the query source + E2E fake move to Phase 2 (pure core code `chatAvailability` depends on). Phase 3
  keeps route, actions, packaging/image smoke, readiness. Split point named in `## Known risks` if its agent still runs
  out of context.
  - Strength: every `deploy/` shell edit in one phase; guard and fake designed together; Phase 3 loses one tdd module.
  - Tradeoff: Phase 1 grows by one small shell feature; Phase 2 by one module.
  - Confidence: MED — sizing is a judgement; the Docker loop is the unknown.
  - Blind spot: real image-smoke iteration count.
- **Decision**: FIXED

### F6 — Product defaults not named in a `[human]` row

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Autonomous decisions; Phase 5 manual
- **Detail**: Budget 30/day, quiet windows, pausing at `allowed_warning`, plain text, no delete, versions disclosure,
  `CHAT_MODEL` and the invented copy are not in the PRD's text. None is clearly wrong against the PRD (FR-006, Business
  Logic Changes), so none is overturned, but only the token decision had a `[human]` row.
- **Fix**: new row 5.7 `[human]` owner confirms the defaults.
- **Decision**: FIXED

### F7 — Fence neutralisers are module-private

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 item 2
- **Detail**: `src/core/summarise/input.ts` `neutralise` / `neutralisePost` are not exported; the plan exported only
  the limits, inviting a copy.
- **Fix**: export them alongside `TRIM_LIMITS`.
- **Decision**: FIXED

### F8 — "Readers never call openDatabase" vs `settleStale` on read

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 reviewer row 1.6; Critical Implementation Details
- **Detail**: `readThread` settles stale `streaming` rows (a write) while the reviewer row forbade readers any
  `openDatabase`. The real invariant is "never create the file".
- **Fix**: row reworded: existence check before any open; only an existing file is opened through the cached handle.
- **Decision**: FIXED

### F9 — Two S-04 follow-ups unmentioned

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: What We're NOT Doing
- **Detail**: `2026-11-08-vps-agent-ops` #1 (one Claude binary) is already satisfied (Dockerfile has no global CLI);
  `2026-11-13-item-browse-and-page` #9 („Wyloguj” at 400 px) triggers on a nav link, which this slice does not add.
- **Fix**: both recorded with their disposition.
- **Decision**: FIXED

### F10 — Chat failures invisible to `ssh ad-ops runs`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5 row 5.6
- **Detail**: The installed `ad-ops-root` `runs` filter allowlists `portal:` words (`request_error`, `db=`, …); the
  plan changes no ops script, so a production `auth`/`error` turn is visible only in the pane.
- **Fix**: recorded under `## Known risks` (no ops change in this slice by plan scope).
- **Decision**: ACCEPTED

Phase shape after triage: 6 phases (3 tdd, 2 impl, 1 e2e); every phase has a correct `Driver:` and `Full e2e in phase
gate:` line (Phases 1–2 `no`: core and shell only; Phase 3 `yes`: Playwright config and readiness spec change;
Phases 4–6 `yes`: rendered UI); the `e2e` phase follows the seam sweep (Phase 5). Progress: 40 rows, criteria ↔ rows
1:1 per phase.

VERDICT: PROCEED — the approach (separate rollback-safe `chat.db`, optional snapshot, marker + windows, guarded E2E fake, chat disabled by default) holds against the code; one critical (Vitest `include`) and five warnings were fixed in plan.md.
