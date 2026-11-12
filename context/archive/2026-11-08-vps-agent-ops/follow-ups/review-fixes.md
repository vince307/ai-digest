# Follow-ups — vps-agent-ops

## 1. Claude CLI in the image vs the Agent SDK's bundled binary

Swap the globally installed Claude CLI (`CLAUDE_CODE_VERSION` in `Dockerfile`) for the Agent SDK's bundled binary, or point `pathToClaudeCodeExecutable` at the global one, so the engine and the image use one CLI version.

Trigger: S-04

## 2. Real body of `probe-transcripts`

Replace the `probe-transcripts` stub in `deploy/ops/ad-ops-root` with a fixed `docker run --rm` of the `APP_TAG` image, with validated video ids as argv. Confirm whether subtitle-only yt-dlp needs ffmpeg, and whether `--js-runtimes node` (`docker/yt-dlp.conf`) works against YouTube from the server.

Trigger: F-01
Still open after `transcript-home-proxy` (2026-11-09): the ffmpeg part is answered (not needed); `--js-runtimes node` is answered by the re-probe through the proxy (`deploy/README.md` § 14 step 6, `context/archive/2026-11-09-transcript-home-proxy/plan.md` row 4.12, its follow-up #5).

## 3. `deploy.sh`, `deploy.env`, retention and registry pull

`deploy.sh` takes ownership of `/opt/ai-digest/deploy.env` (`APP_TAG`, later `LAST_GOOD_TAG`). The `Image` build may move into or under F-02's deploy workflow. Decide image retention (keep N versions in GHCR and on disk, like CoiledSpring's `KEEP_IMAGES`) and how the server pulls without a persistent registry credential (runbook § 6 uses a throwaway `DOCKER_CONFIG`).

Trigger: F-02

**Re-deferred by portal-walking-skeleton: no volume in F-01; decide with the first DB use (S-01/S-02).**
Closed 2026-11-09 by change `gated-server-deploy` (`context/archive/2026-11-09-gated-server-deploy/`): `ad-deploy-root` `cmd_deploy` owns `deploy.env` (`APP_TAG`, `PREV_TAG`), pulls with the Deploy job's `GITHUB_TOKEN` on stdin into a throwaway `DOCKER_CONFIG`, and prunes to `KEEP_IMAGES=3`; GHCR-side retention is a runbook note (`deploy/README.md` § 10). The live path is proven only by the first real deploy (`[human]`, § 13).

## 4. Close the `better-sqlite3` prebuild follow-up

Close `2026-11-07-first-video-fetch` "Confirm the server's `better-sqlite3` prebuild" once F-02 runs the engine only in the image; the image smoke from Phase 3 (`scripts/image-smoke.sh`, "better-sqlite3 loads") is the evidence.

Trigger: F-02
Closed 2026-11-09 by change `gated-server-deploy` (`context/archive/2026-11-09-gated-server-deploy/`): the engine runs only in the image; `scripts/image-smoke.sh` ("better-sqlite3 loads", CI job `image`) and the server smoke in `ad-deploy-root` check the binding on every deploy.

## 5. Roadmap F-01 prerequisite

`### F-01` in `context/foundation/roadmap.md` lists no prerequisite although it needs this change (`ssh ad-ops` and the image). Add it through the roadmap skill.

Trigger: /10x-roadmap

## 6. Engine uid on the shared VPS (impl-review F2)

The image runs as `node` (uid 1000) and runbook § 7 chowns `/opt/ai-digest/root` to 1000:1000. On this VPS uid 1000 is most likely CoiledSpring's `deploy` user (created first by its `bootstrap.sh`), so it owns ai-digest's engine data. No new privilege today (`deploy` is in group `docker`), but the two products share an owner. When F-02 schedules the engine, pick a dedicated uid (a system user such as `ai-digest`, and `docker run --user <uid>:<gid>` or a build-arg uid) and re-chown the data dir.

Trigger: F-02
