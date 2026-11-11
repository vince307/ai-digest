<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Observability fixes (non-roadmap)

- **Plan**: `context/changes/observability-fixes/plan.md`
- **Mode**: Deep (claims checked inline against the code on `feat/observability-fixes` at `abfc4f4`; no sub-agent)
- **Date**: 2026-11-11
- **Verdict**: SOUND after triage (REVISE before: five targeted warnings, no critical)
- **Findings**: 0 critical, 5 warnings, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F2) |
| Blind Spots | WARNING (F1, F3, F4) |
| Plan Completeness | WARNING (F5) |

## Grounding

18/18 paths ✓ (`fatal.ts`, `cli.ts`, `feed-check.ts`, `youtube/client.ts`, `transcripts/{chain,fallback,primary,doc-shaped-samples}.ts`,
`summarise/agent.ts`, `db/summaries.ts`, `scripts/ci-local{.sh,/gate.sh}`, `deploy/ops/ad-deploy-root`, `ad-deploy.test.ts`,
`deploy-workflow.test.ts`, `prod-verify.test.ts`, `prod-common.sh`, `fatal.test.ts`); symbols ✓: `fatalLine` message-only
with `scrubUserinfo`; `cli.ts` has no `process.on`; `collect.ts` returns `truncated`; `sourcesSchema` `min(1)`;
`client.test.ts` `expectNoKey` asserts `"cause" in e` false; `chain.ts` `RANK` unavailable 4 > blocked 3; `fallback.ts`
`BLOCKED` before `UNAVAILABLE`, no rate-limit pattern; `agent.ts` `attempt` never reads `is_error`, no `stderr` option;
`run-summarise.ts` auth stop `ok === 0 ? 2 : 1`, `FAILURE_STREAK_LIMIT = 3`; `gate.sh` `typegen && tsc`, same in
`ci.yml`; `ci-local.sh` `die "GitHub does not know $sha: push it first" 2`, `recover_dead` single `post_status_to … 2>/dev/null`,
takeover `kill -0` only; `ad-deploy-root` login/pull `>/dev/null 2>&1 || die`, smoke "better-sqlite3 does not load", trap
`audit "result exit=$rc …"`; `deploy-workflow.test.ts` pins `BUILD_IF`/`DEPLOY_IF`/`GROUP`/job set and the token-pipe regex;
`prod-deploy.sh` `deploy_job_ok` selects the job named `deploy`. New symbols all absent (`describeError`,
`installFatalHandlers`, `RATE_LIMITED`, `degraded=`, `no_transcript`, `not_tried`, `is_error`, orphan record,
`scripts/prod-drift.sh`, `decide`). brief↔plan ✓ (six phases, all `tdd`, same decisions). Progress↔Phase ✓ (5/7/5/6/8/14
rows, one `## Progress`, no checkboxes in phase bodies). Every phase has `Driver:` and `Full e2e in phase gate: no`.
No IP, port or host of the Pi/server in the plan.

## Step-prompt checks

- **Drivers**: `tdd` correct for all six (no implementation exists; each has a failing test that can lead). No `e2e`.
  Phase 6 workflow half: extract-and-run is practical for a fresh agent — the YAML is already parsed in
  `deploy-workflow.test.ts`, the existing test forbids `${{` in every `run:` so step bodies take all input via `env:`,
  and Actions runs an unspecified `shell:` as `bash -e {0}`; the harness recipe is now written into the Phase 6 contract.
  Kept `tdd`.
- **deploy.yml backward-compatible surface**: the plan pins name, `sha` input, `on` keys, job ids `build`/`deploy`, both
  `if:` strings, `concurrency.group`, `Verify` keys, `deploy.needs = build`; `decide` is additive and always exits 0;
  `prod-deploy.sh wait`/`rollback` read the `deploy` job and the run conclusion, so a run whose deploy is skipped still
  waits/fails exactly as today. The token-pipe regex still matches with ` || rc=$?` appended. Phase 5 keeps exit codes
  and `cmd_status`; the only test reading `result exit=` is `ad-ops.test.ts` (other script). ✓
- **PRD vs. rate-limit stop** ([human] 6.14): upheld, see O2.
- **Follow-ups whose trigger fires**: none names this slice by id; `2026-11-10-video-verdict-summary` #8 fires by path
  ("next edit of `src/core/summarise/`", Phase 3) and was not handled → F1. `transcript-home-proxy` #6,
  `video-transcripts` #10 and #12 are done by this plan but not closed → F1. C3 (`ci-local-pending-recovery`) is a
  `[human]` row ✓.
- **Phase shape**: six phases, each one harness and independently green; Phase 6 is the heaviest → O1 (cut pre-decided).

## Findings

### F1 — Fired and fulfilled follow-ups not recorded

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 6 § 4 Follow-ups
- **Detail**: `context/archive/2026-11-10-video-verdict-summary/follow-ups/review-fixes.md` #8 has `Trigger: S-05 … or the next
  edit of src/core/summarise/`; Phase 3 edits `src/core/summarise/agent.ts`, so the trigger fires with no inclusion or
  deferral. `2026-11-09-transcript-home-proxy` #6 (fatal scrub), `2026-11-10-video-transcripts` #10 (batch exception
  half) and #12 (chain cap) are delivered by Phases 1–2 but would stay listed as open.
- **Fix**: Phase 6 § 4 adds a `## Closed or carried from earlier slices` section (no new `Trigger:` line; count stays 23)
  closing #6, #12 and #10's exception half, and carrying verdict-summary #8 to S-05 with the reason (input/store
  hardening, not observability); one `Closed`/`Carried` line in each archived file; scope check widened to those files.
- **Decision**: FIXED

### F2 — `describeError` format conflicts with the pinned primary detail

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Critical Implementation Details; Phase 2 `primary.ts` `errorDetail`; Phase 6 seam sweep
- **Detail**: `describeError` prints `name: message …`, but `primary.test.ts` pins `toBe("fetch failed: Request was cancelled.")`
  and `image-smoke.sh`/`proxy.test.ts`/`deploy/README.md` § 12 need that exact substring; the seam sweep forbids a second
  walker in `primary.ts`. Reusing `describeError` verbatim would yield `TypeError: fetch failed …` and break them; a
  private walker would fail the sweep.
- **Fix**: `fatal.ts` exports one cause walker; `describeError` and `errorDetail` are two formatters over it (no name prefix
  in `errorDetail`). Written into Critical Implementation Details.
- **Decision**: FIXED

### F3 — `decide` would warn on every PR-branch CI success

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 6 § 2 Workflow
- **Detail**: `scripts/ci-local.sh` posts `ci-local` success on PR head shas too; with `decide.if` lacking the
  `event.sha == github.sha` clause, every PR CI run reaches "not the head of main". The contract left the level open
  (`::notice::`/`::warning::`), inviting warning noise that would bury D-2's real warning.
- **Fix**: `::warning::` only for `DEPLOY_ENABLED` not `true` and failed/cancelled build/deploy; "not the head of main" is
  `::notice::`.
- **Decision**: FIXED

### F4 — D-11 fix would call an unknown sha an API outage

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 6 § 2 `Resolve commit SHA`
- **Detail**: `gh api …/compare/$SHA...main` for a sha GitHub does not have exits 1 (HTTP 404). With
  `|| { echo "::error::GitHub API compare failed"; exit 1; }` a typo'd rollback sha reads as "API failed" — the inverse of D-11.
- **Fix**: capture gh's stderr and print its first line in the `::error::` (`… failed: <gh line>`).
- **Decision**: FIXED

### F5 — `no_transcript=` placement ambiguous

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 § 2 Contract
- **Detail**: `run-summarise.ts` prints two `summarise:` lines (`<n> videos waiting` and `ok=N failed=N`); "on the `summarise:`
  line (also on the empty-batch path, after `No videos waiting…`)" names neither and implied a new line after the text the
  image smoke greps.
- **Fix**: append to the opening `summarise: <n> videos waiting` line on both paths; closing line unchanged.
- **Decision**: FIXED

### O1 — Phase 6 is the heaviest phase

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Lean Execution
- **Location**: Phase 6
- **Detail**: workflow + extract-and-run tests, `prod-drift.sh` + test, two docs, 23-entry follow-ups, seam sweep. Feasible for
  one fresh agent but near the budget; merging into Phase 5 or splitting into a seventh phase is worse (7 > intended 5–6;
  Phase 5 is a different harness).
- **Fix**: recorded in Known risks: pre-decided cut after 6.1–6.4 with `NEEDS_CONTINUATION`.
- **Decision**: RECORDED

### O2 — Rate-limit stop vs PRD "Błąd pojedynczej pozycji nie zatrzymuje runu"

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: End-State Alignment
- **Location**: Phase 3; Autonomous decisions "SU-1 limits"; Progress 6.14
- **Detail**: Not overturned. A 429/usage limit is account-wide, not a single item's error; the stop ends only the
  `summarise` batch, not the digest (a separate step in S-05/S-07); untried videos keep no row and retry next run
  (FR-013); the existing S-04 streak stop already ends the batch after 3 failures with the same exit 1. `[human]` row 6.14
  names the decision; the reading is now spelled out in Autonomous decisions.
- **Decision**: RECORDED

### O3 — `Error:` prefix on plain fatal lines

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1
- **Detail**: CLI-spawn tests (`run-fetch.test.ts`, `run-add-source.test.ts`, `run-transcripts.test.ts`) and `image-smoke.sh`
  match fatal text with `toContain`/`case *…*`, so the prefix breaks nothing; noted in Known risks.
- **Decision**: RECORDED

### O4 — Lock-takeover race adjacent to C2

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4
- **Detail**: `2026-11-08-ci-local` follow-up "Harden the signal and lock windows" (empty pid between `mkdir` and the pid
  write) sits on the code C2 edits; its trigger has not fired. Noted in Known risks.
- **Decision**: RECORDED

### O5 — Phase 6 driver `tdd` confirmed

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 6 Driver
- **Detail**: Practical (see Step-prompt checks); harness recipe added to the Phase 6 contract so the fresh agent does not
  have to derive it. Fallback `tdd → impl` per step recorded in Autonomous decisions.
- **Decision**: RECORDED

## Triage summary

Fixed: F1, F2, F3, F4, F5 (5) · Recorded: O1–O5 (5) · Verdict after fixes: SOUND.

VERDICT: PROCEED — approach sound, drivers right (tdd ×6), deploy.yml surface preserved, five low-impact warnings fixed in plan.md
