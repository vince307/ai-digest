# Handoff — `ci-local` (slice fix:ci-local)

The `/10x-plan-review` step wrote this: verdict PROCEED, and the plan now has **4 phases** (Phase 1 split: status hardening + reuse moved to a new stub-only Phase 2). The next agent (Phase 1, `tdd`) builds only the frame, lock, cleanup, basic status (pending → success/failure) and job `gate` — no reuse, no retry, no commit-known check, no `--full` (those are Phase 2) — and must never let a Docker object match CoiledSpring's names or put `--platform` on a shared base image.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local` (cut from `main` at `53c7bb4`) |
| Commits | 4 on this branch: change identity, research, plan, `docs(ci-local): plan review` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`; P1 9, P2 5, P3 7, P4 13) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-local/reviews/plan-review.md` | review report: 2 CRITICAL, 1 WARNING, 3 OBSERVATION, all triaged; ends `VERDICT: PROCEED — …` |
| `context/changes/ci-local/plan.md` | Phase 1 narrowed; new Phase 2 "Status hardening and reuse"; old 2/3 → 3/4; merge-sha `(CI at ship)` row removed (now prose in Testing Strategy); `Image` shellcheck step pinned to `koalaman/shellcheck:v0.11.0` via `git ls-files -z … \| xargs -0`; 3 Known risks added; Progress renumbered |
| `context/changes/ci-local/plan-brief.md` | phase table and effort updated to 4 phases |
| `context/changes/ci-local/change.md` | `status: plan_reviewed` |
| `context/changes/ci-local/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/ci-local` |
| `git ls-files 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root` | the 7 files of `image.yml`'s hard-coded list (derivation claim holds) |
| grep of CoiledSpring's local CI script (read-only) for `filter`/`prune`/`lock`/`label` | filters `label=ci-local`, `label=ci-local.run=…`, `reference=ci-local-app:*`; lock `~/.cache/ci-local.lock`; temp `ci-local.XXXXXX`; `docker image prune` only inside its dind job → disjoint from `ad-ci-*` |
| `image.yml` read | `publish` `needs: ops-check` only, `if:` true on dispatch → dispatch-on-`main` publish path coherent |
| skill `step-prompts.md` ship sub-steps 3/5, `gates.md` ship row, `ci-status.sh` | PR head full run → reuse on `docs: dowody z CI` head → merge sha reuse `same tree`; `(CI at ship)` ticks happen pre-merge (basis for F2) |
| Progress ↔ criteria count | P1 8+1, P2 4+1, P3 6+1, P4 9+4 — one-to-one; every phase has `Driver:` and `Full e2e in phase gate: no` |
| actionlint on an unquoted `$(git ls-files …)` `run:` line | NOT run: the Docker call was denied in this step; F3's SC2046 concern is inferred, the fix avoids it either way |
| lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline in contract: 225 tests in 15 files) |

## 4. Next command

`/10x-tdd ci-local phase 1`

## 5. Open

- Known risks (plan "Known risks"): `$TMPDIR` file sharing (Phase 3 proves); `buildx --platform` vs base tags (tag invariant check); bootstrap; **ship sub-step 5 runs `PROD_CURRENT_SHA_CMD` (`ssh ad-ops`, read-only) while the contract says "No server contact" — orchestrator decides at ship**; archived `context/archive/2026-11-08-vps-agent-ops/plan.md` `[human] (post-merge)` row assumes `workflow_run` → name it in the PR body's "for the product owner" section; Phase 2 cases first run under bash 5 in Phase 3's real run.
- Manual rows (human checklist): 4.12 [human] optional `scripts/ci-local.sh *` in `sandbox.excludedCommands`; 4.13 [human] acknowledge the narrowed reuse rule. Reviewer rows 1.9, 2.5, 3.7, 4.10; ship row 4.11 `[reviewer] (CI at ship)` (PR head `ci-local` `success`, description regex in plan Phase 4). The merge sha's green status is checked by the ship gate (`ci-status.sh <merge sha>`), not by a row.
- Follow-ups: Phase 4 writes `context/changes/ci-local/follow-ups/review-fixes.md` (F-02 image delivery; test-plan refresh; close ci-gate "Widen the standing authorisation" at archive). ci-gate "Google Fonts fetched at build" stays open, checkable via `scripts/ci-local.sh --log <sha> gate`.

## 6. Autonomous decisions

- **Split Phase 1** (F1). Chosen: frame + basic status + `gate` in Phase 1; status hardening + reuse in a new stub-only Phase 2. Rejected: keeping 3 phases; splitting frame from `gate` (would leave Phase 1 with no runnable job). Why: original Phase 1 held ~all of a 480+462-line reference contract plus two real Docker runs and three breaks; the plan named this split as its own "would change it". Would change it: a Phase 1 agent finishing with large context headroom (then later slices may plan coarser).
- **Remove the merge-sha `(CI at ship)` row** (F2). Chosen: prose + the orchestrator's ship gate. Rejected: `[human]` row (the gate already checks it automatically). Why: rows are ticked pre-merge; an open `[reviewer]` row fails the ship gate. Would change it: a ship prompt that ticks rows after the merge.
- **Pin `Image`'s shellcheck to `v0.11.0` with `xargs -0`** (F3). Rejected: the runner's apt shellcheck with `$(…)`. Why: unproven version on new scripts would block `publish`; unquoted `$(…)` trips actionlint's SC2046. Would change it: the maintainer preferring no Docker in `ops-check`.
- **No sub-agent** for the deep check: the risky claims were few and file-local; checked inline. No `AskUserQuestion`; triage decided per contract (CRITICAL fixed, WARNING fixed, OBSERVATIONs recorded).
