<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Local CI on the Mac (`ci-local`)

- **Plan**: context/changes/ci-local/plan.md
- **Mode**: Deep (claims checked against the code inline; no sub-agent — the risky claims were few and file-local)
- **Date**: 2026-11-08
- **Verdict**: REVISE → SOUND after the fixes below (applied to plan.md in this step)
- **Findings**: 2 critical, 1 warning, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS (after F2) |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F3 fixed; F4, F5 recorded) |
| Plan Completeness | FAIL → PASS (F1, F2 fixed) |

## Grounding

Grounding: 7/7 paths ✓ (`scripts/image-smoke.sh`, `.github/workflows/ci.yml`, `.github/workflows/image.yml`, `vitest.config.ts`, `.nvmrc` = 22, `.gitignore` `.ci-local/`, `deploy/README.md` § 1/§ 6/§ 10 "Koszty"), 6/6 symbols ✓ (`CI_STATUS_CONTEXT`/`CI_RUN_CMD`/`CI_LOG_CMD` in `autonomous-run.env` and `profile.sh`; `ci-status.sh` reads the newest status of the context; `preflight.sh` FAILs on run-cmd without context; `publish` `needs: ops-check` only), brief↔plan ✓ (brief updated to 4 phases).

Checked against the code (not the plan's word):

- **Isolation from CoiledSpring.** Its local CI script filters exactly `label=ci-local` (key), `label=ci-local.run=<run>`, `reference=ci-local-app:*`; lock `~/.cache/ci-local.lock`; temp `ci-local.XXXXXX`; its only `docker image prune` runs inside its own dind (job `image.sh`), not on the host daemon; its `deploy-local.sh` prunes nothing. The plan's `ad-ci-<run>-*` names, label keys `ad-ci-local`/`ad-ci-local.run`, image `ad-ci-app:<run>`, lock `~/.cache/ad-ci-local.lock`, temp `ad-ci.XXXXXX` are disjoint in both directions. `scripts/image-smoke.sh` runs bare unlabelled `docker run --rm` containers — covered by the `ancestor=ad-ci-app:<run>` cleanup; CoiledSpring never filters unlabelled containers. Shared base tags: `--platform` only on our own `buildx … -t ad-ci-app:<run>`; installer/runner/shellcheck native, pull-only-when-absent; tag invariant check per real run. ✓
- **Derived shellcheck list.** `git ls-files 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root` today prints exactly the 7 files of `image.yml`'s hard-coded list. ✓
- **Ship can get a green `ci-local`.** Ship prompt (skill `step-prompts.md` sub-steps 3 and 5) pushes, then runs `CI_RUN_CMD` on the PR head (the script's commit-known check passes after the push; first head is a full run because no parent carries a status), ticks the `(CI at ship)` row, pushes `docs: dowody z CI` (Markdown under `context/` → reuse `only context/ changed`, allowed by the row's regex), merges, `git pull --ff-only` (merge sha local), runs `CI_RUN_CMD` on the merge sha — reuse `same tree` over the PR-head parent (reuse loops all parents). The profile slots are on the branch from Phase 4, which is what `profile.sh` reads from the checkout. ✓
- **Workflows stay dispatchable; `Image` publish path.** `ci.yml` keeps `gate` under `workflow_dispatch`; `image.yml` dispatch on `main` passes `ops-check`'s main-only guard and `publish` (`needs: ops-check`, `if:` true for dispatch) builds, smokes, pushes. Coherent, once F3 is fixed.
- **Status patterns.** Success `gate ops-check image passed (<N> min)` and reuse `green on <12-hex>, reused (same tree|only context/ changed)` match the 4.11 regexes; descriptions ≤ 140 chars.
- **Follow-ups whose Trigger names this change**: ci-gate "Widen the standing authorisation" (`Trigger: first green CI run on main`) — included (Phase 4 follow-up 3 closes it at archive; profile § 5 rewrite). ci-gate "Google Fonts fetched at build" — deferral justified (not caused by this change; stays checkable through `--log <sha> gate`). ✓
- **Departures from the maintainer's decision**: reuse narrowing → `[human]` row 4.13 present. `--full`/`--jobs`, keeping `publish` on dispatch, and pinning `Image`'s shellcheck are additive and consistent with the source ("no GHCR publish on push"). ✓
- **Phase lines**: every phase has `Driver:` (1–3 `tdd`: script/functions absent, stub tests can lead; 4 `impl`: config/docs) and `Full e2e in phase gate: no` (E2E=off). ✓ Progress ↔ criteria one-to-one after renumbering (P1 8+1, P2 4+1, P3 6+1, P4 9+4).

## Findings

### F1 — Phase 1 too large for one fresh TDD agent

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Phase 1 (original)
- **Detail**: Original Phase 1 carried nearly the whole script contract — args/exit codes, `--log`, lock, sweep/cleanup, `gate` runner, the full status sequence with retry and `error`, commit-known check, `CI_LOCAL_CONTEXT`, the reuse predicate with 6 cases, ~30 test cases red→green, a first ~1.1 GB `node:22-bookworm` pull, two multi-minute real runs and three deliberate breaks. The reference it mirrors is 480 + 462 lines. The plan itself named the split as its "would change it" condition and flagged Phase 1 as the largest phase.
- **Fix**: Split: Phase 1 = frame + basic status (pending → success/failure) + `gate` + isolation + real run (still a runnable vertical); new Phase 2 = status hardening (commit-known exit 2, `finish` retry, `error` after pending, `CI_LOCAL_CONTEXT`, `--full`) + reuse predicate, stub-only, no Docker; old Phases 2/3 → 3/4. Progress renumbered; brief updated.
- **Decision**: FIXED

### F2 — Merge-sha `(CI at ship)` row can never be ticked

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 3 (original) Manual, Progress row 3.12
- **Detail**: The ship prompt ticks `(CI at ship)` rows in sub-step 3, before the merge; the merge sha exists only after `gh pr merge`, when no commit may be added to the branch and pushing to `main` is forbidden. The ship gate (`references/gates.md`) requires "no open `[reviewer]` row in the archived plan" → the row would fail the ship gate. The gate already checks `ci-status.sh <merge sha>` itself.
- **Fix**: Row removed; Testing Strategy states that the merge sha's green `ci-local` is produced by ship sub-step 5 and checked by the orchestrator's ship gate. Rows renumbered (now 4.11 head, 4.12/4.13 `[human]`).
- **Decision**: FIXED

### F3 — `Image` dispatch would lint the new scripts with an unproven shellcheck, and `$(…)` fails actionlint

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 (original 3) §2 Workflow `Image`
- **Detail**: The plan pointed `ops-check` at `shellcheck $(git ls-files …)` — the runner's apt shellcheck (older than the `v0.11.0` every local proof uses), never run on `ci-local.sh` because nothing runs Actions before the merge; a red `ops-check` blocks `publish`, the only GHCR path until F-02. Unquoted `$(…)` in a `run:` block is also what actionlint's embedded shellcheck flags (SC2046), so row 4.2 "actionlint clean" would likely fail (not executed here: Docker call denied in this step).
- **Fix**: `git ls-files -z … | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` — same linter version and same file set as the script.
- **Decision**: FIXED

### F4 — Ship sub-step 5 runs `PROD_CURRENT_SHA_CMD` against a "No server contact" run

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Known risks (added)
- **Detail**: Profile sets `PROD_CURRENT_SHA_CMD="scripts/prod-current-sha.sh"` (`ssh ad-ops`, read-only); the ship prompt runs it before each merge; the contract's run notes say "No server contact". Orchestrator/ship decision, not a plan defect.
- **Fix**: Recorded in Known risks and handoff §5.
- **Decision**: ACCEPTED

### F5 — Archived vps-agent-ops `[human] (post-merge)` row assumes `workflow_run`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Known risks (added)
- **Detail**: That open human row expects `Image` "triggered by `workflow_run` on `main`"; after Phase 4 a new image needs `gh workflow run Image --ref main`. Archived plans are not edited.
- **Fix**: Ship step names it in the PR body's "for the product owner" section.
- **Decision**: ACCEPTED

### F6 — New Phase 2 has no real run

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 (new)
- **Detail**: Reuse makes no Docker call and the frame's Docker path is unchanged, so stubs suffice; the new cases first run under bash 5 inside the `gate` container during Phase 3's full real run.
- **Fix**: Recorded in Known risks; Phase 2 implementation note says to re-run Phase 1's real run if it touches the Docker path.
- **Decision**: ACCEPTED

VERDICT: PROCEED — isolation, ship-status path and workflow publish path verified against the code; Phase 1 split, the untickable merge-sha row removed, and `Image`'s shellcheck pinned in plan.md.
