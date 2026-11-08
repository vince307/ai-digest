---
title: Autonomous run profile — AI Digest
status: confirmed        # draft → confirmed (only `references/setup.md` § Prove flips it)
skill_version: 6
created: 2026-11-07
updated: 2026-11-08       # § 5 PROD_CURRENT_SHA_CMD set after the live proof, § 8 exclusion trap (deploy/README.md § 9)
env: context/foundation/autonomous-run.env
---

# Autonomous run profile — AI Digest

Everything `/10x-autonomous-run` needs to know about THIS project. The skill itself is stack-agnostic; every
agent of every run reads this file (via the run's `agent-contract.md`). Written by the setup interview
(`.claude/skills/10x-autonomous-run/references/setup.md`), edited in place afterwards (foundation convention).
The sibling `autonomous-run.env` holds the same commands as shell variables for the skill's scripts — the
interview writes both; when you edit one by hand, edit the other.

## 1. Repo

| | |
|---|---|
| Absolute path | `/Users/kamilp/Dev/ai-digest` |
| Main branch | `main` |
| Branch naming | `feat/<change-id>` (fixed by the skill) |
| Commit convention | Conventional Commits; messages in Polish; PR bodies in Polish |
| Package manager / runner | `pnpm` |
| Rule files every agent reads | `CLAUDE.md`, `AGENTS.md` |

## 2. Local gate — in this order, every implement/tdd/e2e phase, before the phase commit

| Gate | Command | ~time | Counts parsed for the baseline |
|---|---|---|---|
| lint | `pnpm lint` | | pass/fail |
| typecheck | `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | | none |
| unit / integration | `node_modules/.bin/vitest run --passWithNoTests` | | `[0-9]+ passed` |
| build | `pnpm build` | | pass/fail |
| database tests | none: database tests live in Vitest (temporary files) | | none |
| smoke (against the gate server) | none | | none |
| e2e (only when § 11 says E2E=on, and only in a phase whose plan says `Full e2e in phase gate: yes`) | none | | none |

After a migration: none (migrations apply when the CLI opens the database).
Migration on data (`POST_MIGRATION_ON_DATA_CMD`): none.
Typegen writes `next-env.d.ts` and `.next/types/` (both gitignored); without them a fresh checkout fails the typecheck with `TS2304 LayoutProps`.
Baseline = `.claude/skills/10x-autonomous-run/scripts/baseline.sh` output; agents always report `baseline + delta`, never absolute counts.

## 3. Dev servers and ports

| | |
|---|---|
| Start a dev/preview server on a given port | none: phase 1 is a CLI engine with no UI |
| Extra env/flags needed for a SECOND instance | none |
| Gate/smoke port | none |
| Visual-gate port | none |
| Ports the run must NEVER use or kill (the maintainer's) | none: the run opens no ports |
| Kill a run server | `lsof -ti :<port> \| xargs kill` (macOS `lsof` rejects `:A :B`; one `-ti` per port) |

## 4. Database

| | |
|---|---|
| Provider | `sqlite` (`better-sqlite3`), file `data/ai-digest.db` |
| Local instance — probe that it is up | none: a file database has nothing to answer |
| Local reset | none for the run: `DB_LOCAL_RESET` stays empty, because `baseline.sh` runs it on every measurement, not only with a database gate, and it would delete collected items. By hand only: `rm -f data/ai-digest.db data/ai-digest.db-wal data/ai-digest.db-shm`. Tests use temporary files and never touch this file |
| Migrations directory + naming rule | `src/core/db/migrations`, `NNNN_name.sql`, numbered from 0001 without gaps |
| Hosted instance — auth check | none: no hosted instance |
| Hosted push (dry-run form first) | none |
| Local = remote check | none |
| Hosted identifier (so nothing else is ever touched) | none |
| Rules a migration must obey | forward-only; one transaction per file; a migration altering an existing table needs a proof test on a populated table |
| Live-DB experiments | only on a temporary file; no step writes to `data/`, so no step ends with a reset |

## 5. CI, deploy and the standing ship authorisation

| | |
|---|---|
| CI | GitHub Actions, `.github/workflows/ci.yml`, one job `gate` (lint, typecheck, Vitest, build), on `pull_request` and push to `main` |
| CI workflow that decides "red main" (`CI_WORKFLOW`) | `CI` (the workflow's `name:`) |
| Jobs that must be green on the merge sha (`CI_JOBS`) | `gate` |
| CI reported through commit statuses (`CI_STATUS_CONTEXT`) | none |
| Run CI on a sha (`CI_RUN_CMD`, `{sha}`) | none |
| CI logs (`CI_LOG_CMD`, `{sha}`, `{job}`) | none |
| Image workflow (informational) | `Image` (`.github/workflows/image.yml`): builds and smokes the engine image on PRs touching the image or `deploy/`, pushes `ghcr.io/vince307/ai-digest:<sha>` after `CI` succeeds on `main`. Not `CI_WORKFLOW`, not in `CI_JOBS`; its failure is a NOTE in preflight, never red main |
| Deploy provider | none yet: roadmap F-02 adds deployment to the maintainer's own server |
| Deploy a merged sha (`DEPLOY_CMD`, `{sha}`) | none |
| How the run watches a production deploy | none |
| Production sha before the merge (`PROD_CURRENT_SHA_CMD`) | `scripts/prod-current-sha.sh`: prints `APP_TAG` from `ssh ad-ops status` (full sha; exit 4 when `ad-ops` is unreachable). Set 2026-11-08 after the live proof of `deploy/README.md` § 8 (server image `9379ef3`) |
| Verify production after the deploy (`PROD_VERIFY_CMD`, `{sha}`) | none |
| Rollback (`PROD_ROLLBACK_CMD`, `{prev_sha}`) | none: no deployment exists yet |
| Standing authorisation | granted 2026-11-07 by the maintainer: push `feat/*`, open PRs, and **merge a PR** with `gh pr merge --merge --delete-branch` when job `gate` of workflow `CI` is `success` on the PR's head sha and impl-review says `MERGE: CLEAR`. No hosted db push (none exists), no deploy (a human deploys; F-01/F-02 add it). Step 0 still asks "how far" at each run, because `DEPLOY_CMD` is empty |
| Branch protection | none: GitHub refuses it for a private repo on the free plan (`gh api …/branches/main/protection` → 403), so nothing on the forge blocks a merge on red CI. The run's own check above is the only gate |
| Limits that always hold | no force-push, no direct push to main, no `--no-verify`, no merge on red/pending, no production-only commands (every command against the maintainer's server is one, except `ssh ad-ops <allowlisted command>` and `scripts/prod-*.sh` once § 5 enables them), server access only through `ssh ad-ops <allowlisted command>` and `scripts/prod-*.sh` and never `ssh root@`, `scp`, another host alias, or `docker` against the server or GHCR from the run, no hosted reset, no rollback except `PROD_ROLLBACK_CMD` after a verify exit 1 |

## 6. Design source of truth

| | |
|---|---|
| Kit / spec (read-only) | none: phase 1 has no UI; `designs/` is read-only when it appears |
| Prototype / views to screenshot against | none |
| Copy source | none: user-facing Polish text follows the PRD and the digest format in `ai-digest-2-PLAN.md` § 5 |
| Tokens / colours rule | none |
| Shared components dir(s) | none |
| Missing UI/copy in the kit | none: no UI in phase 1 |

## 7. Data, fixtures, accounts

| | |
|---|---|
| Data that must never enter the repo | `data/`, `digest/`, `logs/`, `.env` (also `.claude/`) |
| Fixtures agents use | `src/core/youtube/recordings/` (real responses, third-party text scrubbed) and the builders in `src/core/youtube/doc-shaped-samples.ts`, checked against them by `client.recorded.test.ts` |
| Local test account | none |
| Secrets | names only (`YOUTUBE_API_KEY`), read from `.env`; never printed, never committed. Never set `ANTHROPIC_API_KEY` in the run environment (`AGENTS.md`) |

## 8. Environment traps (sandbox, OS, tooling)

- Commands that need the Bash sandbox DISABLED here: `gh` (keychain certificate error), `git` writes (`.git` is blocked), `pnpm` (corepack cache in the home directory), network installs.
- `create-next-app` and `pnpm install` can create `.pnpm-store/` in the repo root; it is gitignored and must not be committed.
- A Bash `cd` inside `.claude/skills/` moves the session's working directory; use absolute paths.
- `next dev` can rewrite the managed block in `AGENTS.md`.
- `ssh ad-ops …` and `scripts/prod-current-sha.sh` run outside the Bash sandbox through the maintainer's local `sandbox.excludedCommands` (`ssh ad-ops *`, bare patterns, not `Bash(…)`); inside the sandbox MagicDNS does not resolve and ssh exits 255. The exclusion holds only when that command is the whole Bash call: `; echo $?`, `&&`, `cd`, `$(…)` or a redirect keep the call sandboxed — run it alone and read the exit code from the tool result. `preflight.sh` calls `PROD_CURRENT_SHA_CMD` itself, so it runs with the sandbox DISABLED (it needs `gh` anyway). Docker commands (image build, the container test, shellcheck, actionlint) need the sandbox disabled too.

## 9. Screenshots (visual gate)

| | |
|---|---|
| Desktop / mobile widths | none: no UI in phase 1 |
| Mobile trick if the browser cannot go that narrow | none |
| Playwright fallback auth flow | none |
| Reaching UI states | through the product, never by writing to the DB |

## 10. Rule-file validation and clean tree

| | |
|---|---|
| Files `scripts/validate-rule-files.sh` checks | § 1 rule files + every `context/runs/*/agent-contract.md` |
| Path roots it recognises | `\.claude\|\.github\|src\|docs\|context\|tests\|scripts\|deploy` |
| Paths asserted on purpose although absent | none |
| Clean-tree allow-list (the maintainer's uncommitted entries) | none |
| Human-checklist file (run close appends point 4 of the report; optional) | none |

## 11. Module 3 status

| | |
|---|---|
| E2E | `off` — phase 1 is a CLI; `/10x-e2e-setup` comes with phase 2 |
| Hooks | PostToolUse `Write\|Edit`: `lint-edited-file.sh`, `related-tests.sh`; Stop: `end-of-turn.sh` (`.claude/settings.json`) |
| Test plan | `context/foundation/test-plan.md` present |
| Closing audit default (`RUN_AUDIT`) | `static` |
| On failure (`RUN_ON_FAILURE`) | `park` — park: WIP pushed, PR left open, independent slices continue |

## 12. Proven on

`2026-11-07`, on branch `docs/roadmap` — `validate-rule-files.sh` PASS; `tree-clean.sh` CLEAN after the profile commit;
`baseline.sh` line: `Baseline on docs/roadmap at cc4417c: lint OK; typecheck OK; unit OK ?; build OK` (`unit` measures
nothing until Vitest is installed). Deliberate breaks: `tree-clean.sh` DIRTY, `validate-rule-files.sh` FAIL,
`baseline.sh` unit FAIL.

`preflight.sh` was proven on the branch only: its two main-branch checks ("on main", "main == origin") fail there by
design, because the profile cannot reach main except through a PR. Every other line passes. Step 1 of the first run
re-runs preflight on main.

Refresh `2026-11-07`, on branch `feat/ci-gate` (PR #6), § 5 merge grant only: `validate-rule-files.sh` PASS (5 files,
31 paths); `baseline.sh` line: `Baseline on feat/ci-gate at b4e066c: lint OK; typecheck OK; unit OK 8 passed; build OK`
(`8 passed` counts test files; the suite has 85 tests). `preflight.sh` FAILs on the branch by design: "on main", "main
differs", and "last CI (CI) on main", because no `CI` run exists on main until PR #6 merges and its push to main runs
the workflow. Every other line passes. No env value changed, so the deliberate breaks were not repeated.
