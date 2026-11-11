<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Observability fixes (non-roadmap)

- **Plan**: context/changes/observability-fixes/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-11
- **Verdict**: APPROVED (after the fixes in `c3c44dd`)
- **Findings**: 0 critical, 3 warnings (all fixed), 5 observations

Range reviewed: `8eea528..7a7a018` (6 phase commits, 6 docs commits). Fixes from this review: `c3c44dd`. Lessons file:
none exists (`context/foundation/lessons.md` absent).

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS (after F1, F2) |
| Architecture | PASS |
| Pattern Consistency | PASS (after F3) |
| Success Criteria | PASS |

## Suites re-run in this step (not inherited)

| Command | Result |
|---|---|
| `pnpm lint` | clean (before and after `c3c44dd`) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | clean (before and after) |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | at `7a7a018`: 34 files / 650 tests passed = main baseline 33 / 577 + 1 file (`scripts/prod-drift.test.ts`) + 73 tests, matching the phases' report; at `c3c44dd`: 34 / 652 (+2 review tests) |
| `pnpm build` | OK (before and after) |
| shellcheck v0.11.0 (AGENTS.md command; `scripts/prod-drift.sh` now tracked) | exit 0, no output (before and after) |
| actionlint 1.7.7 on ci/deploy/image | exit 0, no output |
| `install-ops.test.sh` in `ubuntu:24.04` | `ALL PASSED` (7 PASS lines) |
| E2E | off in this run (no suite exists) |

## Deliberate breaks re-executed

- Phase 1 break (b): `src/core/youtube/client.ts` `get` calls `describeError(err)` without `redact` → `client.test.ts` stays
  green (34/34). Meta-check: `fail()` redacts the whole message again, so the end result (no key) holds with either layer.
  Second break: `src/core/fatal.ts` `describeError` returns `scrubUserinfo(parts.join(" | "))` without `redact` →
  red: `fatal.test.ts` "applies redact to every part and scrubs userinfo" (`expected 'Error: bad SECRET | …' not to
  contain 'SECRET'`). So the helper's layer is pinned in `fatal.test.ts` and the end result in `client.test.ts`; no new
  test needed. Progress row 1.3 annotated (title kept); the Phase 1 handoff had already recorded it honestly as "STAYED GREEN".
- F1 and F2 tests below were run red before their fixes (test-first) and green after.

## Orchestrator notes

1. Row 1.3 overstated break (b): annotated in Progress; see above.
2. P-5 zero channels: confirmed out of scope. `src/core/config/sources.ts` `schema` has `youtube … .min(1)` and
   `collect.ts` emits one `ChannelReport` per entry, so `0/0 channels ok` cannot be printed; a blogs-only config fails
   validation (exit 2). Follow-up 6 stays as written.
3. Rate-limit stop: `agent.ts` sets `limit` from assistant `rate_limit` or 429 (no retry); `run-summarise.ts` prints
   `stopped: usage or rate limit (…) not_tried=<n>`, exits 1, and saves rows only on `ok`, so untried videos keep no row.
   `[human]` 6.14 stays open.
4. `deploy.yml` surface unchanged vs `8eea528`: name, `on` (status + dispatch input `sha`), `concurrency.group`, job ids
   `build`/`deploy`, both `if:` strings byte-identical, `Verify` step. `decide`: `needs: [build, deploy]`, the pinned
   `always() && (…)` if, `permissions: contents: read`, env-only values, every branch exits 0. `scripts/prod-deploy.sh`
   `deploy_job_ok` still selects only `.jobs[] | select(.name == "deploy")`; a run where only `decide` ran concludes
   success but `deploy_job_ok` stays false, so `wait` keeps polling as before.
5. `scripts/prod-drift.sh` read by hand first: `ssh ad-ops status` plus two `gh api` GETs (no `-X`, `-f`, `--input`), no
   file writes. Run once live (sandbox disabled): `prod-drift: in sync 8eea528449a981ed08d4e936dc34a380a557764b`, exit 0.

## Findings

### F1 — A re-run refused before pending turned a green commit red

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/ci-local.sh `die`
- **Detail**: Phase 4 (F5) made every status-mode `die` after the sha check and before pending post `error: <reason>`.
  A re-run of a commit whose newest `ci-local` is `success`, refused for an infrastructure reason (Docker down, lock held
  by another sha), overwrote that `success` with `error`. `deploy.yml` `Resolve commit SHA` reads the newest `ci-local`
  state on a dispatch, so `scripts/prod-deploy.sh rollback` to such a sha would be refused.
- **Fix**: `die` posts only when `newest_state "$sha"` is not `success`; `newest_state` is also used by `reuse_from` (one
  query, no duplicate). Test `scripts/ci-local.test.ts` "never turns a green commit red…" (red first: one `error` post).
  Header comment and `deploy/README.md` § 11 updated.
- **Decision**: FIXED — c3c44dd

### F2 — `describeError` threw on `undefined`/`null`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/fatal.ts `describeError`
- **Detail**: `causeChain(undefined)` returns `[]`, so `top.name` threw a `TypeError` inside the callers' catch blocks
  (`runTranscripts` per-video catch, `chain.ts` `guarded`, `run-probe-transcripts.ts` `guarded`, `client.ts` `get`) — a
  `throw undefined`/`reject(null)` would escape the very catch Phase 1 added.
- **Fix**: `const [top = level(err), ...causes] = levels;`. Test `fatal.test.ts` "describes a thrown undefined or null…"
  (red first with the `TypeError`).
- **Decision**: FIXED — c3c44dd

### F3 — `prod-drift.sh` depended on the working directory; AGENTS.md parenthetical misplaced

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/prod-drift.sh `gh_get`; AGENTS.md `deploy.yml` line
- **Detail**: gh resolves `{owner}/{repo}` from the cwd; `ci-local.sh` `gh_` runs from `repo_root`, `prod-drift.sh` did not,
  so a run from another directory ended exit 4 with a confusing message. In AGENTS.md "(set since 2026-11-10 …)" sat
  after the `decide` sentence and read as describing `decide`.
- **Fix**: `gh_get` runs gh from `repo_root`; the parenthetical moved back after `DEPLOY_ENABLED`.
- **Decision**: FIXED — c3c44dd

### F4 — Summarise reason text: userinfo scrub only, no total cap, quotes unescaped

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/summarise/agent.ts `oneLine`, `tailSuffix`; run-summarise.ts `reason="…"`
- **Detail**: the CLI stderr tail is bounded (500 printed) but only `scrubUserinfo`ed; the `is_error` reason joins two
  300-capped parts with no total cap (plan: "every reason passes the existing scrub-and-cap"). No code path puts an env
  value in a reason; the risk is third-party CLI text.
- **Fix**: follow-up 24.
- **Decision**: DEFERRED (follow-ups/review-fixes.md #24)

### F5 — `describeError` not adopted at every error-to-text site

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: transcripts/fallback.ts `probeFallback`/`fetchFallback` catches; `openDatabase` catches in run-transcripts.ts / run-summarise.ts; run-add-source.ts; collect.ts
- **Detail**: outside the plan's file list, so not drift; these still print `err.message` only.
- **Fix**: follow-up 26.
- **Decision**: DEFERRED (#26)

### F6 — Chain detail can now be ~302 chars

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/transcripts/chain.ts `HALF_MAX`
- **Detail**: per-half cap (150) as planned (T-8); the joined `primary: …; fallback: …` is no longer capped at 200. The
  column has no length limit; intended by the plan.
- **Decision**: ACCEPTED

### F7 — Weak `403` grep in the image smoke

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/image-smoke.sh CONNECT-403 check
- **Detail**: counts `403` anywhere on a row (`ms=1403` matches). The `Request was cancelled` count beside it stays strict.
- **Decision**: DEFERRED (#25)

### F8 — Rate-limit pattern and RANK keep a removed video retrying

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architecture
- **Location**: src/core/transcripts/fallback.ts `RATE_LIMITED`; chain.ts `RANK`
- **Detail**: intended (TR-1): a block on either mechanism keeps the video waiting. A truly gone video that the other
  mechanism reports blocked retries forever and can feed `BLOCKED_STREAK_LIMIT`. Already in plan Known risks and
  follow-ups 21/23 (S-08 attempt limit). The `try again later` text matches yt-dlp's own rate-limit wording; a removed
  video's text ("removed by the uploader") does not contain it.
- **Decision**: ACCEPTED (follow-up 23)

## Manual rows

- Ticked by this review: 1.5, 2.7, 3.5 (evidence in Progress).
- `[reviewer] (CI at ship)` left open for the ship step, each naming a job and a line seen in
  `scripts/ci-local.sh --log 9be61461c069c850d85bb6e8dd90f7d906380cfd <job>`: 2.6 `image` (`PASS: probe-transcripts
  through a fake proxy: …` and `ALL PASSED`, both seen); 4.6 `gate` (old header `::: typegen + tsc` seen; new
  `gate.sh` prints `::: typegen` and `::: tsc`); 5.7 `ops-check` (`PASS: ad-deploy deploy reads the token from stdin
  through sudo`, `ALL PASSED`, both seen); 6.9 `gate` (`Test Files 33 passed (33)` seen, with ANSI codes the regex spans).
- 6.10 `[reviewer]` own ship: open (needs the merge).
- `[human]` 5.8, 6.11 (live result above: in sync, exit 0; the profile decision remains), 6.12, 6.13, 6.14: open.

## Hooks

No hook bypass: `.claude/settings.json` untouched, no `--no-verify`; the PostToolUse `related-tests.sh` hook reported the
deliberate red `fatal.test.ts` case, fixed before the commit.

MERGE: CLEAR — no open CRITICAL, all automated criteria met and every suite green at c3c44dd (34 files / 652 tests); the three warnings were fixed, observations deferred with triggers.
