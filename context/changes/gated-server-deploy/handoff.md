# Handoff — `gated-server-deploy` (slice F-02)

Written by the `/10x-impl-review gated-server-deploy` step of run `2026-11-09-f02-f03`. Full-plan review done: 0 critical, 3 warnings fixed in `086a3a0`, verdict APPROVED, `MERGE: CLEAR`; `change.md` is `impl_reviewed`. The next agent must not dispatch any workflow, write secrets/variables or touch the server; at archive F-02 becomes `in-progress`, never `done` (plan "Archive handling (roadmap)").

## 1. State

| | |
|---|---|
| Branch | `feat/gated-server-deploy`, cut from `main` at `8951b9a` |
| Commits | phase 1 `ec24695`, phase 2 `c2caa11`, phase 3 `1ccb45a` + `0cdc41f`, phase 4 `ab68f8e`, review fix `086a3a0`, plus docs commits (this step's: `docs(gated-server-deploy): impl review`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md` = 11: `[reviewer] (CI at ship)` 2.7, 3.8 and `[human]` 4.9-4.17 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/gated-server-deploy/reviews/impl-review.md` | review report, F1-F9, ends `MERGE: CLEAR — …` |
| `deploy/README.md` | (fix `086a3a0`) § 13 step 3 key line with `from="100.64.0.0/10,fd7a:115c:a1e0::/48"`; § 10 retention matches `prune` (`KEEP_IMAGES=3` in total) and revocation/removal of `ad-deploy` |
| `scripts/ci-local.sh` | (fix `086a3a0`) header comment: job `image` mirrors `image.yml` `publish` / `deploy.yml` `build` (the removed `image` job no longer named) |
| `.github/workflows/image.yml` | (fix `086a3a0`) header comment, same correction |
| `context/changes/gated-server-deploy/plan.md` | rows 1.6, 3.7, 4.8 ticked `— 086a3a0 (impl-review)` |
| `context/changes/gated-server-deploy/change.md` | `status: impl_reviewed` |
| `context/changes/gated-server-deploy/follow-ups/review-fixes.md` | + "First real deploy proves what the run only simulated" (Trigger: § 13 step 6 / row 4.14); 5 `Trigger:` lines |
| `context/changes/gated-server-deploy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/gated-server-deploy` |
| `pnpm lint` / typegen + `tsc --noEmit` / `pnpm build` | rc 0 / rc 0 / rc 0 (before the fix; fix is comments/docs only, lint re-run rc 0 after) |
| `vitest run --passWithNoTests` (sandbox off) | 22 files / 395 tests = baseline 19 / 336 + 3 files / 59 tests (58 in the three new files + 1 in `ci-local.test.ts`) |
| shellcheck v0.11.0, tracked set | rc 0, 12 files (before and after the fix) |
| actionlint 1.7.7 | rc 0 (before and after) |
| installer container test | `ALL PASSED`, incl. the three `ad-deploy` PASS lines |
| after fix: `ci-local.test.ts` + `deploy-workflow.test.ts` | 92 passed |
| Break 1: `write_env` before `smoke` in `ad-deploy-root` `cmd_deploy` | 2 smoke-failure tests red on `deploy.env` bytes; restored, green. Meta: proves ordering, not just exit code |
| Break 2: drop the `DEPLOY_ENABLED` conjunct from job `deploy` `if` | YAML gate test red; restored. Meta: only this test holds the gate policy |
| bash EXIT trap on SIGTERM/SIGHUP | runs (rc 143/129): `cleanup` covers an ssh drop mid-pull |
| Hook bypass | none (`.claude/` absent from diff, no `--no-verify`) |
| Server | `ssh ad-ops status` only: `app_tag=2853e38af90ff007062d0984b379723a6a19000c`, `image_present=yes` |
| E2E | off (contract) |

## 4. Next command

`/10x-archive gated-server-deploy` then ship

## 5. Open

- **Ship rows** (`[reviewer] (CI at ship)`): 2.7 — `scripts/ci-local.sh --log <PR head sha> ops-check` contains `^PASS: ad-deploy deploy reads the token from stdin through sudo$` before `ALL PASSED`; 3.8 — same log contains `^::: actionlint$` after `^::: shellcheck \(12 files\)$` (`job_ops_check`).
- **`[human]` rows 4.9-4.17** (maintainer, `deploy/README.md` § 13): package Actions access; Tailscale OAuth + `TS_OAUTH_CLIENT_ID`/`TS_OAUTH_SECRET`; deploy key with `from=` + `DEPLOY_SSH_KEY`/`DEPLOY_KNOWN_HOSTS`/`DEPLOY_HOST`; re-install ops as root; `DEPLOY_ENABLED=true`; first real deploy (exact check in `follow-ups/review-fixes.md` "First real deploy…", impl-review F4); rollback drill to `2853e38…`; revoke PAT, apply Profile change, F-02 `done` via `/10x-roadmap`; confirm the deviations.
- **Profile change:** (not applied) `DEPLOY_CMD` none; `DEPLOY_WATCH_CMD` = `gh run list --workflow Deploy --limit 10 --json databaseId,headSha,event,status,conclusion` then `gh run watch <id> --exit-status`; `PROD_VERIFY_CMD` = `scripts/prod-verify.sh {sha}`; `PROD_ROLLBACK_CMD` = `gh workflow run Deploy --ref main -f sha={prev_sha}`; § 5 "Image workflow" row fallback only. Apply via `/10x-autonomous-run --setup` after the first real deploy.
- **Archive handling:** F-02 `in-progress` in At a glance and `### F-02`, Backlog note per plan, S-07 stays `proposed`; close `2026-11-08-vps-agent-ops` #3/#4 and `2026-11-07-first-video-fetch` "better-sqlite3 prebuild" with a pointer here.
- Observations (accepted): F5 hardening flags in `ad-deploy-root` `smoke` are an array form of the same string; F6 SIGKILL mid-pull leaves the throwaway config (token expires with the job); F7 trust boundary = push access / status posters (plan Known risks); F8 dispatch of an existing GHCR image skips the runner smoke (server smoke still runs); F9 deliberate helper duplication between root scripts.
- Follow-ups: `context/changes/gated-server-deploy/follow-ups/review-fixes.md` (5 entries).

## 6. Autonomous decisions

- **No `AskUserQuestion`**: the skill's "how to proceed" and triage prompts decided in place — triage now, CRITICAL none, cheap WARNINGs fixed, the rest recorded. Would change: an interactive session.
- **`from=` on the deploy key (F1)**: chosen — add the tailnet ranges as for `ad-ops`. Rejected — the implementer's "no `from=`, rely on the Tailscale ACL". Why: ephemeral tailnet nodes still get addresses in `100.64.0.0/10`/`fd7a:115c:a1e0::/48`, so `from=` costs nothing and stops a leaked key off-tailnet. Would change: the runner reaching the server outside the tailnet (it does not: `DEPLOY_HOST` is a MagicDNS name).
- **F4 as WARNING, not a blocker**: the live path cannot be proven before the `[human]` steps by contract; it is row 4.14 with an exact check. Would change: a dispatch being allowed to this run.
- **Rows ticked**: 1.6, 3.7, 4.8 (4.8 only after F1/F2); 2.7, 3.8 left for ship. Would change: a ci-local log of the PR head being available now.
- **Full Vitest not re-run after `086a3a0`**: the fix touches comments and Markdown only; the affected suites (shellcheck, actionlint, `ci-local.test.ts`, `deploy-workflow.test.ts`, lint) were re-run green. Would change: a code change in the fix.
