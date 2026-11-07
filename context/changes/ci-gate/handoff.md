# Handoff — `ci-gate` (slice non-roadmap, carved out of F-02)

Written by the `/10x-plan-review ci-gate` step of run `2026-11-07-ci-gate`. Verdict PROCEED (SOUND): 0 critical, 1 warning fixed in `plan.md` (push runs grouped by sha in `concurrency`), 3 observations. The one thing the next agent must not miss: **Phase 1 changes a gate command** — typecheck becomes `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` in profile § 2, `GATE_TYPECHECK` and CI; the workflow's `concurrency.group` must be the sha-grouped form now in the plan's Phase 1 contract.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-gate`, cut from `main` at `e73e5a8` |
| Commits | 4 on top of `main`: identity, research, plan, `docs(ci-gate): przegląd planu` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 18 (`grep -c '^- \[ \]' plan.md`): 16 automated, 2 manual |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-gate/reviews/plan-review.md` | Plan review report: grounding, F1–F4, `VERDICT: PROCEED` |
| `context/changes/ci-gate/plan.md` | F1: Phase 1 contract `concurrency.group` = `${{ github.workflow }}-${{ github.event_name == 'pull_request' && github.ref \|\| github.sha }}`, Critical Implementation Details and Autonomous decisions updated; F2: 1.9 bullet strips ANSI before the grep; F4: new `## Known risks` entry "Linux-only install scripts". Progress titles unchanged |
| `context/changes/ci-gate/plan-brief.md` | Key-decisions concurrency row updated for F1 |
| `context/changes/ci-gate/change.md` | `status: planned → plan_reviewed` |
| `context/changes/ci-gate/handoff.md` | This file |

## 3. Verification

Observed in this step (no code changed, local gate not run):

| Command | Result |
|---|---|
| `gh api repos/<action>/releases` (sandbox disabled) | checkout v7.0.1, setup-node v7.1.0, pnpm/action-setup v6.1.1: the plan's majors exist |
| `gh api …/action.yml?ref=v7` (setup-node), `?ref=v6` (pnpm/action-setup), `?ref=v7` (checkout) | `node-version-file` and `cache` exist in setup-node v7 (`cache` needs pnpm pre-installed → order pnpm/action-setup first is right); pnpm/action-setup v6 `version` optional, reads `package_json_file` (`packageManager`), supports pnpm v12 native exe |
| `CI=true GITHUB_ACTIONS=true node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | `Tests  85 passed (85)`, uncoloured; `grep -Ec 'Tests\s+[0-9]+ passed'` = 1 (baseline 85, +0) |
| Read `scripts/profile.sh` `run_gate`, `scripts/baseline.sh`, `.claude/hooks/end-of-turn.sh` | `bash -c "$cmd"` handles the `&&` typecheck; hook calls `tsc` directly, unaffected; nothing edited |
| Progress↔Phase check | 2 phases, 9+9 rows match bullets, `Driver: impl` and `Full e2e in phase gate: no` on both, no checkboxes in phase blocks |

## 4. Next command

`/10x-implement ci-gate phase 1`

## 5. Open

- Gate-command change: after Phase 1's commit the run contract's typecheck line must read `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` (orchestrator, gates.md implement row).
- Human checklist: 1.9 `[reviewer] (CI at ship)` — workflow `CI` job `gate` `success` on the PR head, ANSI-stripped log matches `Tests\s+[0-9]+ passed` at baseline + delta; 2.9 `[human]` — widen the standing authorisation in profile § 5 or not, after the first green `CI` on `main`.
- Known risk (plan F4): a Linux-only dependency build script not in `pnpm-workspace.yaml` `allowBuilds` would show only in CI's install step.
- Phase 2 writes `context/changes/ci-gate/follow-ups/review-fixes.md` (4 entries, per plan Phase 2 change 3).
- Carried: follow-up "Confirm the server's `better-sqlite3` prebuild" (Trigger: F-02) stays open; PR #5 unmerged (Vitest count at ship may be higher if it merges first).
- ARTIFACT GAP (carried): only one archived change on `main`; the second is in PR #5.

## 6. Autonomous decisions

- **F1 fixed in plan, not deferred.** Chosen: sha-grouped concurrency for push runs. Rejected: Known-risk note only. Why: GitHub cancels an older pending run in the same group even with `cancel-in-progress: false`, which contradicts the plan's "main runs never cancelled" and the ship gate on the merge sha; the fix is one expression. Would change: preflight/ship accepting cancelled runs.
- **F2 hedge added.** Chosen: strip ANSI in the 1.9 check although today's output is uncoloured. Why: costs nothing, prevents a silent mismatch. Would change: nothing.
- **F3 accepted.** Profile § 2 edit is beyond the source's named § 5 edits but needed for a green fresh checkout; safe for `baseline.sh` and the Stop hook. Would change: the maintainer preferring a CI-only typegen step.
- **No sub-agent for codebase verification.** Each risky claim was one `gh api` call or one local command. Would change: claims spanning many modules.
- **Verdict PROCEED.** Would change: a CRITICAL finding (none found).
