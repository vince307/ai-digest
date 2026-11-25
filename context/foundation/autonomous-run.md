---
title: Autonomous run profile — AI Digest
status: confirmed        # draft → confirmed (only `references/setup.md` § Prove flips it)
skill_version: 7
created: 2026-11-07
updated: 2026-11-25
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
| lint | `pnpm lint && pnpm format:check` | | pass/fail |
| typecheck | `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | | none |
| unit / integration | `node_modules/.bin/vitest run --passWithNoTests` | | `[0-9]+ passed` |
| build | `pnpm build` | | pass/fail |
| database tests | none: database tests live in Vitest (temporary files) | | none |
| smoke (against the gate server) | `scripts/portal-local.sh smoke 3100` (after `pnpm build`; starts the standalone build, checks `/`, `/api/health`, `/api/health/ready` and a static asset, always stops it (a healthy portal already on the port is checked and left running); the dependency audit stays CI-only) | | none |
| e2e (only when § 11 says E2E=on, and only in a phase whose plan says `Full e2e in phase gate: yes`) | `pnpm exec playwright test` (port 3102 from `playwright.config.ts`; its `webServer` starts the test-only SMTP sink on 3103, then builds and serves the standalone portal; nothing may listen on 3102 or 3103 first; the `setup` project logs in through the sink) | | `[0-9]+ passed` |

After a migration: none (migrations apply when the CLI opens the database).
Migration on data (`POST_MIGRATION_ON_DATA_CMD`): none.
Typegen writes `next-env.d.ts` and `.next/types/` (both gitignored); without them a fresh checkout fails the typecheck with `TS2304 LayoutProps`.
CI job `ops-check` (not a local gate row) also runs `systemd-analyze verify` of `deploy/systemd/` inside `deploy/ops/install-ops.test.sh` (apt installs `systemd`, so it is slower), and shellcheck covers `deploy/systemd/ai-digest-run.sh` through `deploy/*.sh`; the local equivalent is the `docker run … install-ops.test.sh` command in `AGENTS.md`.
Baseline = `.claude/skills/10x-autonomous-run/scripts/baseline.sh` output; agents always report `baseline + delta`, never absolute counts.

## 3. Dev servers and ports

| | |
|---|---|
| Start a dev/preview server on a given port | `scripts/portal-local.sh serve <port>` (after `pnpm build`; the standalone build, 127.0.0.1) |
| Extra env/flags needed for a SECOND instance | none |
| Gate/smoke port | `3100` |
| Visual-gate port | `3101` |
| E2E port (`playwright.config.ts`, `E2E_PORT` overrides) | `3102` |
| E2E SMTP sink port (test-only, `E2E_PORT+1`) | `3103` |
| Ports the run must NEVER use or kill (the maintainer's) | `3000` and `4321` (`portal-local.sh` refuses them) |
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
| CI | local, on the maintainer's Mac: `scripts/ci-local.sh <sha>` runs jobs `gate`, `ops-check`, `image` in Docker on that commit's tree and posts the commit status `ci-local`. Workflows `CI` and `Image` are `workflow_dispatch`-only (the Actions minutes pool is shared with CoiledSpring); runbook `deploy/README.md` § 11 |
| CI workflow that decides "red main" (`CI_WORKFLOW`) | `CI` (the workflow's `name:`); inert while `CI_STATUS_CONTEXT` is set |
| Jobs that must be green on the merge sha (`CI_JOBS`) | `gate ops-check image e2e` |
| CI reported through commit statuses (`CI_STATUS_CONTEXT`) | `ci-local` |
| Run CI on a sha (`CI_RUN_CMD`, `{sha}`) | `scripts/ci-local.sh {sha}` |
| CI logs (`CI_LOG_CMD`, `{sha}`, `{job}`) | `scripts/ci-local.sh --log {sha} {job}` — `{sha}` is always the full 40-hex sha: a short sha prints usage and exits 0, so a plan row citing it proves nothing (run 2026-11-11-s05-s08-s06) |
| Dead pending status (`CI_STALE_PENDING_MIN`) | `45` minutes: `ci-status.sh` exits 5 when the newest `ci-local` status is `pending` and older than that — the run is presumed dead, so the run re-runs CI (`CI_RUN_CMD`) instead of waiting. Decision C3 2026-11-11 (observability-fixes row 6.12) |
| Image workflow (informational) | `Image` (`.github/workflows/image.yml`): dispatch-only. A dispatch on `main` (`gh workflow run Image --ref main`) lints, tests and pushes `ghcr.io/vince307/ai-digest:<sha>`; a fallback GHCR path since F-02 (Deploy builds and pushes its own image). Not `CI_WORKFLOW`, not in `CI_JOBS`; the run never dispatches it |
| Deploy provider | the maintainer's own server: workflow `Deploy` (`.github/workflows/deploy.yml`) starts on a `ci-local` `success` status for the `main` head (gated by repo variable `DEPLOY_ENABLED=true`, set 2026-11-10), builds and pushes the image and deploys it through the narrow `ad-deploy` account; runbook `deploy/README.md` § 13 |
| Deploy a merged sha (`DEPLOY_CMD`, `{sha}`) | `scripts/prod-deploy-local.sh deploy {sha} && scripts/prod-reinstall-local.sh {sha}` since 2026-11-25 (maintainer's authorisation 2026-11-25 "masz zezwolenie na reinstalację deploy/ teraz i w następnych runach"): after the deploy, `prod-reinstall-local.sh` installs the sha's `deploy/` tree on the server (idempotent: an equal tree stamp installs nothing; refuses unless production already runs the sha; Friday window, 15 min before 03:30/05:00/09:15, a running unit → exit 1; timer enablement must not change; ends with `prod-verify.sh`), so a reinstall failure blocks the run without a rollback (runbook § 15 "Reinstalacja ścieżką lokalną"). The deploy half: `scripts/prod-deploy-local.sh deploy {sha}` since 2026-11-17 (GitHub Actions minutes exhausted; maintainer's authorisation 2026-11-16 "masz zezwolenie na robienie deploy teraz i w nastepnych runach"): builds the sha's tree locally, smokes it, ships it over root ssh (`docker save | docker load`), runs `ad-deploy-root deploy`, then `prod-verify.sh`; exit 0 production runs the sha, 1 build/ship/deploy failed, Friday window or a running unit, 2 usage/config, 3/4/5 from verify (runbook § 13 "Ścieżka lokalna"). The status-triggered `Deploy` workflow still starts on each green `ci-local` and fails without minutes; the run ignores it. Former value, back when minutes return: `scripts/prod-deploy.sh wait {sha}`: deploys nothing itself; running `CI_RUN_CMD` on the merge sha already started `Deploy`. It waits (≤ 30 min) for that status-triggered run, requires its `deploy` job `success`, then runs `prod-verify.sh`. Exit 0 production runs the sha; 1 the run failed/never deployed/timed out or verify mismatch; 4 GitHub or `ad-ops` unreachable |
| How the run watches a production deploy | inside `DEPLOY_CMD` (`DEPLOY_WATCH_CMD` stays empty) |
| Production sha before the merge (`PROD_CURRENT_SHA_CMD`) | `scripts/prod-current-sha.sh`: prints `APP_TAG` from `ssh ad-ops status` (full sha; exit 4 when `ad-ops` is unreachable). Set 2026-11-08 after the live proof of `deploy/README.md` § 8 (server image `9379ef3`) |
| Verify production after the deploy (`PROD_VERIFY_CMD`, `{sha}`) | `scripts/prod-verify.sh {sha}`: `ssh ad-ops status` shows `app_tag=<sha>` and `image_present=yes`, and with `portal=enabled` the portal on that sha, healthy and `portal_ready=yes`. Exit 0 ok; 1 mismatch, image absent or an image-attributable readiness problem (deployment defect → rollback); 3 only external problems (an `EXTERNAL:` line: config names, `db=busy`, file-system codes; NOTE, no rollback); 4 `ad-ops` unreachable; 5 the local checkout cannot tell whether `<sha>` ships the readiness route (`git fetch`, verify again, no rollback). 4 and 5 are "any other exit" → BLOCKED, no rollback (`AGENTS.md` Commands, runbook § 13) |
| Rollback (`PROD_ROLLBACK_CMD`, `{prev_sha}`) | `scripts/prod-deploy-local.sh rollback {prev_sha}` since 2026-11-17 (no build: the server keeps `PREV_TAG`'s image). Former value: `scripts/prod-deploy.sh rollback {prev_sha}`: dispatches `Deploy` with that sha, follows only the new dispatch run, then `prod-verify.sh {prev_sha}`; same exit codes. Only after a verify exit 1 |
| Production drift in preflight (`PROD_DRIFT_CMD`) | `scripts/prod-drift.sh` (no argument; read-only): compares production `app_tag` with the head of `main` and prints the head's `ci-local` state. Exit 0 in sync, 1 drift, 2 usage, 4 unreachable; preflight FAILs on anything but 0. Maintainer decision 2026-11-11 (audit D-1, observability-fixes row 6.11) |
| Standing authorisation | granted 2026-11-07 by the maintainer, widened 2026-11-08 (local CI): push `feat/*`, open PRs, and **merge a PR** with `gh pr merge --merge --delete-branch` when the newest `ci-local` status on the PR head is `success` (`ci-status.sh`) and impl-review says `MERGE: CLEAR`; the merge sha then gets its own green `ci-local` by running `CI_RUN_CMD` on it (reuse allowed). Widened 2026-11-10 by the maintainer (F-02 live): that green status deploys, and the run **waits for and verifies the deploy** (`DEPLOY_CMD`, `PROD_VERIFY_CMD`), records `prev_sha` with `PROD_CURRENT_SHA_CMD` before the merge, and **rolls back** with `PROD_ROLLBACK_CMD` only after a verify exit 1, then stops after that slice. Full ship is the default (Step 0 does not ask "how far"). No hosted db push (none exists) |
| Branch protection | none: GitHub refuses it for a private repo on the free plan (`gh api …/branches/main/protection` → 403), so nothing on the forge blocks a merge on red CI. The run's own check above is the only gate |
| Limits that always hold | no force-push, no direct push to main, no `--no-verify`, no merge on red/pending, no production-only commands (every command against the maintainer's server is one, except `ssh ad-ops <allowlisted command>` and the `scripts/prod-*.sh` named in this table; no `gh workflow run Deploy` by hand), server access only through `ssh ad-ops <allowlisted command>` and `scripts/prod-*.sh` and never `ssh root@`, `scp`, another host alias, or `docker` against the server or GHCR from the run — the exceptions are `scripts/prod-deploy-local.sh` as `DEPLOY_CMD`/`PROD_ROLLBACK_CMD` (root ssh only for `systemctl is-active`, `docker load` and `ad-deploy-root deploy`) and `scripts/prod-reinstall-local.sh` inside `DEPLOY_CMD` (root ssh only for `systemctl is-active`/`is-enabled`, `ad-deploy-root status`, the stamp read/write, the `deploy/` extract into `/root/ai-digest-deploy` and `install-ops.sh`; since 2026-11-25); enabling or disabling timers, secrets and `*.env`, Caddy, the home device and other root steps stay with the maintainer, no hosted reset, no rollback except `PROD_ROLLBACK_CMD` after a verify exit 1 |

## 6. Design source of truth

| | |
|---|---|
| Kit / spec (read-only) | the owner's Signal decision of 2026-11-22: `designs/signal/` (local-only, excluded via `.git/info/exclude`, never committed or referenced from code) with `DESIGN.md`, `APP-HANDOFF.md`, `dist/` and `screenshots/`; the values are copied into `src/app/globals.css` (header comment) and `AGENTS.md` § Phase 2 web app. The rest of `designs/` and the 2026-11-14 board are history only (role names) |
| Prototype / views to screenshot against | `designs/signal/screenshots/` (landing, overview, items, detail, sources, settings, prompts; dark plus some light/mobile) and the accepted gate shots in `context/archive/2026-11-22-signal-landing/`, `2026-11-22-signal-portal/` and `2026-11-22-signal-portal-settings/` `screenshots/gate/` with their `reviews/visual-review.md`. Screenshots in both themes (`localStorage` `ai-digest-theme` = `light`/`dark`) at 1280 and 400 px, plus 1000 px for the sidebar |
| Copy source | `designs/signal/DESIGN.md` and `dist/` for screens; copy asserted by E2E specs stays unless changed in the same phase; the digest format in `ai-digest-2-PLAN.md` § 5 and the PRD for the rest |
| Tokens / colours rule | `src/app/globals.css`: role values in `:root, .light` and `.dark`, published in `@theme inline`; a new value is a new token there. Views carry no literal colour and no bracketed arbitrary value, enforced by `scripts/ui-literals.test.ts` (exceptions with a reason) |
| Shared components dir(s) | `src/components/ui/` (controls) and `src/components/reading-desk/` (`AppShell`, `Card`, `StatTile`, `EmptyState`, `LoadingState`, `BrandMark`, theme switch); check them before making a new one |
| Missing UI/copy in the kit | a `DESIGN-GAP` comment in code plus a note in the change's `change.md` |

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
- `scripts/ci-local.sh` runs with the sandbox DISABLED as the whole Bash call (`gh` keychain, the Docker socket, `~/.docker/buildx`). Never `--platform` on a pull or run of a shared base image (it re-points the local tag of CoiledSpring's image). The script uses its own names (`ad-ci-*`, label `ad-ci-local`, lock `~/.cache/ad-ci-local.lock`); the maintainer may add `scripts/ci-local.sh *` to `sandbox.excludedCommands` (the run never edits settings).

- `$TMPDIR` differs between the sandboxed and the unsandboxed Bash, so a variable built from it in one call can be empty in the next. An empty `AI_DIGEST_ROOT` once made a live check write to the maintainer's `data/` (run 2026-11-10-s03-s04, S-04 p5); since cdd0114 the CLI refuses a set but empty `AI_DIGEST_ROOT` (exit 2). Live checks still use an absolute literal path under the scratchpad and a copied database, never `data/`.
- The full Vitest suite needs the sandbox DISABLED: tests that spawn `tsx`, use `mktemp`/`ps`, or exercise `deploy/ops` and `scripts/` fail only inside it.

## 9. Screenshots (visual gate)

| | |
|---|---|
| Desktop / mobile widths | 1280 / 400 |
| Mobile trick if the browser cannot go that narrow | none |
| Playwright fallback auth flow | the `setup` project (`tests/e2e/auth.setup.ts`) requests a login link through the UI and reads it from the test-only SMTP sink (3103), then saves `storageState` `playwright/.auth/owner.json` (gitignored); screenshots of logged-in states reuse that file (`pnpm exec playwright test --project=setup` writes it) |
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
| E2E | `on` — `/10x-e2e-setup` 2026-11-13: Playwright 1.65.0, seed `tests/e2e/seed.spec.ts` (`portal-shell-renders`), facts in `context/foundation/test-stack.md` § E2E; the whole suite runs in the `scripts/ci-local.sh` job `e2e` (`anon` only since #115, the whole suite since `feat/e2e-full-suite-ci`, 2026-11-24, ~4–5 min, node:<.nvmrc>-bookworm) |
| Hooks | PostToolUse `Write\|Edit`: `lint-edited-file.sh`, `related-tests.sh`; Stop: `end-of-turn.sh` (`.claude/settings.json`) |
| Test plan | `context/foundation/test-plan.md` present |
| Closing audit default (`RUN_AUDIT`) | `static` |
| On failure (`RUN_ON_FAILURE`) | `park` — park: WIP pushed, PR left open, independent slices continue |
| Human checkpoints (`RUN_HUMAN_CHECKPOINTS`) | `end` — new human items wait for the Step 6 session after RUN COMPLETE; the run never waits for the maintainer (owner, 2026-11-25) |
| `impl` driver (`IMPL_DRIVER`) | `implement` — `/10x-implement`, one agent per phase, the path every shipped slice used; `goal-implement` not opted into (owner, 2026-11-25) |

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

`2026-11-08`, change `ci-local`: `main` has no `ci-local` status until the ship step runs `CI_RUN_CMD` on the merge sha; until then preflight's red-main read of a status finds none.

Refresh `2026-11-10`, on branch `feat/prod-deploy-script`, § 5 production slots after F-02 went live (`deploy/README.md` § 13 steps 1–7):
- `validate-rule-files.sh`: PASS (11 files, 96 paths).
- `baseline.sh`: `Baseline on feat/prod-deploy-script at c1543e4: lint OK; typecheck OK; unit OK 24 passed; build OK`.
- `preflight.sh`: on the branch it FAILs only "not on main" and "tree dirty" (the uncommitted profile), by design.
- `PROD_CURRENT_SHA_CMD` printed `13b06ed2ae7558b4c1bd6b79fb7f9f6c24ad6d73`; `PROD_VERIFY_CMD` on it: `prod-verify: ok 13b06ed…`, exit 0.
- `DEPLOY_CMD` on the same sha: found the status-triggered run 42841847184, verify ok, exit 0, 4.5 s. On `2853e38`, which no status run deployed, with a 3 s timeout: exit 1.
- `PROD_ROLLBACK_CMD`: never run to prove it (the project has no dry form). Its dispatch path was proven by hand on 2026-11-10 in step 7: rollback to `2853e38`, verify 0, redeploy `13b06ed`, verify 0. The script itself is covered by Vitest only (`scripts/prod-deploy.test.ts`), so it is **unproven on the live system**.
- Deliberate breaks were not repeated: the changed env values (`DEPLOY_CMD`, `PROD_*`) are not read by the four scripts.

Note `2026-11-12`, change `portal-walking-skeleton` (Phase 6): §§ 2, 3, 6 and 9 were filled from the plan; `--setup` has not re-proven these rows (owner row 6.16 before S-01).

Refresh `2026-11-13`, on branch `feat/phase2-run-setup`, phase-2 rows (owner row 6.16; the owner accepted the recommended values, no questions asked):
- DETECT diff against the profile: § 6 gained the kit's contract, components, prototype `/styleguide/screens` and copy source `designs/docs/SCREENS.md` (the kit is a Next app; its docs list the portal screens). §§ 2, 3, 9 unchanged on disk.
- `validate-rule-files.sh`: PASS (18 files, 173 paths).
- `baseline.sh`: `Baseline on feat/phase2-run-setup at 60b80e3: lint OK; typecheck OK; unit OK 58 passed; build OK; smoke OK` (58 test files, 1328 tests; smoke = `portal-local.sh smoke 3100`).
- § 3 `DEV_CMD` on the visual port: `scripts/portal-local.sh serve 3101` answered `/` with 200, stopped with `lsof -ti :3101 | xargs kill`, port freed.
- `preflight.sh` on the branch: FAIL only "not on main", "tree dirty" (by design) and "production drift" while the docs-only merges #59/#60 (main 60b80e3) were deploying; every other line PASS.
- Deliberate breaks not repeated: no env value changed.
- Same day after `/10x-e2e-setup` (recommended values): § 2 e2e row, § 3 E2E port 3102, § 9, § 11 E2E=`on`; `GATE_E2E` = `pnpm exec playwright test` proven: `1 passed` from a cold server, port 3102 free after. Seed break (static assets not copied into the standalone build) turned it red, restored green. `validate-rule-files.sh` PASS after the edits.

Refresh `2026-11-15`, on branch `docs/autonomous-run-refresh-2026-11-15` (the owner asked for `--setup` before the run; DETECT answered everything, no questions asked):
- DETECT diff against the profile:
  - § 5 `PROD_VERIFY_CMD` exits 3 and 5, after PR #69;
  - § 6 the design source is now the owner's 2026-11-14 decision and `theme-values.md`, with `designs/` kept as history and the shared components in `src/` (PR #75);
  - § 2 smoke also checks `/api/health/ready`.
  - §§ 1, 3, 4, 7–11 unchanged on disk. E2E is still not a `ci-local` job.
- `validate-rule-files.sh`: PASS (21 files, 224 paths).
- `baseline.sh`: `Baseline on docs/autonomous-run-refresh-2026-11-15 at c87e54b: lint OK; typecheck OK; unit OK 80 passed; build OK; smoke OK; e2e OK 25 passed` (80 test files, 1743 tests).
- Deliberate breaks not repeated: only the `PROD_VERIFY_CMD` comment changed in the env, and the four scripts do not read it.
- 2026-11-24 (run 2026-11-23-audit-fixes-2, Step 5b): `CI_JOBS` gains `e2e` (§ 5 and env) after `landing-gates` (#115) added the `scripts/ci-local.sh` job `e2e` (Playwright `anon` project); § 11 E2E sentence updated. ci-status reads only `CI_STATUS_CONTEXT`, so the gate behaviour is unchanged.

Refresh `2026-11-25` to skill_version 7 (10x-cli 1.35), on branch `docs/autonomous-run-profile-v7`: new slots only,
`RUN_HUMAN_CHECKPOINTS=end` and `IMPL_DRIVER=implement` (owner's answers); every other slot re-detected unchanged.
`validate-rule-files.sh` PASS (29 files, 390 paths); `tree-clean.sh` CLEAN; `preflight.sh` 14 PASS, 2 SKIP (no DB),
FAILs only "not on main" and "main differs from origin", by design on a branch. Baseline (no code change on the
branch, measured on main the same day): `Baseline on main at d0d4f63: lint OK; typecheck OK; unit OK 206 files /
3875 tests; build OK; smoke OK; e2e OK 113 passed`. Deliberate break `IMPL_DRIVER="bogus"` stayed green
(`preflight.sh` only checks `goal-implement`): Skill change, the env is right.
