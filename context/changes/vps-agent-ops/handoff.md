# Handoff — `vps-agent-ops` (slice fix:vps-agent-ops)

The `/10x-implement` step wrote this. Phase 3 (engine image and workflow `Image`) is implemented and committed in the Phase 3 commit (`feat(vps-agent-ops): ... (p3)`). Two things the next agent must not get wrong:
- The smokes live in one script, `scripts/image-smoke.sh <tag>` (not inline in the workflow); both build jobs call it, and it was added to the shellcheck list.
- The gate still runs 225 tests in 15 files: Phase 3 adds config and a shell script only (baseline 192/13 + Phase 1 33/2 + 0).

## 1. State

| | |
|---|---|
| Branch | `feat/vps-agent-ops` |
| Commits | plan-review commits, Phase 1, Phase 1 docs, Phase 2, Phase 3 commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | not touched by this step (`plan_reviewed`) |
| `## Progress` rows remaining | Phase 3 rows 3.1-3.7 ticked with sha; 3.8 `[reviewer]` and 1.9 `[reviewer]` left; Phase 4 untouched |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `Dockerfile` | two-stage `node:22.22.3-bookworm-slim`, pnpm 12.18.0, claude-code 2.1.319, yt-dlp 2026.10.26 with `ADD --checksum`, uid 1000, entrypoint tsx cli |
| `.dockerignore`, `docker/yt-dlp.conf` | context filter (incl. `**/.env`, `**/.env.*`); `--js-runtimes node` |
| `scripts/image-smoke.sh` | smoke of an image ref (755); prints PASS lines, `ALL PASSED` |
| `.github/workflows/image.yml` | workflow `Image`: jobs `ops-check`, `image` (PR only, read token), `publish` (only job with `packages: write`, login and push) |
| `context/changes/vps-agent-ops/plan.md` | rows 3.1-3.7 ticked |

## 3. Verification

| Command | Result |
|---|---|
| `docker build --platform linux/amd64 -t ai-digest:local .` | exit 0; image size 1154824162 bytes (1.15 GB uncompressed) |
| `scripts/image-smoke.sh ai-digest:local` | 7 PASS lines, `ALL PASSED`: better-sqlite3 loads, yt-dlp `2026.10.26`, `2.1.319 (Claude Code)`, yt-dlp.conf, `fetch` exit 2 with YOUTUBE_API_KEY (tracked `sources.yaml` mounted), no `.env*`/data/context/.git and uid 1000, env has `DISABLE_UPDATES=1` and `AI_DIGEST_ROOT=/srv/ai-digest`, no `ANTHROPIC_API_KEY` |
| yt-dlp checksum | `curl -sL https://github.com/yt-dlp/yt-dlp/releases/download/2026.10.26/SHA2-256SUMS` line `767ba9dce7052aa196f8b12652f433d76de128ba168966fa84b6394d5e6c6795  yt-dlp_linux` = the Dockerfile value |
| claude-code | `registry.npmjs.org/@anthropic-ai/claude-code/2.1.319` returned the package document (version exists); smoke prints it |
| pnpm | `registry.npmjs.org/pnpm/12.18.0` exists; Dockerfile `PNPM_VERSION=12.18.0` = `packageManager` `pnpm@12.18.0` |
| Node base | Docker Hub `library/node` tag `22.22.3-bookworm-slim` exists (amd64 digest `sha256:16d364ee...2644`); major 22 = `.nvmrc` 22 |
| Action shas (`gh api repos/<o>/<r>/commits/<tag>`) | checkout `v7.0.1` = `3d3c42e5...90b1` (= `v7`), setup-buildx `v4.4.1` = `f87e5991...f069`, login `v4.8.0` = `8aa5831f...f550` (= `v4`), build-push `v7.4.0` = `c3c9e263...c0dc`; each is the latest release of its repo |
| Action inputs (raw `action.yml` at the pinned sha) | every `with:` key used exists: checkout `ref persist-credentials`; buildx none; login `registry username password`; build-push `context platforms load push tags cache-from cache-to` |
| actionlint (`rhysd/actionlint:latest`) both workflows | prints nothing |
| shellcheck (7 shell files) | prints nothing, exit 0 |
| Workflow invariants (grep) | `^name: Image$` once; `packages: write` once (job `publish`, whose `if:` excludes `pull_request`); login and `docker push` only in `publish`; job `image` has `if: pull_request` and no `permissions:`; concurrency group keyed by sha for non-PR; sha regex in all three resolve steps; no `:latest`; every `uses:` has a 40-hex sha plus comment; `git diff main -- .github/workflows/ci.yml` and `src` empty |
| Break a | checksum `767ba9d`->`667ba9d`: red, `ERROR: digest mismatch sha256:767ba9dc...: sha256:667ba9dc...` at the `ADD`; restored. Meta: the checksum is enforced by BuildKit |
| Break b | scratch context (`git archive HEAD` + phase files, `src/core/.env` with `X=1`), `**/.env` dropped: smoke red `FAIL: image contains .env*...`; control with the real `.dockerignore`: `ALL PASSED`. Meta: the smoke detects a leaked file in a copied dir and `.dockerignore` is what keeps it out; the real `.env` never entered an image. `ai-digest:break` removed; scratch copy left under the scratchpad |
| Local gate | lint OK; typegen + tsc OK; Vitest 225 passed in 15 files (baseline + Phase 1 delta + 0); build OK |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Docker | available; sandbox disabled for Docker, network GETs, Vitest, git. Image `ai-digest:local` left in the local Docker store |

## 4. Next command

`/10x-implement vps-agent-ops phase 4`

## 5. Open

- Row 3.8 `[reviewer]`: `Image` on the PR head (`ops-check` and `image` success) is CI at ship; `publish` has never run (first real push after the maintainer merges; GHCR package visibility/linking to the repo is a maintainer step to mention in the runbook).
- Row 1.9 `[reviewer]`: escalation review of `ad-ops-root` is not mine.
- The image is 1.15 GB uncompressed (Claude CLI native binary plus Node); not a plan criterion, mention in the runbook if disk matters.
- `scripts/image-smoke.sh` pins the yt-dlp and claude versions as literals; bump with the Dockerfile ARGs.
- `change.md` status not touched by this step.

## 6. Autonomous decisions

- **Driver.** Chosen: `impl` as the plan says.
- **Smoke as a script.** Chosen: `scripts/image-smoke.sh` shared by both build jobs and the local run, plus shellcheck coverage. Rejected: duplicating the smoke inline in two jobs. Would change it: a plan requirement for inline steps.
- **Action version comments.** Chosen: exact release tags whose commit equals the pinned sha (v7.0.1, v4.4.1, v4.8.0, v7.4.0). Rejected: CoiledSpring's older login sha. Would change it: a newer release.
- **`ADD --checksum` with `--chmod=0755`.** Chosen: single `ADD` with both and the version variable in the URL (BuildKit accepted it), no separate `chmod`.
- **Commit message and stop.** Chosen: proposed message; stop after this phase.
