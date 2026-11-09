# Handoff — `transcript-home-proxy` (slice F-03)

Written by the `/10x-implement` Phase 3 step of run `2026-11-09-f02-f03`. Phases 1 (`f97dfd7`), 2 (`7ea69e6`) and 3 (`34b6c43`, image smoke through a fake proxy) are committed
with their automated rows ticked; Phase 4 (runbook, docs, follow-ups, seam sweep, Driver `impl`) is next. The next agent must not get wrong: no real proxy address is written anywhere, and the smoke's positive proof is the string `fetch failed: Request was cancelled.`.

## 1. State

| | |
|---|---|
| Branch | `feat/transcript-home-proxy`, cut from `main` at `be799a5` |
| Commits | docs commits + `f97dfd7` (P1) + `7ea69e6` (P2) + `34b6c43` (P3) + docs commits with handoffs and ticked rows |
| Pushed / PR / merged | no / none / no |
| `change.md` status | unchanged by this step (`plan_reviewed`) |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md` after this step: 19 (reviewer rows 1.5, 1.6, 2.7, 2.8, 3.5; Phase 4) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `scripts/image-smoke.sh` | `image env` check also fails on any `*_PROXY`, `NODE_USE_ENV_PROXY`, `NODE_OPTIONS`; new fake-proxy check: `docker network create --internal ad-smoke-px-$$`, proxy container of the same image (node CONNECT logger, 403), env-file with the five lines, `probe-transcripts` with hardening flags on that network; one EXIT trap `cleanup_px` removes container, network, env-file |
| `context/changes/transcript-home-proxy/plan.md` | rows 3.1-3.4 ticked with `34b6c43` |
| `context/changes/transcript-home-proxy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/transcript-home-proxy` |
| `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` | all PASS incl. `PASS: probe-transcripts through a fake proxy: both mechanisms CONNECT www.youtube.com:443, proxy=set, no credentials in output`, then `ALL PASSED`; afterwards no `ad-smoke-px` network or container |
| shellcheck (AGENTS.md command) | clean |
| `pnpm lint`; `next typegen && tsc --noEmit`; `pnpm build` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 23 files, 441 tests passed (baseline 22 / 395; P1 +1 file +18; P2 +28; P3 +0, shell-only) |
| E2E | skipped: `Full e2e in phase gate: no` |
| Break (a): drop `NODE_USE_ENV_PROXY=1` from the smoke env-file | red: `youtube-transcript rows do not all carry the CONNECT-403 cause`; the yt-dlp check (earlier in the script) had passed. Restored. Meta-check: the two mechanisms are proven separately; it was the positive string, not DNS, that failed |
| Break (b): scratch image `FROM ai-digest:local` + `ENV HTTPS_PROXY=x` | red: `a proxy variable or NODE_OPTIONS is baked into the image`. Restored, scratch image removed |
| Server contact / real YouTube | none; the proxy network is `--internal` |

## 4. Next command

`/10x-implement transcript-home-proxy phase 4`

## 5. Open

- Reviewer rows: 1.5, 1.6, 2.7, 2.8, 3.5 (CI at ship: image log has the fake-proxy PASS line before `ALL PASSED`).
- Manual-only rows (human checklist, plan Phase 4): 4.7 Pi tinyproxy + ACL; 4.8 server file `/opt/ai-digest/transcript-proxy` root:root 0600 (+ no `proxies` in `/root/.docker/config.json`); 4.9 bridge to tailnet reachability; 4.10 ops re-install; 4.11 new image via `Deploy` or section 6; 4.12 re-probe + section 12 row; 4.13 close OQ2 and F-03; 4.14 confirm decisions.
- Risks: bridge egress inferred; `NODE_USE_ENV_PROXY` experimental; proxy host:port may show in a yt-dlp row; Docker CLI `proxies` injection; DNS-name proxy accepted (decision 4.14). The smoke relies on Docker DNS resolving the proxy container name on an `--internal` network (worked locally on Docker Desktop; GitHub runner untested).
- Archive rule: F-03 `in-progress`, S-03 stays `proposed`. Follow-ups written in Phase 4. Profile change: none. Migration: none.

## 6. Autonomous decisions

- Skill prompts (exec mode, commit message, next phase): implemented in context, approved the proposed message, stopped after Phase 3. Would change: a maintainer preference.
- Proxy container: same image with `--entrypoint node -e`, started `-d` and polled for `listening` (30 s). Rejected: a fixed sleep.
- Header assertion uses `grep '^probe-transcripts: .* proxy=set$'` because `docker run` of an amd64 image on arm64 prints a platform WARNING first (so `head -n 1` failed).
- Row assertions count exactly 4 yt-dlp rows with `Unable to connect to proxy` and 4 youtube-transcript rows with the cause. Would change: yt-dlp wording in a future version.
- Earlier phases' decisions: see git history of this file (Phase 2: hostname rule, `.probe-out.*` copy, AUDIT-line assertion).
