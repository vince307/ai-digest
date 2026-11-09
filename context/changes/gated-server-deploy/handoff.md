# Handoff — `gated-server-deploy` (slice F-02)

Written by the `/10x-research` step of run `2026-11-09-f02-f03`. `research.md` answers (a)–(f) with sources: the maintainer's design is feasible; research recommends two adjustments (two jobs so only a `packages: read` token reaches the server; a narrow `ad-deploy` forced-command account, not a docker-group user). The next agent must keep the workflow gated by `vars.DEPLOY_ENABLED == 'true'` in every job's `if` (skipped, not failed) and prove it statically — never `gh workflow run`.

## 1. State

| | |
|---|---|
| Branch | `feat/gated-server-deploy`, cut from `main` at `8951b9a` |
| Commits | 2 on top of `main` (`docs(gated-server-deploy): change identity (autonomous run)`, `docs(gated-server-deploy): research`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the three files below staged) |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/gated-server-deploy/research.md` | research: (a) `on: status` + filter, (b) GHCR token flow, (c) Tailscale pin/OAuth, (d) account comparison table + recommendation, (e) verify/rollback + profile proposals, (f) gate + static proof; phase shape |
| `context/changes/gated-server-deploy/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/gated-server-deploy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/gated-server-deploy` |
| `gh run view 42641855425 --json jobs` (read-only) | `Image` job `publish`: `docker/login-action` success, `Push` success (2026-11-09, `2853e38`) → `GITHUB_TOKEN` + `packages: write` pushes to `ghcr.io/vince307/ai-digest` today |
| `gh api /user/packages/container/ai-digest` | 403 (local token lacks `read:packages`); package settings not read directly |
| `docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.7` (sandbox disabled) | exit 0, no output on current `.github/workflows/` |
| GitHub/Tailscale/actionlint docs (subagent, read-only GETs) | quotes and URLs in `research.md` § Detailed Findings |
| `metadata-guard.mjs inspect` / `mark-researched` | ok, `changed: true` |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan gated-server-deploy`

## 5. Open

- Plan decisions (research `## Open Questions`): `KEEP_IMAGES` value; keep `LAST_GOOD_TAG`; offline smoke in the root script (`fetch` exit 2 vs `probe-transcripts` exit 1); actionlint in `scripts/ci-local.sh` `job_ops_check` or only in the phase gate; retire `image.yml` `publish`/`image` (research leans retire) vs keep.
- Unproven until the first real deploy (`[human]`): `GITHUB_TOKEN` used for `docker login` on the server (undocumented; CoiledSpring relies on it); stdin through `exec sudo -n` to the root script (prove in `install-ops.test.sh`).
- Owner-side checks for the runbook: GHCR package → Manage Actions access lists this repo (Write); tailnet `tag:ci` → `tag:server` `tcp:22` grant exists (CoiledSpring runbook § 2).
- Adjacent risk: `ci-local` success later overwritten by `error` (`scripts/ci-local.sh` `recover_dead`) has already fired the deploy; out of scope.
- `[human]` rows to come: Tailscale OAuth client (`auth_keys` write, `tag:ci`) + secrets `TS_OAUTH_CLIENT_ID`/`TS_OAUTH_SECRET`, deploy ssh key (`DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST`), re-run `install-ops.sh` as root, set `DEPLOY_ENABLED=true`, first deploy, rollback drill, revoke old PAT `ai_digest_pull`.
- Archive rule: F-02 → `in-progress`, S-07 stays `proposed`; plan needs "Archive handling (roadmap)" and a "Profile change:" note (`DEPLOY_CMD`, `DEPLOY_WATCH_CMD`, `PROD_VERIFY_CMD` = new `scripts/prod-verify.sh {sha}`, `PROD_ROLLBACK_CMD`).
- Follow-ups in scope (unchanged from identity): `2026-11-08-vps-agent-ops` #3, #4; `2026-11-07-first-video-fetch` better-sqlite3; `2026-11-08-ci-local` "Retire or rework the Image workflow". Re-triggered to S-07: uid (#6), cron `cd`.

## 6. Autonomous decisions

- **Account shape (recommendation, plan records the final decision).** Chosen: narrow `ad-deploy` (forced command → one sudo rule → `ad-deploy-root` allowing `deploy <40-hex>` with the token on stdin, and `status`). Rejected: broad docker-group account (≈ root on a VPS shared with CoiledSpring; `deploy` name/uid 1000 already CoiledSpring's); a `deploy` command on `ad-ops` (would let the agent's key deploy, against profile § 5). Would change: the maintainer preferring CoiledSpring parity over isolation, or sudo not passing stdin (then token via a root-owned fifo/other path).
- **Two jobs instead of the design's "one job".** Chosen: `build` (`packages: write`) → `deploy` (`packages: read`, its token to the server). Rejected: one job (hands a write token to the server). Why: same "job token, no PAT" property, smaller blast radius; CoiledSpring and `image.yml` `publish` already split this way. Would change: the maintainer insisting on one job (then accept a write token on the server for the job's lifetime).
- **Main-tip filter.** Chosen: `github.event.sha == github.sha` in the job `if` plus a `gh api …/commits/main` re-check step. Rejected: `github.event.branches` (docs: not a head test, max 10). Would change: GitHub changing `GITHUB_SHA` semantics for `status`.
- **Tailscale.** Chosen recommendation: `v4.4.0` pinned by sha `064b105…`, separate OAuth client with `tag:ci`, no ACL edit. Rejected: `authkey` (deprecated), reuse of CoiledSpring's client, OIDC federation (unproven here). Would change: maintainer preferring the same pin as CoiledSpring (`v4.2.0`) or OIDC.
- **actionlint tag.** Chosen: `rhysd/actionlint:1.7.7` (present locally, repo precedent). Rejected: pull 1.7.12 in this step. Would change: actionlint 1.7.7 failing to understand a construct the workflow needs.
- **Research delegation.** One subagent for web docs (a, b, c, f); local code read in the main context. Would change: nothing.
- No `AskUserQuestion`; scope derived from `change.md` and the step prompt.
