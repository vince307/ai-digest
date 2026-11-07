---
change_id: ci-gate
title: CI gate running the local quality gate on GitHub Actions
status: archived
created: 2026-11-07
updated: 2026-11-07
archived_at: 2026-11-07T16:28:05Z
---

## Notes

<!-- Free-form notes for this change: links, ad-hoc context, decisions that don't belong in research/frame/plan. -->

**Non-roadmap change, carved out of roadmap F-02 (`gated-server-deploy`).** There is no roadmap row for `ci-gate`. Roadmap edits are skipped on purpose: F-02 keeps its status (`proposed`) and its deploy half (server preparation and automatic deploy after merge), which still waits for F-01.

### Source of this change

Verbatim from `context/runs/2026-11-07-ci-gate/agent-contract.md`, "Run-specific notes":

> Source of this change (a non-roadmap fix): maintainer decision 2026-11-07: the CI half of roadmap F-02 (gated-server-deploy) as a separate non-roadmap change, because F-02 needs F-01 (VPS access) for its deploy half. In scope: a GitHub Actions workflow named `CI` (profile § 5 `CI_WORKFLOW` requires that name) running the local gate (lint, typecheck, Vitest, build) on every pull request and on push to main; filling profile § 5 `CI_WORKFLOW` and `CI_JOBS` in context/foundation/autonomous-run.md and autonomous-run.env. Out of scope: deployment, the server, widening the merge authorisation in profile § 5 (the maintainer decides once CI is green), roadmap F-02 status (it keeps its deploy half).

Planned against `main` at `e73e5a8`. PR #5 (`feat/first-video-fetch-review`, open, not merged) adds `AI_DIGEST_ROOT` (`src/core/paths.ts`), more tests and a second archived change. This change must not depend on PR #5: the workflow runs whatever the gate commands find, so it works before and after PR #5 merges.

### Claims against the repo

Checked on `feat/ci-gate` at `e73e5a8` on 2026-11-07.

| Claim (source, `### F-02`, profile, tech-stack, test plan) | Repo now | Correction |
|---|---|---|
| Source: no CI exists; this change adds a workflow | No `.github/` directory; `AGENTS.md` says "No CI workflow exists yet"; profile § 5 "CI: none yet" | None. The plan creates `.github/workflows/` and refreshes the `AGENTS.md` line and profile § 5 row |
| Source: the workflow must be named `CI` (profile § 5 `CI_WORKFLOW`) | `autonomous-run.env` already has `CI_WORKFLOW="CI"`; profile § 5 says the workflow "does not exist yet" | **1.** `CI_WORKFLOW` needs no new value, only its "does not exist yet" note removed. The workflow's `name:` must be exactly `CI` |
| Source: fill `CI_JOBS` | `CI_JOBS=""` in `autonomous-run.env`; profile § 5 has no `CI_JOBS` row | **2.** `CI_JOBS` takes the workflow's job id(s), so the job naming is a plan decision; profile § 5 gains a row that mirrors the env value |
| Source: run the local gate (lint, typecheck, Vitest, build) | Profile § 2: `pnpm lint`, `pnpm exec tsc --noEmit --pretty false`, `node_modules/.bin/vitest run --passWithNoTests`, `pnpm build`. Observed green here: lint OK, typecheck OK, 85 tests in 8 files, build OK (matches the contract baseline) | **3.** CI needs an install step before them (`pnpm install --frozen-lockfile`); the four commands can be copied verbatim |
| Source: on every pull request and on push to main | Nothing exists | None; `on: pull_request` + `on: push: branches: [main]` |
| Which Node does the repo pin? | No `.nvmrc`, `.node-version` or `engines`. Local Node v22.22.3. `better-sqlite3@13.0.3` declares `engines.node >=22`; `@types/node` is `^20` | **4.** Nothing pins Node; CI must pin Node 22 explicitly (Node 20 would break `better-sqlite3`). Whether to add `.nvmrc`/`engines` as the single source is a plan decision |
| Which pnpm does the repo pin? | `package.json` `packageManager: pnpm@12.18.0`; lockfile `pnpm-lock.yaml` | None. CI takes the version from `packageManager` (research: confirm `pnpm/action-setup` or corepack supports pnpm 12) |
| The gate runs without secrets | `YOUTUBE_API_KEY` unset in this run, all 85 tests green. API tests inject `fetch` (`createYouTubeClient({ fetch })` in `client.test.ts`, `client.recorded.test.ts`); `run-fetch.test.ts` uses `mkdtempSync` dirs; the three `real entry point under tsx` tests delete `YOUTUBE_API_KEY` from the child env and run with a temp cwd, so `process.loadEnvFile()` in `src/core/cli.ts` finds no `.env` (ENOENT is ignored) | None: no secret is needed in CI |
| The gate runs without network | Vitest: yes, no test reaches the network. `pnpm build`: no; `src/app/layout.tsx` imports `Geist` from `next/font/google`, which downloads fonts at build time | **5.** The gate is not offline. GitHub-hosted runners have network, so it is fine in CI; a font-fetch failure would surface as a red `build`, not as a product bug |
| Native `better-sqlite3` builds in CI | `better-sqlite3@13.0.3` ships `prebuilds/` inside the package (`linux-x64`, `linux-arm64`, `linuxmusl-*`, `darwin-*`, `win32-*`) and has no `build/Release`; `pnpm-workspace.yaml` `allowBuilds` does not list it and does not need to | None for an `ubuntu-latest` x64 runner on Node 22: no toolchain, no install script. Research confirms the binding loads under Node 22 ABI on Linux |
| Tests that spawn the CLI | `run-fetch.test.ts` "real entry point under tsx" spawns `node_modules/.bin/tsx`; they fail locally only inside the Bash sandbox (`listen EPERM`, contract note) | None in CI: no sandbox there. Locally Vitest still runs with the sandbox disabled |
| `### F-02` Prerequisites: F-01 | True for the deploy half (server access). The CI half needs no server | None: this is why the change was carved out |
| `### F-02` PRD refs: FR-012, NFR "piątek do 9:00" | CI touches neither directly; it keeps a broken change from reaching `main`, which the later Friday run (S-07) deploys | **6.** No PRD requirement is delivered here; it is supporting infrastructure for FR-012 and the NFR |
| `### F-02` Status: proposed | Unchanged | None; not edited (source: out of scope) |
| `tech-stack.md`: `ci_provider: github-actions`, `ci_default_flow: auto-deploy-on-merge` | Remote `origin` is `github.com/vince307/ai-digest`; `gh` works with the sandbox disabled | **7.** GitHub Actions confirmed; only the CI half of the flow lands here, auto-deploy stays with F-02 |
| Profile § 5: standing authorisation "Revisit after F-02" | The run stops at an open PR | None; out of scope, the maintainer widens it once CI is green |

### PRD requirements and test-plan gates touched

- **PRD:** none delivered. Indirectly supports FR-012 (reliable automatic Friday run) and the NFR "Digest dociera do skrzynki w piątek do 9:00", like F-02.
- **Test plan § 5 Quality Gates:** this change moves three gates from "local" to "local; CI": `lint + typecheck` (required), `unit + integration` (required after § 3 Phase 1), and `contract na zapisanych próbkach` (already in Vitest via `client.recorded.test.ts`). `smoke na serwerze` stays with F-02 / § 3 Phase 4. § 4 row "Provider/platform: GitHub przez `gh` — bramka CI powstaje w roadmapie F-02" becomes stale.

### Migration (profile § 4)

**None.** No schema change, no data change.

### Design binding (profile § 6)

None: no UI.

### Follow-ups triggered by this change

Grep of `context/archive/*/follow-ups/review-fixes.md` on `main` for `Trigger:` lines naming F-02 or CI:

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-07-first-video-fetch` — "Confirm the server's `better-sqlite3` prebuild" | F-02 | **Out of scope, stays open.** It asks about the VPS's OS, architecture and Node, which belongs to the deploy half. A green CI on `ubuntu-latest` x64 proves only the `linux-x64` glibc prebuild under Node 22; record that as partial evidence in the entry's favour, but do not close it |

Not matched, noted for completeness: "`baseline.sh` resets the database" (Trigger: adding a database or E2E gate — CI adds neither), "Test plan status" (Trigger: `/10x-test-plan --refresh` — this change makes test-plan § 4/§ 5 stale, so the refresh is worth running after merge; the owning skill edits it, not this change). PR #5's unmerged archive adds "Cron line needs no `cd`" (Trigger: F-02); it is cron/deploy, out of scope, and not on `main`.

## Autonomous decisions

- **Next step.** Chosen: `/10x-research ci-gate`. Rejected: `/10x-plan ci-gate`, the skill default. Why: the step prompt fixes it, and pnpm 12 support in the setup action, Node pinning and `next/font` in CI need evidence. Would change the answer: nothing within this run.
- **Roadmap edits.** Chosen: none; F-02 keeps `proposed` and its deploy half. Rejected: splitting F-02 in `roadmap.md` or marking it in progress. Why: the source puts F-02 status out of scope and `AGENTS.md` forbids hand-writing `context/foundation/`. Would change the answer: the maintainer running `/10x-roadmap` to split F-02.
- **Profile edits scope.** Chosen: the plan may edit profile § 5 and `autonomous-run.env` (`CI_JOBS`, the `CI_WORKFLOW` note), because the source names them. Rejected: touching the standing authorisation row. Why: the source puts it out of scope. Would change the answer: a maintainer decision to widen the authorisation.
- **Dependency on PR #5.** Chosen: plan against `main` only. Rejected: waiting for PR #5 or basing on its branch. Why: the step prompt says so, and the workflow runs gate commands, not test names, so PR #5's extra tests are picked up whenever it merges. Would change the answer: PR #5 changing a gate command or the Node requirement.
- **`better-sqlite3` follow-up.** Chosen: leave it open. Rejected: closing it on CI evidence. Why: CI's runner is not the VPS. Would change the answer: F-01 reporting the VPS is linux x64 glibc with Node 22.
- **ARTIFACT GAP (second archived change).** The step prompt says `context/archive/` holds two archived changes; on `main` it holds one (`2026-11-07-first-video-fetch`). The second (`2026-11-07-first-video-fetch-review`) exists only in PR #5. Chosen: use the one on `main` as the worked example and read PR #5's follow-ups via `git show` for completeness. Would change the answer: PR #5 merging before planning.
- **Language and clipboard.** Chosen: English artifact, no `pbcopy`. Why: same as the archived worked example; the run is unattended and the clipboard belongs to the maintainer. Would change the answer: an attended run or a rule asking for Polish change artifacts.
