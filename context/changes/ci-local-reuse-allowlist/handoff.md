# Handoff — `ci-local-reuse-allowlist` (slice fix, non-roadmap)

Written by the `/10x-plan-review` step of run `2026-11-08-reuse-allowlist`: verdict PROCEED (SOUND, 0 critical,
1 warning fixed, 3 observations). No product code touched yet. The next agent drives Phase 1 test-first and must keep
the reason strings `same tree` / `only context/ changed` unchanged and the `=~` RHS in `reuse_from` unquoted.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local-reuse-allowlist`, cut from `main` at `676f1db` |
| Commits | 4 on the branch: change identity, research, plan, `docs(ci-local-reuse-allowlist): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 10 (7 Automated, 3 Manual) |
| Working tree | clean after the commit (expected) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-local-reuse-allowlist/reviews/plan-review.md` | Plan review report (F1 WARNING fixed, F2–F4 observations), ends `VERDICT: PROCEED` |
| `context/changes/ci-local-reuse-allowlist/plan.md` | Row 1.9 (Manual Verification) justification corrected; new `## Known risks` section |
| `context/changes/ci-local-reuse-allowlist/change.md` | Frontmatter `status: planned` → `plan_reviewed` |
| `context/changes/ci-local-reuse-allowlist/handoff.md` | This handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/ci-local-reuse-allowlist` |
| Read `scripts/ci-local.sh` `reuse_from`, header "Reuse", `ALL_JOBS`, `finish` | deny regex `\.(ts\|tsx\|js\|jsx\|mjs\|cjs)$` confirmed; success description `"$passed passed (N min)"` with `passed` in `ALL_JOBS` order → row 1.9 regex `^gate ops-check image passed \([0-9]+ min\)$` is produced |
| Read `scripts/ci-local.test.ts` `describe("reuse of a green parent")` | `it.each` "runs the job when %s" has `src/a.md`, `context/x.ts`; `.md` reuse test present — matches plan |
| `rg -n "mjs \.cjs\|\.cjs\)\|niebędących kodem\|that are not code" scripts deploy` | 2 hits today (script header, `deploy/README.md` § 11 **Reuse**) — exactly the lines Phase 1 rewrites |
| `git grep` for reuse wording outside archive/this change | only `deploy/README.md` § 11 and the profile's "reuse allowed" (unaffected) |
| `git grep Trigger:` in `context/archive/*/follow-ups/review-fixes.md` | none names this change or the reuse filter |
| `git ls-files context` extensions | 65 `md`, 1 `env` — allow list matches |
| Local gate | not run: docs-only step (baseline on `main` at `676f1db`: 276 tests in 16 files, inherited, unverified) |

## 4. Next command

`/10x-tdd ci-local-reuse-allowlist phase 1`

## 5. Open

- Phase 1 delta expected: +6 tests (+5 "runs the job" rows: `.mts`, `.cts`, `.json`, `context/README`,
  `context/notes.md.mts`; +1 `.env` reuse), +0 files. The `.env` test is green before the fix (a guard, not a red row).
- New wording must not reuse the phrases the seam sweep forbids (`niebędących kodem`, `that are not code`) — state the
  allow list positively (plan review F2).
- Known risk (plan.md `## Known risks`): the ship row's full-run description holds only because the head's parents carry
  no `ci-local` status; run `CI_RUN_CMD` only on the PR head.
- Manual Progress rows (checklist): 1.8 `[reviewer]` `reuse_from` and both wordings agree; 1.9 `[reviewer] (CI at ship)`
  PR head `ci-local` description `^gate ops-check image passed \([0-9]+ min\)$`; 1.10 `[human]` acknowledge the narrower
  reuse rule.
- Out of scope: audit F2–F13 (incl. F11 in `reuse_from`); archived ci-local plan text is not edited.

## 6. Autonomous decisions

- No triage questions (contract rule 1): WARNING F1 fixed in plan.md (obvious, wording-only); observations F2–F4 recorded
  in the report only. Would change if the impl-review disagrees with the Known-risks framing.
- Deep mode without the skill's verification sub-agent: the risky claims (deny regex, test block, description format,
  blast radius) are four greps on two files, verified inline. Would change for a plan touching more than one module.
- Verdict SOUND/PROCEED rather than REVISE: the only warning is a justification sentence, not behaviour. Would change if
  the ship step's CI command reused on the head.
- Row 1.9 kept its regex (not widened to also accept `reused (…)`): the contract requires a full run on the PR head.
