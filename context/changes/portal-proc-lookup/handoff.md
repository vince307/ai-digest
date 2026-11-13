# Handoff — `portal-proc-lookup` (slice fix:portal-proc-lookup)

Written by the `/10x-plan-review` step of run `2026-11-13-obsfix-s01`: the plan is reviewed (PROCEED) and three fixes are applied to `plan.md`; nothing is implemented. The next agent must keep the lookup free of any cmdline/comm/exe read (only `/proc/<pid>/stat` ppid after the LAST `)`), keep `health_js` byte-identical between wrapper and smoke, and use the hostile comm `x) S 1 ` exactly (otherwise the first-paren break row 1.3 proves nothing).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-proc-lookup`, cut from `main` at `0daa4b2` |
| Commits | 4 on top of `0daa4b2` (`e806a02` identity, `d564de9` research, `8891699` plan, this plan-review commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 15 (`grep -c '^- \[ \]' plan.md`; row 2.10 removed by review F1) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-proc-lookup/reviews/plan-review.md` | review report: 1 critical, 2 warnings, 2 observations, all triaged; ends `VERDICT: PROCEED — …` |
| `context/changes/portal-proc-lookup/plan.md` | F1: Phase 2 bullet and Progress row 2.10 `(Deploy at ship)` removed, new "### Ship-time proof (not a Progress row)", decision D8; F2: hostile comm fixed to `x) S 1 `, "Harness traps" bullet in Critical Implementation Details; F3: scope check `git diff --name-only main...HEAD` |
| `context/changes/portal-proc-lookup/change.md` | `status: plan_reviewed` |
| `context/changes/portal-proc-lookup/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `grep -n health_js\|stop_js\|--init` in wrapper and smoke | both `health_js` read `/proc/<d>/cmdline` with `a[a.length-2]==="server.js"`; `stop_js` same; `--init` in `PORTAL_FLAGS` and `portal_flags` — matches the plan's Current State |
| `grep` of `deploy/systemd/ai-digest-run.test.ts` describe `ai-digest-run portal` | equality test extracts `/health_js='([^']*)'/`; the two grep tests pin `server.js` — the ones the plan rewrites |
| `.github/workflows/deploy.yml` job `build` | status-triggered runs always execute `Smoke` before `Push` (existing-image skip is dispatch-only); `deploy` `needs: build` — basis of F1 |
| `references/gates.md` impl-review / ship rows, `references/step-prompts.md` archive + ship | only `(CI at ship)` `[reviewer]` rows may stay open; archive precedes merge; nothing committed on main — basis of F1 |
| `git grep` seam regex on `deploy scripts AGENTS.md` | hits only the lines the plan rewrites |
| `grep -rn 'Trigger:.*image-smoke'` in archived follow-ups | #14, #25, #7 — all closed by digest-email-delivery |
| Success Criteria ↔ Progress | Phase 1: 6 ↔ 6, Phase 2: 9 ↔ 9 |

Docs-only step: lint, typecheck, Vitest, build, smoke not run (no code changed).

## 4. Next command

`/10x-tdd portal-proc-lookup phase 1`

## 5. Open

- Native amd64 is proved only at ship sub-step 6: `scripts/prod-deploy.sh wait <merge sha>` exit 0 (its `deploy` job needs `build`, whose `Smoke` runs `scripts/image-smoke.sh`); the ship report should quote the `build` `Smoke` PASS lines. `main` stays undeployable until then; production on `d2e4ab3` (inherited, not observed).
- CI-at-ship rows 2.7–2.9 (ci-local `image`, `ops-check`, `gate` on the PR head).
- Residual risk: an orphaned probe reparented to docker-init also has ppid 1 (`health_js` kills it too; `stop_js` fails with `matched=…`).
- Human: the hung-server drill after runbook § 16 stays row 4.11 of the archived `portal-backup-watch` plan; Phase 2 changes its text in `deploy/README.md` § 16 "Nadzór portalu".
- Archived `portal-backup-watch` impl-review F1 ("natively the cmdline is `node server.js`") is wrong; corrected in `change.md`, archive not edited.

## 6. Autonomous decisions

- F1: removed row 2.10 instead of retagging it `(CI at ship)`. Rejected: retagging (still unprovable before the archive merges; the Deploy runs after the merge and the ship step commits nothing on main) and a `[human]` row (the check is automatic in `DEPLOY_CMD`). Why: the ship step's sub-step 6 already blocks on a failed native smoke. Would change: the skill gaining a post-merge tick step.
- F2, F3 fixed in place (obvious, LOW impact); no `## Known risks` section needed.
- Verdict PROCEED, not RETHINK: the criterion is sound on all observed trees and transfers to native amd64. Would change: research's process tables being wrong about ppid 0 for exec'd shells.
- Deep review done inline without a sub-agent: four files, every risky claim checkable by grep. Would change: a wider blast radius.
- No `[human]` row: no PRD product decision in the plan.
