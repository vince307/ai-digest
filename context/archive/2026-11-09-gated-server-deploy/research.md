---
date: 2026-11-09T21:14:28+01:00
researcher: vince307 (autonomous run 2026-11-09-f02-f03, /10x-research step)
git_commit: 42f0f9918ecf6a3d9f82d1f3df7d3f6fbb508d03
branch: feat/gated-server-deploy
repository: vince307/ai-digest
topic: "F-02 gated-server-deploy: trigger on the ci-local status, GHCR token flow, Tailscale, deploy account shape, verify/rollback, skip gate"
tags: [research, deploy, github-actions, ghcr, tailscale, deploy-ops, ci-local]
status: complete
last_updated: 2026-11-09
last_updated_by: vince307 (autonomous run)
---

# Research: F-02 `gated-server-deploy`

**Date**: 2026-11-09T21:14:28+01:00
**Researcher**: vince307 (autonomous run `2026-11-09-f02-f03`)
**Git Commit**: `42f0f99` (branch = `main` `8951b9a` + the change-identity commit)
**Branch**: `feat/gated-server-deploy`
**Repository**: vince307/ai-digest

## Research Question

From `change.md` (corrections 2, 6, 7, 8 and the follow-ups) and the run contract (Change 1): can the maintainer's
design work as written — a `Deploy` workflow fired by the green `ci-local` commit status on `main`'s head plus
`workflow_dispatch <sha>`, building and pushing `ghcr.io/vince307/ai-digest:<sha>` with the job's `GITHUB_TOKEN`,
joining the tailnet, ssh to the server, pulling with the same short-lived token over stdin, writing `APP_TAG`,
verifying, logging out — and how to settle the open choices:
(a) `on: status` with a user-token status; payload fields for the main-tip filter;
(b) `GITHUB_TOKEN` push to the existing private package and hand-off for the server pull;
(c) `tailscale/github-action` version/pin, OAuth client vs auth key, ACL tags;
(d) broad `deploy` account vs narrow forced command;
(e) "verify" for a CLI image with no service, rollback;
(f) a skip gate that keeps the workflow inert until enabled, proven statically.

## Summary

The maintainer's design is feasible as written, with two adjustments the plan should adopt and one owner-side check.

- **(a) Trigger works.** A status posted by `scripts/ci-local.sh` `post_status_to` with the maintainer's `gh` (user OAuth) token fires `on: status`; only events created with `GITHUB_TOKEN` are suppressed (GitHub docs, "Triggering a workflow from a workflow"). `on: status` runs the workflow file of the default branch only, with `GITHUB_SHA` = last commit on the default branch, and has no `types`/`branches` filter, so every status on every commit (each `pending`, `success`, `failure`, `error` of `ci-local`, on PR branches too) creates a run; the filter is a job-level `if:` on `github.event.context == 'ci-local' && github.event.state == 'success'` plus a main-tip check. `github.event.branches` is NOT a head test ("the SHA may or may not be the head of the branch", max 10). Main-tip check: `github.event.sha == github.sha` in the `if` (cheap, since `GITHUB_SHA` is main's tip for this event) and a re-check against `gh api repos/$GITHUB_REPOSITORY/commits/main` in the first step (CoiledSpring's `Resolve commit SHA` pattern), because main can move between event and job.
- **(b) GHCR push already works with `GITHUB_TOKEN`:** workflow `Image` run `42641855425` (2026-11-09, `workflow_dispatch` on `2853e38`) job `publish` succeeded at its `docker/login-action` and `Push` steps with `secrets.GITHUB_TOKEN` + `packages: write` into `ghcr.io/vince307/ai-digest`, so the package already grants this repository's Actions write access (the docs' "Manage Actions access" precondition is met; observed, not read from package settings — the local `gh` token lacks `read:packages`). The token expires when the job ends (max 6 h on hosted runners). **Adjustment 1:** split into two jobs like CoiledSpring and `image.yml` `publish`: `build` holds `packages: write`; `deploy` holds only `packages: read`, and only that read token goes to the server (stdin). The design's "one job, same token" would hand a write-capable token to the server; two jobs keep "job token, no PAT" and weaken nothing. Using the token off-runner is undocumented either way (inference; CoiledSpring's `deploy.yml` relies on the same).
- **(c) Tailscale:** CoiledSpring pins `tailscale/github-action@d1b6cd204f8dceda5b3eaad7f1f767be390056cd # v4.2.0`; latest is `v4.4.0` = `064b10558093f38325e838ddea35486bdc6b1d5c` (2026-10-29). `authkey` is deprecated in favour of an OAuth client (`oauth-client-id`, `oauth-secret`), which needs the writable `auth_keys` scope and at least one tag defined in `tagOwners`. The existing tailnet policy (CoiledSpring README) already has `tag:ci` and the grant `tag:ci → tag:server tcp:22` to the same VPS, so a new OAuth client with `tag:ci` needs no ACL change. Recommend: pin `v4.4.0` by sha, a separate OAuth client for this repo (independent revocation), `tags: tag:ci`.
- **(d) Narrow forced command, recommended.** A broad account is a docker-group user (= root on a host that also runs CoiledSpring), and the name `deploy` (uid 1000) is already CoiledSpring's. **Adjustment 2:** a new account `ad-deploy` modelled on `ad-ops`: forced command `/usr/local/sbin/ad-deploy` (same character filter), one sudo rule to `/usr/local/sbin/ad-deploy-root`, which accepts exactly `deploy <40-hex>` (token on stdin) and `status`; fixed image name, throwaway `DOCKER_CONFIG`, login → pull → logout → remove inside one root call, `deploy.env` written atomically by root. Separate from `ad-ops` so the agent's key cannot deploy (profile § 5: no deploy by the run). `install-ops.sh` grows a second user/sudo rule/sshd `Match` block (or a sibling installer) and its container test grows the same assertions.
- **(e) Verify** for an image with no service = inside `ad-deploy-root deploy`: image pulled and `docker image inspect` succeeds for `$IMAGE:$sha` (optionally its `org.opencontainers.image.revision` label equals `$sha` if the build adds it), a hardened offline smoke `docker run --rm --network none … $IMAGE:$sha` with an expected exit (e.g. `fetch` without key → exit 2, as `scripts/image-smoke.sh` does), only then `APP_TAG`/`LAST_GOOD_TAG` are written; the job then reads `status` back and asserts `app_tag=$sha`. Rollback = `workflow_dispatch` with the previous sha (image already present → no build, `docker manifest inspect` skip as in CoiledSpring). Disk retention `KEEP_IMAGES` (~1.15 GB per image, runbook § 6) in the root script.
- **(f) Skip gate:** `vars` is available in `jobs.<id>.if` (`secrets` is not); a job skipped by `if` reports "Success"/"skipped", never failure. Gate every job on `vars.DEPLOY_ENABLED == 'true'` (unset by default → skipped). Prove statically: `docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.7` (present locally, exit 0 on today's workflows; latest is 1.7.12) and a Vitest test that parses `.github/workflows/deploy.yml` with the existing `yaml` dependency and asserts triggers, permissions, the gate in every job's `if`, pinned action shas, and no `secrets.*` in argv.

## Detailed Findings

### (a) `on: status` from the `ci-local` status

- `scripts/ci-local.sh` `post_status_to` posts `gh api -X POST "repos/{owner}/{repo}/statuses/<sha>" -f state=… -f context=$CONTEXT` (default `ci-local`) with the maintainer's `gh` login, so the event is created by a user token, not by `GITHUB_TOKEN`.
- GitHub docs, https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow: "events triggered by the `GITHUB_TOKEN` will not create a new workflow run" (exceptions `workflow_dispatch`, `repository_dispatch`); "you can use … a personal access token instead of `GITHUB_TOKEN` to trigger events". No `status`-specific sentence exists; the conclusion "a user-token status fires `on: status`" follows from this general rule (inference from the documented rule, not an observed run). Consequence for the plan: nothing in the Deploy workflow may post a status with `GITHUB_TOKEN` expecting to chain.
- https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#status: activity types "Not applicable"; `GITHUB_SHA` "Last commit on default branch"; `GITHUB_REF` "Default branch"; "This event will only trigger a workflow run if the workflow file exists on the default branch." Consequences: (1) the workflow is inert until merged to `main` and then live immediately (the contract's SAFETY point); (2) `actions/checkout` must use `ref: <event sha>`, never the default; (3) `on.status` takes no `branches` filter (workflow-syntax lists branch filters only for push, pull_request(_target), merge_group, workflow_run).
- Payload (https://docs.github.com/en/webhooks/webhook-events-and-payloads#status): `sha`, `state` (pending|success|failure|error), `context`, `description`, `target_url`, `branches` ("Each branch contains the given SHA, but the SHA may or may not be the head of the branch. The array includes a maximum of 10 branches."), `commit`, timestamps. So `contains(github.event.branches.*.name, 'main')` is not a head test.
- Filter recommended: job `if: vars.DEPLOY_ENABLED == 'true' && (github.event_name == 'workflow_dispatch' || (github.event.context == 'ci-local' && github.event.state == 'success' && github.event.sha == github.sha))`; then the first step re-reads `gh api repos/$GITHUB_REPOSITORY/commits/main --jq .sha` and skips (output `skip=true`, exit 0) when it differs — CoiledSpring `deploy.yml` step `Resolve commit SHA` does this for `workflow_run`. `workflow_dispatch` should also refuse a ref other than `main` (as `image.yml` step `Resolve commit SHA`) and validate `^[0-9a-f]{40}$`.
- Cost/noise: every `ci-local` status (one `pending` + one final per run, plus `reused` successes and `error` recoveries; PR branches included) creates a workflow run whose jobs are skipped. Skipped jobs take no runner; the Actions list fills with skipped runs. Acceptable; say so in the runbook.
- Adjacent risk (follow-up `2026-11-08-ci-local-pending-recovery` "Harden the signal and lock windows"): a `success` later overwritten by `error` (`recover_dead`) fires the deploy at the `success`; the later `error` changes nothing. Out of scope; the deploy's own verify is the guard.
- `concurrency: { group: deploy, cancel-in-progress: false }` as CoiledSpring: a `reused` success and a dispatch cannot interleave.

### (b) GHCR: push and the server pull with `GITHUB_TOKEN`

- Docs (https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry): "the `GITHUB_TOKEN` will not have permission to push the package if you have previously pushed a package to the same namespace, but have not connected the package to the repository"; https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility#ensuring-workflow-access-to-your-package: user-scoped packages need "Manage Actions access" → Add repository.
- Observed (`gh run view 42641855425`): `Image` job `publish` → steps `Run docker/login-action@8aa5831…` success, `Push` success, on 2026-11-09 for `2853e38`; earlier `workflow_run` runs (`9379ef3`, `53c7bb4`, `27e9a4f`) also concluded success. So this repository's `GITHUB_TOKEN` with `packages: write` can push to `ghcr.io/vince307/ai-digest` today. `gh api /user/packages/container/ai-digest` returned 403 (`read:packages` scope missing on the local token), so the package settings themselves were not read. Owner-side check for the runbook: Package settings → Manage Actions access lists `vince307/ai-digest` with Write (needed by `build`; Read is implied for `deploy`).
- Token lifetime (https://docs.github.com/en/actions/concepts/security/github_token): "expires when the job finishes or after its effective maximum lifetime"; hosted runners: max 6 h. A token handed to the server is dead once the `deploy` job ends; the root script must still never write it to disk outside a throwaway `DOCKER_CONFIG` removed in a trap.
- Off-runner use: not documented either way (subagent found no statement); CoiledSpring `deploy.yml` step `Log the server in to GHCR` pipes `secrets.GITHUB_TOKEN` of a `packages: read` job into `docker login` on the server. Treat as inference; the first real deploy (a `[human]` row) proves it.
- Scope: `GITHUB_TOKEN` permissions are limited to the repository that runs the workflow, unlike the classic PAT of runbook § 6, which "czyta wszystkie prywatne pakiety konta, także CoiledSpring". Two jobs (`build`: `packages: write`; `deploy`: `packages: read`, `contents: read`) mirror CoiledSpring and `image.yml` `publish`. Recommended over the design's single job (see Summary, adjustment 1).
- Build: reuse `image.yml` `publish`'s pinned actions and run `scripts/image-smoke.sh` before push (CoiledSpring does not smoke; this repo's `publish` does). Add `org.opencontainers.image.revision` / `.source` labels if the plan wants the server-side revision check. On `workflow_dispatch` skip the build when `docker manifest inspect $IMAGE:$sha` succeeds (rollback without rebuild), as CoiledSpring step `Check for an existing image`.
- Package stays private (contract); nothing in this design needs it public.

### (c) `tailscale/github-action`

- CoiledSpring `deploy.yml` job `deploy`: `tailscale/github-action@d1b6cd204f8dceda5b3eaad7f1f767be390056cd # v4.2.0` with `oauth-client-id: secrets.TS_OAUTH_CLIENT_ID`, `oauth-secret: secrets.TS_OAUTH_SECRET`, `tags: tag:ci`.
- Latest release `v4.4.0` = `064b10558093f38325e838ddea35486bdc6b1d5c` (2026-10-29; GitHub releases/tags API). v4.3.0 = `99a8333667fff04fdd6cffb46dfd409f8329a7bf`.
- `action.yml` (main): `authkey` carries a `deprecationMessage` recommending an OAuth client; `tags` doc: the OAuth client "must have the `auth_keys` scope and all tags on the OAuth client must match all tags specified here". README: "At least one tag is required". Tailscale KB 1068 (tags): a tag must exist in `tagOwners` before use. KB 1276: scope "Auth Keys > Write"; workload identity federation (`audience` + `id-token: write`) is now offered as an alternative.
- Existing tailnet (CoiledSpring `deploy/README.md` § 2): `tagOwners` has `tag:ci`, grant `tag:ci` → `tag:server` `tcp:22`, OAuth client with `auth_keys` + `tag:ci`. The ai-digest server is the same VPS (`tag:server`), so `tag:ci` already reaches its sshd; the ssh key + forced command is what narrows ai-digest's job to its own account.
- Recommendation: pin `v4.4.0` by sha; a new OAuth client "ai-digest deploy" (scope `auth_keys` write, tag `tag:ci`) with repo secrets `TS_OAUTH_CLIENT_ID`/`TS_OAUTH_SECRET`; no ACL edit. Rejected: reusing CoiledSpring's client secrets (shared revocation), `authkey` (deprecated, expiring), OIDC federation (new mechanism, unproven here; reconsider later).

### (d) Account shape: broad `deploy` vs narrow forced command

| | Broad (CoiledSpring shape) | Narrow `ad-deploy` (recommended) |
|---|---|---|
| Privilege | docker group = root on the host, incl. CoiledSpring's containers, volumes, DB (CoiledSpring `deploy/bootstrap.sh`: `usermod -aG docker`) | forced command → one sudo rule → root script with a fixed allowlist: `deploy <40-hex>` and `status` |
| Name/uid | `deploy` is taken by CoiledSpring (runbook § 7: uid 1000); a second docker user (`ad-deploy` in docker) still ≈ root | new user, no docker group, no shell use (ForceCommand), `PermitTTY no`, no forwarding (copy `install-ops.sh` sshd block) |
| Token handling | `docker login` into the user's `~/.docker/config.json`, `docker logout` in an `always()` step; a cut-off job leaves a (short-lived) credential on disk | token read from stdin by root, throwaway `DOCKER_CONFIG` (`mktemp -d`), login → pull → logout → `rm -rf` in a trap, all inside one call (runbook § 6 pattern) |
| `deploy.env` | written by the deploy user (CoiledSpring: `.env` in an app dir it owns) | stays `root:root` 644, written atomically by root; `ad-ops-root` `read_tag` keeps reading it unchanged |
| File sync | CoiledSpring `scp`s scripts into `/opt/coiled-spring` | nothing synced: the root script ships via `install-ops.sh` (§ 10 "CI jej nie wdraża — po merge'u powtórz krok 3") |
| Change to this repo | new bootstrap of a docker user (not in repo today) | `install-ops.sh` gains user `ad-deploy`, `/usr/local/sbin/ad-deploy` + `ad-deploy-root`, sudoers line, sshd `Match User ad-deploy`; `install-ops.test.sh` the same assertions + the `ops`/`root` snapshot guard extended to `ad-ops`; shellcheck file sets (`ci-local.sh` `job_ops_check` case, `image.yml` `shellcheck` step, `AGENTS.md` command) add the two new files; Vitest dry-run tests like `deploy/ops/ad-ops.test.ts` |

- Why a separate account and not a `deploy` command on `ad-ops`: `ad-ops`'s key is the agent's (runbook § 2, § 4), and profile § 5 says the run never deploys; mixing would give the agent a deploy. Two accounts, two keys, two sudo rules keep the boundaries auditable (`journalctl -t ad-ops` / `-t ad-deploy`).
- Shared pieces: the character filter of `deploy/ops/ad-ops` must admit the `deploy <sha>` words (it already allows `[A-Za-z0-9._:/ -]`); stdin reaches the root script through `exec sudo -n` (sudo hands its stdin to the command; to be proven by a test in the installer container). The root script must read at most one line of bounded length and validate it (e.g. `^[A-Za-z0-9_]{20,255}$`) before use, and never echo it. `ad-ops-root` `status` can stay the read path; `ad-deploy-root status` is optional (the job can verify through its own account).
- Lock: `flock` on `/opt/ai-digest/.deploy.lock` (CoiledSpring `deploy.sh`) so a manual § 6 pull and a deploy cannot interleave; `probe-transcripts` reads `APP_TAG` once, so no lock needed there.
- `install-ops.sh` already refuses to touch CoiledSpring (`snapshot` before/after for `ops` and `root`); the new block must extend the guard to `ad-ops` too.

### (e) Verify and rollback for a CLI image

- There is no service and no health URL (`Dockerfile` `ENTRYPOINT tsx src/core/cli.ts`; `src/core/cli.ts` `main` handles `fetch`, `add-source`, `probe-transcripts`, unknown → exit 2). Nothing on the server runs the engine on a schedule (S-07).
- Proposed verify, in order inside `ad-deploy-root deploy <sha>`: pull `$IMAGE:<sha>` (skip if present) → `docker image inspect` ok → hardened offline smoke `docker run --rm --pull never --network none --read-only --tmpfs /tmp:… --cap-drop ALL --security-opt no-new-privileges $IMAGE:<sha> fetch` must exit 2 with the `YOUTUBE_API_KEY` message (the `fetch` check of `scripts/image-smoke.sh`; no secrets, no data mount) — or the `probe-transcripts` offline check (exit 1, 8 error rows) — → write `APP_TAG=<sha>` and `LAST_GOOD_TAG=<sha>` atomically (tmp + `mv`) → prune to `KEEP_IMAGES` (CoiledSpring default 5; here ~1.15 GB each, runbook § 6 — plan picks, e.g. 3). On a failed smoke: `deploy.env` unchanged, exit 1 (nothing running to roll back).
- Job-side verify: `ssh ad-deploy status` (or the root script's final output) shows `app_tag=<sha>` and `image_present=yes`.
- `LAST_GOOD_TAG`: with verify-before-write, `APP_TAG` only ever holds a verified tag, so `LAST_GOOD_TAG` is redundant today; keep it (cheap, CoiledSpring parity, S-07's timer may need "previous good") — plan decides.
- Rollback = `workflow_dispatch` with the previous full sha: `build` skips when the manifest exists, `deploy` runs the same path; image already on disk → no pull. Migrations stay forward-only (`change.md` § Migration).
- Profile proposals (handoff "Profile change:", not edited now): `DEPLOY_CMD` = `gh workflow run Deploy --ref main -f sha={sha}` (only after the maintainer enables); `DEPLOY_WATCH_CMD` = `gh run watch` of that run; `PROD_VERIFY_CMD` = a new `scripts/prod-verify.sh {sha}` built on `prod-common.sh` (`ops_or_exit status`, `app_tag_of` == sha and `image_present=yes`; exit 4 unreachable); `PROD_ROLLBACK_CMD` = the dispatch with `{prev_sha}`. Note: with `on: status` the merge's own `ci-local` success already deploys; `DEPLOY_CMD` then only needs to watch.

### (f) Skip gate and static proof

- https://docs.github.com/en/actions/reference/workflows-and-actions/contexts: `jobs.<job_id>.if` may use `github, needs, vars, inputs` — `vars` yes, `secrets` no.
- https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions: "the job will be marked as skipped"; "A job that is skipped will report its status as 'Success'." The run-level conclusion with every job skipped is not stated in primary docs (shows as skipped in practice; unconfirmed).
- Gate: `vars.DEPLOY_ENABLED == 'true'` in the `if` of `build` (and `deploy` via `needs` + its own copy of the condition, defensive). Unset variable → empty string → false → skipped. The ship step's own `ci-local` success on the merge sha therefore creates a skipped run, not a failure, until the maintainer sets the variable (a `[human]` row, after secrets and the server install).
- Static proof without dispatch: (1) actionlint — `rhysd/actionlint:1.7.7` is present locally; `docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.7` exited 0 on today's `.github/workflows/` (observed this step, sandbox disabled). Latest is 1.7.12; pinning a new tag means a pull (allowed? it is a read-only GET of a public image — the plan decides; 1.7.7 suffices). actionlint also runs shellcheck on `run:` blocks. (2) A Vitest test (e.g. `scripts/deploy-workflow.test.ts`, within the `scripts/**` include) parsing the YAML with the existing `yaml` dependency (`package.json`; used by `src/core/config/sources.ts`) and asserting: `on` has exactly `status` and `workflow_dispatch` (input `sha` required); every job `if` contains `vars.DEPLOY_ENABLED == 'true'`; `build` alone has `packages: write`; `deploy` has `packages: read`; every `uses:` is pinned to a 40-hex sha; the token reaches ssh only via stdin (`printf … |`), never as an argument; `concurrency.cancel-in-progress` false. (3) Optionally a tiny evaluator test of the `if` expression for the event matrix (pending/success/other context/non-tip/dispatch, variable unset/'true'). Should actionlint join `scripts/ci-local.sh` `job_ops_check`? It would make the proof part of the gate; plan decides (adds a pinned image to the local CI).

## Code References

- `.github/workflows/image.yml` — job `publish` (`permissions: packages: write`, `docker/login-action` with `secrets.GITHUB_TOKEN`, `docker push`), job `image` (unreachable), pinned action shas (`actions/checkout` v7.0.1, `docker/setup-buildx-action` v4.4.1, `docker/build-push-action` v7.4.0, `docker/login-action` v4.8.0).
- `.github/workflows/ci.yml` — workflow `CI`, dispatch-only.
- `scripts/ci-local.sh` — `post_status_to` / `post_status` (`gh api -X POST repos/{owner}/{repo}/statuses/<sha>` with `context=$CONTEXT`), `job_ops_check` (shellcheck file set: `deploy/*.sh`, `scripts/*.sh`, `deploy/ops/ad-ops`, `deploy/ops/ad-ops-root`), `job_image` (buildx + `image-smoke.sh`), `recover_dead` (`error: interrupted` overwrite).
- `scripts/image-smoke.sh` — offline smoke incl. `better-sqlite3 loads`, hardening flags array `hard`.
- `scripts/prod-common.sh` (`ops`, `ops_or_exit`, `app_tag_of`, `is_sha`, `EXIT_NO_ACCESS`), `scripts/prod-current-sha.sh`.
- `deploy/ops/ad-ops` — forced command: character allowlist, `MAX_WORDS`, `exec sudo -n "$ROOT_CMD"`.
- `deploy/ops/ad-ops-root` — `IMAGE`, `read_tag`, `cmd_status`, `cmd_probe_transcripts`, `run`, `audit`, dry-run hooks `AD_OPS_DRY_RUN` / `AD_OPS_APP_DIR` / `AD_OPS_TEST_PATH`.
- `deploy/ops/install-ops.sh` — `OPS_USER`, `ensure_dir`, `install_file`, sudoers via `visudo -cqf`, sshd `Match User` drop-in with `snapshot` / `restore_sshd` guard for `ops`/`root`.
- `deploy/ops/install-ops.test.sh`, `deploy/ops/ad-ops.test.ts` — container and Vitest tests of the above.
- `deploy/README.md` § 6 (manual pull with throwaway `DOCKER_CONFIG`, `deploy.env` written by hand), § 7 (uid 1000 note), § 10 (GHCR retention "to F-02"), § 11 (local CI, status semantics).
- `Dockerfile` — `USER node`, `ENTRYPOINT tsx src/core/cli.ts`; `src/core/cli.ts` `main` (commands `fetch`, `add-source`, `probe-transcripts`; unknown command exits 2).
- CoiledSpring (read-only): `.github/workflows/deploy.yml` (jobs `build` → `deploy`, `concurrency: deploy`, main-tip check in step `Resolve commit SHA`, `tailscale/github-action@d1b6cd2… # v4.2.0` with `tags: tag:ci`, token over stdin into `docker login`, `docker logout` in an `always()` step); `deploy/deploy.sh` (`write_env`, `LAST_GOOD_TAG`, `KEEP_IMAGES`, `flock`); `deploy/bootstrap.sh` (`useradd` + `usermod -aG docker` for `deploy`); `deploy/README.md` (ACL `tag:ci` → `tag:server` `tcp:22`, OAuth client scope `auth_keys`); `deploy/ops/install-ops.sh` (`ops` user, no docker group).

## Architecture Insights

- Shape mirrors CoiledSpring (`build` → `deploy`, concurrency group, tailnet + plain sshd, token over stdin) but the server side mirrors this repo's own `ad-ops` pattern: forced command → single sudo rule → root script with an allowlist, dry-run hooks for Vitest, a container test for the installer. Nothing that runs as root comes from CI; the root script ships with `install-ops.sh` by the maintainer.
- `deploy.env` remains root-owned data that is parsed, never sourced (`ad-ops-root` `read_tag`); the new writer must keep that invariant and the 40-hex validation.
- `Image` workflow: after F-02, `Deploy`'s `build` job duplicates `image.yml` `publish`. Options: retire `Image` (and update profile § 5 "Image workflow" row, runbook § 6/§ 10, `AGENTS.md`), or keep it dispatch-only as a build-without-deploy fallback. Recommendation: retire `publish` and the unreachable `image` job, keep nothing that pushes outside `Deploy` (one GHCR write path); the plan records it. Its `ops-check` job is already mirrored by `ci-local`.
- GHCR-side retention: the run may not touch GHCR (contract); a runbook note (maintainer deletes old versions, or a later change) is the scope.
- Phase shape for the plan (none touch rendered UI; no UI in this slice):
  1. **Server deploy entry point** (`deploy/ops/ad-deploy`, `ad-deploy-root`: `deploy <sha>` with stdin token, throwaway `DOCKER_CONFIG`, lock, verify smoke, atomic `deploy.env`, retention; `status`) — Driver `tdd` (Vitest dry-run tests like `ad-ops.test.ts`).
  2. **Installer** (`install-ops.sh` user/sudo/sshd for `ad-deploy`, guard extended) + `install-ops.test.sh` + shellcheck file sets — Driver `impl` (container test proves it).
  3. **Deploy workflow** (`.github/workflows/deploy.yml`: triggers, gate, two jobs, pinned actions, main-tip check) + YAML-parsing Vitest test + actionlint — Driver `tdd` for the YAML test, then impl.
  4. **Retire/rework `Image`** + `scripts/prod-verify.sh` (proposed `PROD_VERIFY_CMD`, Vitest with stubbed ssh like `prod-current-sha.test.ts`) — Driver `tdd`.
  5. **Runbook + docs** (`deploy/README.md` new section in Polish: OAuth client, ssh key, known_hosts, secrets, package Actions access check, `DEPLOY_ENABLED`, install, first deploy, rollback drill; `AGENTS.md`; follow-up closures; "Profile change:" note; "Archive handling (roadmap)") — Driver `impl`.

## Historical Context (from prior changes)

- `context/archive/2026-11-08-vps-agent-ops/follow-ups/review-fixes.md` § 3 — `deploy.sh` owns `deploy.env` (`APP_TAG`, later `LAST_GOOD_TAG`), retention like `KEEP_IMAGES`, pull without a persistent credential (throwaway `DOCKER_CONFIG`). Supported; the recommendation below implements it inside a root script instead of a `deploy.sh` run by a docker-group user.
- `context/archive/2026-11-08-vps-agent-ops/follow-ups/review-fixes.md` § 4 and `context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md` (better-sqlite3 prebuild) — closable at archive: `scripts/image-smoke.sh` "better-sqlite3 loads" runs in `job_image` and in the Deploy build job.
- `context/archive/2026-11-08-ci-local/plan.md` — actionlint precedent `docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.7`; follow-up "Retire or rework the Image workflow when F-02 delivers images".
- `context/archive/2026-11-08-ci-local-pending-recovery` follow-up "Harden the signal and lock windows" — a `success` later overwritten by `error` would already have fired `on: status`; adjacent risk, see (a).
- Runbook § 6 history: a classic PAT (`read:packages`) was used for the manual pull; the maintainer's design ends PAT use (revocation is the maintainer's).

## Related Research

- `context/archive/2026-11-08-vps-agent-ops/research.md`, `context/archive/2026-11-08-ci-local/research.md`, `context/archive/2026-11-08-ci-local-pending-recovery/research.md` — account and local-CI background; grep for `on: status`, `deploy user`, `docker group`, `tag:ci` found no prior decision on these.

## Open Questions

- Owner-side facts the run cannot read: GHCR package "Manage Actions access" (inferred OK from run `42641855425`), the current tailnet policy (`tag:ci` grant assumed from CoiledSpring's runbook), whether the CoiledSpring repo name/visibility allows reading its Deploy history (not needed).
- Off-runner use of `GITHUB_TOKEN` for `docker login` is undocumented; proven only by the first real deploy (`[human]`).
- Run-level conclusion when every job is skipped: not in primary docs; the gate's safety does not depend on it (skipped jobs never run steps).
- PRD is silent on deployment mechanics: FR-012 and the NFR "piątek do 9:00" (`context/foundation/prd.md`) concern the Friday run (S-07); F-02 only makes a gated delivery path. No PRD contradiction found.
- Plan decisions left open: `KEEP_IMAGES` value; keep `LAST_GOOD_TAG` or not; which offline smoke the root script runs (`fetch` exit 2 vs `probe-transcripts` exit 1); actionlint in `job_ops_check` or only in the phase gate; retire vs keep `Image`; two-job split confirmed as a recorded deviation from "one job".
