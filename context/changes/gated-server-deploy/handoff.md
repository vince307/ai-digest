# Handoff — `gated-server-deploy` (slice F-02)

Written by the `/10x-plan-review` step of run `2026-11-09-f02-f03`. Verdict PROCEED; plan.md was revised in place (concurrency key, no `${{` in `run:`, dispatch needs `ci-local` `success`, trust-model risk). The next agent must not let any phase dispatch the workflow, write secrets/variables or touch the server: the gate is proven statically only, and every server/secret step is a `[human]` row.

## 1. State

| | |
|---|---|
| Branch | `feat/gated-server-deploy`, cut from `main` at `8951b9a` |
| Commits | 4 on top of `main` (identity, research, plan, `docs(gated-server-deploy): plan review`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 38 (`grep -c '^- \[ \]' plan.md`); 9 `[human]`, 6 `[reviewer]` — none ticked |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/gated-server-deploy/reviews/plan-review.md` | review report: 1 critical, 3 warnings, 3 observations, decisions, `VERDICT: PROCEED` |
| `context/changes/gated-server-deploy/plan.md` | edited: Critical Implementation Details (+ concurrency key, no-expression-in-`run:`, dispatch `ci-local` check, retention ordering); Phase 3 test contract, workflow intent, actionlint `ensure_image`, break (d); reviewer row 3.7; § 13 trust note; Known risks (+3); Autonomous decisions (+1); Progress 3.5 and 4.17 titles |
| `context/changes/gated-server-deploy/change.md` | `status: plan_reviewed` |
| `context/changes/gated-server-deploy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/gated-server-deploy` |
| `ls` of 7 existing plan paths; 4 new paths absent | as the plan says |
| grep of symbols (`job_ops_check`, `ensure_image`, `read_tag`, `cmd_status`, `ops_or_exit`, `app_tag_of`, cli `Usage:`) | all present |
| `grep -rn "Trigger:" context/archive/*/follow-ups/*.md` naming F-02 | 7 entries, all accounted for in plan/change.md |
| `gh api repos/vince307/ai-digest/commits/<2853e38…, main>/status` (sandbox disabled, read-only) | both `ci-local` `success` — rollback drill target passes the new dispatch check |
| Progress↔Phase, `Driver:` and `Full e2e in phase gate: no` on all 4 phases | consistent; drivers right (tdd, impl, tdd, tdd) |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-tdd gated-server-deploy phase 1`

## 5. Open

- **Profile change:** (proposed, not applied; maintainer via `/10x-autonomous-run --setup` after the first real deploy) — `DEPLOY_CMD`: none needed (the merge sha's own `ci-local` success fires `Deploy`); `DEPLOY_WATCH_CMD`: `gh run list --workflow Deploy --limit 10 --json databaseId,headSha,event,status,conclusion` → run with `headSha == {sha}` → `gh run watch <id> --exit-status`; `PROD_VERIFY_CMD`: `scripts/prod-verify.sh {sha}`; `PROD_ROLLBACK_CMD`: `gh workflow run Deploy --ref main -f sha={prev_sha}` (now refused for a sha without `ci-local` `success`); § 5 "Image workflow" row: fallback only.
- **`[human]` checklist (plan Phase 4, rows 4.9–4.17):** package Actions access; Tailscale OAuth client + `TS_OAUTH_*` secrets; deploy ssh key + `DEPLOY_SSH_KEY`/`DEPLOY_KNOWN_HOSTS`/`DEPLOY_HOST`; re-install ops on the server; `DEPLOY_ENABLED=true`; first real deploy + `prod-verify.sh`; rollback drill; revoke PAT `ai_digest_pull` + apply Profile change + F-02 → done via `/10x-roadmap`; confirm the deviations (two jobs, `ad-deploy`, `Image` kept, dispatch needs `ci-local` success).
- **Archive rule:** F-02 → `in-progress` (never `done`), Backlog note per plan § Archive handling (roadmap); S-07 stays `proposed`; close vps-agent-ops #3/#4 and the better-sqlite3 follow-up with pointers.
- **Risks** (plan § Known risks): off-runner `GITHUB_TOKEN`; GHCR username constant; `sudo` `use_pty` + stdin; `ci-local` success overwritten by `error`; trust boundary = push access (repo secrets readable from any branch); status sender unchecked; rollback to unchecked shas refused.
- **Phase 3 implementer:** the YAML test must pin the concurrency expression and "no `${{` in any `run:`" exactly as in Critical Implementation Details (`deploy.yml` concurrency, step `Resolve commit SHA`).
- **Follow-ups** Phase 4 writes to `follow-ups/review-fixes.md`: retire `Image`, reduced-env smoke, uid #6 + cron `cd` (S-07), success-then-error deploy.

## 6. Autonomous decisions

- **Skill triage replaced.** No `AskUserQuestion`; contract triage rule applied (CRITICAL → fix; WARNING → fix if obvious else Known risks; OBSERVATION → record). Would change: an interactive session.
- **F1 concurrency key (CRITICAL, fixed).** Chosen: candidate runs share `deploy`, noise runs get `deploy-noise-<run_id>`. Rejected: fixed `group: deploy` (noise cancels a queued real deploy); job-level concurrency (semantics vs skipped jobs less certain). Would change: GitHub adding a non-cancelling queue mode.
- **F2 no `${{` in `run:` (fixed).** Chosen: blanket rule, simpler to test than a list of untrusted contexts. Would change: nothing.
- **F3 dispatch requires `ci-local` `success` (fixed, product-adjacent).** Chosen: tighten toward the roadmap outcome "only after the checks"; added to `[human]` row 4.17 for confirmation. Rejected: dispatch of any main commit (bypasses checks; the run itself would become a dispatcher via `PROD_ROLLBACK_CMD`). Would change: the maintainer wanting rollback to unchecked shas through the workflow.
- **F4 trust boundary (Known risk + § 13 note, not fixed in code).** Rejected: environment secrets (paid plan for a private repo; plan level unknown). Would change: the maintainer confirming Pro/Team — then environment `production` with a `main`-only branch policy.
- **F5 sender check (accepted, not applied).** Why: an unverified payload assumption would silently skip every deploy. Would change: an App gaining `statuses: write`.
- **Verdict PROCEED, not RETHINK.** Approach (narrow forced command, static gate proof, stdin token) is sound; all fixes are local edits.
- **No subagent** for codebase verification (skill Step 3 suggests one): the risky claims touched ~8 small files, read inline. Would change: a larger blast radius.
