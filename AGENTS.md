# Repository Guidelines

AI Digest builds a personal weekly digest of AI-tooling videos and blog posts: transcripts, summaries through the Claude Agent SDK, Markdown plus e-mail. Stack: TypeScript, Node, pnpm, Next.js 16. Phase 1 is a CLI engine run from cron on a VPS; phase 2 adds the web app on the same engine and database.

## Hard Rules

- Never commit `.claude/` or `.env`; keep `.env.example` tracked.
- The run reaches the server only through `ssh ad-ops` (allowlisted commands) and `scripts/prod-*.sh`; it never edits CoiledSpring's `ops`/`cs-ops`.
- Never push to `main`. Work on `feat/*` or `docs/*` and open a PR.
- Treat `designs/` as read-only when it exists.
- Do not hand-write `context/foundation/` documents; their skills own them.
- Phase 1 adds no UI and no E2E tests (`@context/foundation/prd.md`).
- The engine must run from cron without a Next.js server.
- Authenticate the unattended run with `CLAUDE_CODE_OAUTH_TOKEN`; never set `ANTHROPIC_API_KEY` or pass `--bare` there. Details: `## Forward: tech-stack` in `@context/foundation/shape-notes.md`.
- User-facing content (digest, e-mail, prompts) is Polish, with tool names in English. Code and comments are English.

## Project Structure

- `@ai-digest-2-PLAN.md`: working plan; §1–7 cover phase 1, §8 covers phase 2.
- `src/app/`: untouched Next.js template; phase 1 does not use it.
- `src/core/`: the engine (plan §8.1): `cli.ts`, `paths.ts`, `run-fetch.ts`, `run-add-source.ts`, `source-url.ts`, `collect.ts`, `filter.ts`, `run-probe-transcripts.ts`, `run-transcripts.ts`, `run-summarise.ts`, `run-build-digest.ts`, `fatal.ts`, `transcripts/` (probe and production fetchers: `primary.ts`, `fallback.ts`, `chain.ts`, `text.ts`), `config/`, `blogs/` (feed check), `db/` (SQLite, migrations; `transcripts.ts` is the `transcripts` table store, `summaries.ts` the `summaries` table store and the `summary_failures` store (migration 0005), `attempts.ts` the one `ATTEMPT_LIMIT`, `digests.ts` the `digests` and `digest_items` store, migration 0004), `digest/` (`week.ts` ISO week label and Polish dates, `render.ts` the Markdown renderer), `summarise/` (Agent SDK adapter `agent.ts`, summary schema, prompt input and transcript trim), `prompts/summarise.md` (the summary prompt), `youtube/` (Data API client).
- `sources.yaml`: channels and filters read by the engine.
- `.github/workflows/ci.yml`: workflow `CI`, job `gate`; manual dispatch only (the CI runs locally, see `scripts/ci-local.sh`).
- `.github/workflows/deploy.yml`: workflow `Deploy` (build, push to GHCR, deploy through `ad-deploy`); triggered by the `ci-local` success status on `main` or a dispatch with a full sha; the `build` and `deploy` jobs are gated by the repo variable `DEPLOY_ENABLED == 'true'` (set since 2026-11-10, so a green `ci-local` on the `main` head deploys it); the short `decide` job runs on dispatches and `ci-local` successes and reports why a run did not deploy (a `::notice::`/`::warning::` plus a step-summary line, always exit 0). Never dispatch it by hand; the only dispatch outside the maintainer is `scripts/prod-deploy.sh rollback` after a verify exit 1 (`deploy/README.md` § 13).
- `.github/workflows/image.yml`: workflow `Image` (lints, tests and publishes the engine image); manual dispatch only (`gh workflow run Image --ref main`); fallback GHCR path, not part of the gate.
- `Dockerfile`, `.dockerignore`, `docker/yt-dlp.conf`: the engine image (the Claude binary comes bundled with `@anthropic-ai/claude-agent-sdk`; no global Claude CLI).
- `deploy/`: runbook `deploy/README.md`, agent ops account `deploy/ops/` (`ad-ops`, `ad-ops-root`, `install-ops.sh`) and the deploy account (`ad-deploy`, `ad-deploy-root`), both installed by `install-ops.sh`.
- `scripts/`: `ci-local.sh` (local CI) with its job bodies in `scripts/ci-local/`, `prod-current-sha.sh`, `prod-verify.sh <sha>` (exit 0 when production runs that sha with the image present), `prod-drift.sh` (no argument; compares production `app_tag` with the head of `main` and prints the head's `ci-local` state; exit 0 in sync, 1 drift, 2 usage, 4 unreachable; needs `gh`), `prod-deploy.sh wait|rollback <sha>` (wait for the status-triggered `Deploy` run, or dispatch one; then verify; exit 0/1/2/4), `prod-common.sh`, `image-smoke.sh`.
- `.env.example`: tracked list of environment variables (`YOUTUBE_API_KEY`, `AI_DIGEST_ROOT`).
- `context/foundation/`: PRD, stack choice, roadmap and other base documents.
- `context/changes/<id>/`, `context/archive/`: active and archived changes.
- `data/`, `digest/`, `logs/`: runtime output, ignored by git.

## Commands

- `pnpm lint`: run ESLint.
- `pnpm exec next typegen && pnpm exec tsc --noEmit`: type-check; there is no script for it, and typegen is needed on a fresh checkout.
- `pnpm build`: build the Next.js app.
- `pnpm dev`: start the dev server; it can rewrite the managed block below.
- `pnpm run fetch`: collect new videos (needs `YOUTUBE_API_KEY` in `.env`). Works from any directory: `.env`, `sources.yaml` and `data/` resolve from the repo root, or from `AI_DIGEST_ROOT` in the process environment (not in `.env`); a set but empty `AI_DIGEST_ROOT` is refused (exit 2), never read as the repo root. Always `run`: `pnpm fetch` is pnpm's own command. The summary line ends with `truncated=<channels cut short>`. Exit 0 all channels ok, 1 a channel failed, 2 nothing ran.
- `pnpm run add-source <url>`: append a source to `sources.yaml` (a YouTube `@handle`, `/channel/` or `/user/` URL, or a blog feed URL; needs `YOUTUBE_API_KEY` for YouTube). Same root rules as `fetch`. Exit 0 added, 1 refused, 2 nothing ran.
- `pnpm run probe-transcripts`: probe both transcript mechanisms (`youtube-transcript`, `yt-dlp`) on the fixed videos in `src/core/transcripts/probe-videos.ts`. Honours `HTTPS_PROXY`/`HTTP_PROXY` from the environment with `NODE_USE_ENV_PROXY=1` (the engine hard-codes no address) and prints `proxy=none|set` in its header. Exit 0 all pairs ok, 1 the probe ran and some pair is not ok, 2 usage (it takes no argument). `ssh ad-ops probe-transcripts` adds exit 3 (the probe did not run) and reads the proxy from the root-owned server file `/opt/ai-digest/transcript-proxy` (`deploy/README.md` § 14). Needs no secret and reads no `sources.yaml`; `yt-dlp` must be on PATH (it is in the image).
- `pnpm run transcripts [<videoId>]`: fetch transcripts into the SQLite table `transcripts` (migration 0002). Without an argument it takes the accepted videos still waiting: no row, `blocked`/`error` under 3 failed attempts, or `no_captions` younger than 48 h after publication (an `ok` row is never refetched), fewest attempts first; a video at 3 is exhausted (`exhausted` line and header count) and not retried, but an explicit id overrides the limit. Each video tries `youtube-transcript` first, then `yt-dlp` when the first is not `ok`; a block on either mechanism keeps the video waiting (`blocked` outranks `unavailable`), and the summary line ends with `degraded=<`ok` rows the primary mechanism reached only through the watch page>`; transcript text goes to stdout only with an id, a batch logs status lines and no text. Works from any directory with the same root rules as `fetch` (`AI_DIGEST_ROOT`). With no known audio language it reads the caption track of the video's default (original) audio track, so an auto-dubbed video gives the spoken language, not a dub. Exit 0 no video ended `blocked` or `error` (`no_captions`, `unavailable`, `age_restricted` are outcomes) or nothing waiting, 1 some video ended `blocked` or `error` (three `blocked` in a row stop the batch), 2 usage, the id is not an accepted video, or the database cannot open. Needs no secret; the proxy comes only from `HTTPS_PROXY`/`HTTP_PROXY` with `NODE_USE_ENV_PROXY=1`; `yt-dlp` must be on PATH for the fallback (it is in the image).
- `pnpm run summarise [<video-id>] [--force]`: summarise videos in Polish with a watch/skim/skip verdict through the Claude Agent SDK (model pinned in `SUMMARY_MODEL`) into the SQLite table `summaries` (migration 0003). Without an argument it takes the accepted videos with an `ok` transcript and no summary, one model call each; each failure is stored in `summary_failures` (migration 0005) and a video at 3 failures is exhausted (`exhausted=` in the header and summary) and not retried, with an explicit id overriding the limit and a later success clearing the row; usage/rate limit and authentication failures are never counted; three failures in a row stop the batch, and so does a subscription usage or rate limit (exit 1; the `stopped:` line gives `not_tried=<videos left>`). The `summarise:` header line carries `no_transcript=<accepted videos without an `ok` transcript>`. With an id it prints the stored summary JSON without a call, or summarises that video when none is stored; `--force` (needs an id) re-summarises and overwrites, for prompt tuning (edit `src/core/prompts/summarise.md`). Authentication is the subscription only: the local `claude` login or `CLAUDE_CODE_OAUTH_TOKEN`; it refuses to run when `ANTHROPIC_API_KEY` is set (exit 2, never printing the value). Works from any directory with the same root rules as `fetch` (`AI_DIGEST_ROOT`). Exit 0 all ok or nothing waiting, 1 a summary failed or the batch stopped, 2 usage, API key set, the id is not summarisable, the database cannot open, or authentication failed. Needs network and the logged-in Claude; for live tuning use a temporary `AI_DIGEST_ROOT` with a copied database, never `data/`.
- `pnpm run build-digest`: build the weekly Markdown digest `digest/<YYYY>-W<ww>.md` (ISO week of the build in Europe/Warsaw) from stored data only (no network, no secret, no argument). Membership is "since the previous digest": accepted videos with a stored summary (or `no_transcript`) are claimed once in `digest_items` (tables `digests`, `digest_items`, migration 0004), so none is lost or repeated; a rebuild in the same week appends the new items to the same file. `blocked`/`error` videos and summary failures are held until they reach 3 failed attempts, then listed once under „⚠️ Bez transkryptu” (a summary failure with the suffix „ — nie udało się streścić”); an invalid stored summary is not claimed. Output: one summary line and a `held:` line (counting under-limit failures only). Works from any directory with the same root rules as `fetch` (`AI_DIGEST_ROOT`). Exit 0 built (also an empty week), 1 some summary was invalid or unreadable (the file is still written), 2 usage, the database cannot open, or the build failed (nothing written, no claim kept).
- `node_modules/.bin/vitest run --passWithNoTests`: run the tests (`src/core/**`, `deploy/**`, `scripts/**` `*.test.ts`).
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh`: container test of the installer (needs Docker; also CI job `ops-check`).
- `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/ad-deploy deploy/ops/ad-deploy-root | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0`: lint the shell scripts (CI job `ops-check`).
- `docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.7 .github/workflows/ci.yml .github/workflows/deploy.yml .github/workflows/image.yml`: lint the workflows (CI job `ops-check`).
- `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local`: build and smoke the engine image.
- `scripts/ci-local.sh [--no-status] <40-hex sha>`: run the CI (jobs `gate`, `ops-check`, `image`) in Docker on that commit's tree and post the commit status `ci-local`; `--no-status` posts nothing. Run it with the sandbox disabled (`gh`, Docker). Exit 0 all jobs green, 1 a job failed, 2 usage or commit unknown to GitHub, 3 infrastructure (Docker, or GitHub could not be asked).
- `scripts/ci-local.sh --log <sha> [job]`: print the run's summary, or one job's log (`.ci-local/<sha>/`, ignored by git).

The gate is the `ci-local` commit status produced by `scripts/ci-local.sh` (lint, typecheck, Vitest, build, the ops checks and the image smoke); workflows `CI` and `Image` run only on manual dispatch, and `Deploy` only after `DEPLOY_ENABLED` is set. Runbook: `deploy/README.md` § 11. Local hooks in `.claude/hooks/` run ESLint, `tsc` and Vitest when those tools are in `node_modules/.bin`.

## Commit & Pull Request Guidelines

Write Conventional Commits in Polish, such as `docs: dodaj PRD fazy 1`. Workflow and skill order are in `@CLAUDE.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
