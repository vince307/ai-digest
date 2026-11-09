# Handoff — `gated-server-deploy` (slice F-02)

Written by the `/10x-plan` step of run `2026-11-09-f02-f03`. `plan.md` has 4 phases (tdd, impl, tdd, tdd) and 38 Progress rows; the deploy stays inert behind `vars.DEPLOY_ENABLED == 'true'` in every job `if`. The next agent must not let any phase dispatch the workflow, write secrets/variables or touch the server: the gate is proven statically only, and every server/secret step is a `[human]` row.

## 1. State

| | |
|---|---|
| Branch | `feat/gated-server-deploy`, cut from `main` at `8951b9a` |
| Commits | 3 on top of `main` (identity, research, `docs(gated-server-deploy): plan`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 38 (`grep -c '^- \[ \]' plan.md`); 9 of them `[human]`, 6 `[reviewer]` |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/gated-server-deploy/plan.md` | full plan: 4 phases with Driver lines, Critical Implementation Details, Profile change (proposed), Archive handling (roadmap), Autonomous decisions, Progress |
| `context/changes/gated-server-deploy/plan-brief.md` | two-page brief |
| `context/changes/gated-server-deploy/change.md` | frontmatter `status: planned` |
| `context/foundation/roadmap.md` | F-02 `ready → planning` (At a glance row + `### F-02` body) |
| `context/changes/gated-server-deploy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/gated-server-deploy` |
| `scripts/ci-local.sh --log 661c2aa5c5c1636e0b0e9acb2da06e0c84b712a1 ops-check` (sandbox disabled) | lines `::: shellcheck (9 files)`, `::: installer test`, `PASS: forced command reaches ad-ops-root through sudo; rejections hold`, `ALL PASSED` — cited by the plan's `[reviewer] (CI at ship)` rows. `8951b9a` has only a `reused` summary (same tree as `661c2aa`) |
| `scripts/ci-local.sh --log 661c2aa… gate` | `Test Files 19 passed`, `Tests 336 passed` (= contract baseline) |
| `docker image ls rhysd/actionlint` | `1.7.7` present locally (Phase 3 uses it) |
| `metadata-guard.mjs inspect` / `mark-planned` | ok, `changed: true` |
| Plan structure | every `## Phase N:` has `Driver:`, `Driver why:`, `Full e2e in phase gate: no`; Success Criteria map 1:1 to 38 Progress rows |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan-review gated-server-deploy`

## 5. Open

- **Profile change:** (proposed, not applied; maintainer via `/10x-autonomous-run --setup` after the first real deploy) — `DEPLOY_CMD`: none needed (the merge sha's own `ci-local` success fires `Deploy`); `DEPLOY_WATCH_CMD`: `gh run list --workflow Deploy --limit 10 --json databaseId,headSha,event,status,conclusion` → run with `headSha == {sha}` → `gh run watch <id> --exit-status`; `PROD_VERIFY_CMD`: `scripts/prod-verify.sh {sha}`; `PROD_ROLLBACK_CMD`: `gh workflow run Deploy --ref main -f sha={prev_sha}`; § 5 "Image workflow" row: fallback only.
- **`[human]` checklist (plan Phase 4, rows 4.9–4.17):** package Actions access; Tailscale OAuth client + `TS_OAUTH_*` secrets; deploy ssh key + `DEPLOY_SSH_KEY`/`DEPLOY_KNOWN_HOSTS`/`DEPLOY_HOST`; re-install ops on the server; `DEPLOY_ENABLED=true`; first real deploy + `prod-verify.sh`; rollback drill; revoke PAT `ai_digest_pull` + apply Profile change + F-02 → done via `/10x-roadmap`; confirm the deviations (two jobs, `ad-deploy`, `Image` kept).
- **Archive rule:** F-02 → `in-progress` (never `done`), Backlog note per plan § Archive handling (roadmap); S-07 stays `proposed`; close vps-agent-ops #3/#4 and the better-sqlite3 follow-up with pointers.
- **Risks** (plan § Known risks): off-runner `GITHUB_TOKEN` for GHCR login; GHCR username constant `vince307` in `ad-deploy-root`; `sudo` `use_pty` and stdin (proven only in the container, Phase 2); `ci-local` success overwritten by `error` (follow-up).
- **Follow-ups** Phase 4 writes to `follow-ups/review-fixes.md`: retire `Image` (Trigger: first green real Deploy), reduced-env smoke, uid #6 + cron `cd` (Trigger: S-07), success-then-error deploy.

## 6. Autonomous decisions

- **Skill interview replaced.** No `AskUserQuestion`; complexity HIGH, 0 questions — research + contract settle every open choice; decisions recorded in `plan.md` § Autonomous decisions. Would change: an interactive session.
- **Account `ad-deploy` (narrow forced command).** Rejected: docker-group account, `deploy` on `ad-ops`. Why: docker ≈ root on a VPS shared with CoiledSpring; agent's key must not deploy. Would change: maintainer preferring parity, or sudo dropping stdin on the server.
- **Two jobs instead of the design's one** (deviation from the contract's design, not the PRD) → `[human]` row 4.17. Would change: maintainer insisting on one job.
- **Verify-before-write on the server** (inspect, revision label with absent tolerated, offline `better-sqlite3` + CLI usage exit 2), `PREV_TAG` instead of `LAST_GOOD_TAG`, `KEEP_IMAGES=3`. Would change: S-07 needing an engine run or a health signal; disk pressure.
- **`Image` kept as dispatch-only fallback** (dead `image` job removed, retire via follow-up). Rejected: delete now. Why: F-03's re-probe may need an image before Deploy is enabled. Would change: Deploy enabled before F-03 needs it.
- **actionlint 1.7.7 joins `ci-local` `ops-check`** (and `Image`'s `ops-check`) — a new gate suite; command `docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.7`. Would change: actionlint failing on a needed construct.
- **Dispatch limited to commits on `main`** (compare API). Would change: a hotfix-from-branch need.
- **4 phases**: research's P4 split (Image edits → Phase 3, prod-verify → Phase 4). Would change: plan review finding a phase too large.
- **Roadmap `planning` committed with the plan** (step prompt overrides the skill's "leave uncommitted").
- **No `plan-brief` skipped**: written. No subagents used (research covered the codebase).
