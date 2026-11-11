# Follow-ups — gated-server-deploy

## Retire the `Image` workflow

`Deploy` builds and pushes the image itself; `Image` stays only as a manual fallback and a second place that holds the lint/test steps.

Trigger: first green real Deploy

## Reduced-env smoke of the image

`scripts/image-smoke.sh` and `ad-deploy-root` smoke run the image with the full environment of the runner/host; a smoke with a reduced environment (no inherited variables) would catch an accidental dependency.

Trigger: a change to `job_image` in `scripts/ci-local.sh`

## Separate uid for the engine data and the cron `cd`

The engine data under `/opt/ai-digest/root/` is owned by uid 1000 (probably CoiledSpring's `deploy`), and a cron/timer entry must `cd` to the repo root or set `AI_DIGEST_ROOT`.

Closed by automatic-friday-run, phase 3: the units mount `/opt/ai-digest/root` by absolute path, no `cd` needed (the engine uid stays carried)

Trigger: S-07

## A `ci-local` success overwritten by `error`

`Deploy` fires on the `success` status event. If a later `error`/`failure` status replaces that success on the same sha, an already started deploy of that sha is not stopped.

Trigger: a deploy of a sha whose final `ci-local` is `error`

## First real deploy proves what the run only simulated (impl-review F4)

Unproven by the run: `docker login ghcr.io` with the deploy job's `GITHUB_TOKEN` off-runner as `vince307` (`ad-deploy-root` `cmd_deploy`), `sudo` stdin under the server's `use_pty`, `on: status` firing from the user-token `ci-local` status, the Tailscale OAuth join. Check: after `deploy/README.md` § 13 steps 1-5, dispatch `Deploy` on `main` with main's sha; step `Verify` prints `app_tag=<sha>` and `image_present=yes`; `scripts/prod-verify.sh <sha>` exits 0; `prev_tag=` is the old `APP_TAG`. A GHCR refusal at login → pass a validated actor argument (plan Known risks).

Trigger: deploy/README.md § 13 step 6 (Progress row 4.14)

## Closed from earlier slices

- `2026-11-08-vps-agent-ops` #3 "`deploy.sh`, `deploy.env`, retention and registry pull" and #4 "Close the `better-sqlite3` prebuild follow-up"; `2026-11-07-first-video-fetch` "Confirm the server's `better-sqlite3` prebuild": closed 2026-11-09 by this change (a `Closed` line in each).
- `2026-11-08-vps-agent-ops` #6 (engine uid) and `2026-11-07-first-video-fetch-review` #3 (cron `cd`): carried forward above under Trigger S-07.
